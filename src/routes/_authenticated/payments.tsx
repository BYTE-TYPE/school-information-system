import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState, type FormEvent } from "react";
import { ArrowLeft, CheckCircle2, Clock3, Download, ReceiptText, Smartphone, XCircle } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/payments")({
  component: PaymentsPage,
});

type Invoice = {
  id: string;
  school_id: string;
  student_id: string | null;
  invoice_number: string;
  description: string;
  category: string;
  total_amount: number;
  amount_paid: number;
  outstanding_balance: number;
  invoice_status: string;
  due_date: string | null;
  schools?: { name: string } | null;
};

type Payment = {
  id: string;
  invoice_id: string;
  payment_reference: string;
  amount: number;
  phone_number: string;
  checkout_request_id: string | null;
  mpesa_receipt_number: string | null;
  transaction_status: string;
  result_description: string | null;
  created_at: string;
};

function normalizePhone(raw: string) {
  let digits = raw.replace(/\D/g, "");
  if (digits.startsWith("254")) return digits;
  if (digits.startsWith("0")) return `254${digits.slice(1)}`;
  return `254${digits}`;
}

function statusMeta(status: string) {
  switch (status) {
    case "SUCCESSFUL": return { label: "Payment received", Icon: CheckCircle2, cls: "text-emerald-700 bg-emerald-50 border-emerald-200" };
    case "FAILED": return { label: "Payment failed", Icon: XCircle, cls: "text-red-700 bg-red-50 border-red-200" };
    case "CANCELLED": return { label: "Payment cancelled", Icon: XCircle, cls: "text-amber-700 bg-amber-50 border-amber-200" };
    case "EXPIRED": return { label: "Payment expired", Icon: Clock3, cls: "text-slate-700 bg-slate-100 border-slate-200" };
    case "REVERSED": return { label: "Payment reversed", Icon: XCircle, cls: "text-red-700 bg-red-50 border-red-200" };
    default: return { label: "Awaiting M-Pesa confirmation", Icon: Clock3, cls: "text-blue-700 bg-blue-50 border-blue-200" };
  }
}

function PaymentsPage() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [selectedId, setSelectedId] = useState("");
  const [phone, setPhone] = useState("");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [activePaymentId, setActivePaymentId] = useState("");

  const invoices = useQuery({
    queryKey: ["payable-invoices"],
    queryFn: async () => {
      const { data, error } = await supabase.from("invoices")
        .select("id,school_id,student_id,invoice_number,description,category,total_amount,amount_paid,outstanding_balance,invoice_status,due_date,schools(name)")
        .neq("invoice_status", "VOID").order("due_date", { ascending: true });
      if (error) throw error;
      return (data as unknown as Invoice[]) || [];
    },
  });

  const payments = useQuery({
    queryKey: ["payment-history"],
    queryFn: async () => {
      const { data, error } = await supabase.from("payments")
        .select("id,invoice_id,payment_reference,amount,phone_number,checkout_request_id,mpesa_receipt_number,transaction_status,result_description,created_at")
        .order("created_at", { ascending: false }).limit(100);
      if (error) throw error;
      return (data as unknown as Payment[]) || [];
    },
  });

  const selected = (invoices.data || []).find((invoice) => invoice.id === selectedId);
  const active = (payments.data || []).find((payment) => payment.id === activePaymentId);

  useEffect(() => {
    if (!activePaymentId || !active || ["SUCCESSFUL", "FAILED", "CANCELLED", "EXPIRED", "REVERSED"].includes(active.transaction_status)) return;
    const timer = window.setInterval(async () => {
      await supabase.functions.invoke("mpesa-query-status", { body: { payment_id: activePaymentId } });
      await qc.invalidateQueries({ queryKey: ["payment-history"] });
      await qc.invalidateQueries({ queryKey: ["payable-invoices"] });
    }, 7000);
    return () => window.clearInterval(timer);
  }, [activePaymentId, active?.transaction_status, qc]);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!selected) return;
    const normalized = normalizePhone(phone);
    if (!/^254(?:7\d{8}|1\d{8})$/.test(normalized)) {
      setMessage("Enter a valid Kenyan M-Pesa number.");
      return;
    }
    setBusy(true);
    setMessage("");
    const { data, error } = await supabase.functions.invoke("mpesa-stk-push", {
      body: { invoice_id: selected.id, phone: normalized },
      headers: { "x-idempotency-key": crypto.randomUUID() },
    });
    setBusy(false);
    setConfirming(false);
    if (error) {
      setMessage(error.message || "The payment request could not be sent.");
      return;
    }
    setActivePaymentId(data.payment_id);
    setMessage("Your M-Pesa payment request has been sent. Please check your phone.");
    await qc.invalidateQueries({ queryKey: ["payment-history"] });
  }

  async function downloadReceipt(paymentId: string) {
    const { data: receipt, error } = await supabase.from("payment_receipts")
      .select("storage_path,receipt_number").eq("payment_id", paymentId).maybeSingle();
    if (error || !receipt?.storage_path) return;
    const { data, error: signedError } = await supabase.storage
      .from("payment-receipts").createSignedUrl(receipt.storage_path, 300);
    if (!signedError && data?.signedUrl) window.open(data.signedUrl, "_blank", "noopener,noreferrer");
  }

  return (
    <main className="min-h-screen bg-[#f3f5f7] text-slate-950">
      <header className="border-b-4 border-[#d9a441] bg-[#0b1f33] text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div><p className="text-xs font-semibold uppercase tracking-widest text-[#e6b85a]">DSAMS</p><p className="font-bold">Financial management</p></div>
          <button onClick={() => navigate({ to: "/app" })} className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm"><ArrowLeft className="h-4 w-4" />Workspace</button>
        </div>
      </header>
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        <h1 className="text-2xl font-semibold sm:text-3xl">Make a payment</h1>
        <p className="mt-2 text-sm text-slate-500">Choose an outstanding invoice and confirm the exact amount before payment.</p>

        <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1fr)_380px]">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="font-bold">Outstanding invoices</h2>
            {invoices.isLoading ? <p className="mt-4 text-sm text-slate-500">Loading invoices…</p> : (
              <div className="mt-4 space-y-3">
                {(invoices.data || []).filter((invoice) => Number(invoice.outstanding_balance) > 0).map((invoice) => (
                  <button type="button" key={invoice.id} onClick={() => { setSelectedId(invoice.id); setConfirming(false); setMessage(""); }}
                    className={"w-full rounded-xl border p-4 text-left transition " + (selectedId === invoice.id ? "border-[#b58a39] bg-[#fffaf0] ring-2 ring-[#d9a441]/10" : "border-slate-200 hover:border-slate-300")}>
                    <div className="flex items-start justify-between gap-3">
                      <div><p className="font-semibold">{invoice.description}</p><p className="mt-1 text-xs text-slate-500">{invoice.invoice_number} · {invoice.category.replaceAll("_", " ")}</p></div>
                      <div className="text-right"><p className="font-bold text-[#0b1f33]">KES {Number(invoice.outstanding_balance).toLocaleString()}</p><p className="text-xs text-slate-500">Outstanding</p></div>
                    </div>
                  </button>
                ))}
                {(invoices.data || []).filter((invoice) => Number(invoice.outstanding_balance) > 0).length === 0 &&
                  <p className="rounded-xl bg-slate-50 p-6 text-center text-sm text-slate-500">There are no outstanding invoices.</p>}
              </div>
            )}
          </section>

          <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
            {!selected ? (
              <div className="text-center text-sm text-slate-500"><ReceiptText className="mx-auto h-8 w-8 text-slate-300" /><p className="mt-3">Select an invoice to continue.</p></div>
            ) : (
              <form onSubmit={submit}>
                <p className="text-xs font-semibold uppercase tracking-widest text-[#9a742f]">Payment summary</p>
                <h2 className="mt-2 font-bold">{selected.description}</h2>
                <dl className="mt-4 space-y-2 text-sm"><div className="flex justify-between gap-3"><dt className="text-slate-500">Invoice</dt><dd className="font-medium">{selected.invoice_number}</dd></div><div className="flex justify-between gap-3"><dt className="text-slate-500">Outstanding</dt><dd className="font-bold">KES {Number(selected.outstanding_balance).toLocaleString()}</dd></div></dl>
                {!confirming ? (
                  <button type="button" onClick={() => setConfirming(true)} className="mt-5 w-full rounded-lg bg-[#0b1f33] px-4 py-3 text-sm font-bold text-white">Confirm payment details</button>
                ) : (
                  <div className="mt-5">
                    <label className="block text-sm font-semibold">M-Pesa phone number
                      <div className="relative mt-2"><Smartphone className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" /><input required value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="0712 345 678" className="w-full rounded-lg border border-slate-200 py-3 pl-10 pr-3 text-base outline-none focus:border-[#b58a39] sm:text-sm" /></div>
                    </label>
                    <button disabled={busy} className="mt-4 w-full rounded-lg bg-[#d9a441] px-4 py-3 text-sm font-bold text-[#071d49] disabled:opacity-60">{busy ? "Sending prompt…" : "PAY WITH M-PESA"}</button>
                    <button type="button" onClick={() => setConfirming(false)} className="mt-2 w-full py-2 text-sm font-semibold text-slate-500">Edit payment</button>
                  </div>
                )}
              </form>
            )}
          </aside>
        </div>

        {message && <div className="mt-5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-800">{message}</div>}

        {active && (
          (() => {
            const meta = statusMeta(active.transaction_status);
            const Icon = meta.Icon;
            return <div className={"mt-5 flex items-start gap-3 rounded-xl border px-4 py-4 " + meta.cls}><Icon className="mt-0.5 h-5 w-5" /><div><p className="font-bold">{meta.label}</p><p className="mt-1 text-xs">Reference: {active.payment_reference}</p>{active.mpesa_receipt_number && <p className="mt-1 text-xs">M-Pesa receipt: {active.mpesa_receipt_number}</p>}</div></div>;
          })()
        )}

        <section className="mt-8 overflow-hidden rounded-2xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold">Payment history</h2></div>
          {(payments.data || []).length === 0 ? <p className="px-5 py-8 text-center text-sm text-slate-500">No payments yet.</p> :
            <div className="divide-y divide-slate-100">
              {(payments.data || []).map((payment) => {
                const meta = statusMeta(payment.transaction_status);
                return (
                  <article key={payment.id} className="grid gap-3 px-5 py-4 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-center">
                    <div><p className="font-semibold">KES {Number(payment.amount).toLocaleString()}</p><p className="mt-1 text-xs text-slate-500">{payment.payment_reference} · {new Date(payment.created_at).toLocaleString()}</p></div>
                    <span className={"w-fit rounded-full border px-3 py-1 text-xs font-bold " + meta.cls}>{meta.label}</span>
                    {payment.transaction_status === "SUCCESSFUL" &&
                      <button onClick={() => void downloadReceipt(payment.id)} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 px-3 py-2 text-xs font-bold text-slate-700"><Download className="h-4 w-4" />Receipt</button>}
                  </article>
                );
              })}
            </div>}
        </section>
      </div>
    </main>
  );
}
