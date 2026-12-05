import { createFileRoute, redirect } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { motion } from "framer-motion";
import {
  Loader2,
  Mail,
  Lock,
  User,
  Phone,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
  ArrowLeft,
  CheckCircle2,
} from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { sendPasswordRecovery, verifyPasswordRecoveryOtp } from "@/lib/auth-recovery.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/section";
import { SITE } from "@/lib/site";
import { toast } from "sonner";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [{ title: `Login — ${SITE.name}` }],
  }),
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (data.user) throw redirect({ to: "/dashboard" });
  },
  component: AuthPage,
});

function isValidPhone(p: string) {
  return p.replace(/\D/g, "").length >= 10;
}

type AuthMode = "login" | "signup" | "forgot";
type LoginMethod = "password" | "otp";
type OtpStep = {
  kind: "login" | "signup" | "recovery";
  email: string;
  displayTarget?: string;
} | null;

function AuthPage() {
  const [mode, setMode] = useState<AuthMode>("login");
  const [loginMethod, setLoginMethod] = useState<LoginMethod>("password");
  const [loading, setLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  const sendRecoveryFn = useServerFn(sendPasswordRecovery);
  const verifyRecoveryOtpFn = useServerFn(verifyPasswordRecoveryOtp);

  // OTP & Recovery state
  const [otpStep, setOtpStep] = useState<OtpStep>(null);
  const [otpCode, setOtpCode] = useState("");
  const [recoveryVerified, setRecoveryVerified] = useState(false);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return;
    const t = window.setTimeout(() => setResendCooldown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendCooldown]);

  function switchMode(next: AuthMode) {
    setMode(next);
    setOtpStep(null);
    setOtpCode("");
    setRecoveryVerified(false);
    setNewPassword("");
    setConfirmPassword("");
    setShowPassword(false);
  }

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setLoading(true);
    const fd = new FormData(e.currentTarget);
    const email = String(fd.get("email") ?? "").trim();
    const password = String(fd.get("password") ?? "");

    try {
      if (mode === "login" && loginMethod === "password") {
        const { data, error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) {
          toast.error(error.message);
        } else if (data.session) {
          window.location.assign("/dashboard");
          return;
        } else {
          toast.error("Login session could not be created. Please try again.");
        }
      } else if (mode === "login" && loginMethod === "otp") {
        const { error } = await supabase.auth.signInWithOtp({
          email,
          options: {
            shouldCreateUser: true,
          },
        });
        if (error) {
          const rawMsg = (error?.message ?? "").trim();
          const code = (error as any)?.code || (error as any)?.status || "";
          if (rawMsg.toLowerCase().includes("signups not allowed")) {
            toast.error("No account found with this email. Please Sign Up first.");
          } else if (!rawMsg || rawMsg === "{}") {
            toast.error(`OTP failed${code ? ` (${code})` : ""}. Check Supabase SMTP / Resend domain verification, or use Password / Google Login.`);
          } else {
            toast.error(rawMsg);
          }
        } else {
          setOtpStep({ kind: "login", email });
          setOtpCode("");
          setResendCooldown(30);
          toast.success("OTP sent! Check your email inbox or spam folder.");
        }
      } else if (mode === "signup") {
        const fullName = String(fd.get("full_name") ?? "").trim();
        const phone = String(fd.get("phone") ?? "").trim();
        if (!fullName) {
          toast.error("Please enter your full name.");
          setLoading(false);
          return;
        }
        if (!isValidPhone(phone)) {
          toast.error("Please enter a valid mobile number (at least 10 digits).");
          setLoading(false);
          return;
        }
        if (password.length < 6) {
          toast.error("Password must be at least 6 characters.");
          setLoading(false);
          return;
        }
        const { data, error } = await supabase.auth.signUp({
          email,
          password,
          options: {
            data: { full_name: fullName, phone },
            emailRedirectTo: window.location.origin + "/dashboard",
          },
        });
        if (error) {
          toast.error(error.message);
        } else if (data.session) {
          toast.success("Account created! Welcome.");
          window.location.assign("/dashboard");
          return;
        } else {
          setOtpStep({ kind: "signup", email });
          setOtpCode("");
          setResendCooldown(30);
          toast.success("Verification email & OTP sent! Check your inbox.");
        }
      } else if (mode === "forgot") {
        if (email.includes("@")) {
          const { error } = await supabase.auth.resetPasswordForEmail(email, {
            redirectTo: window.location.origin + "/reset-password",
          });
          if (error) {
            toast.error(error.message);
          } else {
            setOtpStep({ kind: "recovery", email, displayTarget: email });
            setOtpCode("");
            setResendCooldown(30);
            toast.success("Password reset link & code sent! Check your email.");
          }
        } else {
          const res = await sendRecoveryFn({
            data: {
              identifier: email,
              redirectTo: window.location.origin + "/reset-password",
            },
          });
          setOtpStep({ kind: "recovery", email, displayTarget: res.maskedEmail });
          setOtpCode("");
          setResendCooldown(30);
          toast.success(`Reset link & code sent to ${res.maskedEmail}!`);
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "Something went wrong. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (!otpStep) return;
    const token = otpCode.replace(/\s+/g, "").trim();
    if (token.length < 6) {
      toast.error("Please enter the verification code from your email.");
      return;
    }

    setLoading(true);
    try {
      if (otpStep.kind === "recovery") {
        if (!otpStep.email.includes("@")) {
          const session = await verifyRecoveryOtpFn({
            data: { identifier: otpStep.email, token },
          });
          const { error: sessErr } = await supabase.auth.setSession(session);
          if (sessErr) {
            toast.error(sessErr.message);
          } else {
            setRecoveryVerified(true);
            toast.success("Verified! Now set your new password.");
          }
          return;
        }
        // Try recovery OTP first; if user requested fallback email OTP, try email OTP too
        let res = await supabase.auth.verifyOtp({
          email: otpStep.email,
          token,
          type: "recovery",
        });
        if (res.error) {
          res = await supabase.auth.verifyOtp({
            email: otpStep.email,
            token,
            type: "email",
          });
        }
        if (res.error) {
          toast.error(res.error.message || "Invalid or expired code.");
        } else {
          setRecoveryVerified(true);
          toast.success("Verified! Now set your new password.");
        }
      } else {
        const type = otpStep.kind === "signup" ? "signup" : "email";
        let res = await supabase.auth.verifyOtp({
          email: otpStep.email,
          token,
          type,
        });
        if (res.error && type === "signup") {
          res = await supabase.auth.verifyOtp({
            email: otpStep.email,
            token,
            type: "email",
          });
        }
        if (res.error) {
          toast.error(res.error.message || "Invalid or expired OTP.");
        } else if (res.data.session) {
          toast.success("Verified! Signing you in...");
          window.location.assign("/dashboard");
          return;
        } else {
          toast.success("Email verified! You can now sign in.");
          switchMode("login");
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "Invalid or expired OTP.");
    } finally {
      setLoading(false);
    }
  }

  async function handleResendOtp() {
    if (!otpStep || resendCooldown > 0) return;
    setLoading(true);
    try {
      if (otpStep.kind === "recovery") {
        if (!otpStep.email.includes("@")) {
          const res = await sendRecoveryFn({
            data: {
              identifier: otpStep.email,
              redirectTo: window.location.origin + "/reset-password",
            },
          });
          setResendCooldown(30);
          toast.success(`Reset email resent to ${res.maskedEmail}!`);
        } else {
          const { error } = await supabase.auth.resetPasswordForEmail(otpStep.email, {
            redirectTo: window.location.origin + "/reset-password",
          });
          if (error) toast.error(error.message);
          else {
            setResendCooldown(30);
            toast.success("Reset email resent!");
          }
        }
      } else if (otpStep.kind === "signup") {
        const { error } = await supabase.auth.resend({
          type: "signup",
          email: otpStep.email,
          options: { emailRedirectTo: window.location.origin + "/dashboard" },
        });
        if (error) toast.error(error.message);
        else {
          setResendCooldown(30);
          toast.success("Verification email resent!");
        }
      } else {
        const { error } = await supabase.auth.signInWithOtp({
          email: otpStep.email,
          options: {
            shouldCreateUser: false,
            emailRedirectTo: window.location.origin + "/dashboard",
          },
        });
        if (error) toast.error(error.message);
        else {
          setResendCooldown(30);
          toast.success("Login OTP resent!");
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not resend email.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSendOtpForReset() {
    if (!otpStep || resendCooldown > 0) return;
    setLoading(true);
    try {
      if (!otpStep.email.includes("@")) {
        const res = await sendRecoveryFn({
          data: { identifier: otpStep.email, sendOtpOnly: true },
        });
        setResendCooldown(30);
        toast.success(`OTP code sent to ${res.maskedEmail}! Enter it below.`);
      } else {
        const { error } = await supabase.auth.signInWithOtp({
          email: otpStep.email,
          options: { shouldCreateUser: false },
        });
        if (error) toast.error(error.message);
        else {
          setResendCooldown(30);
          toast.success("OTP code sent to your email! Enter it below.");
        }
      }
    } catch (err: any) {
      toast.error(err?.message || "Could not send OTP code.");
    } finally {
      setLoading(false);
    }
  }

  async function handleUpdatePasswordAfterOtp(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.updateUser({ password: newPassword });
    setLoading(false);
    if (error) {
      toast.error(error.message);
    } else {
      toast.success("Password updated successfully!");
      window.location.assign("/dashboard");
    }
  }

  async function handleGoogle() {
    setLoading(true);
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin + "/dashboard" },
    });
    if (error) {
      toast.error(error.message);
      setLoading(false);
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
          <h1 className="text-3xl font-bold tracking-tight">
            {recoveryVerified
              ? "Set New Password"
              : otpStep
                ? otpStep.kind === "recovery"
                  ? "Check Your Email"
                  : "Verify OTP"
                : mode === "login"
                  ? "Student Login"
                  : mode === "signup"
                    ? "Create Account"
                    : "Reset Password"}
          </h1>
          <p className="text-muted-foreground text-sm">
            {recoveryVerified
              ? "Enter your new password below."
              : otpStep
                ? `We sent an email to ${otpStep.displayTarget || otpStep.email}`
                : mode === "login"
                  ? "Access your dashboard, classes and notes."
                  : mode === "signup"
                    ? "Join our community and start preparing."
                    : "Enter your registered email or 10-digit mobile number to reset your password."}
          </p>
        </div>

        {/* Google Login Button */}
        {mode !== "forgot" && !otpStep && (
          <>
            <Button
              type="button"
              variant="outline"
              onClick={handleGoogle}
              disabled={loading}
              className="w-full mb-4 glass hover:bg-background/80"
            >
              <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
                <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
                <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.99.66-2.25 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
                <path fill="#FBBC05" d="M5.84 14.09a6.97 6.97 0 0 1 0-4.18V7.07H2.18a11 11 0 0 0 0 9.86l3.66-2.84z" />
                <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
              </svg>
              Continue with Google
            </Button>

            <div className="relative my-4">
              <div className="absolute inset-0 flex items-center"><div className="w-full border-t border-border"></div></div>
              <div className="relative flex justify-center text-xs uppercase"><span className="bg-background px-2 text-muted-foreground">Or</span></div>
            </div>
          </>
        )}

        {/* Password / OTP Login Switcher */}
        {mode === "login" && !otpStep && (
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-muted/60 p-1 mb-4">
            <button
              type="button"
              onClick={() => setLoginMethod("password")}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                loginMethod === "password"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Password Login
            </button>
            <button
              type="button"
              onClick={() => setLoginMethod("otp")}
              className={`rounded-lg py-1.5 text-xs font-semibold transition ${
                loginMethod === "otp"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Email OTP Login
            </button>
          </div>
        )}

        {/* Step 3 (Recovery): Set New Password after OTP */}
        {recoveryVerified ? (
          <form onSubmit={handleUpdatePasswordAfterOtp} className="space-y-4">
            <div className="flex items-center gap-2 rounded-xl bg-emerald-500/10 border border-emerald-500/30 px-3 py-2 text-xs text-emerald-700 dark:text-emerald-300">
              <CheckCircle2 className="h-4 w-4 shrink-0" />
              <span>Email verified! Create your new password.</span>
            </div>
            <div className="relative">
              <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                type={showPassword ? "text" : "password"}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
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
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Confirm new password"
                className="pl-9 glass"
                required
                minLength={6}
              />
            </div>
            <Button type="submit" disabled={loading} className="w-full rounded-xl">
              {loading ? <Loader2 className="animate-spin h-4 w-4" /> : "Save New Password"}
            </Button>
          </form>
        ) : otpStep ? (
          /* Step 2: OTP / Email Verification Form */
          <form onSubmit={handleVerifyOtp} className="space-y-4">
            <div className="rounded-xl bg-muted/50 border border-border/60 p-3 text-xs text-muted-foreground space-y-1">
              {otpStep.kind === "recovery" ? (
                <>
                  <p>Click the reset link sent to your email, <strong>OR</strong> enter the 6-digit code below.</p>
                </>
              ) : (
                <p>Enter the 6-digit OTP code from your email (or click the verification link in your inbox).</p>
              )}
            </div>

            <div className="relative">
              <KeyRound className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/[^\d]/g, "").slice(0, 8))}
                placeholder="Enter 6-digit OTP code"
                className="pl-9 glass text-center font-mono tracking-[0.25em] text-base"
              />
            </div>

            <Button type="submit" disabled={loading || otpCode.length < 6} className="w-full rounded-xl">
              {loading ? <Loader2 className="animate-spin h-4 w-4" /> : "Verify OTP & Continue"}
            </Button>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
              <button
                type="button"
                disabled={loading || resendCooldown > 0}
                onClick={handleResendOtp}
                className="inline-flex items-center gap-1 text-primary font-medium hover:underline disabled:opacity-50"
              >
                <RefreshCw className="h-3 w-3" />
                {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : "Resend Email"}
              </button>

              {otpStep.kind === "recovery" && (
                <button
                  type="button"
                  disabled={loading || resendCooldown > 0}
                  onClick={handleSendOtpForReset}
                  className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline disabled:opacity-50"
                >
                  Send OTP Code instead
                </button>
              )}
            </div>

            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="w-full gap-1.5 text-muted-foreground"
              onClick={() => {
                setOtpStep(null);
                setOtpCode("");
              }}
            >
              <ArrowLeft className="h-3.5 w-3.5" /> Change Email / Back
            </Button>
          </form>
        ) : (
          /* Step 1: Login / Signup / Forgot Form */
          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === "signup" && (
              <div className="relative">
                <User className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input name="full_name" placeholder="Full Name" className="pl-9 glass" required />
              </div>
            )}
            {mode === "signup" && (
              <div className="relative">
                <Phone className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  type="tel"
                  name="phone"
                  placeholder="Mobile number (10 digits)"
                  className="pl-9 glass"
                  maxLength={15}
                  required
                  onChange={(e) => {
                    e.currentTarget.value = e.currentTarget.value.replace(/[^\d+ ]/g, "");
                  }}
                />
              </div>
            )}
            <div className="relative">
              <Mail className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
              <Input
                type={mode === "forgot" ? "text" : "email"}
                name="email"
                placeholder={mode === "forgot" ? "Registered Email or 10-digit Mobile" : "Email address"}
                className="pl-9 glass"
                required
              />
            </div>

            {(mode === "signup" || (mode === "login" && loginMethod === "password")) && (
              <div className="relative">
                <Lock className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                <Input
                  type={showPassword ? "text" : "password"}
                  name="password"
                  placeholder="Password"
                  className="pl-9 pr-10 glass"
                  required
                  minLength={mode === "signup" ? 6 : undefined}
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
            )}

            {mode === "login" && loginMethod === "password" && (
              <div className="text-right -mt-2">
                <button
                  type="button"
                  onClick={() => switchMode("forgot")}
                  className="text-xs text-muted-foreground hover:text-primary hover:underline"
                >
                  Forgot password?
                </button>
              </div>
            )}

            <Button type="submit" disabled={loading} className="w-full rounded-xl bg-primary text-primary-foreground hover:opacity-90 transition-all">
              {loading ? (
                <Loader2 className="animate-spin h-4 w-4" />
              ) : mode === "login" ? (
                loginMethod === "otp" ? "Send Login OTP" : "Sign In"
              ) : mode === "signup" ? (
                "Sign Up"
              ) : (
                "Send Reset Link & OTP"
              )}
            </Button>
          </form>
        )}

        <div className="mt-6 text-center text-sm">
          {mode === "forgot" ? (
            <button
              type="button"
              onClick={() => switchMode("login")}
              className="text-primary font-medium hover:underline"
            >
              Back to Sign In
            </button>
          ) : !otpStep ? (
            <button
              type="button"
              onClick={() => switchMode(mode === "login" ? "signup" : "login")}
              className="text-primary font-medium hover:underline"
            >
              {mode === "login" ? "Don't have an account? Sign up" : "Already have an account? Sign in"}
            </button>
          ) : null}
        </div>
      </motion.div>
    </Section>
  );
}
