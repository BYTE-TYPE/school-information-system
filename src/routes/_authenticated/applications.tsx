import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { logSchoolActivity } from "@/lib/school-activity";
import { ArrowLeft, Building2, CheckCircle2, GraduationCap, Info, Send, UserRound } from "lucide-react";

export const Route = createFileRoute("/_authenticated/applications")({
  head: () => ({
    meta: [
      { title: "Student applications — DSAMS" },
      { name: "description", content: "Apply for student registration and track your DSAMS applications." },
      { property: "og:title", content: "Student applications — DSAMS" },
      { property: "og:description", content: "Apply for student registration and track your DSAMS applications." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: StudentApplicationsPage,
});

type School = {
  id: string;
  name: string;
  county: string;
  category: string;
  code: string;
};

type Application = {
  id: string;
  studentName: string;
  admissionType: string;
  grade: string;
  age: string;
  county: string;
  schools: string[];
  submittedAt: string;
  status: "Processing";
};

const DEMO_SCHOOLS: School[] = [
  { id: "gendia", name: "Gendia Boys High School", county: "Homa Bay", category: "County", code: "DEMO-GENDIA" },
  { id: "nairobi", name: "Nairobi School", county: "Nairobi", category: "National", code: "DEMO-NBO" },
  { id: "moi-girls", name: "Moi Girls High School", county: "Nairobi", category: "National", code: "DEMO-MOI" },
];

const APPLICATIONS_KEY = "dsams_parent_applications_v1";
const NOTIFICATIONS_KEY = "dsams_parent_notifications_v1";

function readApplications(): Application[] {
  try {
    return JSON.parse(localStorage.getItem(APPLICATIONS_KEY) || "[]");
  } catch {
    return [];
  }
}

function StudentApplicationsPage() {
  const navigate = useNavigate();
  const [applications, setApplications] = useState<Application[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [studentName, setStudentName] = useState("");
  const [grade, setGrade] = useState("Grade 10");
  const [admissionType, setAdmissionType] = useState("Senior School Placement");
  const [age, setAge] = useState("");
  const [county, setCounty] = useState("Homa Bay");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setApplications(readApplications());
  }, []);

  function toggleSchool(id: string) {
    setSelected((current) =>
      current.includes(id) ? current.filter((item) => item !== id) : [...current, id]
    );
  }

  async function submitApplication(event: FormEvent) {
    event.preventDefault();
    if (!studentName.trim() || !age.trim() || selected.length === 0) {
      setMessage("Complete the learner details and select at least one school.");
      return;
    }

    const application: Application = {
      id: `APP-${Date.now().toString(36).toUpperCase()}`,
      studentName: studentName.trim(),
      admissionType,
      grade,
      age: age.trim(),
      county,
      schools: selected,
      submittedAt: new Date().toISOString(),
      status: "Processing",
    };

    const next = [application, ...readApplications()].slice(0, 100);
    localStorage.setItem(APPLICATIONS_KEY, JSON.stringify(next));
    void logSchoolActivity("application_submitted", `${application.studentName} — ${application.grade}`);

    const notification = {
      id: `NTF-${Date.now().toString(36).toUpperCase()}`,
      title: "Applications submitted",
      body: `Your applications for ${application.studentName} are being processed. We will notify you when there is an update.`,
      createdAt: application.submittedAt,
      unread: true,
    };
    const previousNotifications = (() => {
      try {
        return JSON.parse(localStorage.getItem(NOTIFICATIONS_KEY) || "[]");
      } catch {
        return [];
      }
    })();
    localStorage.setItem(NOTIFICATIONS_KEY, JSON.stringify([notification, ...previousNotifications].slice(0, 100)));

    setApplications(next);
    setSelected([]);
    setStudentName("");
    setAge("");
    setMessage(`${application.id}: Application submitted to ${application.schools.length} school(s). Please wait while it is being processed.`);
  }

  return (
    <main className="min-h-screen bg-[#f3f5f7] text-slate-950">
      <header className="border-b border-slate-200/80 bg-white">
        <div className="mx-auto grid max-w-6xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-4 sm:flex sm:justify-between sm:px-5 md:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <div className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-[#0b1f33] text-[#e6b85a]"><GraduationCap className="h-5 w-5" /></div>
            <div className="min-w-0"><p className="text-xs font-semibold uppercase tracking-[0.16em] text-slate-400">DSAMS</p><p className="truncate font-bold">Student applications</p></div>
          </div>
          <button type="button" onClick={() => navigate({ to: "/app" })} className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50">
            <ArrowLeft className="h-4 w-4" /> <span className="hidden sm:inline">Back to workspace</span><span className="sm:hidden">Back</span>
          </button>
        </div>
      </header>

      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-5 sm:py-8 md:px-8 md:py-10">
        <div className="mb-7">
          <p className="text-sm font-semibold text-[#9a742f]">Parent portal</p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight sm:text-3xl">Apply for student registration</h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">Create an application, choose preferred schools and track submission status.</p>
        </div>

        <div className="mb-6 flex gap-3 rounded-xl border border-[#e5cf9b] bg-[#fffaf0] px-4 py-3 text-sm text-[#655327]">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-[#a67b2e]" />
          <p><b className="font-semibold">Demonstration registry:</b> The school list will become live when the registered-school database is connected. Use fictional details only.</p>
        </div>

        <form onSubmit={submitApplication} className="grid gap-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-[0_12px_40px_rgba(15,23,42,.06)] md:grid-cols-2 md:p-7">
          <div>
            <div className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-4"><div className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-600"><UserRound className="h-4 w-4" /></div><div><h2 className="font-bold">Learner details</h2><p className="text-xs text-slate-500">Primary application information</p></div></div>
            <div className="space-y-4">
            <label className="block text-sm font-semibold text-slate-700">Learner name
              <input required value={studentName} onChange={(e) => setStudentName(e.target.value)} placeholder="Enter full name" className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base outline-none sm:text-sm transition focus:border-[#b58a39] focus:ring-4 focus:ring-[#d9a441]/10" />
            </label>
            <label className="block text-sm font-semibold text-slate-700">Application type
              <select value={admissionType} onChange={(e) => setAdmissionType(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base outline-none sm:text-sm focus:border-[#b58a39] focus:ring-4 focus:ring-[#d9a441]/10"><option>Senior School Placement</option><option>Transfer to another school</option><option>New admission</option></select>
            </label>
            <label className="block text-sm font-semibold text-slate-700">Current grade / level
              <select value={grade} onChange={(e) => setGrade(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-base outline-none sm:text-sm focus:border-[#b58a39] focus:ring-4 focus:ring-[#d9a441]/10"><option>Grade 9</option><option>Grade 10</option><option>Grade 11</option><option>Grade 12</option></select>
            </label>
            <div className="grid gap-3 min-[380px]:grid-cols-2">
              <label className="block text-sm font-semibold text-slate-700">Age<input required min="1" max="30" type="number" value={age} onChange={(e) => setAge(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base outline-none sm:text-sm focus:border-[#b58a39] focus:ring-4 focus:ring-[#d9a441]/10" /></label>
              <label className="block text-sm font-semibold text-slate-700">Preferred county<input value={county} onChange={(e) => setCounty(e.target.value)} className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2.5 text-base outline-none sm:text-sm focus:border-[#b58a39] focus:ring-4 focus:ring-[#d9a441]/10" /></label>
            </div>
            </div>
          </div>

          <div>
            <div className="mb-5 flex items-center gap-3 border-b border-slate-100 pb-4"><div className="grid h-9 w-9 place-items-center rounded-lg bg-slate-100 text-slate-600"><Building2 className="h-4 w-4" /></div><div><h2 className="font-bold">Preferred schools</h2><p className="text-xs text-slate-500">Select one or more options</p></div></div>
            <div className="space-y-3">
              {DEMO_SCHOOLS.map((school) => {
                const checked = selected.includes(school.id);
                return (
                  <label key={school.id} className={"flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition " + (checked ? "border-[#b58a39] bg-[#fffaf0] ring-2 ring-[#d9a441]/10" : "border-slate-200 hover:border-slate-300 hover:bg-slate-50")}>
                    <input type="checkbox" checked={checked} onChange={() => toggleSchool(school.id)} className="mt-1 h-4 w-4 accent-[#9a742f]" />
                    <span><b className="block text-sm">{school.name}</b><span className="mt-1 block text-xs text-slate-500">{school.category} · {school.county} · {school.code}</span></span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="md:col-span-2">
            {message && <p className="mb-4 flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700"><CheckCircle2 className="h-4 w-4 text-emerald-600" />{message}</p>}
            <button type="submit" className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0b1f33] px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-slate-900/10 transition hover:bg-[#12314f] md:w-auto"><Send className="h-4 w-4" />Submit applications</button>
          </div>
        </form>

        <section className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-[0_12px_40px_rgba(15,23,42,.04)]">
          <div className="border-b border-slate-100 px-5 py-4 md:px-7"><h2 className="font-bold">Your submitted applications</h2></div>
          {applications.length === 0 ? (
            <div className="px-5 py-10 text-center"><div className="mx-auto grid h-11 w-11 place-items-center rounded-full bg-slate-100 text-slate-400"><GraduationCap className="h-5 w-5" /></div><p className="mt-3 text-sm text-slate-500">No applications submitted yet.</p></div>
          ) : (
            <div className="divide-y divide-slate-100">
              {applications.map((application) => (
                <article key={application.id} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 md:px-7">
                  <div><b className="text-sm">{application.studentName}</b><p className="mt-1 text-xs text-slate-500">{application.id} · {application.grade} · {application.schools.length} school(s)</p></div>
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff5d9] px-3 py-1.5 text-xs font-bold text-[#75551c]"><span className="h-1.5 w-1.5 rounded-full bg-[#b58a39]" />Processing</span>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
