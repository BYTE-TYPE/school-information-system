import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { BookOpen, GraduationCap, LockKeyhole, Mail, ShieldCheck, UserCog } from "lucide-react";

type LoginRole = "teacher" | "student" | "admin";
const ROLES: { value: LoginRole; label: string; Icon: typeof BookOpen }[] = [
  { value: "teacher", label: "Teacher", Icon: BookOpen },
  { value: "student", label: "Student", Icon: GraduationCap },
  { value: "admin", label: "Admin", Icon: UserCog },
];
import { lovable } from "@/integrations/lovable/index";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — DSAMS by Generali" },
      { name: "description", content: "Sign in to your DSAMS school account." },
      { property: "og:title", content: "Sign in — DSAMS by Generali" },
      { property: "og:description", content: "Sign in to your DSAMS school account." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [role, setRole] = useState<LoginRole | null>(null);

  function goHome() {
    const chosen = window.sessionStorage.getItem("dsams_login_role");
    navigate({ to: chosen === "admin" ? "/portal" : "/app", replace: true });
  }

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) goHome();
    });
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_IN" && session) goHome();
    });
    return () => data.subscription.unsubscribe();
  }, [navigate]);

  function needRole(): boolean {
    if (role) return false;
    setMsg("Please choose whether you are signing in as a teacher, student or admin.");
    return true;
  }

  async function google() {
    setMsg("");
    if (needRole()) return;
    const result = await lovable.auth.signInWithOAuth("google", { redirect_uri: window.location.origin + "/auth" });
    if (result.error) { setMsg("Google sign-in failed. Please try again."); return; }
    if (result.redirected) return;
    goHome();
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (needRole()) return;
    setBusy(true);
    setMsg("");
    if (mode === "signin") {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) setMsg(error.message);
      else goHome();
    } else {
      const { error } = await supabase.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: window.location.origin, data: { requested_role: role } },
      });
      setMsg(error ? error.message : "Check your email to confirm your account, then sign in.");
    }
    setBusy(false);
  }

  return (
    <main className="grid min-h-screen lg:grid-cols-[minmax(0,1.08fr)_minmax(420px,0.92fr)] bg-[#f4f6f8]">
      <section className="relative hidden overflow-hidden bg-[#0b1f33] px-12 py-10 text-white lg:flex lg:flex-col">
        <div className="absolute inset-0 opacity-25 [background-image:radial-gradient(circle_at_20%_20%,rgba(217,164,65,.45),transparent_28%),radial-gradient(circle_at_80%_75%,rgba(74,137,168,.35),transparent_30%)]" />
        <div className="relative flex items-center gap-3">
          <div className="grid h-12 w-12 place-items-center rounded-xl border border-white/15 bg-white/10"><GraduationCap className="h-6 w-6 text-[#e6b85a]" /></div>
          <div>
            <p className="font-bold tracking-tight">DSAMS by Generali</p>
            <p className="text-sm text-white/60">Kenya National Edition</p>
          </div>
        </div>
        <div className="relative my-auto max-w-xl">
          <p className="mb-5 text-sm font-semibold uppercase tracking-[0.24em] text-[#e6b85a]">School operations, simplified</p>
          <h1 className="text-5xl font-semibold leading-[1.08] tracking-tight">A connected workspace for every learner.</h1>
          <p className="mt-6 max-w-lg text-lg leading-8 text-white/70">Manage records, applications and communication from one secure national school platform.</p>
          <div className="mt-10 flex items-center gap-3 rounded-xl border border-white/10 bg-white/[0.06] px-4 py-3 text-sm text-white/80 backdrop-blur">
            <ShieldCheck className="h-5 w-5 text-[#e6b85a]" />
            Secure, verified access for authorised school users
          </div>
        </div>
        <p className="relative text-xs text-white/45">© {new Date().getFullYear()} DSAMS by Generali</p>
      </section>

      <section className="grid min-h-screen place-items-center px-4 py-7 sm:px-5 sm:py-10">
        <div className="w-full max-w-[420px]">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#0b1f33] text-[#e6b85a]"><GraduationCap className="h-5 w-5" /></div>
            <div><p className="font-bold">DSAMS by Generali</p><p className="text-xs text-slate-500">Kenya National Edition</p></div>
          </div>
          <p className="mb-2 text-sm font-semibold text-[#9a742f]">{mode === "signin" ? "Welcome back" : "Get started"}</p>
          <h2 className="text-3xl font-semibold tracking-tight text-slate-950">{mode === "signin" ? "Sign in to DSAMS" : "Create your account"}</h2>
          <p className="mt-2 text-sm text-slate-500">{mode === "signin" ? "Enter your credentials to continue." : "Use your institutional email address."}</p>

          <fieldset className="mt-8">
            <legend className="text-sm font-semibold text-slate-700">I am {mode === "signin" ? "signing in" : "registering"} as</legend>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {ROLES.map(({ value, label, Icon }) => (
                <button key={value} type="button" aria-pressed={role === value} onClick={() => { setRole(value); setMsg(""); window.sessionStorage.setItem("dsams_login_role", value); }}
                  className={"flex min-h-16 flex-col items-center justify-center gap-1.5 rounded-lg border px-1 py-3 text-sm font-semibold transition " + (role === value ? "border-[#b58a39] bg-[#0b1f33] text-white shadow-md" : "border-slate-200 bg-white text-slate-700 hover:border-[#d9a441]")}>
                  <Icon className={"h-5 w-5 " + (role === value ? "text-[#e6b85a]" : "text-slate-400")} />
                  {label}
                </button>
              ))}
            </div>
          </fieldset>

          <button type="button" onClick={google} className="mt-6 flex w-full items-center justify-center gap-3 rounded-lg border border-slate-200 bg-white py-3 text-sm font-semibold text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50">
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>
            Continue with Google
          </button>
          <div className="my-6 flex items-center gap-3 text-xs font-medium uppercase tracking-wider text-slate-400"><span className="h-px flex-1 bg-slate-200" />or continue with email<span className="h-px flex-1 bg-slate-200" /></div>

          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-semibold text-slate-700">Email address
              <div className="relative mt-2"><Mail className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white py-3 pl-10 pr-3 text-base outline-none sm:text-sm transition placeholder:text-slate-400 focus:border-[#b58a39] focus:ring-4 focus:ring-[#d9a441]/10" placeholder="name@school.ac.ke" /></div>
            </label>
            <label className="block text-sm font-semibold text-slate-700">Password
              <div className="relative mt-2"><LockKeyhole className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input type="password" required minLength={6} value={password} onChange={(e) => setPassword(e.target.value)} className="w-full rounded-lg border border-slate-200 bg-white py-3 pl-10 pr-3 text-base outline-none sm:text-sm transition placeholder:text-slate-400 focus:border-[#b58a39] focus:ring-4 focus:ring-[#d9a441]/10" placeholder="Enter your password" /></div>
            </label>
            <button disabled={busy} className="min-h-12 w-full rounded-lg bg-[#0b1f33] py-3 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 transition hover:bg-[#12314f] disabled:cursor-not-allowed disabled:opacity-60">
              {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
            </button>
          </form>
          {msg && <p role="status" className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-sm text-slate-600">{msg}</p>}
          <p className="mt-6 text-center text-sm text-slate-500">
            {mode === "signin" ? "New to DSAMS?" : "Already registered?"}{" "}
            <button onClick={() => { setMode(mode === "signin" ? "signup" : "signin"); setMsg(""); }} className="font-semibold text-[#8d6928] hover:text-[#684a18]">
              {mode === "signin" ? "Create an account" : "Sign in"}
            </button>
          </p>
        </div>
      </section>
    </main>
  );
}
