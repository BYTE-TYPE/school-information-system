# DSAMS M-Pesa Integration Technical Report

## Existing components reused

- Existing Supabase auth, TanStack authenticated route guard, and school membership model.
- Existing `schools` and `school_members` tables and school admin portal.
- Existing DSAMS branding, workspace shell, application route, and school activity mechanism.
- Existing Lucide icon system and Tailwind styling.

## New components created

- `/payments` parent financial payment page.
- `/payment-monitor` platform-wide payment monitoring route.
- Finance summary and payment access cards in the existing school admin portal.
- Confirm-before-pay M-Pesa modal flow and status-aware payment history.
- M-Pesa receipt download integration.

## Database migration

- `supabase/migrations/20261215000000_mpesa_payments.sql`
- Adds student, parent-child link, invoice, payment, allocation, audit, receipt, notification, configuration and platform-admin structures.
- Uses numeric monetary fields, locking, idempotency keys, generated outstanding balances, duplicate receipt checks and RLS policies.

## Supabase Edge Functions

- `mpesa-auth`: verifies M-Pesa credential configuration without exposing secrets or access tokens.
- `mpesa-stk-push`: authenticates the user, validates an invoice server-side, creates an idempotent pending payment and submits STK Push.
- `mpesa-callback`: processes Safaricom callbacks, independently queries status for successful callbacks and finalises records idempotently.
- `mpesa-query-status`: reconciles pending or unknown transactions through Daraja.

## Required Supabase secrets

- `MPESA_CONSUMER_KEY`
- `MPESA_CONSUMER_SECRET`
- `MPESA_SHORTCODE`
- `MPESA_PASSKEY`
- `MPESA_CALLBACK_URL`
- `MPESA_ENVIRONMENT`

`MPESA_ENVIRONMENT` must be `SANDBOX` or `PRODUCTION`. Supabase-provided `SUPABASE_URL`, `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are also required at runtime.

## Daraja configuration

- Sandbox OAuth: `https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials`
- Production OAuth: `https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials`
- STK Push uses the corresponding Daraja host and `/mpesa/stkpush/v1/processrequest`.
- Status query uses `/mpesa/stkpushquery/v1/query`.
- `MPESA_CALLBACK_URL` must be the deployed `mpesa-callback` function URL.

## Validation completed

- Production application build passes.
- Existing Vitest routing test passes.
- Secret and credential values are not included in frontend configuration or database values.

## Outstanding configuration and production steps

- Apply the migration to the target Supabase project.
- Add the GitHub Actions repository secret `SUPABASE_ACCESS_TOKEN` and repository variable `SUPABASE_PROJECT_REF=gjbhxppiufcpsjtaeqyl`, then run **Deploy Supabase Edge Functions** from the Actions page while on `main`.
- Deploy all four Edge Functions using the manual workflow; it does not apply database migrations or change M-Pesa secrets.
- Configure and test the six M-Pesa secrets in Supabase.
- Start in `SANDBOX`, register a public callback URL and run sandbox test numbers.
- Create parent/student and invoice records in Supabase.
- Seed finance-authorised school members and platform administrators where required.
- Test callback retries, cancellation, timeout, insufficient balance, duplicate submissions and duplicate callbacks.
- Do not enable production until all sandbox scenarios pass and a live Safaricom callback is verified.
