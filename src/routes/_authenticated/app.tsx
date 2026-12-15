import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { ArrowRight, BookOpen, ClipboardList, CreditCard, GraduationCap, School, WalletCards } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { BetaChat } from "@/components/BetaChat";
import { JoinSchool } from "@/components/JoinSchool";
import { logSchoolActivity } from "@/lib/school-activity";

export const Route = createFileRoute("/_authenticated/app")({
  head: () => ({
    meta: [
      { title: "DSAMS by Generali — Kenya National Edition" },
      { name: "description", content: "DSAMS school management workspace." },
      { property: "og:title", content: "DSAMS by Generali" },
      { property: "og:description", content: "DSAMS school management workspace." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AppPage,
});

const PREFIX = "dsams";
const SYNC_INTERVAL_MS = 4000;

type SyncStatus = "loading" | "saved" | "saving" | "error";

function collectLocalState(): Record<string, string> {
  const out: Record<string, string> = {};
  try {
    for (let i = 0; i < window.localStorage.length; i++) {
      const key = window.localStorage.key(i);
      if (key && key.startsWith(PREFIX)) {
        const value = window.localStorage.getItem(key);
        if (value !== null) out[key] = value;
      }
    }
  } catch {
    // Storage unavailable (e.g. blocked by browser settings)
  }
  return out;
}

function AppPage() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const lastSentRef = useRef<Record<string, string>>({});
  const syncUpRef = useRef<() => Promise<void>>(async () => {});
  const [status, setStatus] = useState<SyncStatus>("loading");

  useEffect(() => {
    let cancelled = false;
    let timer: number | undefined;
    let lastLoggedSave = 0;
    void logSchoolActivity("opened_workspace", "Opened the DSAMS workspace");

    async function currentUserId(): Promise<string | null> {
      const { data } = await supabase.auth.getSession();
      return data.session?.user.id ?? null;
    }

    async function syncUp() {
      const uid = await currentUserId();
      if (!uid || cancelled) return;
      const current = collectLocalState();
      const last = lastSentRef.current;
      const changed: { user_id: string; state_key: string; value: string }[] = [];
      for (const [key, value] of Object.entries(current)) {
        if (last[key] !== value) changed.push({ user_id: uid, state_key: key, value });
      }
      const removed = Object.keys(last).filter((key) => !(key in current));
      if (!changed.length && !removed.length) return;
      setStatus("saving");
      if (changed.length) {
        const { error } = await supabase
          .from("dsams_app_state")
          .upsert(changed, { onConflict: "user_id,state_key" });
        if (error) {
          setStatus("error");
          return;
        }
      }
      if (removed.length) {
        const { error } = await supabase
          .from("dsams_app_state")
          .delete()
          .eq("user_id", uid)
          .in("state_key", removed);
        if (error) {
          setStatus("error");
          return;
        }
      }
      lastSentRef.current = current;
      setStatus("saved");
      if (Date.now() - lastLoggedSave > 60000) {
        lastLoggedSave = Date.now();
        void logSchoolActivity("records_saved", `Updated ${changed.length + removed.length} record set(s)`);
      }
    }
    syncUpRef.current = syncUp;

    async function hydrate() {
      const uid = await currentUserId();
      if (!uid || cancelled) return;
      const { data: rows, error } = await supabase
        .from("dsams_app_state")
        .select("state_key, value")
        .eq("user_id", uid);
      if (error || cancelled) {
        if (error) setStatus("error");
        return;
      }
      for (const row of rows ?? []) {
        if (window.localStorage.getItem(row.state_key) !== row.value) {
          window.localStorage.setItem(row.state_key, row.value);
        }
      }
      lastSentRef.current = collectLocalState();
      setStatus("saved");
      timer = window.setInterval(() => {
        void syncUp();
      }, SYNC_INTERVAL_MS);
    }

    void hydrate();

    const onPageHide = () => {
      void syncUpRef.current();
    };
    window.addEventListener("pagehide", onPageHide);

    return () => {
      cancelled = true;
      if (timer !== undefined) window.clearInterval(timer);
      window.removeEventListener("pagehide", onPageHide);
    };
  }, []);

  async function signOut() {
    await syncUpRef.current();
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex min-h-[100dvh] w-full flex-col bg-[#f3f5f7]">
      <header className="border-b-4 border-[#d9a441] bg-[#0b1f33] text-white">
        <div className="mx-auto flex max-w-7xl items-center gap-3 px-4 py-4 sm:px-6">
          <div className="grid h-10 w-10 place-items-center rounded-lg border border-white/15 bg-white/10 text-[#e6b85a]">
            <GraduationCap className="h-5 w-5" />
          </div>
          <div>
            <p className="font-bold">DSAMS by Generali</p>
            <p className="text-xs text-white/60">Kenya National Edition</p>
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-8 pb-28 sm:px-6 sm:py-10">
        <p className="text-sm font-semibold text-[#9a742f]">Your school workspace</p>
        <h1 className="mt-1 text-3xl font-semibold tracking-tight text-[#0b1f33]">Welcome to DSAMS</h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600">
          Access school services, manage student applications, and review fee payments from one place.
        </p>
        <section className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <WorkspaceCard
            Icon={CreditCard}
            title="Financial management"
            description="Review outstanding invoices, make M-Pesa payments, and access confirmed receipts."
            action="Open payments"
            onClick={() => navigate({ to: "/payments" })}
          />
          <WorkspaceCard
            Icon={ClipboardList}
            title="Student applications"
            description="Submit and track student registration applications."
            action="View applications"
            onClick={() => navigate({ to: "/applications" })}
          />
          <WorkspaceCard
            Icon={School}
            title="School administration"
            description="View your school portal, membership, activity, and finance summaries."
            action="Open school portal"
            onClick={() => navigate({ to: "/portal" })}
          />
          <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:col-span-2 lg:col-span-3">
            <div className="flex items-start gap-3">
              <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#f6ecd6] text-[#8d6928]"><BookOpen className="h-5 w-5" /></div>
              <div>
                <h2 className="font-semibold text-[#0b1f33]">Secure school access</h2>
                <p className="mt-1 text-sm text-slate-600">Your available records and tools depend on your account and school permissions.</p>
              </div>
            </div>
          </div>
        </section>
      </main>
      <div className="fixed bottom-0 z-10 flex w-full items-stretch gap-1 border-t border-[#d9a441]/40 bg-[#071d49] px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2 sm:bottom-3 sm:right-3 sm:w-auto sm:max-w-[calc(100vw-1.5rem)] sm:flex-wrap sm:items-center sm:justify-end sm:gap-2 sm:border-0 sm:bg-transparent sm:p-0">
        <span
          className={
            "hidden rounded-full px-3 py-1 text-xs font-semibold shadow sm:inline " +
            (status === "error"
              ? "bg-destructive text-destructive-foreground"
              : "bg-muted text-muted-foreground")
          }
        >
          {status === "loading" && "Loading your saved data…"}
          {status === "saving" && "Saving…"}
          {status === "saved" && "Saved to database"}
          {status === "error" && "Could not save — retrying"}
        </span>
        <JoinSchool />
        <BetaChat />
        <button
          onClick={() => navigate({ to: "/payments" })}
          className="min-h-11 min-w-0 flex-1 rounded-lg bg-emerald-600 px-1 py-2 text-[11px] font-semibold leading-tight text-white shadow-lg hover:opacity-90 sm:min-h-0 sm:flex-none sm:rounded-full sm:px-4 sm:text-sm"
        >
          Payments
        </button>
        <button
          onClick={signOut}
          className="min-h-11 min-w-0 flex-1 rounded-lg bg-primary px-1 py-2 text-[11px] font-semibold leading-tight text-primary-foreground shadow-lg hover:opacity-90 sm:min-h-0 sm:flex-none sm:rounded-full sm:px-4 sm:text-sm"
        >
          Sign out
        </button>
        <button
          onClick={() => navigate({ to: "/applications" })}
          className="min-h-11 min-w-0 flex-1 rounded-lg bg-[#d9a441] px-1 py-2 text-[11px] font-semibold leading-tight text-black shadow-lg hover:opacity-90 sm:min-h-0 sm:flex-none sm:rounded-full sm:px-4 sm:text-sm"
        >
          <span className="sm:hidden">Applications</span><span className="hidden sm:inline">Student applications</span>
        </button>
      </div>
    </div>
  );
}

function WorkspaceCard({
  Icon,
  title,
  description,
  action,
  onClick,
}: {
  Icon: typeof CreditCard;
  title: string;
  description: string;
  action: string;
  onClick: () => void;
}) {
  return (
    <article className="flex min-h-56 flex-col rounded-xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="grid h-10 w-10 place-items-center rounded-lg bg-[#f6ecd6] text-[#8d6928]"><Icon className="h-5 w-5" /></div>
      <h2 className="mt-4 font-semibold text-[#0b1f33]">{title}</h2>
      <p className="mt-2 flex-1 text-sm leading-6 text-slate-600">{description}</p>
      <button onClick={onClick} className="mt-4 inline-flex items-center gap-2 text-sm font-bold text-[#8d6928]">
        {action}<ArrowRight className="h-4 w-4" />
      </button>
    </article>
  );
}
