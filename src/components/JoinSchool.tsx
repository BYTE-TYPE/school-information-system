import { useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/integrations/supabase/client";
import { logSchoolActivity } from "@/lib/school-activity";

export function JoinSchool() {
  const [member, setMember] = useState<boolean | null>(null);
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [role, setRole] = useState<"teacher" | "student">("student");
  const [msg, setMsg] = useState("");

  useEffect(() => {
    void supabase.from("school_members").select("school_id").limit(1).then(({ data }) => setMember(!!data?.length));
  }, []);

  async function join(e: FormEvent) {
    e.preventDefault();
    setMsg("");
    const { error } = await supabase.rpc("join_school", { _code: code, _role: role });
    if (error) { setMsg(error.message.includes("not found") ? "That school code was not found." : "Could not join. Try again."); return; }
    setMember(true);
    setOpen(false);
    void logSchoolActivity("joined", `Joined as ${role}`);
  }

  if (member !== false) return null;
  return (
    <div className="relative min-w-0 flex-1 sm:flex-none">
      <button onClick={() => setOpen(!open)} className="min-h-11 w-full rounded-lg bg-white px-1 py-2 text-[11px] font-semibold leading-tight text-[#0b1f33] shadow-lg ring-1 ring-[#d9a441] sm:min-h-0 sm:rounded-full sm:px-4 sm:text-sm"><span className="sm:hidden">Join school</span><span className="hidden sm:inline">Join my school</span></button>
      {open && (
        <form onSubmit={join} className="absolute bottom-14 right-0 z-30 w-[min(18rem,calc(100vw-1rem))] space-y-3 rounded-xl border border-slate-200 bg-white p-4 text-sm shadow-2xl sm:bottom-12 sm:w-72">
          <p className="font-semibold text-slate-900">Enter the code from your school admin</p>
          <input aria-label="School code" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="e.g. 4F9A2C" className="min-h-11 w-full rounded-lg border border-slate-200 px-3 py-2 text-base uppercase sm:text-sm" />
          <select aria-label="I am a" value={role} onChange={(e) => setRole(e.target.value as "teacher" | "student")} className="min-h-11 w-full rounded-lg border border-slate-200 px-3 py-2 text-base sm:text-sm">
            <option value="student">Student</option>
            <option value="teacher">Teacher</option>
          </select>
          <button className="min-h-11 w-full rounded-lg bg-[#0b1f33] py-2 font-semibold text-white">Join</button>
          {msg && <p className="text-xs text-red-600">{msg}</p>}
        </form>
      )}
    </div>
  );
}
