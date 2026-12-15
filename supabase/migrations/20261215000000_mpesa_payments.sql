create extension if not exists pgcrypto;

create table if not exists public.platform_admins (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);

create table if not exists public.students (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  admission_number text not null,
  full_name text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, admission_number)
);

create table if not exists public.parent_student_links (
  id uuid primary key default gen_random_uuid(),
  parent_user_id uuid not null references auth.users(id) on delete cascade,
  student_id uuid not null references public.students(id) on delete cascade,
  school_id uuid not null references public.schools(id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (parent_user_id, student_id)
);

create table if not exists public.invoices (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid references public.students(id) on delete restrict,
  invoice_number text not null,
  description text not null,
  category text not null default 'SCHOOL_FEES',
  total_amount numeric(14,2) not null check (total_amount >= 0),
  amount_paid numeric(14,2) not null default 0 check (amount_paid >= 0),
  outstanding_balance numeric(14,2) generated always as (total_amount - amount_paid) stored,
  due_date date,
  invoice_status text not null default 'UNPAID'
    check (invoice_status in ('UNPAID','PART_PAID','PAID','VOID','OVERDUE')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, invoice_number),
  check (amount_paid <= total_amount)
);

create table if not exists public.payments (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  student_id uuid references public.students(id) on delete restrict,
  parent_id uuid references auth.users(id) on delete restrict,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  payment_reference text not null unique,
  idempotency_key text,
  amount numeric(14,2) not null check (amount > 0),
  currency text not null default 'KES',
  payment_method text not null default 'MPESA_STK_PUSH',
  phone_number text not null,
  merchant_request_id text,
  checkout_request_id text,
  mpesa_receipt_number text,
  transaction_date text,
  transaction_status text not null default 'PENDING'
    check (transaction_status in ('PENDING','PROCESSING','SUCCESSFUL','FAILED','CANCELLED','EXPIRED','REVERSED')),
  result_code integer,
  result_description text,
  callback_payload jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (school_id, idempotency_key)
);

create table if not exists public.payment_allocations (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  payment_id uuid not null references public.payments(id) on delete restrict,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  amount numeric(14,2) not null check (amount > 0),
  created_at timestamptz not null default now(),
  unique (payment_id, invoice_id)
);

create table if not exists public.payment_audit_logs (
  id uuid primary key default gen_random_uuid(),
  school_id uuid references public.schools(id) on delete cascade,
  payment_id uuid references public.payments(id) on delete restrict,
  invoice_id uuid references public.invoices(id) on delete restrict,
  event text not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.payment_receipts (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  payment_id uuid not null unique references public.payments(id) on delete restrict,
  invoice_id uuid not null references public.invoices(id) on delete restrict,
  receipt_number text not null unique,
  mpesa_receipt_number text not null,
  remaining_balance numeric(14,2) not null,
  storage_path text,
  created_at timestamptz not null default now()
);

create table if not exists public.payment_configuration (
  school_id uuid primary key references public.schools(id) on delete cascade,
  environment text not null default 'SANDBOX'
    check (environment in ('SANDBOX','PRODUCTION')),
  integration_status text not null default 'DISABLED'
    check (integration_status in ('DISABLED','TESTING','ENABLED')),
  updated_at timestamptz not null default now(),
  updated_by uuid references auth.users(id)
);

create table if not exists public.dsams_notifications (
  id uuid primary key default gen_random_uuid(),
  school_id uuid not null references public.schools(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  payment_id uuid references public.payments(id) on delete restrict,
  is_read boolean not null default false,
  created_at timestamptz not null default now(),
  unique (payment_id, user_id, kind)
);

create index if not exists idx_students_school on public.students(school_id);
create index if not exists idx_parent_links_parent on public.parent_student_links(parent_user_id);
create index if not exists idx_invoices_school_status on public.invoices(school_id, invoice_status);
create index if not exists idx_invoices_student on public.invoices(student_id);
create index if not exists idx_payments_school_created on public.payments(school_id, created_at desc);
create index if not exists idx_payments_checkout on public.payments(checkout_request_id);
create index if not exists idx_payments_receipt on public.payments(mpesa_receipt_number);
create index if not exists idx_payments_status on public.payments(transaction_status);
create index if not exists idx_audit_payment on public.payment_audit_logs(payment_id, created_at);
create unique index if not exists idx_payments_unique_mpesa_receipt
  on public.payments(mpesa_receipt_number)
  where mpesa_receipt_number is not null;

create or replace function public.is_platform_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.platform_admins p where p.user_id = auth.uid());
$$;

create or replace function public.is_school_finance_user(_school_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_platform_admin() or exists (
    select 1 from public.school_members sm
    where sm.school_id = _school_id
      and sm.user_id = auth.uid()
      and sm.role in ('admin','finance')
  );
$$;

create or replace function public.can_view_student_financials(_school_id uuid, _student_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_school_finance_user(_school_id) or exists (
    select 1 from public.parent_student_links l
    where l.school_id = _school_id
      and l.student_id = _student_id
      and l.parent_user_id = auth.uid()
  );
$$;

create or replace function public.initiate_mpesa_payment(
  p_invoice_id uuid,
  p_phone text,
  p_idempotency_key text
) returns uuid language plpgsql security definer set search_path = public as $$
declare
  v_invoice public.invoices%rowtype;
  v_existing uuid;
  v_existing_invoice_id uuid;
  v_phone text;
  v_ref text;
  v_payment_id uuid;
begin
  if auth.uid() is null then raise exception 'Authentication required'; end if;
  if nullif(trim(p_phone), '') is null then raise exception 'Phone number is required'; end if;

  v_phone := regexp_replace(p_phone, '[^0-9]', '', 'g');
  if left(v_phone, 3) = '254' then v_phone := '254' || substr(v_phone, 4);
  elsif left(v_phone, 1) = '0' then v_phone := '254' || substr(v_phone, 2);
  elsif left(v_phone, 3) <> '254' then v_phone := '254' || v_phone;
  end if;
  if v_phone !~ '^2547[0-9]{8}$' and v_phone !~ '^2541[0-9]{8}$' then
    raise exception 'Invalid Kenyan mobile phone number';
  end if;

  select * into v_invoice from public.invoices where id = p_invoice_id for update;
  if not found then raise exception 'Invalid invoice'; end if;
  if v_invoice.invoice_status = 'PAID' or v_invoice.outstanding_balance <= 0 then
    raise exception 'Invoice is already fully paid';
  end if;
  if v_invoice.invoice_status = 'VOID' then raise exception 'Invoice is void'; end if;
  if not public.can_view_student_financials(v_invoice.school_id, v_invoice.student_id) then
    raise exception 'Not authorised for this invoice';
  end if;

  if nullif(trim(p_idempotency_key), '') is not null then
    select id into v_existing
    from public.payments
    where school_id = v_invoice.school_id
      and idempotency_key = trim(p_idempotency_key)
    limit 1;
    if v_existing is not null then
      select invoice_id into v_existing_invoice_id
      from public.payments where id = v_existing;
      if v_existing_invoice_id = v_invoice.id then
        return v_existing;
      end if;
      raise exception 'Idempotency key belongs to a different invoice';
    end if;
  end if;

  v_ref := 'DSAMS-' || to_char(now(), 'YYYYMMDD') || '-' ||
           upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

  insert into public.payments (
    school_id, student_id, parent_id, invoice_id, payment_reference,
    idempotency_key, amount, phone_number
  ) values (
    v_invoice.school_id, v_invoice.student_id, auth.uid(), v_invoice.id,
    v_ref, nullif(trim(p_idempotency_key), ''), v_invoice.outstanding_balance, v_phone
  ) returning id into v_payment_id;

  insert into public.payment_audit_logs (
    school_id, payment_id, invoice_id, event, actor_user_id, details
  ) values (
    v_invoice.school_id, v_payment_id, v_invoice.id, 'PAYMENT_INITIATED',
    auth.uid(), jsonb_build_object('phone_last_digits', right(v_phone, 4),
                                    'amount', v_invoice.outstanding_balance)
  );

  return v_payment_id;
end;
$$;

create or replace function public.confirm_mpesa_payment(
  p_checkout_request_id text,
  p_mpesa_receipt_number text,
  p_transaction_date text,
  p_result_code integer,
  p_result_description text,
  p_callback_amount numeric,
  p_callback_phone text,
  p_callback_payload jsonb
) returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_payment public.payments%rowtype;
  v_invoice public.invoices%rowtype;
  v_allocation numeric(14,2);
  v_receipt text;
  v_new_status text;
  v_callback_phone text;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'Only the payment backend may confirm transactions';
  end if;
  if nullif(trim(p_checkout_request_id), '') is null then
    raise exception 'Checkout request is required';
  end if;

  select * into v_payment
  from public.payments
  where checkout_request_id = p_checkout_request_id
  for update;
  if not found then raise exception 'Unknown checkout request'; end if;
  if v_payment.transaction_status = 'SUCCESSFUL' then
    return jsonb_build_object('payment_id', v_payment.id, 'status', 'SUCCESSFUL', 'duplicate', true);
  end if;

  if p_result_code = 0 then
    if nullif(trim(p_mpesa_receipt_number), '') is null then
      raise exception 'Successful callback lacks M-Pesa receipt';
    end if;
    if exists (
      select 1 from public.payments
      where mpesa_receipt_number = p_mpesa_receipt_number
        and id <> v_payment.id
    ) then
      raise exception 'Duplicate M-Pesa receipt reference';
    end if;
    if p_callback_amount is null or p_callback_amount <> v_payment.amount then
      raise exception 'Callback amount does not match the pending payment';
    end if;
    if p_callback_phone is null then
      raise exception 'Successful callback lacks the paying phone number';
    end if;
    v_callback_phone := regexp_replace(p_callback_phone, '[^0-9]', '', 'g');
    if left(v_callback_phone, 1) = '0' then
      v_callback_phone := '254' || substr(v_callback_phone, 2);
    elsif left(v_callback_phone, 3) <> '254' then
      v_callback_phone := '254' || v_callback_phone;
    end if;
    if v_callback_phone <> v_payment.phone_number then
      raise exception 'Callback phone does not match the pending payment';
    end if;

    select * into v_invoice from public.invoices where id = v_payment.invoice_id for update;
    v_allocation := least(v_payment.amount, v_invoice.outstanding_balance);
    if v_allocation <= 0 then
      raise exception 'Invoice already has no outstanding balance';
    end if;

    insert into public.payment_allocations (
      school_id, payment_id, invoice_id, amount
    ) values (
      v_payment.school_id, v_payment.id, v_payment.invoice_id, v_allocation
    ) on conflict (payment_id, invoice_id) do nothing;

    update public.invoices
    set amount_paid = amount_paid + v_allocation,
        invoice_status = case when amount_paid + v_allocation >= total_amount then 'PAID' else 'PART_PAID' end,
        updated_at = now()
    where id = v_payment.invoice_id;

    update public.payments
    set transaction_status = 'SUCCESSFUL',
        mpesa_receipt_number = p_mpesa_receipt_number,
        transaction_date = p_transaction_date,
        result_code = 0,
        result_description = coalesce(p_result_description, 'The service request is processed successfully'),
        callback_payload = coalesce(p_callback_payload, '{}'::jsonb),
        updated_at = now()
    where id = v_payment.id;

    v_receipt := 'RCP-' || to_char(now(), 'YYYYMMDD') || '-' ||
                 upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
    insert into public.payment_receipts (
      school_id, payment_id, invoice_id, receipt_number,
      mpesa_receipt_number, remaining_balance
    )
    select v_payment.school_id, v_payment.id, v_payment.invoice_id, v_receipt,
           p_mpesa_receipt_number, outstanding_balance
    from public.invoices where id = v_payment.invoice_id
    on conflict (payment_id) do nothing;

    insert into public.payment_audit_logs (
      school_id, payment_id, invoice_id, event, details
    ) values (
      v_payment.school_id, v_payment.id, v_payment.invoice_id, 'PAYMENT_CONFIRMED',
      jsonb_build_object('mpesa_receipt_number', p_mpesa_receipt_number,
                         'allocated_amount', v_allocation)
    );
  elsif p_result_code = 1032 then
    v_new_status := 'CANCELLED';
  elsif p_result_code = 1037 then
    v_new_status := 'EXPIRED';
  else
    v_new_status := 'FAILED';
  end if;

  if p_result_code <> 0 then
    update public.payments
    set transaction_status = v_new_status,
        result_code = p_result_code,
        result_description = p_result_description,
        callback_payload = coalesce(p_callback_payload, '{}'::jsonb),
        updated_at = now()
    where id = v_payment.id;

    insert into public.payment_audit_logs (
      school_id, payment_id, invoice_id, event, details
    ) values (
      v_payment.school_id, v_payment.id, v_payment.invoice_id,
      case v_new_status when 'CANCELLED' then 'PAYMENT_CANCELLED'
                        when 'EXPIRED' then 'PAYMENT_EXPIRED'
                        else 'PAYMENT_FAILED' end,
      jsonb_build_object('result_code', p_result_code,
                         'result_description', p_result_description)
    );
  end if;

  return jsonb_build_object(
    'payment_id', v_payment.id,
    'status', case when p_result_code = 0 then 'SUCCESSFUL' else v_new_status end,
    'duplicate', false
  );
end;
$$;

create or replace function public.update_mpesa_payment_status(
  p_checkout_request_id text,
  p_status text,
  p_result_code integer,
  p_result_description text
) returns void language plpgsql security definer set search_path = public as $$
declare v_payment public.payments%rowtype;
begin
  if coalesce(auth.jwt()->>'role', '') <> 'service_role' then
    raise exception 'Only the payment backend may update transactions';
  end if;
  if p_status not in ('PROCESSING','FAILED','CANCELLED','EXPIRED','REVERSED') then
    raise exception 'Invalid payment status';
  end if;
  select * into v_payment from public.payments
  where checkout_request_id = p_checkout_request_id for update;
  if not found then return; end if;
  if v_payment.transaction_status = 'SUCCESSFUL' then return; end if;

  update public.payments
  set transaction_status = p_status,
      result_code = p_result_code,
      result_description = p_result_description,
      updated_at = now()
  where id = v_payment.id;

  insert into public.payment_audit_logs (
    school_id, payment_id, invoice_id, event, details
  ) values (
    v_payment.school_id, v_payment.id, v_payment.invoice_id, p_status,
    jsonb_build_object('result_code', p_result_code,
                       'result_description', p_result_description)
  );
end;
$$;

alter table public.students enable row level security;
alter table public.parent_student_links enable row level security;
alter table public.invoices enable row level security;
alter table public.payments enable row level security;
alter table public.payment_allocations enable row level security;
alter table public.payment_audit_logs enable row level security;
alter table public.payment_receipts enable row level security;
alter table public.payment_configuration enable row level security;
alter table public.dsams_notifications enable row level security;
alter table public.platform_admins enable row level security;

create policy "finance read students" on public.students for select to authenticated
  using (public.can_view_student_financials(school_id, id));
create policy "admin manage students" on public.students for all to authenticated
  using (public.is_school_finance_user(school_id))
  with check (public.is_school_finance_user(school_id));

create policy "parent read own links" on public.parent_student_links for select to authenticated
  using (parent_user_id = auth.uid() or public.is_school_finance_user(school_id));

create policy "admin manage links" on public.parent_student_links for all to authenticated
  using (public.is_school_finance_user(school_id))
  with check (public.is_school_finance_user(school_id));

create policy "financial read invoices" on public.invoices for select to authenticated
  using (public.can_view_student_financials(school_id, student_id));
create policy "admin manage invoices" on public.invoices for all to authenticated
  using (public.is_school_finance_user(school_id))
  with check (public.is_school_finance_user(school_id));

create policy "financial read payments" on public.payments for select to authenticated
  using (parent_id = auth.uid() or public.is_school_finance_user(school_id));

create policy "financial read allocations" on public.payment_allocations for select to authenticated
  using (public.is_school_finance_user(school_id)
         or exists (select 1 from public.payments p where p.id = payment_id and p.parent_id = auth.uid()));

create policy "financial read audit" on public.payment_audit_logs for select to authenticated
  using (school_id is not null and public.is_school_finance_user(school_id));

create policy "financial read receipts" on public.payment_receipts for select to authenticated
  using (public.can_view_student_financials(school_id,
         (select i.student_id from public.invoices i where i.id = invoice_id)));

create policy "finance read config" on public.payment_configuration for select to authenticated
  using (public.is_school_finance_user(school_id));

create policy "read own notifications" on public.dsams_notifications for select to authenticated
  using (user_id = auth.uid());

create policy "platform admins read" on public.platform_admins for select to authenticated
  using (user_id = auth.uid());

insert into storage.buckets (id, name, public)
values ('payment-receipts', 'payment-receipts', false)
on conflict (id) do nothing;

create policy "read authorised payment receipt files" on storage.objects for select to authenticated
  using (
    bucket_id = 'payment-receipts'
    and exists (
      select 1
      from public.payment_receipts r
      join public.invoices i on i.id = r.invoice_id
      where r.storage_path = name
        and public.can_view_student_financials(r.school_id, i.student_id)
    )
  );
