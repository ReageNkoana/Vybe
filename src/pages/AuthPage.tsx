import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import {
  ArrowLeft,
  Eye,
  EyeOff,
  Mic2,
  LockKeyhole,
  Mail,
  UserRound,
} from "lucide-react";

type Mode = "login" | "signup" | "forgot";

export default function AuthPage({ mode }: { mode: Mode }) {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const [showPassword, setShowPassword] = useState(false);
  const [notice, setNotice] = useState("");
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    confirm: "",
    terms: false,
  });

  const update = (key: keyof typeof form, value: string | boolean) =>
    setForm((old) => ({ ...old, [key]: value }));

  const title =
    mode === "signup"
      ? "Create your account"
      : mode === "forgot"
        ? "Reset your password"
        : "Welcome back";

  const subtitle =
    mode === "signup"
      ? "Your music. Your voice. Your VYBE."
      : mode === "forgot"
        ? "We'll help you get back to the music."
        : "Sign in and pick up where the music left off.";

  function continueAsGuest() {
    const guestId = `guest-${Date.now().toString(36)}`;
    localStorage.setItem(
      "vybe-guest-session-v1",
      JSON.stringify({
        id: guestId,
        name: "Guest",
        createdAt: new Date().toISOString(),
      })
    );
    const next = params.get("next");
    navigate(next || "/", { replace: true });
  }

  function submit(event: React.FormEvent) {
    event.preventDefault();
    if (mode === "signup" && form.password !== form.confirm) {
      setNotice("Your passwords don't match.");
      return;
    }
    if (mode === "signup" && !form.terms) {
      setNotice("Please accept the terms to continue.");
      return;
    }
    if (mode === "forgot") {
      setNotice(
        "Password reset will be available once VYBE accounts are connected."
      );
      return;
    }
    setNotice(
      mode === "signup"
        ? "Account creation UI is ready. Backend registration is the next step."
        : "Login UI is ready. Backend authentication is the next step."
    );
  }

  return (
    <main className="auth-page">
      <div className="auth-art">
        <div className="auth-brand">
          <span className="brand-mark">
            <Mic2 size={20} />
          </span>
          vybe<span className="brand-period">.</span>
        </div>
        <div className="auth-art-copy">
          <span className="eyebrow">YOUR MUSIC, YOUR MOMENT</span>
          <h1>
            Find your
            <br />
            <span>sound.</span>
          </h1>
          <p>Every track has a feeling. Every voice has a place.</p>
        </div>
        <div className="auth-art-glow" />
        <div className="auth-art-foot">YOUR STAGE AWAITS.</div>
      </div>

      <section className="auth-panel">
        <div className="auth-panel-inner">
          <Link className="auth-back" to="/">
            <ArrowLeft size={16} /> Back to VYBE
          </Link>

          <span className="eyebrow">
            {mode === "signup"
              ? ""
              : mode === "forgot"
                ? ""
                : ""}
          </span>
          <h2>{title}</h2>
          <p className="auth-subtitle">{subtitle}</p>

          <form onSubmit={submit} className="auth-form">
            {mode === "signup" && (
              <label>
                Display name
                <div className="auth-input">
                  <UserRound size={17} />
                  <input
                    required
                    value={form.name}
                    onChange={(e) => update("name", e.target.value)}
                    placeholder="What should we call you?"
                  />
                </div>
              </label>
            )}

            <label>
              Email address
              <div className="auth-input">
                <Mail size={17} />
                <input
                  required
                  type="email"
                  value={form.email}
                  onChange={(e) => update("email", e.target.value)}
                  placeholder="you@example.com"
                />
              </div>
            </label>

            {mode !== "forgot" && (
              <label>
                Password
                <div className="auth-input">
                  <LockKeyhole size={17} />
                  <input
                    required
                    minLength={8}
                    type={showPassword ? "text" : "password"}
                    value={form.password}
                    onChange={(e) => update("password", e.target.value)}
                    placeholder="At least 8 characters"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label="Toggle password visibility"
                  >
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
              </label>
            )}

            {mode === "signup" && (
              <>
                <label>
                  Confirm password
                  <div className="auth-input">
                    <LockKeyhole size={17} />
                    <input
                      required
                      minLength={8}
                      type={showPassword ? "text" : "password"}
                      value={form.confirm}
                      onChange={(e) => update("confirm", e.target.value)}
                      placeholder="Enter your password again"
                    />
                  </div>
                </label>
                <label className="auth-check">
                  <input
                    type="checkbox"
                    checked={form.terms}
                    onChange={(e) => update("terms", e.target.checked)}
                  />{" "}
                  I agree to the Terms of Service and Privacy Policy.
                </label>
              </>
            )}

            {mode === "login" && (
              <div className="auth-form-meta">
                <label className="auth-check">
                  <input type="checkbox" /> Remember me
                </label>
                <Link to="/forgot-password">Forgot password?</Link>
              </div>
            )}

            {notice && <div className="auth-notice">{notice}</div>}

            {mode === "login" && (
              <button
                className="auth-guest"
                type="button"
                onClick={continueAsGuest}
              >
                Continue as guest{" "}
                <span>Explore VYBE without an account</span>
              </button>
            )}

            <button className="auth-submit" type="submit">
              {mode === "signup"
                ? "Create account"
                : mode === "forgot"
                  ? "Send reset link"
                  : "Sign in"}
            </button>
          </form>

          <div className="auth-switch">
            {mode === "signup" ? (
              <>
                Already have an account? <Link to="/login">Sign in</Link>
              </>
            ) : mode === "forgot" ? (
              <>
                Remembered it? <Link to="/login">Back to login</Link>
              </>
            ) : (
              <>
                New to VYBE?{" "}
                <Link
                  to={`/signup${
                    params.get("next")
                      ? `?next=${encodeURIComponent(params.get("next")!)}`
                      : ""
                  }`}
                >
                  Create an account
                </Link>
              </>
            )}
          </div>

          <p className="auth-demo-note">
            Account screens are frontend previews. Secure sign-in, registration
            and password recovery will be connected during backend setup.
          </p>
        </div>
      </section>
    </main>
  );
}