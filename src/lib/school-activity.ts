import { supabase } from "@/integrations/supabase/client";

/** Records an activity row for every school the signed-in user belongs to. */
export async function logSchoolActivity(kind: string, detail = ""): Promise<void> {
  try {
    const { data: auth } = await supabase.auth.getSession();
    const user = auth.session?.user;
    if (!user) return;
    const { data: rows } = await supabase.from("school_members").select("school_id").eq("user_id", user.id);
    if (!rows?.length) return;
    await supabase.from("school_activity").insert(
      rows.map((r) => ({ school_id: r.school_id, user_id: user.id, actor_email: user.email ?? "", kind, detail: detail.slice(0, 300) })),
    );
  } catch {
    // Activity logging must never break the user's action.
  }
}
