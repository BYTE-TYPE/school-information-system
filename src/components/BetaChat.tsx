import { logSchoolActivity } from "@/lib/school-activity";
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { listBetaMessages, sendBetaMessage } from "@/lib/beta.functions";

type Msg = { role: string; content: string };

export function BetaChat() {
  const [open, setOpen] = useState(false);
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const list = useServerFn(listBetaMessages);
  const send = useServerFn(sendBetaMessage);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const openFromDashboard = (event: MessageEvent) => {
      if (event.origin === window.location.origin && event.data?.type === "dsams-open-beta") {
        setOpen(true);
      }
    };
    window.addEventListener("message", openFromDashboard);
    return () => window.removeEventListener("message", openFromDashboard);
  }, []);

  useEffect(() => {
    if (!open) return;
    list().then((rows) => setMsgs(rows)).catch(() => setErr("Could not load chat history"));
  }, [open, list]);
  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs, busy]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const text = input.trim();
    if (!text || busy) return;
    setInput("");
    setErr(null);
    setMsgs((m) => [...m, { role: "user", content: text }]);
    setBusy(true);
    void logSchoolActivity("beta_question", "Asked Beta a question");
    try {
      const r = await send({ data: { message: text } });
      if (r.error) setErr(r.error);
      else setMsgs((m) => [...m, { role: "assistant", content: r.reply }]);
    } catch {
      setErr("Beta could not answer right now.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {open && (
        <div className="fixed inset-x-3 bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-20 flex h-[min(560px,calc(100dvh-7rem))] flex-col overflow-hidden rounded-2xl border bg-background shadow-2xl sm:inset-x-auto sm:bottom-20 sm:right-4 sm:h-[min(560px,75vh)] sm:w-[min(380px,calc(100vw-2rem))]">
          <div className="flex items-center justify-between bg-black px-4 py-3 text-white">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#d9a441] font-bold text-black">β</span>
              <span className="font-semibold">Beta</span>
            </div>
            <button aria-label="Close Beta" onClick={() => setOpen(false)} className="grid h-11 w-11 place-items-center text-xl leading-none opacity-80 hover:opacity-100">×</button>
          </div>
          <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
            {msgs.length === 0 && !busy && (
              <p className="text-muted-foreground">Hi, I'm Beta. Ask me anything about your school, students, marks or documents.</p>
            )}
            {msgs.map((m, i) => (
              <div key={i} className={m.role === "user" ? "flex justify-end" : "flex justify-start"}>
                <div className={"max-w-[85%] whitespace-pre-wrap rounded-2xl px-3 py-2 " + (m.role === "user" ? "bg-black text-white" : "bg-muted")}>
                  {m.content}
                </div>
              </div>
            ))}
            {busy && <p className="text-muted-foreground">Beta is thinking…</p>}
            {err && <p className="text-destructive">{err}</p>}
            <div ref={endRef} />
          </div>
          <form onSubmit={submit} className="flex gap-2 border-t p-3">
            <input
              aria-label="Message Beta"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask Beta…"
              className="min-w-0 flex-1 rounded-full border px-4 py-2 text-base outline-hidden focus:ring-2 focus:ring-black sm:text-sm"
            />
            <button disabled={busy || !input.trim()} className="rounded-full bg-black px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Send</button>
          </form>
        </div>
      )}
      <button
        onClick={() => setOpen((o) => !o)}
        className="min-h-11 min-w-0 flex-1 rounded-lg bg-[#d9a441] px-1 py-2 text-[11px] font-semibold leading-tight text-black shadow-lg hover:opacity-90 sm:min-h-0 sm:flex-none sm:rounded-full sm:px-4 sm:text-sm"
      >
        {open ? "Close Beta" : "Ask Beta"}
      </button>
    </>
  );
}
