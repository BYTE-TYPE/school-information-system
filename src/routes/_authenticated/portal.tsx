import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { Activity, ArrowRight, BookOpen, GraduationCap, KeyRound, School, Users, WalletCards } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/portal")({
  head: () => ({
    meta: [
      { title: "School portal — DSAMS by Generali" },
      { name: "description", content: "Live overview of activity at your school." },
      { property: "og:title", content: "School portal — DSAMS by Generali" },
      { property: "og:description", content: "Live overview of activity at your school." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: PortalPage,
});

const LABELS: Record<string, string> = {
  opened_workspace: "Opened workspace",
  records_saved: "Saved records",
  beta_question: "Used Beta AI",
  application_submitted: "Submitted application",
  joined: "Joined school",
};

async function fetchAdminSchool() {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data } = await supabase.from("school_members").select("school_id, schools(id, name, county, join_code)")
    .eq("user_id", u.user.id).eq("role", "admin").limit(1);
  return data?.[0]?.schools ?? null;
}

function PortalPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const school = useQuery({ queryKey: ["admin-school"], queryFn: fetchAdminSchool });
  const sid = school.data?.id;

  const members = useQuery({
    queryKey: ["school-members", sid], enabled: !!sid,
    queryFn: async () => (await supabase.from("school_members").select("user_id, role, email, joined_at").eq("school_id", sid!).order("joined_at")).data ?? [],
  });
  const activity = useQuery({
    queryKey: ["school-activity", sid], enabled: !!sid,
    queryFn: async () => (await supabase.from("school_activity").select("id, actor_email, kind, detail, created_at").eq("school_id", sid!).order("created_at", { ascending: false }).limit(100)).data ?? [],
  });
  const finance = useQuery({
    queryKey: ["school-finance", sid], enabled: !!sid,
    queryFn: async () => {
      const [payments, invoices] = await Promise.all([
        supabase.from("payments").select("amount,transaction_status,created_at").eq("school_id", sid!),
        supabase.from("invoices").select("total_amount,amount_paid,outstanding_balance").eq("school_id", sid!),
      ]);
      return {
        payments: payments.data ?? [],
        invoices: invoices.data ?? [],
      };
    },
  });

  useEffect(() => {
    if (!sid) return;
    let t: number | undefined;
    const bump = (key: string) => { window.clearTimeout(t); t = window.setTimeout(() => void qc.invalidateQueries({ queryKey: [key, sid] }), 400); };
    const ch = supabase.channel(`school-${sid}-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "school_activity", filter: `school_id=eq.${sid}` }, () => bump("school-activity"))
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "school_members", filter: `school_id=eq.${sid}` }, () => bump("school-members"))
      .subscribe();
    return () => { window.clearTimeout(t); void supabase.removeChannel(ch); };
  }, [sid, qc]);

  if (school.isLoading) return <Shell><p className="text-slate-500">Loading your school…</p></Shell>;
  if (!school.data) return <Shell><CreateSchool onDone={() => void qc.invalidateQueries({ queryKey: ["admin-school"] })} /></Shell>;

  const m = members.data ?? [];
  const a = activity.data ?? [];
  const payments = finance.data?.payments ?? [];
  const invoices = finance.data?.invoices ?? [];
  const confirmed = payments.filter((x) => x.transaction_status === "SUCCESSFUL");
  const today = new Date().toDateString();
  const collected = confirmed.reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const todayCollected = confirmed
    .filter((x) => new Date(x.created_at).toDateString() === today)
    .reduce((sum, x) => sum + Number(x.amount || 0), 0);
  const outstanding = invoices.reduce((sum, x) => sum + Number(x.outstanding_balance || 0), 0);
  const stats = [
    { label: "Teachers", value: m.filter((x) => x.role === "teacher").length, Icon: BookOpen },
    { label: "Students", value: m.filter((x) => x.role === "student").length, Icon: GraduationCap },
    { label: "Activity today", value: a.filter((x) => new Date(x.created_at).toDateString() === today).length, Icon: Activity },
    { label: "Applications", value: a.filter((x) => x.kind === "application_submitted").length, Icon: Users },
  ];

  return (
    <Shell>
      <div className="grid grid-cols-[minmax(0,1fr)] items-end gap-4 sm:flex sm:flex-wrap sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#9a742f]">School portal · {school.data.county || "Kenya"}</p>
          <h1 className="break-words text-2xl font-semibold text-[#0b1f33] sm:text-3xl">{school.data.name}</h1>
        </div>
        <div className="flex w-fit max-w-full flex-wrap items-center gap-2 rounded-xl border border-[#d9a441] bg-white px-4 py-2 text-sm">
          <KeyRound className="h-4 w-4 shrink-0 text-[#b58a39]" /> Join code <span className="font-mono text-lg font-bold tracking-widest text-[#0b1f33]">{school.data.join_code}</span>
        </div>
      </div>
      <p className="mt-2 text-sm text-slate-500">Share the join code with your teachers and students. Their activity appears here live.</p>

      <div className="mt-6 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        {stats.map(({ label, value, Icon }) => (
          <div key={label} className="min-w-0 rounded-xl bg-[#0b1f33] p-4 text-white shadow sm:p-5">
            <Icon className="h-5 w-5 text-[#e6b85a]" />
            <p className="mt-3 text-3xl font-semibold">{value}</p>
            <p className="text-sm text-white/70">{label}</p>
          </div>
        ))}
      </div>

      <section className="mt-6 rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 font-semibold text-[#0b1f33]"><WalletCards className="h-5 w-5 text-[#b58a39]" />Finance management</h2>
            <p className="mt-1 text-sm text-slate-500">Confirmed M-Pesa collections for this school.</p>
          </div>
          <button onClick={() => navigate({ to: "/payments" })} className="rounded-lg border border-[#d9a441] px-3 py-2 text-sm font-semibold text-[#75551c]">View transactions</button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-lg bg-slate-50 p-4"><p className="text-xs text-slate-500">Collected</p><p className="mt-1 text-xl font-bold text-[#0b1f33]">KES {collected.toLocaleString()}</p></div>
          <div className="rounded-lg bg-slate-50 p-4"><p className="text-xs text-slate-500">Outstanding</p><p className="mt-1 text-xl font-bold text-[#0b1f33]">KES {outstanding.toLocaleString()}</p></div>
          <div className="rounded-lg bg-slate-50 p-4"><p className="text-xs text-slate-500">Today</p><p className="mt-1 text-xl font-bold text-[#0b1f33]">KES {todayCollected.toLocaleString()}</p></div>
          <div className="rounded-lg bg-slate-50 p-4"><p className="text-xs text-slate-500">Successful / pending</p><p className="mt-1 text-xl font-bold text-[#0b1f33]">{confirmed.length} / {payments.filter((x) => x.transaction_status === "PENDING" || x.transaction_status === "PROCESSING").length}</p></div>
        </div>
      </section>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="flex items-center gap-2 font-semibold text-[#0b1f33]"><span className="h-2 w-2 animate-pulse rounded-full bg-green-500" /> Live activity</h2>
          {a.length === 0 ? <p className="mt-4 text-sm text-slate-500">No activity yet. It will appear here as soon as members use the app.</p> : (
            <ul className="mt-4 divide-y divide-slate-100">
              {a.map((x) => (
                <li key={x.id} className="flex flex-col gap-1 py-3 text-sm sm:grid sm:grid-cols-[minmax(0,1fr)_auto] sm:gap-3">
                  <div className="min-w-0">
                    <p className="font-medium text-slate-900">{LABELS[x.kind] ?? x.kind}</p>
                    <p className="truncate text-slate-500">{x.actor_email}{x.detail ? ` · ${x.detail}` : ""}</p>
                  </div>
                  <time className="shrink-0 text-xs text-slate-400">{new Date(x.created_at).toLocaleString()}</time>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="rounded-xl border border-slate-200 bg-white p-5">
          <h2 className="font-semibold text-[#0b1f33]">Members ({m.length})</h2>
          <ul className="mt-4 space-y-2 text-sm">
            {m.map((x) => (
              <li key={x.user_id} className="grid grid-cols-[minmax(0,1fr)_auto] gap-2">
                <span className="truncate text-slate-700">{x.email || "Unknown"}</span>
                <span className="rounded-full bg-[#f6ecd6] px-2 py-0.5 text-xs font-semibold capitalize text-[#8d6928]">{x.role}</span>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <button onClick={() => navigate({ to: "/app" })} className="mt-8 inline-flex items-center gap-2 rounded-lg bg-[#0b1f33] px-4 py-2 text-sm font-semibold text-white">Open DSAMS workspace <ArrowRight className="h-4 w-4" /></button>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh bg-[#f7f4ec]">
      <header className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 border-b-4 border-[#d9a441] bg-[#0b1f33] px-4 py-4 text-white sm:flex sm:px-6">
        <School className="h-6 w-6 shrink-0 text-[#e6b85a]" /><span className="min-w-0 truncate font-bold">DSAMS by Generali</span><span className="col-span-2 text-xs text-white/60 sm:col-span-auto sm:text-sm">Admin portal</span>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-5 sm:py-8">{children}</div>
    </main>
  );
}

function CreateSchool({ onDone }: { onDone: () => void }) {
  const [name, setName] = useState("");
  const [county, setCounty] = useState("");
  const [msg, setMsg] = useState("");
  async function submit(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase.rpc("create_school", { _name: name, _county: county });
    if (error) setMsg("Could not create the school. Please try again."); else onDone();
  }
  return (
    <form onSubmit={submit} className="mx-auto max-w-md space-y-4 rounded-xl border border-slate-200 bg-white p-6">
      <h1 className="text-2xl font-semibold text-[#0b1f33]">Set up your school</h1>
      <p className="text-sm text-slate-500">You'll be the admin. You'll get a code to share with your teachers and students.</p>
      <input aria-label="School name" required minLength={2} value={name} onChange={(e) => setName(e.target.value)} placeholder="School name" className="min-h-11 w-full rounded-lg border border-slate-200 px-3 py-2 text-base sm:text-sm" />
      <input aria-label="County" value={county} onChange={(e) => setCounty(e.target.value)} placeholder="County" className="min-h-11 w-full rounded-lg border border-slate-200 px-3 py-2 text-base sm:text-sm" />
      <button className="w-full rounded-lg bg-[#0b1f33] py-2 font-semibold text-white">Create school portal</button>
      {msg && <p className="text-sm text-red-600">{msg}</p>}
    </form>
  );
}
