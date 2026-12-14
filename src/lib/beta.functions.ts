import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const SYSTEM_PROMPT =
  "You are Beta, the AI assistant built into DSAMS by Generali (Kenya National Edition), a school management system. Help school admins, teachers, parents and students with admissions, marks, results, timetables, documents and general school questions. Be clear, friendly and concise.";

export const listBetaMessages = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase
      .from("beta_chat_messages")
      .select("id, role, content, created_at")
      .eq("user_id", context.userId)
      .order("created_at", { ascending: true })
      .limit(200);
    if (error) throw new Error("Could not load chat history");
    return data ?? [];
  });

export const sendBetaMessage = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d) => z.object({ message: z.string().trim().min(1).max(4000) }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabase, userId } = context;
    const { error: insErr } = await supabase
      .from("beta_chat_messages")
      .insert({ user_id: userId, role: "user", content: data.message });
    if (insErr) throw new Error("Could not save your message");

    const { data: history } = await supabase
      .from("beta_chat_messages")
      .select("role, content")
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .limit(20);
    const messages = [
      { role: "system", content: SYSTEM_PROMPT },
      ...(history ?? []).reverse().map((m) => ({ role: m.role, content: m.content })),
    ];

    let reply = "";
    try {
      const { streamResponse } = await import("@lovable.dev/ai-gateway");
      const stream = await streamResponse({
        model: "openai/gpt-6-astra",
        instructions: SYSTEM_PROMPT,
        input: messages
          .filter((m) => m.role !== "system")
          .map((m) => ({ role: m.role as "user" | "assistant", content: m.content })),
      });
      for await (const ev of stream) {
        if (ev.type === "response.output_text.delta") reply += ev.delta;
      }
    } catch (e) {
      console.error("AI gateway error", e);
      const code = (e as { httpStatus?: number }).httpStatus;
      return { reply: "", error: code === 429 ? "Beta is busy. Try again shortly." : code === 402 ? "Beta is out of AI credit." : "Beta could not answer right now." };
    }
    reply = reply.trim() || "(no reply)";
    await supabase.from("beta_chat_messages").insert({ user_id: userId, role: "assistant", content: reply });
    return { reply, error: null as string | null };
  });
