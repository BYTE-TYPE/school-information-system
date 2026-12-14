import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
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
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const hydratedRef = useRef(false);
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
      let changed = false;
      for (const row of rows ?? []) {
        if (window.localStorage.getItem(row.state_key) !== row.value) {
          window.localStorage.setItem(row.state_key, row.value);
          changed = true;
        }
      }
      if (changed && !hydratedRef.current) {
        hydratedRef.current = true;
        // The app inside the frame reads its data on load, so reload it
        // once after the saved copy has been written into this browser.
        iframeRef.current?.contentWindow?.location.reload();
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
    <div className="flex h-[100dvh] w-full flex-col">
      <iframe
        ref={iframeRef}
        src="/dsams.html"
        title="DSAMS"
        className="min-h-0 w-full flex-1 border-0"
      />
      <div className="z-10 flex shrink-0 items-stretch gap-1 border-t border-[#d9a441]/40 bg-[#071d49] px-2 pb-[max(.5rem,env(safe-area-inset-bottom))] pt-2 sm:fixed sm:bottom-3 sm:right-3 sm:max-w-[calc(100vw-1.5rem)] sm:flex-wrap sm:items-center sm:justify-end sm:gap-2 sm:border-0 sm:bg-transparent sm:p-0">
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
