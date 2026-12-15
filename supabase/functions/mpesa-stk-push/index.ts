import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { darajaAccessToken, darajaPassword, darajaTimestamp, darajaBase } from "../_shared/daraja.ts";

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const authHeader = req.headers.get("Authorization");
    if (!authHeader) return json({ error: "Authentication required" }, 401);

    const body = await req.json();
    if (!body.invoice_id || typeof body.invoice_id !== "string") {
      return json({ error: "invoice_id is required" }, 400);
    }
    if (!body.phone || typeof body.phone !== "string") {
      return json({ error: "phone is required" }, 400);
    }
    const idempotencyKey = req.headers.get("x-idempotency-key") ||
      (typeof body.idempotency_key === "string" ? body.idempotency_key : crypto.randomUUID());

    const userClient = createClient(supabaseUrl, Deno.env.get("SUPABASE_ANON_KEY")!, {
      global: { headers: { Authorization: authHeader } },
    });
    const { data: userData, error: userError } = await userClient.auth.getUser();
    if (userError || !userData.user) return json({ error: "Invalid session" }, 401);

    const service = createClient(supabaseUrl, serviceKey);
    const { data: paymentId, error: rpcError } = await userClient.rpc("initiate_mpesa_payment", {
      p_invoice_id: body.invoice_id,
      p_phone: body.phone,
      p_idempotency_key: idempotencyKey,
    }, { head: false });
    if (rpcError || !paymentId) return json({ error: rpcError?.message || "Could not initiate payment" }, 400);

    const { data: payment } = await service
      .from("payments").select("*, invoices(invoice_number, description, school_id)")
      .eq("id", paymentId).single();
    if (!payment) return json({ error: "Payment record unavailable" }, 500);

    const config = await darajaAccessToken();
    const timestamp = darajaTimestamp();
    const stkResponse = await fetch(`${darajaBase(config.config.environment)}/mpesa/stkpush/v1/processrequest`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${config.accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        BusinessShortCode: config.config.shortcode,
        Password: darajaPassword(config.config.shortcode, config.config.passkey, timestamp),
        Timestamp: timestamp,
        TransactionType: "CustomerPayBillOnline",
        Amount: Math.round(payment.amount),
        PartyA: payment.phone_number,
        PartyB: config.config.shortcode,
        PhoneNumber: payment.phone_number,
        CallBackURL: config.config.callbackUrl,
        AccountReference: payment.invoices?.invoice_number || payment.payment_reference,
        TransactionDesc: payment.invoices?.description || "DSAMS payment",
      }),
    });
    const stkBody = await stkResponse.json();
    if (!stkResponse.ok || !stkBody.CheckoutRequestID) {
      await service.from("payments").update({
        transaction_status: "FAILED",
        result_code: stkBody.errorCode ? Number(stkBody.errorCode) : null,
        result_description: stkBody.errorMessage || "STK Push request failed",
        updated_at: new Date().toISOString(),
      }).eq("id", paymentId);
      await service.from("payment_audit_logs").insert({
        school_id: payment.school_id,
        payment_id: paymentId,
        invoice_id: payment.invoice_id,
        event: "STK_PUSH_FAILED",
        actor_user_id: userData.user.id,
        details: { response_code: stkBody.errorCode || null },
      });
      return json({ error: "Daraja rejected the STK Push request" }, 502);
    }

    await service.from("payments").update({
      merchant_request_id: stkBody.MerchantRequestID,
      checkout_request_id: stkBody.CheckoutRequestID,
      transaction_status: "PROCESSING",
      result_code: null,
      result_description: stkBody.ResponseDescription || "STK Push sent",
      updated_at: new Date().toISOString(),
    }).eq("id", paymentId);
    await service.from("payment_audit_logs").insert({
      school_id: payment.school_id,
      payment_id: paymentId,
      invoice_id: payment.invoice_id,
      event: "STK_PUSH_SUBMITTED",
      actor_user_id: userData.user.id,
      details: { merchant_request_id: stkBody.MerchantRequestID, checkout_request_id: stkBody.CheckoutRequestID },
    });

    return json({
      payment_id: paymentId,
      payment_reference: payment.payment_reference,
      status: "PROCESSING",
      merchant_request_id: stkBody.MerchantRequestID,
      checkout_request_id: stkBody.CheckoutRequestID,
      response_description: stkBody.ResponseDescription,
      customer_message: stkBody.CustomerMessage,
    });
  } catch (error) {
    return json({ error: error instanceof Error ? error.message : "Payment initiation failed" }, 500);
  }
});
