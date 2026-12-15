import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, ShieldCheck } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/payment-monitor")({
  component: PaymentMonitorPage,
});

function PaymentMonitorPage() {
  const navigate = useNavigate();
  const monitor = useQuery({
    queryKey: ["platform-payment-monitor"],
    queryFn: async () => {
      const { data: admin } = await supabase.from("platform_admins").select("user_id").maybeSingle();
      if (!admin) return { authorised: false, schools: [], payments: [] };
      const [schools, payments] = await Promise.all([
        supabase.from("schools").select("id,name"),
        supabase.from("payments").select("id,school_id,payment_reference,mpesa_receipt_number,amount,transaction_status,created_at").order("created_at", { ascending: false }).limit(500),
      ]);
      return { authorised: true, schools: schools.data ?? [], payments: payments.data ?? [] };
    },
  });

  if (monitor.isLoading) return <main className="grid min-h-screen place-items-center bg-slate-50 text-sm text-slate-500">Loading payment monitor…</main>;
  if (!monitor.data?.authorised) return (
    <main className="grid min-h-screen place-items-center bg-slate-50 p-6 text-center">
      <div><ShieldCheck className="mx-auto h-10 w-10 text-slate-400" /><h1 className="mt-3 text-xl font-bold">Platform access required</h1><button onClick={() => navigate({ to: "/app" })} className="mt-5 rounded-lg bg-[#0b1f33] px-4 py-2 text-sm font-semibold text-white">Back to workspace</button></div>
    </main>
  );

  const payments = monitor.data.payments as Array<{ id: string; school_id: string; payment_reference: string; mpesa_receipt_number: string | null; amount: number; transaction_status: string; created_at: string }>;
  const schoolNames = new Map((monitor.data.schools as Array<{ id: string; name: string }>).map((school) => [school.id, school.name]));
  const confirmed = payments.filter((payment) => payment.transaction_status === "SUCCESSFUL");
  const total = confirmed.reduce((sum, payment) => sum + Number(payment.amount), 0);
  const counts = (status: string) => payments.filter((payment) => payment.transaction_status === status).length;

  return (
    <main className="min-h-screen bg-[#f3f5f7]">
      <header className="border-b-4 border-[#d9a441] bg-[#0b1f33] text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div><p className="text-xs font-semibold uppercase tracking-widest text-[#e6b85a]">DSAMS</p><p className="font-bold">Platform payment monitoring</p></div>
          <button onClick={() => navigate({ to: "/app" })} className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-3 py-2 text-sm"><ArrowLeft className="h-4 w-4" />Workspace</button>
        </div>
      </header>
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
          {[["Confirmed", `KES ${total.toLocaleString()}`], ["Transactions", payments.length], ["Pending", counts("PENDING") + counts("PROCESSING")], ["Failed", counts("FAILED")], ["Reversed", counts("REVERSED")]].map(([label, value]) =>
            <div key={label} className="rounded-xl border border-slate-200 bg-white p-4"><p className="text-xs text-slate-500">{label}</p><p className="mt-1 text-xl font-bold text-[#0b1f33]">{value}</p></div>)}
        </div>
        <section className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-100 px-5 py-4"><h2 className="font-bold">Recent platform transactions</h2></div>
          {payments.length === 0 ? <p className="p-8 text-center text-sm text-slate-500">No payment activity.</p> :
            <div className="divide-y divide-slate-100">
              {payments.map((payment) => (
                <article key={payment.id} className="grid gap-2 px-5 py-4 text-sm sm:grid-cols-[1fr_1fr_auto] sm:items-center">
                  <div><p className="font-semibold">{schoolNames.get(payment.school_id) || "Unknown school"}</p><p className="text-xs text-slate-500">{payment.payment_reference}</p></div>
                  <div><p className="font-semibold">KES {Number(payment.amount).toLocaleString()}</p><p className="text-xs text-slate-500">{payment.mpesa_receipt_number || "No Safaricom receipt"} · {new Date(payment.created_at).toLocaleString()}</p></div>
                  <span className="w-fit rounded-full bg-slate-100 px-3 py-1 text-xs font-bold">{payment.transaction_status}</span>
                </article>
              ))}
            </div>}
        </section>
      </div>
    </main>
  );
}
