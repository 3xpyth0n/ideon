import { randomInt, timingSafeEqual } from "node:crypto";
import type { Kysely, Transaction } from "kysely";
import { v4 as uuidv4 } from "uuid";
import type { database } from "@lib/types/db";
import { hashToken } from "@lib/crypto";
import { sendVerificationCodeEmail } from "@lib/email";
import { checkRateLimit } from "@lib/rate-limit";

const CODE_LIFETIME_MS = 15 * 60 * 1000;
const MAX_ATTEMPTS = 5;

interface VerificationTarget {
  email: string;
  userId: string | null;
}

function findTarget(
  db: Kysely<database>,
  { email, userId }: VerificationTarget,
) {
  return db
    .selectFrom("emailVerifications")
    .select(["id", "codeHash"])
    .where("email", "=", email.toLowerCase())
    .where("userId", userId ? "=" : "is", userId);
}

export async function requestEmailVerification(
  db: Kysely<database>,
  { email, userId }: VerificationTarget,
): Promise<void> {
  const address = email.toLowerCase();
  // Capping sends per address also caps the number of guesses against it
  await checkRateLimit("email-verification", 5, 3600, address);

  const code = randomInt(0, 1_000_000).toString().padStart(6, "0");

  await db
    .deleteFrom("emailVerifications")
    .where("email", "=", address)
    .where("userId", userId ? "=" : "is", userId)
    .execute();

  await db
    .insertInto("emailVerifications")
    .values({
      id: uuidv4(),
      email: address,
      userId,
      codeHash: hashToken(code),
      expiresAt: Date.now() + CODE_LIFETIME_MS,
    })
    .execute();

  if (!(await sendVerificationCodeEmail(email, code))) {
    throw { status: 503, message: "verification_email_failed" };
  }
}

export async function checkEmailVerification(
  db: Kysely<database>,
  target: VerificationTarget,
  code: string,
): Promise<string> {
  const invalid = { status: 400, message: "invalid_verification_code" };
  const pending = await findTarget(db, target).executeTakeFirst();
  if (!pending) throw invalid;

  // The attempt is counted before comparing so parallel guesses cannot skip the limit
  const attempt = await db
    .updateTable("emailVerifications")
    .set((eb) => ({ attempts: eb("attempts", "+", 1) }))
    .where("id", "=", pending.id)
    .where("attempts", "<", MAX_ATTEMPTS)
    .where("expiresAt", ">", Date.now())
    .executeTakeFirst();

  if (!Number(attempt.numUpdatedRows)) throw invalid;

  if (
    !timingSafeEqual(
      Buffer.from(pending.codeHash),
      Buffer.from(hashToken(code)),
    )
  ) {
    throw invalid;
  }

  return pending.id;
}

export async function deleteEmailVerification(
  db: Kysely<database> | Transaction<database>,
  id: string,
): Promise<void> {
  await db.deleteFrom("emailVerifications").where("id", "=", id).execute();
}
