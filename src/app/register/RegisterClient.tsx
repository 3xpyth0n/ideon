"use client";
import React, { useState, useEffect, useId } from "react";
import { useI18n } from "@providers/I18nProvider";
import { LanguageSelect } from "@setup/components/LanguageSelect";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { ThemeSwitch } from "@components/ThemeSwitch";
import { Button } from "@components/ui/Button";
import { toast } from "sonner";

export function RegisterClient() {
  const { dict } = useI18n();
  const router = useRouter();
  const searchParams = useSearchParams();
  const token = searchParams.get("token");
  const fieldId = useId();

  const [mounted, setMounted] = useState(false);
  const [email, setEmail] = useState("");
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [verificationCode, setVerificationCode] = useState("");
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [validToken, setValidToken] = useState(false);
  const [publicRegistration, setPublicRegistration] = useState(false);

  useEffect(() => {
    setMounted(true);

    const checkSettings = async () => {
      try {
        const res = await fetch("/api/auth/settings");
        const data = await res.json();
        setPublicRegistration(data.publicRegistrationEnabled);

        if (!token) {
          setLoading(false);
        }
      } catch (err) {
        console.error("Failed to fetch auth settings", err);
        if (!token) {
          setLoading(false);
        }
      }
    };

    checkSettings();

    if (!token) {
      return;
    }

    fetch(`/api/auth/invite?token=${token}`)
      .then((res) => {
        if (res.ok) {
          return res.json();
        }
        throw new Error("Invalid token");
      })
      .then((data) => {
        setEmail(data.email);
        setValidToken(true);
      })
      .catch(() => {
        setValidToken(false);
      })
      .finally(() => {
        setLoading(false);
      });
  }, [token]);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);

    if (password !== confirm) {
      toast.error(dict.auth.passwordMismatch);
      setBusy(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          token: token || undefined,
          email: token ? undefined : email,
          username,
          displayName,
          password,
          verificationCode: codeSentTo === email ? verificationCode : undefined,
        }),
      });

      const data = await res.json();

      if (data.verificationRequired) {
        setCodeSentTo(email);
        setVerificationCode("");
        toast.success(dict.auth.verificationCodeSent);
      } else if (res.ok) {
        router.push("/login?registered=true");
      } else if (data.error === "invalid_verification_code") {
        toast.error(dict.auth.invalidVerificationCode);
      } else if (data.error === "verification_email_failed") {
        toast.error(dict.auth.verificationEmailFailed);
      } else {
        toast.error(data.error || dict.common.error);
      }
    } catch {
      toast.error(dict.common.error);
    } finally {
      setBusy(false);
    }
  };

  if (!mounted || loading) {
    return (
      <div className="auth-page flex items-center justify-center">
        <Loader2 className="animate-spin text-muted" size={32} />
      </div>
    );
  }

  const canRegister = token ? validToken : publicRegistration;

  if (!canRegister) {
    return (
      <div className="auth-page">
        <div className="auth-theme-switch">
          <ThemeSwitch />
        </div>

        <div className="auth-card">
          <div className="auth-header">
            <h1 className="auth-title">{dict.auth.invalidInvitationTitle}</h1>
            <p className="auth-subtitle">
              {dict.auth.invalidInvitationSubtitle}
            </p>
          </div>
          <div className="auth-footer flex justify-center mt-6">
            <button
              className="auth-footer-link"
              onClick={() => router.push("/login")}
            >
              {dict.auth.backToLogin}
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="auth-page">
      <div
        className="auth-logo-container"
        onClick={() => router.push("/login")}
      >
        <div className="auth-logo-img">
          <img
            src="/light-icon.png"
            className="auth-logo-layer light"
            alt={dict.title}
          />
          <img
            src="/dark-icon.png"
            className="auth-logo-layer dark"
            alt={dict.title}
          />
        </div>
        <span className="auth-logo-text pt-2">{dict.title}</span>
      </div>

      <div className="auth-theme-switch">
        <ThemeSwitch />
      </div>

      <div className="auth-card">
        <div className="auth-header">
          <h1 className="auth-title">{dict.auth.completeRegistrationTitle}</h1>
          <p className="auth-subtitle">
            {dict.auth.completeRegistrationSubtitle}
          </p>
        </div>

        <form onSubmit={onSubmit} className="auth-form">
          <div className="auth-field">
            <label className="auth-label" htmlFor={`${fieldId}-email`}>
              {dict.auth.email}
            </label>
            <input
              id={`${fieldId}-email`}
              className={`auth-input ${token ? "opacity-50" : ""}`}
              value={email}
              onChange={(e) => !token && setEmail(e.target.value)}
              placeholder={dict.auth.emailPlaceholder}
              readOnly={!!token}
              required
              type="email"
            />
          </div>

          {codeSentTo === email && (
            <div className="auth-field">
              <label className="auth-label" htmlFor={`${fieldId}-code`}>
                {dict.auth.verificationCode}
              </label>
              <input
                id={`${fieldId}-code`}
                className="auth-input"
                value={verificationCode}
                onChange={(e) => setVerificationCode(e.target.value.trim())}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                required
              />
            </div>
          )}

          <div className="auth-field">
            <label className="auth-label" htmlFor={`${fieldId}-username`}>
              {dict.auth.username}
            </label>
            <input
              id={`${fieldId}-username`}
              className="auth-input"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={dict.auth.usernamePlaceholder}
              required
            />
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor={`${fieldId}-display-name`}>
              {dict.account.displayName}
            </label>
            <input
              id={`${fieldId}-display-name`}
              className="auth-input"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={dict.account.displayNamePlaceholder}
              required
            />
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor={`${fieldId}-password`}>
              {dict.auth.password}
            </label>
            <div className="auth-input-wrapper">
              <input
                id={`${fieldId}-password`}
                className="auth-input auth-input-password"
                type={showPassword ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={dict.auth.confirmPasswordPlaceholder}
                minLength={8}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowPassword(!showPassword)}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="auth-field">
            <label
              className="auth-label"
              htmlFor={`${fieldId}-confirm-password`}
            >
              {dict.auth.confirmPassword}
            </label>
            <div className="auth-input-wrapper">
              <input
                id={`${fieldId}-confirm-password`}
                className="auth-input auth-input-password"
                type={showConfirm ? "text" : "password"}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                placeholder={dict.auth.confirmPasswordPlaceholder}
                required
              />
              <button
                type="button"
                className="password-toggle"
                onClick={() => setShowConfirm(!showConfirm)}
              >
                {showConfirm ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <div className="auth-actions">
            <LanguageSelect />
            <Button
              disabled={busy}
              type="submit"
              className="btn-primary auth-submit-btn"
            >
              {busy ? (
                <div className="loading-spinner border-background/30 border-t-background" />
              ) : (
                dict.auth.register
              )}
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
}
