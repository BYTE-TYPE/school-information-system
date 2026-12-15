import { createClient } from "npm:@supabase/supabase-js@2";
import { corsHeaders, json } from "../_shared/cors.ts";
import { darajaAccessToken, darajaBase, darajaPassword, darajaTimestamp } from "../_shared/daraja.ts";
import { simpleReceiptPdf } from "../_shared/receipt.ts";

function callbackMetadata(payload: any) {
  const items = payload?.Body?.stkCallback?.CallbackMetadata?.Item || [];
  const values: Record<string, unknown> = {};
  for (const item of items) {
    if (item?.Name) values[item.Name] = item.Value;
  }
  return values;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "Method not allowed" }, 405);

  try {
    const payload = await req.json();
    const callback = payload?.Body?.stkCallback;
    if (!callback || typeof callback.CheckoutRequestID !== "string") {
      await logRejected(payload);
      return json({ ResultCode: 0, ResultDesc: "Accepted for reconciliation" });
    }

    const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: payment } = await service
      .from("payments").select("*, invoices(*)")
      .eq("checkout_request_id", callback.CheckoutRequestID).maybeSingle();
    if (!payment) {
      await logRejected(payload);
      return json({ ResultCode: 0, ResultDesc: "Accepted" });
    }

    await service.from("payment_audit_logs").insert({
      school_id: payment.school_id,
      payment_id: payment.id,
      invoice_id: payment.invoice_id,
      event: "CALLBACK_RECEIVED",
      details: {
        result_code: callback.ResultCode,
        merchant_request_id: callback.MerchantRequestID,
      },
    });

    const metadata = callbackMetadata(payload);
    const callbackReceipt = typeof metadata.MpesaReceiptNumber === "string"
      ? metadata.MpesaReceiptNumber : null;
    const callbackAmount = typeof metadata.Amount === "number"
      ? Number(metadata.Amount) : null;
    const callbackPhone = typeof metadata.PhoneNumber === "string"
      ? String(metadata.PhoneNumber) : null;
    const transactionDate = typeof metadata.TransactionDate === "number"
      ? String(metadata.TransactionDate) : null;

    if (Number(callback.ResultCode) === 0) {
      let verified = false;
      let verifiedReceipt = callbackReceipt;
      let verifiedAmount = callbackAmount;
      let verifiedPhone = callbackPhone;

      try {
        const daraja = await darajaAccessToken();
        const timestamp = darajaTimestamp();
        const queryResponse = await fetch(
          `${darajaBase(daraja.config.environment)}/mpesa/stkpushquery/v1/query`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${daraja.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              BusinessShortCode: daraja.config.shortcode,
              Password: darajaPassword(daraja.config.shortcode, daraja.config.passkey, timestamp),
              Timestamp: timestamp,
              CheckoutRequestID: callback.CheckoutRequestID,
            }),
          },
        );
        const query = await queryResponse.json();
        if (query.ResponseCode === "0" && Number(query.ResultCode) === 0) {
          verified = true;
        }
      } catch {
        verified = false;
      }

      if (verified && verifiedReceipt) {
        const { data: result, error } = await service.rpc("confirm_mpesa_payment", {
          p_checkout_request_id: callback.CheckoutRequestID,
          p_mpesa_receipt_number: verifiedReceipt,
          p_transaction_date: transactionDate,
          p_result_code: 0,
          p_result_description: callback.ResultDesc,
          p_callback_amount: verifiedAmount,
          p_callback_phone: verifiedPhone,
          p_callback_payload: payload,
        });
        if (error) {
          await service.from("payments").update({
            transaction_status: "PROCESSING",
            result_code: 0,
            result_description: "Verified by callback but awaiting safe reconciliation",
            callback_payload: payload,
            updated_at: new Date().toISOString(),
          }).eq("id", payment.id);
        } else {
          await createReceiptAndNotifications(service, payment, verifiedReceipt);
        }
      } else {
        await service.from("payments").update({
          transaction_status: "PROCESSING",
          result_code: 0,
          result_description: "Successful callback awaiting independent status verification",
          callback_payload: payload,
          updated_at: new Date().toISOString(),
        }).eq("id", payment.id);
        await service.from("payment_audit_logs").insert({
          school_id: payment.school_id,
          payment_id: payment.id,
          invoice_id: payment.invoice_id,
          event: "PAYMENT_MANUAL_REVIEW",
          details: { reason: "Callback success could not be independently verified" },
        });
      }
    } else {
      await service.rpc("confirm_mpesa_payment", {
        p_checkout_request_id: callback.CheckoutRequestID,
        p_mpesa_receipt_number: null,
        p_transaction_date: transactionDate,
        p_result_code: Number(callback.ResultCode),
        p_result_description: callback.ResultDesc,
        p_callback_amount: callbackAmount,
        p_callback_phone: callbackPhone,
        p_callback_payload: payload,
      });
      await createFailureNotifications(service, payment, callback.ResultDesc);
    }

    return json({ ResultCode: 0, ResultDesc: "Callback processed" });
  } catch (error) {
    console.error("M-Pesa callback processing error");
    return json({ ResultCode: 0, ResultDesc: "Accepted for reconciliation" });
  }
});

async function logRejected(payload: unknown) {
  const service = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  await service.from("payment_audit_logs").insert({
    event: "CALLBACK_REJECTED",
    details: { reason: "Unknown or malformed checkout request" },
  });
  void payload;
}

async function createReceiptAndNotifications(service: any, payment: any, receiptNumber: string) {
  const { data: receipt } = await service.from("payment_receipts")
    .select("*").eq("payment_id", payment.id).maybeSingle();
  if (receipt) {
    const { data: student } = await service.from("students")
      .select("full_name, admission_number").eq("id", payment.student_id).maybeSingle();
    const { data: school } = await service.from("schools")
      .select("name, county").eq("id", payment.school_id).maybeSingle();
    const pdf = simpleReceiptPdf([
      `School: ${school?.name || "DSAMS School"}`,
      `County: ${school?.county || ""}`,
      `Receipt: ${receipt.receipt_number}`,
      `Invoice: ${payment.invoices?.invoice_number || payment.invoice_id}`,
      `Student: ${student?.full_name || ""}`,
      `Admission: ${student?.admission_number || ""}`,
      `M-Pesa receipt: ${receiptNumber}`,
      `Amount: KES ${Number(payment.amount).toFixed(2)}`,
      `Outstanding: KES ${Number(receipt.remaining_balance).toFixed(2)}`,
      "Status: SUCCESSFUL",
    ]);
    const path = `${payment.school_id}/${payment.id}/${receipt.receipt_number}.pdf`;
    await service.storage.from("payment-receipts").upload(path, pdf, {
      contentType: "application/pdf",
      upsert: false,
    });
    await service.from("payment_receipts").update({ storage_path: path }).eq("id", receipt.id);
  }

  if (payment.parent_id) {
    await service.from("dsams_notifications").upsert({
      school_id: payment.school_id,
      user_id: payment.parent_id,
      kind: "PAYMENT_SUCCESSFUL",
      title: "Payment received",
      body: `Your M-Pesa payment of KES ${Number(payment.amount).toFixed(2)} was received successfully.`,
      payment_id: payment.id,
    }, { onConflict: "payment_id,user_id,kind" });
  }
  const { data: admins } = await service.from("school_members")
    .select("user_id").eq("school_id", payment.school_id).in("role", ["admin", "finance"]);
  for (const admin of admins || []) {
    await service.from("dsams_notifications").upsert({
      school_id: payment.school_id,
      user_id: admin.user_id,
      kind: "PAYMENT_SUCCESSFUL",
      title: "Payment confirmed",
      body: `A confirmed M-Pesa payment of KES ${Number(payment.amount).toFixed(2)} was received.`,
      payment_id: payment.id,
    }, { onConflict: "payment_id,user_id,kind" });
  }
}

async function createFailureNotifications(service: any, payment: any, description: string) {
  if (!payment.parent_id) return;
  await service.from("dsams_notifications").upsert({
    school_id: payment.school_id,
    user_id: payment.parent_id,
    kind: "PAYMENT_FAILED",
    title: "Payment not completed",
    body: description || "The M-Pesa payment could not be completed.",
    payment_id: payment.id,
  }, { onConflict: "payment_id,user_id,kind" });
}
