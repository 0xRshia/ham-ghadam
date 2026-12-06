"use client";
import { faContent, faMessages } from "@/locales/domain-fa";
import { ButtonLabel } from "@/components/ui/button-label";
import { AppLink, useAppNavigate } from "@/components/event/app-navigation";
import { AnimatedRegion } from "@/components/ui/animated-region";
import { useState } from "react";
import { Smartphone, ArrowRight, ShieldCheck, ArrowLeft } from "lucide-react";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { api } from "@/lib/client";
import { TERMS_VERSION } from "@/lib/legal-versions";
import { loginDestination } from "@/lib/login-destination";
import { useDeadlineClock } from "@/hooks/use-deadline-clock";
import { formatCountdown, resendWait, resendWindow, resendWindowFromError, type ResendWindow } from "@/lib/otp-resend";
import { useAuth } from "./auth-context";
import { ErrorBox } from "./shared";
import { digits, fa, faDigits, type AuthRequestResponse, type User } from "@/lib/types";
import legalStyles from "@/components/legal/legal.module.css";
import layouts from "./page-layouts.module.css";
export default function LoginForm({ host = false, admin = false, operations = false }: {
  host?: boolean; admin?: boolean; operations?: boolean;
}) {
  const navigate = useAppNavigate();
  const { user, refresh, smsReady, loading, temporaryLoginEnabled } = useAuth();
  const [phone, setPhone] = useState(""),
    [name, setName] = useState(""),
    [code, setCode] = useState(""),
    [challenge, setChallenge] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [expiresAt, setExpiresAt] = useState<number>(),
    [serverNow, setServerNow] = useState<number>(),
    // Keyed by phone so the server cooldown also applies after editing the number.
    [cooldown, setCooldown] = useState<ResendWindow | null>(null),
    [resending, setResending] = useState(false),
    [notice, setNotice] = useState(""),
    [acceptTerms, setAcceptTerms] = useState(false);
  const clockNow = useDeadlineClock(expiresAt, 1000, serverNow);
  const clockValue = clockNow ?? serverNow ?? 0;
  const resendNow = useDeadlineClock(cooldown?.resendAt, 1000, cooldown?.serverNow);
  const wait = resendWait(cooldown, digits(phone), resendNow);
  const secondsLeft = !expiresAt ? null : Math.max(0, Math.ceil((expiresAt - clockValue) / 1000));
  function allowed(account: User | null) {
    return !admin || Boolean(account?.isAdmin || (operations && account?.canAccessOps));
  }
  function continueToPanel(account: User | null) {
    if (!allowed(account)) throw new Error(faContent.adminPhoneUnauthorized);
    if (operations) {
      window.location.replace("/fast/ops");
      return;
    }
    const next = new URLSearchParams(window.location.search).get("next");
    const destination = loginDestination(next, host, admin, false);
    navigate(destination);
  }
  async function switchAccount() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await api("/api/auth/logout", {});
      window.location.reload();
    } catch (error) {
      setError((error as Error).message);
      setBusy(false);
    }
  }
  async function request(resend = false) {
    if (busy) return;
    const requestedPhone = digits(phone);
    setBusy(true);
    setResending(resend);
    setError("");
    setNotice("");
    try {
      const r = await api<AuthRequestResponse>(
        "/api/auth/request",
        { phone: requestedPhone, name, acceptTerms, termsVersion: TERMS_VERSION },
      );
      // TODO(PRODUCTION): REMOVE_TEMP_LOGIN — immediate sessions bypass the OTP screen.
      if ("user" in r) {
        await refresh();
        continueToPanel(r.user);
        return;
      }
      setChallenge(r.challengeId);
      setCode("");
      const receivedAt = Date.now();
      setServerNow(r.serverNow ?? receivedAt);
      setCooldown(resendWindow(requestedPhone, r));
      setExpiresAt(r.expiresAt ?? receivedAt + r.expiresIn * 1000);
      if (resend) setNotice(faContent.codeResent);
    } catch (e) {
      const window = resendWindowFromError(requestedPhone, e);
      if (window) setCooldown(window);
      setError((e as Error).message);
    } finally {
      setBusy(false);
      setResending(false);
    }
  }
  async function verify() {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ user: User }>("/api/auth/verify", {
        challengeId: challenge,
        code: digits(code),
        name,
        acceptTerms,
        termsVersion: TERMS_VERSION,
      });
      await refresh();
      continueToPanel(result.user);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main data-motion-group className={`auth-page container ${layouts.authPage}`}>
      <AppLink className="back-link" href="/">
        <ArrowRight size={17} />
        {faContent.backToEvents}</AppLink>
      <div data-motion-group className={layouts.authLayout}>
        <aside className={layouts.authWelcome}>
          <span className="eyebrow">{admin ? faContent.adminPanel : faContent.loginTagline}</span>
          <h2>{host ? faContent.hostLoginTagline : admin ? faContent.adminLoginTagline : faContent.consumerLoginTagline}</h2>
          <p>{host ? faContent.hostLoginDescription : admin ? faContent.adminLoginDescription : faContent.consumerLoginDescription}</p>
          <div className={layouts.welcomeArt} aria-hidden="true">
            <span />
            <span />
          </div>
          <span className={layouts.welcomeNote}><ShieldCheck size={17} />{faContent.oneAccount}</span>
        </aside>
      <div data-motion-group className={`auth-card ${layouts.authCard}`}>
        <div className="dialog-symbol">
          {host || admin ? <ShieldCheck size={30} /> : <Smartphone size={30} />}
        </div>
        <h1>
          {operations ? faContent.operationsSignIn : host ? faContent.hostWelcome : admin ? faContent.adminSignIn : faContent.nextMeetupStarts}
        </h1>
        <p>
          {challenge
            ? faMessages.enterPhoneCode(String(faDigits(phone)))
            : admin ? faContent.adminPhoneHint
            : host
              ? faContent.hostPhoneHint
              : faContent.buyerPhoneHint}
        </p>
        <AnimatedRegion transitionKey={user ? "signed-in" : challenge ? "code" : "phone"}>
        {user ? (
          <div data-motion-group className="auth-form">
            <p>{allowed(user) ? faContent.alreadySignedIn : faContent.adminPhoneUnauthorized}</p>
            {allowed(user) ? (
              <button type="button" onClick={() => continueToPanel(user)} className="button full">
                {operations ? faContent.operationsPanel : host ? faContent.goToHostPanel : admin ? faContent.goToAdminPanel : faContent.continueToAccount}
              </button>
            ) : (
              <button type="button" onClick={() => void switchAccount()} disabled={busy} className="button full">
                <ButtonLabel busy={busy} pending={faContent.loggingOut}>{faContent.switchAdminAccount}</ButtonLabel>
              </button>
            )}
            {error && error !== faContent.adminPhoneUnauthorized && <ErrorBox message={error} />}
          </div>
        ) : (
          <form
            data-motion-group
            className="auth-form"
            onSubmit={(e) => {
              e.preventDefault();
              void (challenge ? verify() : request());
            }}
          >
            <div data-motion-group className="auth-fields">
            {!challenge ? (
              <>
                <label>
                  {faContent.mobile}<input
                    aria-label={faContent.mobile}
                    inputMode="tel"
                    type="tel"
                    autoComplete="tel"
                    dir="ltr"
                    placeholder="۰۹۱۲ ۱۲۳ ۴۵۶۷"
                    value={faDigits(phone)}
                    onChange={(e) => setPhone(e.target.value)}
                    maxLength={17}
                    required
                  />
                </label>
                <label>
                  <span>{faContent.yourName + " "}<span className="muted">{faContent.optional}</span></span>
                  <input
                    aria-label={faContent.yourName}
                    autoComplete="given-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={80}
                    placeholder={faContent.preferredNameHint}
                  />
                </label>
              </>
            ) : (
              <>
                <div dir="ltr" className="otp-wrap">
                  <InputOTP
                    aria-label={faContent.sixDigitCode}
                    maxLength={6}
                    value={code}
                    onChange={(v) => setCode(digits(v))}
                    autoComplete="one-time-code"
                    inputMode="numeric"
                    aria-describedby="otp-countdown"
                  >
                    <InputOTPGroup>
                      {[0, 1, 2, 3, 4, 5].map((i) => (
                        <InputOTPSlot className="otp-slot" key={i} index={i} />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                </div>
                {secondsLeft !== null && <p className="otp-countdown" id="otp-countdown" role="timer" aria-live="off">{secondsLeft > 0 ? faMessages.codeValidity(String(fa(secondsLeft))) : faContent.expiredCodeHint}</p>}
                <button
                  type="button"
                  className="text-button"
                  onClick={() => {
                    setChallenge("");
                    setExpiresAt(undefined);
                    setServerNow(undefined);
                    setError("");
                    setNotice("");
                  }}
                >
                  {faContent.editPhone}</button>
              </>
            )}
            </div>
            <label className={legalStyles.consent}>
              <input className="el-checkbox" type="checkbox" required checked={acceptTerms} disabled={busy} onChange={event => setAcceptTerms(event.target.checked)} />
              <span><a href="/terms" target="_blank" rel="noreferrer">شرایط و مقررات</a> استفاده از هم‌قدم را مطالعه کرده‌ام و می‌پذیرم.</span>
            </label>
            {error && <ErrorBox message={error} />}
            <button
              className="button full"
              disabled={busy || !acceptTerms || (challenge ? code.length !== 6 || secondsLeft === 0 : wait > 0)}
              aria-busy={busy && !resending}
            >
              <ButtonLabel
                state={busy && !resending ? "pending" : challenge ? "verify" : wait > 0 ? "wait" : "request"}
                states={{
                  pending: faContent.pleaseWait,
                  verify: faContent.verifyAndSignIn,
                  request: faContent.continue,
                  wait: `${faContent.continue} (${formatCountdown(wait)})`,
                }}
              />
              <ArrowLeft size={17} />
            </button>
            {challenge && (
              <button
                className="text-button resend-button"
                type="button"
                disabled={wait > 0 || busy || !acceptTerms}
                aria-busy={resending}
                onClick={() => void request(true)}
              >
                {resending
                  ? faContent.resendingCode
                  : wait > 0
                    ? faMessages.resendAfter(formatCountdown(wait))
                    : faContent.resendCode}
              </button>
            )}
            {notice && <p className="otp-countdown" role="status">{notice}</p>}
            {/* TODO(PRODUCTION): REMOVE_TEMP_LOGIN — restore the SMS-only notice. */}
            {!loading && (temporaryLoginEnabled || !smsReady) && (
              <div className={`notice ${layouts.serviceNotice}`}>
                {temporaryLoginEnabled && <p>{faContent.temporaryLoginHint}</p>}
                {!smsReady && <p>{temporaryLoginEnabled
                  ? faContent.temporaryOtherSmsUnavailable
                  : faContent.smsNotSetup}</p>}
              </div>
            )}
          </form>
        )}
        </AnimatedRegion>
        {operations && <AppLink href="/fast/login?next=ops">{faContent.operationsPasswordSignIn}</AppLink>}
        <div className="auth-note">
          <ShieldCheck size={16} />
          {faContent.phonePrivacy}</div>
      </div>
      </div>
    </main>
  );
}
