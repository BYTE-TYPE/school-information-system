import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { darajaAccessToken, darajaBase, darajaPassword, darajaTimestamp } from "../_shared/daraja.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);
  try {
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Authentication required" }, 401);
    const { payment_id, checkout_request_id } = await req.json();
    if (!payment_id && !checkout_request_id) {
      return json({ error: "payment_id or checkout_request_id is required" }, 400);
    }

    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: "Invalid session" }, 401);

    const service = createClient(supabaseUrl, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    let query = service.from("payments").select("*, invoices(invoice_number, description)");
    query = payment_id ? query.eq("id", payment_id) : query.eq("checkout_request_id", checkout_request_id);
    const { data: payment } = await query.maybeSingle();
    if (!payment) return json({ error: "Payment not found" }, 404);

    const { data: membership } = await service.from("school_members")
      .select("role").eq("school_id", payment.school_id).eq("user_id", userData.user.id).maybeSingle();
    const { data: link } = await service.from("parent_student_links")
      .select("id").eq("school_id", payment.school_id).eq("student_id", payment.student_id)
      .eq("parent_user_id", userData.user.id).maybeSingle();
    if (!link && !["admin", "finance"].includes(membership?.role || "")) {
      return json({ error: "Not authorised" }, 403);
    }
    if (!payment.checkout_request_id) return json({ status: payment.transaction_status });

    const daraja = await darajaAccessToken();
    const timestamp = darajaTimestamp();
    const response = await fetch(`${darajaBase(daraja.config.environment)}/mpesa/stkpushquery/v1/query`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${daraja.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: daraja.config.shortcode,
        Password: darajaPassword(daraja.config.shortcode, daraja.config.passkey, timestamp),
        Timestamp: timestamp,
        CheckoutRequestID: payment.checkout_request_id,
      }),
    });
    const result = await response.json();
    if (!response.ok) return json({ status: "PROCESSING", daraja_error: true });

    if (result.ResultCode === "0" || result.ResultCode === 0) {
      await service.from("payments").update({
        transaction_status: "PROCESSING",
        result_code: 0,
        result_description: "Daraja query confirmed processing; awaiting callback receipt",
        updated_at: new Date().toISOString(),
      }).eq("id", payment.id);
      return json({ status: "PROCESSING", verification: "AWAITING_RECEIPT" });
    }
    if (result.ResultCode !== undefined) {
      await service.rpc("confirm_mpesa_payment", {
        p_checkout_request_id: payment.checkout_request_id,
        p_mpesa_receipt_number: null,
        p_transaction_date: null,
        p_result_code: Number(result.ResultCode),
        p_result_description: result.ResultDesc || "Daraja status response",
        p_callback_amount: null,
        p_callback_phone: null,
        p_callback_payload: { query_status: result },
      });
      const { data: refreshed } = await service.from("payments")
        .select("transaction_status,result_code,result_description").eq("id", payment.id).maybeSingle();
      return json(refreshed || { status: "UNKNOWN" });
    }
    return json({ status: "PROCESSING", verification: "UNKNOWN" });
  } catch (error) {
    return json({ status: "PROCESSING", error: error instanceof Error ? error.message : "Query failed" }, 500);
  }
});
