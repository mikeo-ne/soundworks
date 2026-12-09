-- Direct-to-producer orders (2026-12-09).
-- Online payments are off for now, so a buyer places an order in the store and pays the producer
-- directly (MTN MoMo, Airtel Money or bank), then the producer marks the order paid and the files unlock.
-- Every order goes to one producer (seller_id). Producers must add how buyers pay them before they sell.

-- how buyers pay and reach a producer (private: own row only, plus the RPCs below)
alter table public.accounts
  add column if not exists momo_name text,
  add column if not exists bank_name text,
  add column if not exists bank_account_name text,
  add column if not exists bank_account_no text,
  add column if not exists bank_branch text,
  add column if not exists whatsapp text,
  add column if not exists contact_email text;

-- public flag so the store can tell which producers can take orders
alter table public.profiles add column if not exists pay_ready boolean not null default false;

create or replace function public.account_pay_ready(a public.accounts) returns boolean
language sql immutable set search_path to '' as $$
  select coalesce(a.whatsapp, a.phone) ~ '^07[0-9]{8}$'
     and ((a.payout_number ~ '^07[0-9]{8}$' and length(trim(coalesce(a.momo_name,''))) >= 2)
       or (length(trim(coalesce(a.bank_name,''))) >= 2 and length(trim(coalesce(a.bank_account_name,''))) >= 2 and length(trim(coalesce(a.bank_account_no,''))) >= 5))
$$;

create or replace function public.sync_pay_ready() returns trigger
language plpgsql security definer set search_path to '' as $$
begin
  update public.profiles set pay_ready = public.account_pay_ready(new) where id = new.id;
  return new;
end $$;
drop trigger if exists accounts_pay_ready on public.accounts;
create trigger accounts_pay_ready after insert or update on public.accounts for each row execute function public.sync_pay_ready();
update public.profiles p set pay_ready = public.account_pay_ready(a) from public.accounts a where a.id = p.id;

-- producers can only flip pay_ready through their account details, never directly
create or replace function public.guard_profile() returns trigger
language plpgsql set search_path to '' as $$
begin
  if new.pay_ready is distinct from old.pay_ready and current_setting('role', true) = 'authenticated'
     and pg_trigger_depth() = 1 then
    new.pay_ready := old.pay_ready;
  end if;
  return new;
end $$;
drop trigger if exists profiles_guard on public.profiles;
create trigger profiles_guard before update on public.profiles for each row execute function public.guard_profile();

-- sign-up: producers send their payment and contact details with the sign-up form
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path to '' as $$
declare
  m jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  ph text := nullif(m->>'phone','');
  p jsonb := coalesce(m->'pay', '{}'::jsonb);
  svc text[] := '{}';
  ok07 text := '^07[0-9]{8}$';
begin
  if jsonb_typeof(m->'services') = 'array' then
    select coalesce(array_agg(s), '{}') into svc
    from jsonb_array_elements_text(m->'services') s where s in ('mixing','mastering','remake');
  end if;
  insert into public.profiles (id, name, role, services)
  values (new.id, left(coalesce(m->>'name',''),60),
          case when m->>'role' = 'producer' then 'producer' else 'artist' end, svc);
  insert into public.accounts (id, phone, whatsapp, contact_email, payout_number, payout_network, momo_name,
                               bank_name, bank_account_name, bank_account_no, bank_branch)
  values (new.id,
    case when ph ~ ok07 then ph else null end,
    case when ph ~ ok07 then ph else null end,
    left(nullif(trim(coalesce(p->>'contact_email', new.email, '')),''),120),
    case when p->>'momo_number' ~ ok07 then p->>'momo_number' else null end,
    case when p->>'momo_network' = 'airtel' then 'airtel' else 'mtn' end,
    left(nullif(trim(coalesce(p->>'momo_name','')),''),80),
    left(nullif(trim(coalesce(p->>'bank_name','')),''),80),
    left(nullif(trim(coalesce(p->>'bank_account_name','')),''),80),
    left(nullif(trim(coalesce(p->>'bank_account_no','')),''),40),
    left(nullif(trim(coalesce(p->>'bank_branch','')),''),80));
  return new;
end $$;

-- orders now belong to one producer
alter table public.orders
  add column if not exists seller_id uuid references public.profiles(id),
  add column if not exists marked_paid_by uuid,
  add column if not exists cancelled_at timestamptz;
alter table public.jobs drop constraint if exists jobs_status_check;
alter table public.jobs add constraint jobs_status_check check (status in ('awaiting_payment','assigned','in_progress','delivered','cancelled'));
create index if not exists orders_seller_idx on public.orders (seller_id, status);

drop policy if exists "orders seller read" on public.orders;
create policy "orders seller read" on public.orders for select to authenticated
using (seller_id = (select auth.uid()));

-- producers are paid directly on direct orders, so those never count toward store payouts
create or replace function public.producer_earnings(pid uuid) returns jsonb
language plpgsql stable security definer set search_path to '' as $$
declare s public.settings; gross int; jobs_net int; paid int; reqd int;
begin
  if pid is distinct from auth.uid() and not public.is_admin() then raise exception 'Not allowed'; end if;
  select * into s from public.settings where id = 1;
  select coalesce(sum(oi.price),0) into gross from public.order_items oi join public.orders o on o.id = oi.order_id
    where oi.producer_id = pid and o.status = 'paid' and oi.kind in ('beat','kit','upgrade') and not o.test and o.method is distinct from 'direct';
  select coalesce(sum(floor(j.price * s.engineer_share)),0) into jobs_net from public.jobs j join public.orders o on o.id = j.order_id
    where j.producer_id = pid and j.status = 'delivered' and not o.test and o.method is distinct from 'direct';
  select coalesce(sum(amount) filter (where status='paid'),0), coalesce(sum(amount),0) into paid, reqd from public.payouts where producer_id = pid;
  return jsonb_build_object('gross', gross, 'fee', round(gross * s.store_fee), 'sales_net', gross - round(gross * s.store_fee),
    'jobs_net', jobs_net, 'paid_out', paid, 'requested', reqd, 'balance', greatest(0, gross - round(gross * s.store_fee) + jobs_net - reqd));
end $$;

-- a signed-in visitor can reach a producer on WhatsApp or email (payment details stay private)
create or replace function public.producer_contact(pid uuid) returns jsonb
language sql stable security definer set search_path to '' as $$
  select case when auth.uid() is null then null else jsonb_build_object(
    'name', p.name, 'whatsapp', coalesce(a.whatsapp, a.phone), 'email', coalesce(a.contact_email, u.email)) end
  from public.profiles p join public.accounts a on a.id = p.id left join auth.users u on u.id = p.id
  where p.id = pid and p.role = 'producer'
$$;
revoke execute on function public.producer_contact(uuid) from anon;

-- the store now runs on direct payments until an online payment provider is switched on
alter table public.settings drop constraint if exists settings_payments_mode_check;
alter table public.settings add constraint settings_payments_mode_check check (payments_mode in ('direct','test','live'));
alter table public.settings alter column payments_mode set default 'direct';
update public.settings set payments_mode = 'direct' where id = 1 and payments_mode = 'test';
