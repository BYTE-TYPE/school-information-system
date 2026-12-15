import { useEffect, useState, type FormEvent } from "react";
import { MessageCircle, Send, X } from "lucide-react";
import { listBetaMessages, sendBetaMessage } from "@/lib/beta.functions";
import { logSchoolActivity } from "@/lib/school-activity";

type Message = { id?: string; role: string; content: string; created_at?: string };

export function BetaChat() {
  const [open, setOpen] = useState(false);
  const [messages, setMessages] = useState<Message[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) {
      void listBetaMessages().then((rows) => setMessages(rows as Message[])).catch(() => setMessages([]));
    }
  }, [open]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const message = text.trim();
    if (!message || busy) return;
    setBusy(true);
    setText("");
    setMessages((current) => [...current, { role: "user", content: message }]);
    const result = await sendBetaMessage({ data: { message } });
    setMessages((current) => [...current, { role: "assistant", content: result.error || result.reply }]);
    void logSchoolActivity("beta_question", message.slice(0, 120));
    setBusy(false);
  }

  return (
    <div className="relative min-w-0 flex-1 sm:flex-none">
      <button type="button" onClick={() => setOpen((value) => !value)} className="min-h-11 w-full rounded-lg bg-white px-1 py-2 text-[11px] font-semibold text-[#0b1f33] shadow-lg ring-1 ring-slate-200 sm:min-h-0 sm:rounded-full sm:px-4 sm:text-sm">
        {open ? <><X className="mr-1 inline h-4 w-4" />Close</> : <><MessageCircle className="mr-1 inline h-4 w-4" />Beta</>}
      </button>
      {open && (
        <section className="absolute bottom-14 right-0 z-30 flex h-[min(28rem,calc(100dvh-7rem))] w-[min(22rem,calc(100vw-1rem))] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl sm:bottom-12">
          <header className="border-b border-slate-100 px-4 py-3"><p className="font-bold text-[#0b1f33]">Beta AI assistant</p><p className="text-xs text-slate-500">DSAMS support</p></header>
          <div className="flex-1 space-y-2 overflow-y-auto p-3">
            {messages.length === 0 && <p className="text-sm text-slate-500">Ask a question about DSAMS.</p>}
            {messages.map((message, index) => (
              <p key={message.id || index} className={"max-w-[85%] rounded-lg px-3 py-2 text-sm " + (message.role === "user" ? "ml-auto bg-[#0b1f33] text-white" : "bg-slate-100 text-slate-800")}>{message.content}</p>
            ))}
          </div>
          <form onSubmit={submit} className="flex gap-2 border-t border-slate-100 p-3">
            <input value={text} onChange={(event) => setText(event.target.value)} placeholder="Ask Beta…" className="min-w-0 flex-1 rounded-lg border border-slate-200 px-3 py-2 text-sm" />
            <button disabled={busy} className="grid h-10 w-10 place-items-center rounded-lg bg-[#d9a441] text-[#0b1f33]"><Send className="h-4 w-4" /></button>
          </form>
        </section>
      )}
    </div>
  );
}
