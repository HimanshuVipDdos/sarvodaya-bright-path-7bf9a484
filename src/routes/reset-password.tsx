import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { motion } from "framer-motion";
import { Loader2, Lock, CheckCircle2, AlertTriangle, Mail, KeyRound, Eye, EyeOff } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { sendPasswordRecovery, verifyPasswordRecoveryOtp } from "@/lib/auth-recovery.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/section";
import { SITE } from "@/lib/site";
import { toast } from "sonner";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [{ title: `Reset Password — ${SITE.name}` }],
  }),
  component: ResetPasswordPage,
});

function ResetPasswordPage() {
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const [done, setDone] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const sendRecoveryFn = useServerFn(sendPasswordRecovery);
  const verifyRecoveryOtpFn = useServerFn(verifyPasswordRecoveryOtp);

  // Fallback Email/Phone + OTP reset when link was opened on another browser/device (PKCE mismatch) or expired
  const [otpEmail, setOtpEmail] = useState("");
  const [otpDisplayTarget, setOtpDisplayTarget] = useState("");
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");

  useEffect(() => {
    let active = true;
    let settled = false;
    const markSettled = () => {
      settled = true;
    };

    // Safety failsafe: never keep mobile users stuck on an infinite spinner
    const safetyTimer = window.setTimeout(() => {
      if (active && !settled) {
        setErrorMsg(
          "Reset link verification took too long or opened in another app browser. Reset instantly below using your Email OTP.",
        );
      }
    }, 3500);

    const { data: listener } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (event === "PASSWORD_RECOVERY" || (event === "SIGNED_IN" && session)) {
        markSettled();
        window.clearTimeout(safetyTimer);
        setReady(true);
        setErrorMsg(null);
      }
    });

    async function resolveRecoverySession() {
      try {
        const searchParams = new URLSearchParams(window.location.search);
        const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));

        const urlError =
          searchParams.get("error_description") ||
          hashParams.get("error_description") ||
          searchParams.get("error") ||
          hashParams.get("error");

        if (urlError) {
          markSettled();
          if (active) setErrorMsg(decodeURIComponent(urlError.replace(/\+/g, " ")));
          return;
        }

        // 1. Existing session (auto-processed by detectSessionInUrl)
        const existing = await supabase.auth.getSession();
        if (existing.data.session) {
          markSettled();
          if (active) setReady(true);
          return;
        }

        // 2. token_hash recovery links (?token_hash=...&type=recovery)
        const tokenHash = searchParams.get("token_hash") || hashParams.get("token_hash");
        const type = searchParams.get("type") || hashParams.get("type");
        if (tokenHash && (type === "recovery" || type === "email" || type === "magiclink")) {
          const { data, error } = await supabase.auth.verifyOtp({
            token_hash: tokenHash,
            type: type === "recovery" ? "recovery" : "email",
          });
          if (!active) return;
          markSettled();
          if (error) {
            setErrorMsg(error.message);
          } else if (data.session) {
            setReady(true);
          } else {
            setErrorMsg("Reset link expired. Use Email OTP below to reset your password.");
          }
          return;
        }

        // 3. PKCE ?code=... links (fails across mobile Gmail/in-app browsers because code_verifier is missing)
        const code = searchParams.get("code");
        if (code) {
          await new Promise((r) => setTimeout(r, 800));
          if (!active) return;
          const afterWait = await supabase.auth.getSession();
          if (afterWait.data.session) {
            markSettled();
            setReady(true);
            return;
          }
          const { data, error } = await supabase.auth.exchangeCodeForSession(code);
          if (!active) return;
          markSettled();
          if (error) {
            setErrorMsg(
              "Mobile app browsers block reset links opened from another app. Enter your email below to verify via 6-digit OTP instead!",
            );
          } else if (data.session) {
            setReady(true);
          } else {
            setErrorMsg("Could not verify reset link. Use Email OTP below to reset immediately.");
          }
          return;
        }

        // 4. Implicit hash tokens (#access_token=...&refresh_token=...)
        const accessToken = hashParams.get("access_token");
        const refreshToken = hashParams.get("refresh_token");
        if (accessToken && refreshToken) {
          const { data, error } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (!active) return;
          markSettled();
          if (error) setErrorMsg(error.message);
          else if (data.session) setReady(true);
          else setErrorMsg("Reset link expired. Use Email OTP below.");
          return;
        }

        markSettled();
        if (active) {
          setErrorMsg("No active reset link found. Enter your email below to reset via 6-digit OTP.");
        }
      } catch (err: any) {
        markSettled();
        if (active) {
          setErrorMsg(err?.message || "Could not verify reset link. Use Email OTP below.");
        }
      }
    }

    resolveRecoverySession();

    return () => {
      active = false;
      window.clearTimeout(safetyTimer);
      listener.subscription.unsubscribe();
    };
  }, []);

  async function handleSendOtp(e: React.FormEvent) {
    e.preventDefault();
    const raw = otpEmail.trim();
    if (!raw) return;
    setLoading(true);
    try {
      if (raw.includes("@")) {
        const { error } = await supabase.auth.signInWithOtp({
          email: raw,
          options: { shouldCreateUser: false },
        });
        if (error) {
          toast.error(error.message);
        } else {
          setOtpDisplayTarget(raw);
          setOtpSent(true);
          toast.success("OTP sent! Enter the code from your email.");
        }
      } else {
        const res = await sendRecoveryFn({
          data: { identifier: raw, sendOtpOnly: true },
        });
        setOtpDisplayTarget(res.maskedEmail);
        setOtpSent(true);
        toast.success(`OTP sent to your registered email (${res.maskedEmail})!`);
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not send OTP. Check your email or mobile number.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    const token = otpCode.replace(/\s+/g, "").trim();
    if (token.length < 6) {
      toast.error("Enter the 6-digit OTP code from your email.");
      return;
    }
    const raw = otpEmail.trim();
    setLoading(true);
    try {
      if (!raw.includes("@")) {
        const session = await verifyRecoveryOtpFn({
          data: { identifier: raw, token },
        });
        const { error: sessErr } = await supabase.auth.setSession(session);
        if (sessErr) {
          toast.error(sessErr.message);
        } else {
          setErrorMsg(null);
          setReady(true);
          toast.success("Verified! Choose your new password.");
        }
        return;
      }

      let res = await supabase.auth.verifyOtp({
        email: raw,
        token,
        type: "email",
      });
      if (res.error) {
        res = await supabase.auth.verifyOtp({
          email: raw,
          token,
          type: "recovery",
        });
      }
      if (res.error) {
        toast.error(res.error.message || "Invalid or expired OTP.");
      } else {
        setErrorMsg(null);
        setReady(true);
        toast.success("Verified! Choose your new password.");
      }
    } catch (err: any) {
      toast.error(err?.message || "Invalid or expired OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const password = String(fd.get("password"));
    const confirm = String(fd.get("confirm"));

    if (password.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    if (password !== confirm) {
      toast.error("Passwords do not match.");
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password });
    setLoading(false);

    if (error) {
      toast.error(error.message);
    } else {
      setDone(true);
      toast.success("Password updated successfully!");
      setTimeout(() => {
        window.location.assign("/dashboard");
      }, 1200);
    }
  }

  return (
    <Section className="flex min-h-[80vh] items-center justify-center">
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        className="w-full max-w-md glass-strong rounded-3xl p-8 shadow-2xl"
      >
        <div className="text-center space-y-2 mb-6">
          <h1 className="text-3xl font-bold tracking-tight">Set New Password</h1>
          <p className="text-muted-foreground text-sm">
            Choose a new password for your account.
          </p>
        </div>

        {!ready && !done && !errorMsg && (
          <div className="text-center py-6 space-y-4">
            <Loader2 className="mx-auto h-7 w-7 animate-spin text-primary" />
            <p className="text-sm text-muted-foreground">
              Verifying your reset link...
            </p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setErrorMsg("Enter your email below to verify with a 6-digit OTP and set a new password.")
              }
              className="rounded-xl text-xs"
            >
              Reset with Email OTP Instead →
            </Button>
          </div>
        )}

        {!ready && !done && errorMsg && (
          <div className="space-y-4">
            <div className="flex items-start gap-2 rounded-2xl bg-amber-500/10 border border-amber-500/30 p-3.5 text-xs text-amber-700 dark:text-amber-300">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>

            {!otpSent ? (
              <form onSubmit={handleSendOtp} className="space-y-3">
                <div className="relative">
                  <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="text"
                    value={otpEmail}
                    onChange={(e) => setOtpEmail(e.target.value)}
                    placeholder="Registered Email or 10-digit Mobile"
                    className="pl-9 glass"
                    required
                  />
                </div>
                <Button type="submit" disabled={loading} className="w-full rounded-xl">
                  {loading ? <Loader2 className="animate-spin h-4 w-4" /> : "Send Reset OTP"}
                </Button>
              </form>
            ) : (
              <form onSubmit={handleVerifyOtp} className="space-y-3">
                <p className="text-xs text-muted-foreground text-center">
                  Enter the OTP code sent to <strong className="text-foreground">{otpDisplayTarget || otpEmail}</strong>
                </p>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                  <Input
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, "").slice(0, 8))}
                    placeholder="Enter 6-digit OTP"
                    className="pl-9 glass text-center font-mono tracking-[0.25em] text-base"
                    required
                  />
                </div>
                <Button type="submit" disabled={loading || otpCode.length < 6} className="w-full rounded-xl">
                  {loading ? <Loader2 className="animate-spin h-4 w-4" /> : "Verify OTP"}
                </Button>
              </form>
            )}

            <div className="text-center pt-1">
              <Link to="/auth" className="text-xs font-medium text-primary hover:underline">
                ← Back to Sign In
              </Link>
            </div>
          </div>
        )}

        {ready && !done && (
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="relative">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                type={showPassword ? "text" : "password"}
                name="password"
                placeholder="New password (min 6 chars)"
                className="pl-9 pr-10 glass"
                required
                minLength={6}
              />
              <button
                type="button"
                onClick={() => setShowPassword((s) => !s)}
                className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
                aria-label="Toggle password visibility"
              >
                {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                type={showPassword ? "text" : "password"}
                name="confirm"
                placeholder="Confirm new password"
                className="pl-9 glass"
                required
                minLength={6}
              />
            </div>
            <Button type="submit" disabled={loading} className="w-full rounded-xl bg-primary text-primary-foreground hover:opacity-90 transition-all">
              {loading ? <Loader2 className="animate-spin h-4 w-4" /> : "Update Password"}
            </Button>
          </form>
        )}

        {done && (
          <div className="text-center space-y-3 py-4">
            <CheckCircle2 className="mx-auto h-10 w-10 text-green-500" />
            <p className="text-sm text-muted-foreground">Redirecting you to your dashboard...</p>
          </div>
        )}
      </motion.div>
    </Section>
  );
}
