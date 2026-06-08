import { Logo, Wordmark } from "@/components/rafiki/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  InputOTP,
  InputOTPGroup,
  InputOTPSlot,
} from "@/components/ui/input-otp";
import { supabase } from "@/integrations/supabase/client";
import { lovable } from "@/integrations/lovable";
import { createFileRoute, useNavigate, Link } from "@tanstack/react-router";
import { ArrowLeft, Eye, EyeOff, Loader2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { z } from "zod";

export const Route = createFileRoute("/auth")({
  component: AuthPage,
  head: () => {
    const url = "https://rafikii-ai.lovable.app/auth";
    const title = "Sign in or create your Rafiki AI account";
    const description =
      "Sign in or create a free account to chat with Rafiki, your warm multilingual AI friend.";
    return {
      meta: [
        { title },
        { name: "description", content: description },
        { property: "og:title", content: title },
        { property: "og:description", content: description },
        { property: "og:url", content: url },
      ],
      links: [{ rel: "canonical", href: url }],
    };
  },
});

function passwordStrength(pw: string): { score: number; label: string; color: string } {
  let score = 0;
  if (pw.length >= 8) score++;
  if (/[A-Z]/.test(pw)) score++;
  if (/[0-9]/.test(pw)) score++;
  if (/[^A-Za-z0-9]/.test(pw)) score++;
  if (pw.length >= 12) score++;
  const labels = ["Too short", "Weak", "Fair", "Good", "Strong", "Very strong"];
  const colors = [
    "bg-destructive",
    "bg-destructive",
    "bg-amber-500",
    "bg-yellow-500",
    "bg-emerald-500",
    "bg-emerald-600",
  ];
  return { score, label: labels[score], color: colors[score] };
}

type Tab = "signin" | "code" | "signup" | "forgot";

function AuthPage() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("signin");

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) navigate({ to: "/", replace: true });
    });
  }, [navigate]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-6 flex flex-col items-center text-center">
          <Logo size={56} className="shadow-glow" />
          <Wordmark className="mt-3" />
          <p className="mt-2 text-sm text-muted-foreground">
            Your warm AI friend — sign in to continue.
          </p>
        </div>

        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm">
          {tab === "forgot" ? (
            <ForgotPasswordForm onBack={() => setTab("signin")} />
          ) : (
            <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)}>
              <TabsList className="grid w-full grid-cols-3">
                <TabsTrigger value="signin">Password</TabsTrigger>
                <TabsTrigger value="code">Email code</TabsTrigger>
                <TabsTrigger value="signup">Sign up</TabsTrigger>
              </TabsList>
              <TabsContent value="signin" className="mt-5">
                <SignInForm onForgot={() => setTab("forgot")} />
              </TabsContent>
              <TabsContent value="code" className="mt-5">
                <OtpSignInForm />
              </TabsContent>
              <TabsContent value="signup" className="mt-5">
                <SignUpForm onDone={() => setTab("signin")} />
              </TabsContent>
            </Tabs>
          )}
        </div>

        <p className="mt-6 text-center text-[11px] text-muted-foreground">
          By continuing you agree to be a friendly human. Crafted by Mr Daudi Kalunde · Tanzania.
        </p>
      </div>
    </div>
  );
}

function GoogleButton() {
  const [loading, setLoading] = useState(false);
  const handle = async () => {
    setLoading(true);
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
    });
    if (result.error) {
      toast.error(result.error.message || "Google sign-in failed.");
      setLoading(false);
      return;
    }
    if (result.redirected) return;
    window.location.replace("/");
  };
  return (
    <Button
      type="button"
      variant="outline"
      className="w-full"
      onClick={handle}
      disabled={loading}
    >
      {loading ? <Loader2 className="size-4 animate-spin" /> : <GoogleIcon />}
      Continue with Google
    </Button>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#EA4335" d="M12 11v3.2h5.4c-.2 1.4-1.6 4-5.4 4-3.3 0-5.9-2.7-5.9-6s2.6-6 5.9-6c1.9 0 3.1.8 3.8 1.4l2.6-2.5C16.7 3.5 14.6 2.5 12 2.5 6.8 2.5 2.6 6.7 2.6 12s4.2 9.5 9.4 9.5c5.4 0 9-3.8 9-9.2 0-.6-.1-1.1-.2-1.6H12z"/>
    </svg>
  );
}

const signInSchema = z.object({
  identifier: z.string().min(1, "Email is required").max(255),
  password: z.string().min(1, "Password is required").max(128),
});

function SignInForm({ onForgot }: { onForgot: () => void }) {
  const navigate = useNavigate();
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [remember, setRemember] = useState(true);
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = signInSchema.safeParse({ identifier, password });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      const email = identifier.trim();
      if (!email.includes("@")) {
        toast.error("Please sign in with your email address.");
        return;
      }
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        if (/email.*not.*confirmed/i.test(error.message)) {
          toast.error("Please verify your email first. Use the 'Email code' tab.");
        } else if (/invalid/i.test(error.message)) {
          toast.error("Incorrect email or password. Please try again.");
        } else {
          toast.error(error.message);
        }
        return;
      }
      const name =
        (data.user?.user_metadata?.full_name as string | undefined) ||
        data.user?.email ||
        "friend";
      toast.success(`Welcome back, ${name}.`);
      navigate({ to: "/", replace: true });
      void remember;
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <GoogleButton />
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" />
        or
        <div className="h-px flex-1 bg-border" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="identifier">Email</Label>
        <Input
          id="identifier"
          autoComplete="email"
          placeholder="you@example.com"
          value={identifier}
          onChange={(e) => setIdentifier(e.target.value)}
        />
      </div>

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <Label htmlFor="password">Password</Label>
          <button
            type="button"
            onClick={onForgot}
            className="text-xs text-primary hover:underline"
          >
            Forgot password?
          </button>
        </div>
        <div className="relative">
          <Input
            id="password"
            type={show ? "text" : "password"}
            autoComplete="current-password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Checkbox
          id="remember"
          checked={remember}
          onCheckedChange={(v) => setRemember(v === true)}
        />
        <Label htmlFor="remember" className="text-sm font-normal">
          Remember me
        </Label>
      </div>

      <Button type="submit" disabled={loading} className="w-full bg-gradient-brand">
        {loading && <Loader2 className="size-4 animate-spin" />}
        Sign in
      </Button>
    </form>
  );
}

/** Passwordless: send 6-digit code to email, then verify. */
function OtpSignInForm() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [token, setToken] = useState("");
  const [stage, setStage] = useState<"email" | "code">("email");
  const [loading, setLoading] = useState(false);

  const sendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!z.string().email().safeParse(email).success) {
      toast.error("Please enter a valid email.");
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim(),
        options: { shouldCreateUser: false },
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("We sent a 6-digit code to your email.");
      setStage("code");
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (e: React.FormEvent) => {
    e.preventDefault();
    if (token.length !== 6) {
      toast.error("Enter the 6-digit code.");
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token,
        type: "email",
      });
      if (error) {
        toast.error(error.message || "Invalid or expired code.");
        return;
      }
      const name =
        (data.user?.user_metadata?.full_name as string | undefined) ||
        data.user?.email ||
        "friend";
      toast.success(`Welcome back, ${name}.`);
      navigate({ to: "/", replace: true });
    } finally {
      setLoading(false);
    }
  };

  if (stage === "code") {
    return (
      <form onSubmit={verifyCode} className="space-y-4">
        <button
          type="button"
          onClick={() => {
            setStage("email");
            setToken("");
          }}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3" /> Use a different email
        </button>
        <div>
          <h2 className="text-lg font-semibold">Enter your code</h2>
          <p className="text-sm text-muted-foreground">
            We sent a 6-digit code to <span className="font-medium">{email}</span>.
          </p>
        </div>
        <div className="flex justify-center">
          <InputOTP maxLength={6} value={token} onChange={setToken}>
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <InputOTPSlot key={i} index={i} className="h-11 w-11 text-base" />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>
        <Button type="submit" disabled={loading} className="w-full bg-gradient-brand">
          {loading && <Loader2 className="size-4 animate-spin" />}
          Verify & sign in
        </Button>
        <button
          type="button"
          onClick={sendCode}
          className="block w-full text-center text-xs text-primary hover:underline"
        >
          Resend code
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={sendCode} className="space-y-4">
      <GoogleButton />
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" />
        or
        <div className="h-px flex-1 bg-border" />
      </div>
      <div className="space-y-2">
        <Label htmlFor="otp-email">Email</Label>
        <Input
          id="otp-email"
          type="email"
          autoComplete="email"
          placeholder="you@example.com"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <p className="text-[11px] text-muted-foreground">
          We'll email you a 6-digit code — no password required.
        </p>
      </div>
      <Button type="submit" disabled={loading} className="w-full bg-gradient-brand">
        {loading && <Loader2 className="size-4 animate-spin" />}
        Send code
      </Button>
    </form>
  );
}

const signUpSchema = z
  .object({
    fullName: z.string().trim().min(2, "Full name is required").max(100),
    username: z
      .string()
      .trim()
      .min(3, "Username must be at least 3 characters")
      .max(30)
      .regex(/^[a-zA-Z0-9_]+$/, "Letters, numbers and underscore only"),
    email: z.string().trim().email("Invalid email").max(255),
    password: z.string().min(8, "Password must be at least 8 characters").max(128),
    confirm: z.string(),
  })
  .refine((d) => d.password === d.confirm, {
    message: "Passwords do not match",
    path: ["confirm"],
  });

function SignUpForm({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  const [fullName, setFullName] = useState("");
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [show, setShow] = useState(false);
  const [loading, setLoading] = useState(false);
  const [stage, setStage] = useState<"form" | "verify">("form");
  const [token, setToken] = useState("");

  const strength = useMemo(() => passwordStrength(password), [password]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = signUpSchema.safeParse({ fullName, username, email, password, confirm });
    if (!parsed.success) {
      toast.error(parsed.error.issues[0].message);
      return;
    }
    setLoading(true);
    try {
      const { data: existing } = await supabase
        .from("profiles")
        .select("id")
        .eq("username", username.toLowerCase())
        .maybeSingle();
      if (existing) {
        toast.error("That username is already taken.");
        return;
      }

      const { error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          // No redirect → forces email OTP code flow rather than magic link.
          data: { full_name: fullName, username: username.toLowerCase() },
        },
      });
      if (error) {
        if (/registered|exists/i.test(error.message)) {
          toast.error("An account with this email already exists.");
        } else {
          toast.error(error.message);
        }
        return;
      }
      toast.success("We sent a 6-digit verification code to your email.");
      setStage("verify");
    } finally {
      setLoading(false);
    }
  };

  const verify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (token.length !== 6) {
      toast.error("Enter the 6-digit code.");
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        email: email.trim(),
        token,
        type: "signup",
      });
      if (error) {
        toast.error(error.message || "Invalid or expired code.");
        return;
      }
      if (data.user) {
        await supabase
          .from("profiles")
          .update({ full_name: fullName, username: username.toLowerCase() })
          .eq("id", data.user.id);
      }
      toast.success("Account created successfully.");
      if (data.session) {
        navigate({ to: "/", replace: true });
      } else {
        onDone();
      }
    } finally {
      setLoading(false);
    }
  };

  const resend = async () => {
    const { error } = await supabase.auth.resend({
      type: "signup",
      email: email.trim(),
    });
    if (error) toast.error(error.message);
    else toast.success("Code resent.");
  };

  if (stage === "verify") {
    return (
      <form onSubmit={verify} className="space-y-4">
        <button
          type="button"
          onClick={() => setStage("form")}
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-3" /> Edit details
        </button>
        <div>
          <h2 className="text-lg font-semibold">Verify your email</h2>
          <p className="text-sm text-muted-foreground">
            Enter the 6-digit code we sent to{" "}
            <span className="font-medium">{email}</span>.
          </p>
        </div>
        <div className="flex justify-center">
          <InputOTP maxLength={6} value={token} onChange={setToken}>
            <InputOTPGroup>
              {[0, 1, 2, 3, 4, 5].map((i) => (
                <InputOTPSlot key={i} index={i} className="h-11 w-11 text-base" />
              ))}
            </InputOTPGroup>
          </InputOTP>
        </div>
        <Button type="submit" disabled={loading} className="w-full bg-gradient-brand">
          {loading && <Loader2 className="size-4 animate-spin" />}
          Verify & continue
        </Button>
        <button
          type="button"
          onClick={resend}
          className="block w-full text-center text-xs text-primary hover:underline"
        >
          Resend code
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <GoogleButton />
      <div className="flex items-center gap-3 text-xs text-muted-foreground">
        <div className="h-px flex-1 bg-border" />
        or
        <div className="h-px flex-1 bg-border" />
      </div>

      <div className="space-y-2">
        <Label htmlFor="full-name">Full name</Label>
        <Input
          id="full-name"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          placeholder="Daudi Kalunde"
          autoComplete="name"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="username">Username</Label>
        <Input
          id="username"
          value={username}
          onChange={(e) => setUsername(e.target.value.toLowerCase())}
          placeholder="quantummind"
          autoComplete="username"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
          autoComplete="email"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="signup-password">Password</Label>
        <div className="relative">
          <Input
            id="signup-password"
            type={show ? "text" : "password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete="new-password"
            className="pr-10"
          />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
          </button>
        </div>
        {password && (
          <div className="space-y-1">
            <div className="flex h-1.5 gap-1 overflow-hidden rounded-full bg-muted">
              {[0, 1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className={`h-full flex-1 transition-colors ${
                    i < strength.score ? strength.color : "bg-transparent"
                  }`}
                />
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground">{strength.label}</p>
          </div>
        )}
      </div>

      <div className="space-y-2">
        <Label htmlFor="confirm">Confirm password</Label>
        <Input
          id="confirm"
          type={show ? "text" : "password"}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          autoComplete="new-password"
        />
      </div>

      <Button type="submit" disabled={loading} className="w-full bg-gradient-brand">
        {loading && <Loader2 className="size-4 animate-spin" />}
        Continue
      </Button>

      <p className="text-center text-xs text-muted-foreground">
        Already have an account?{" "}
        <Link to="/auth" className="text-primary hover:underline">
          Sign in instead
        </Link>
      </p>
    </form>
  );
}

function ForgotPasswordForm({ onBack }: { onBack: () => void }) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!z.string().email().safeParse(email).success) {
      toast.error("Please enter a valid email.");
      return;
    }
    setLoading(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) {
        toast.error(error.message);
        return;
      }
      toast.success("Check your email for a password reset link.");
      onBack();
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <h2 className="text-lg font-semibold">Forgot password</h2>
        <p className="text-sm text-muted-foreground">
          Enter your email and we'll send a reset link.
        </p>
      </div>
      <div className="space-y-2">
        <Label htmlFor="forgot-email">Email</Label>
        <Input
          id="forgot-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@example.com"
        />
      </div>
      <Button type="submit" disabled={loading} className="w-full bg-gradient-brand">
        {loading && <Loader2 className="size-4 animate-spin" />}
        Send reset link
      </Button>
      <button
        type="button"
        onClick={onBack}
        className="block w-full text-center text-xs text-muted-foreground hover:text-foreground"
      >
        Back to sign in
      </button>
    </form>
  );
}
