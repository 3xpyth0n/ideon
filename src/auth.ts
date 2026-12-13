import NextAuth, { CredentialsSignin } from "next-auth";
import crypto from "node:crypto";
import { logger as appLogger } from "@lib/logger";
import { getProxyTokenSecret } from "@lib/crypto";
import Credentials from "next-auth/providers/credentials";
import Nodemailer from "next-auth/providers/nodemailer";
import Discord from "next-auth/providers/discord";
import Google from "next-auth/providers/google";
import Slack from "next-auth/providers/slack";
import GitLab from "next-auth/providers/gitlab";
import AzureAD from "next-auth/providers/azure-ad";
import {
  getDb,
  getAuthProviders,
  getPool,
  getEnvAuthProviders,
  mergeAuthProviders,
} from "@lib/db";
import { logSecurityEvent } from "@lib/audit";
import { headers } from "next/headers";
import * as argon2 from "argon2";
import { z } from "zod";
import { KyselyAdapter } from "@lib/authAdapter";
import { isPasswordLoginEnabled } from "@lib/auth/passwordLoginPolicy";
import { render } from "@react-email/components";
import MagicLinkEmail from "@emails/MagicLinkEmail";
import { sendEmail } from "@lib/email";
import { getClientIp } from "@lib/security-utils";
import { resolveSsoEmailVerificationPolicy } from "@lib/auth/ssoEmailVerificationPolicy";
import { RateLimiterPostgres, RateLimiterMemory } from "rate-limiter-flexible";

// Ensure Auth.js uses the correct public URL for callbacks behind reverse proxy
if (process.env.APP_URL && !process.env.AUTH_URL) {
  process.env.AUTH_URL = process.env.APP_URL;
}

// Rate limiter setup
const DUMMY_ARGON2_HASH =
  "$argon2id$v=19$m=65536,t=3,p=4$2Vo6IaF10U4U200538O6gg$vuvksS6sg2oy74zW1onxHlDktKp3p50fgVLwDCr2dH0";

const getRateLimiter = () => {
  if (process.env.NODE_ENV === "production") {
    const pool = getPool();
    if (pool) {
      return new RateLimiterPostgres({
        storeClient: pool,
        tableName: "rateLimits",
        keyPrefix: "loginLimit",
        points: 5,
        duration: 60 * 15,
        tableCreated: true, // Table is created by Kysely migrations
      });
    }
  }
  return new RateLimiterMemory({
    keyPrefix: "loginLimit",
    points: 5,
    duration: 60 * 15,
  });
};

// Auth configuration
export const { handlers, signIn, signOut, auth } = NextAuth(async () => {
  const freshConfig = await getAuthProviders();
  const envConfig = getEnvAuthProviders();
  const config = mergeAuthProviders(freshConfig, envConfig);

  const db = getDb();

  return {
    session: { strategy: "jwt" },
    cookies: {
      sessionToken: {
        name: `authjs.session-token`,
        options: {
          httpOnly: true,
          sameSite: "lax",
          path: "/",
          secure:
            process.env.NODE_ENV === "production" &&
            (process.env.APP_URL?.startsWith("https") ?? false),
        },
      },
    },
    pages: {
      signIn: "/login",
      error: "/login",
    },
    secret: process.env.SECRET_KEY || process.env.AUTH_SECRET,
    trustHost: true,
    adapter: KyselyAdapter(),
    providers: [
      Nodemailer({
        server: {
          host: process.env.SMTP_HOST,
          port: Number(process.env.SMTP_PORT) || 587,
          secure: Number(process.env.SMTP_PORT) === 465,
          // Force STARTTLS if not using implicit TLS but TLS is requested
          requireTLS:
            Number(process.env.SMTP_PORT) !== 465 &&
            process.env.SMTP_USE_TLS === "true",
          auth: {
            user: process.env.SMTP_USER,
            pass: process.env.SMTP_PASSWORD,
          },
        },
        from: process.env.SMTP_FROM_EMAIL,
        id: "email",
        async sendVerificationRequest({ identifier: email, url }) {
          const user = await db
            .selectFrom("users")
            .select("id")
            .where("email", "=", email)
            .executeTakeFirst();

          if (!user) {
            // User does not exist. Check if registration is allowed.
            const settings = await db
              .selectFrom("systemSettings")
              .select("publicRegistrationEnabled")
              .executeTakeFirst();
            const isPublicEnabled = settings?.publicRegistrationEnabled === 1;

            const invitation = await db
              .selectFrom("invitations")
              .select("id")
              .where("email", "=", email)
              .where("acceptedAt", "is", null)
              .where(
                "expiresAt",
                ">",
                new Date().toISOString() as unknown as Date,
              )
              .executeTakeFirst();

            if (!invitation && !isPublicEnabled) {
              // Registration disabled and no invite -> block
              return;
            }
          }

          const emailHtml = await render(MagicLinkEmail({ loginUrl: url }));
          await sendEmail({
            to: email,
            subject: "Your Ideon Login Link",
            html: emailHtml,
          });
        },
      }),
      Credentials({
        credentials: {
          identifier: { label: "Email or Username", type: "text" },
          password: { label: "Password", type: "password" },
        },
        authorize: async (credentials) => {
          const headersList = await headers();
          const ip = getClientIp(headersList);

          const parsed = z
            .object({
              identifier: z.string().nullable().optional(),
              password: z.string().nullable().optional(),
            })
            .safeParse(credentials);

          if (!parsed.success) {
            return null;
          }

          const { identifier, password } = parsed.data;

          if (!identifier || !password) return null;

          if (!(await isPasswordLoginEnabled(db))) {
            await logSecurityEvent("loginPassword", "failure", {
              ip,
              reason: "password_login_disabled",
            });
            throw new CredentialsSignin();
          }

          const rateLimiter = getRateLimiter();
          try {
            await rateLimiter.consume(`login:${identifier}`);
          } catch (err) {
            // Check if it's a rate limiter rejection (not enough points)
            if (err instanceof Error) {
              console.error("RateLimiter Error:", err);
            } else {
              // It's a rate limit rejection
              await logSecurityEvent("loginRatelimit", "failure", {
                ip,
              });
              // Use CredentialsSignin to avoid CallbackRouteError (500)
              throw new CredentialsSignin("too_many_requests");
            }
          }

          const user = await db
            .selectFrom("users")
            .selectAll()
            .where((eb) =>
              eb.or([
                eb("email", "=", identifier),
                eb("username", "=", identifier),
              ]),
            )
            .executeTakeFirst();

          if (!user || !user.passwordHash) {
            // Verify dummy hash to prevent timing attacks
            try {
              await argon2.verify(DUMMY_ARGON2_HASH, password);
            } catch {
              // Ignore error from dummy verification
            }
            await logSecurityEvent("loginPassword", "failure", { ip });
            throw new CredentialsSignin();
          }

          const isValid = await argon2.verify(user.passwordHash, password);

          if (!isValid) {
            await logSecurityEvent("loginPassword", "failure", {
              userId: user.id,
              ip,
            });
            throw new CredentialsSignin();
          }

          await logSecurityEvent("loginPassword", "success", {
            userId: user.id,
            ip,
          });

          return {
            id: user.id,
            email: user.email,
            name: user.displayName || user.username,
            username: user.username,
            displayName: user.displayName,
            role: user.role,
            avatarUrl: user.avatarUrl,
            color: user.color,
          };
        },
      }),
      Credentials({
        id: "proxy",
        credentials: {
          userId: { label: "User ID", type: "text" },
          internalToken: { label: "Internal Token", type: "text" },
        },
        authorize: async (credentials) => {
          const parsed = z
            .object({
              userId: z.string().min(1),
              internalToken: z.string().min(1),
            })
            .safeParse(credentials);
          if (!parsed.success) return null;

          const { userId, internalToken } = parsed.data;
          const expected = crypto
            .createHmac("sha256", getProxyTokenSecret())
            .update(userId)
            .digest("hex");

          try {
            if (
              !crypto.timingSafeEqual(
                Buffer.from(expected, "hex"),
                Buffer.from(internalToken, "hex"),
              )
            )
              return null;
          } catch {
            return null;
          }

          const user = await db
            .selectFrom("users")
            .selectAll()
            .where("id", "=", userId)
            .executeTakeFirst();
          if (!user) return null;

          return {
            id: user.id,
            email: user.email,
            name: user.displayName || user.username,
            username: user.username,
            displayName: user.displayName,
            role: user.role,
            avatarUrl: user.avatarUrl,
            color: user.color,
          };
        },
      }),
      Google({
        clientId: freshConfig.google?.clientId,
        clientSecret: freshConfig.google?.clientSecret,
        allowDangerousEmailAccountLinking: true,
      }),
      Discord({
        clientId: freshConfig.discord?.clientId,
        clientSecret: freshConfig.discord?.clientSecret,
        allowDangerousEmailAccountLinking: true,
      }),
      Slack({
        clientId: freshConfig.slack?.clientId,
        clientSecret: freshConfig.slack?.clientSecret,
        allowDangerousEmailAccountLinking: true,
      }),
      GitLab({
        clientId: freshConfig.gitlab?.clientId,
        clientSecret: freshConfig.gitlab?.clientSecret,
        allowDangerousEmailAccountLinking: true,
      }),
      AzureAD({
        clientId: freshConfig.entra?.clientId,
        clientSecret: freshConfig.entra?.clientSecret,
        issuer: `https://login.microsoftonline.com/${freshConfig.entra?.tenantId}/v2.0`,
        allowDangerousEmailAccountLinking: true,
      }),
      ...(config.oidc?.issuer
        ? [
            {
              id: "oidc",
              name: "OIDC",
              type: "oidc" as const,
              clientId: config.oidc?.clientId,
              clientSecret: config.oidc?.clientSecret,
              issuer: config.oidc?.issuer,
              allowDangerousEmailAccountLinking: true,
              checks: ["pkce", "state"] as ("pkce" | "state")[],
              authorization: { params: { scope: "openid email profile" } },
              profile(profile: {
                sub: string;
                name?: string;
                preferred_username?: string;
                nickname?: string;
                email?: string;
                picture?: string;
                avatar?: string;
                avatar_url?: string;
                [key: string]: unknown;
              }) {
                return {
                  id: profile.sub,
                  name:
                    profile.name ||
                    profile.preferred_username ||
                    profile.nickname,
                  email: profile.email,
                  image:
                    profile.picture || profile.avatar || profile.avatar_url,
                };
              },
            },
          ]
        : []),
    ],
    callbacks: {
      async signIn({ user, account, profile }) {
        try {
          const headersList = await headers();
          const ip = getClientIp(headersList);

          if (
            account?.provider === "credentials" ||
            account?.provider === "proxy"
          )
            return true;

          if (!user.email) {
            await logSecurityEvent("loginSSO:unknown", "failure", { ip });
            return false;
          }

          const email = user.email.toLowerCase();

          // Prefer exact provider->user mapping via accounts table when present
          let existingUser = null;
          let hasLinkedAccount = false;
          if (account?.provider && account?.providerAccountId) {
            const accountRow = await db
              .selectFrom("accounts")
              .select("userId")
              .where("provider", "=", account.provider)
              .where("providerAccountId", "=", account.providerAccountId)
              .executeTakeFirst();

            if (accountRow?.userId) {
              existingUser = await db
                .selectFrom("users")
                .selectAll()
                .where("id", "=", accountRow.userId)
                .executeTakeFirst();
              hasLinkedAccount = !!existingUser;
            }
          }

          // Fallback: match by email if no provider account mapping exists
          if (!existingUser) {
            existingUser = await db
              .selectFrom("users")
              .selectAll()
              .where("email", "=", email)
              .executeTakeFirst();
          }

          const invitation = await db
            .selectFrom("invitations")
            .selectAll()
            .where("email", "=", email)
            .where("acceptedAt", "is", null)
            .where(
              "expiresAt",
              ">",
              new Date().toISOString() as unknown as Date,
            )
            .orderBy("createdAt", "desc")
            .executeTakeFirst();

          // Mitigate allowDangerousEmailAccountLinking:
          // an unverified email only passes for an already linked account or a new invitee.
          const acct = account as unknown as
            | Record<string, unknown>
            | undefined;
          const idTokenVal = acct
            ? typeof acct.id_token === "string"
              ? (acct.id_token as string)
              : typeof acct.idToken === "string"
                ? (acct.idToken as string)
                : null
            : null;

          const emailVerificationResult =
            await resolveSsoEmailVerificationPolicy({
              accountType: account?.type,
              provider: account?.provider,
              profile: profile as Record<string, unknown> | null,
              hasExistingUser: !!existingUser,
              hasLinkedAccount,
              hasValidInvitation: !!invitation,
              idToken: idTokenVal,
            });

          if (emailVerificationResult.hasUnverifiedClaim) {
            await logSecurityEvent(
              "loginSSO:unverified_email",
              emailVerificationResult.shouldBlock ? "failure" : "success",
              {
                userId: existingUser?.id,
                ip,
                email,
                provider: account?.provider,
                bypassReason: emailVerificationResult.bypassReason,
                emailVerificationBypass: !emailVerificationResult.shouldBlock,
              },
            );
          }

          if (emailVerificationResult.shouldBlock) {
            return "/login?error=unverified_email";
          }

          if (existingUser) {
            // User exists, clean up any pending invitations
            await db
              .deleteFrom("invitations")
              .where("email", "=", email)
              .execute();

            await logSecurityEvent(`loginSSO:${account?.provider}`, "success", {
              userId: existingUser.id,
              ip,
            });
            return true;
          }

          // User does not exist, check registration conditions
          const settings = await db
            .selectFrom("systemSettings")
            .select(["publicRegistrationEnabled", "ssoRegistrationEnabled"])
            .executeTakeFirst();

          const isPublicEnabled = settings?.publicRegistrationEnabled === 1;
          const isSsoEnabled = settings?.ssoRegistrationEnabled === 1;

          if (!invitation && !isPublicEnabled && !isSsoEnabled) {
            await logSecurityEvent(`loginSSO:${account?.provider}`, "failure", {
              ip,
            });
            return "/login?error=registrationDisabled";
          }

          // Return true to allow NextAuth to proceed with Adapter's createUser
          return true;
        } catch (error) {
          const errMsg = String(error);
          await logSecurityEvent("loginSSO:error", "failure", {
            error: errMsg,
          });
          appLogger.error({ error }, "[Auth] SignIn error");
          return false;
        }
      },
      async jwt({ token, user, account }) {
        if (user && account) {
          // 1. Credentials Provider: user object already contains internal DB data from authorize()
          if (
            account.provider === "credentials" ||
            account.provider === "proxy"
          ) {
            if (isAuthUser(user)) {
              token.id = user.id;
              token.role = user.role;
              token.avatarUrl = user.avatarUrl;
              token.color = user.color;
              token.username = user.username;
              token.displayName = user.displayName;
            } else {
              console.warn(
                "[Auth] Invalid user object from credentials provider",
                user,
              );
            }
          } else {
            // 2. OAuth Provider: user.id is provider ID, need to fetch internal user
            const email = user.email?.toLowerCase();
            if (email) {
              const dbUser = await db
                .selectFrom("users")
                .select([
                  "id",
                  "role",
                  "avatarUrl",
                  "color",
                  "username",
                  "displayName",
                ])
                .where("email", "=", email)
                .executeTakeFirst();

              if (dbUser) {
                token.id = dbUser.id;
                token.role = dbUser.role;
                token.avatarUrl = dbUser.avatarUrl;
                token.color = dbUser.color;
                token.username = dbUser.username;
                token.displayName = dbUser.displayName;
              }
            }
          }

          // Log warning if ID is missing
          if (!token.id && !token.sub) {
            console.warn("[Auth] JWT callback: Token has no ID or SUB", {
              accountProvider: account?.provider,
              userEmail: user?.email,
            });
          }
        } else {
          // Re-read on every session check so demotions and deletions reach already issued tokens
          const userId = token.id || token.sub;
          if (!userId) return null;
          const current = await db
            .selectFrom("users")
            .select("role")
            .where("id", "=", userId as string)
            .executeTakeFirst();
          if (!current) return null;
          token.role = current.role;
        }
        return token;
      },
      async session({ session, token }) {
        if (token && session.user) {
          const user = session.user as unknown as AuthUser;
          // Fallback to sub if id is missing
          user.id = (token.id || token.sub) as string;
          user.role =
            (token.role as "superadmin" | "admin" | "member") || "member";
          user.avatarUrl = token.avatarUrl as string | null;
          user.color = token.color as string | null;
          user.username = (token.username as string) || "";
          user.displayName = token.displayName as string | null;
        }
        return session;
      },
    },

    logger: {
      error(error) {
        // Suppress CredentialsSignin stack trace but keep the 401 status in logs
        if (
          error.name === "CredentialsSignin" ||
          error.message?.includes("CredentialsSignin")
        ) {
          return;
        }
        appLogger.error({ error }, "NextAuth error");
      },
    },
  };
});

export interface AuthUser {
  id: string;
  email: string;
  username: string;
  name?: string | null;
  displayName?: string | null;
  role: "superadmin" | "admin" | "member";
  avatarUrl?: string | null;
  color?: string | null;
}

export function isAuthUser(user: unknown): user is AuthUser {
  return (
    typeof user === "object" &&
    user !== null &&
    typeof (user as AuthUser).id === "string" &&
    typeof (user as AuthUser).email === "string" &&
    typeof (user as AuthUser).username === "string" &&
    ["superadmin", "admin", "member"].includes((user as AuthUser).role)
  );
}

export async function getAuthUser(): Promise<AuthUser | null> {
  const session = await auth();
  const user = session?.user as unknown as AuthUser | undefined;
  if (!user) {
    if (process.env.NODE_ENV !== "production") {
      console.warn("[Auth] No session found");
    }
    return null;
  }

  return {
    id: user.id,
    email: user.email ?? "",
    username: user.username ?? user.name ?? "",
    displayName: user.displayName,
    role: user.role ?? "member",
    avatarUrl: user.avatarUrl,
    color: user.color,
  };
}
