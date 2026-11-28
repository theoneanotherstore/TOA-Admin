-- TOA coupons & offers — run once in Supabase SQL editor.
-- Assumptions to check: orders table exists; admin login is a Supabase Auth user
-- flagged below (see is_admin). Order ids are stored as text so uuid/bigint both work.

-- 1. Admin check ---------------------------------------------------------------
-- Customers can now create accounts, so "authenticated" is NOT enough to mean admin.
-- This treats a user as admin when app_metadata.role = 'admin'. Set it once with:
--   update auth.users
--   set raw_app_meta_data = coalesce(raw_app_meta_data,'{}'::jsonb) || '{"role":"admin"}'
--   where email = 'YOUR_ADMIN_EMAIL';
-- (log out and in again afterwards). If you already have an admin check, replace this body.
create or replace function public.is_admin()
returns boolean language sql stable as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '') = 'admin';
$$;

-- 2. Tables --------------------------------------------------------------------
create table if not exists public.coupons (
  id               uuid primary key default gen_random_uuid(),
  code             text not null,
  description      text,
  discount_type    text not null check (discount_type in ('percent','flat','free_shipping')),
  discount_value   numeric not null default 0 check (discount_value >= 0),
  max_discount     numeric,                       -- cap for percent coupons
  min_order_amount numeric not null default 0,
  applies_to       text not null default 'all' check (applies_to in ('all','category','product')),
  applies_to_ids   text[] not null default '{}',  -- category names or product ids
  starts_at        timestamptz not null default now(),
  expires_at       timestamptz,
  usage_limit      int,                           -- total uses, null = unlimited
  per_customer_limit int default 1,               -- per phone number, null = unlimited
  used_count       int not null default 0,
  is_active        boolean not null default true,
  show_in_banner   boolean not null default false,
  banner_text      text,
  created_at       timestamptz not null default now()
);
create unique index if not exists coupons_code_uq on public.coupons (upper(code));

create table if not exists public.coupon_redemptions (
  id              uuid primary key default gen_random_uuid(),
  coupon_id       uuid not null references public.coupons(id) on delete cascade,
  order_id        text not null unique,           -- unique = a paid order can only redeem once
  customer_phone  text,
  discount_amount numeric not null default 0,
  created_at      timestamptz not null default now()
);
create index if not exists coupon_redemptions_coupon_idx on public.coupon_redemptions (coupon_id, customer_phone);

alter table public.orders
  add column if not exists coupon_code text,
  add column if not exists discount_amount numeric not null default 0;

-- 3. RLS: only the admin touches the tables directly ---------------------------
alter table public.coupons enable row level security;
alter table public.coupon_redemptions enable row level security;

drop policy if exists coupons_admin_all on public.coupons;
create policy coupons_admin_all on public.coupons
  for all using (public.is_admin()) with check (public.is_admin());

drop policy if exists redemptions_admin_read on public.coupon_redemptions;
create policy redemptions_admin_read on public.coupon_redemptions
  for select using (public.is_admin());

-- 4. quote_coupon: the single source of truth for validation + discount --------
-- p_items = [{"product_id":"..","category":"..","unit_price":199,"qty":2}, ...]
-- From the browser this powers the live preview (display only).
-- From the create-order server function, build p_items from DB prices, never from the client.
create or replace function public.quote_coupon(p_code text, p_items jsonb, p_phone text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  c public.coupons%rowtype;
  v_subtotal numeric := 0;
  v_eligible numeric := 0;
  v_discount numeric := 0;
  v_used_by_customer int;
  it jsonb;
  line numeric;
  ok boolean;
begin
  select * into c from public.coupons where upper(code) = upper(trim(coalesce(p_code,'')));
  if not found or not c.is_active then
    return jsonb_build_object('valid', false, 'message', 'This coupon code is not valid.');
  end if;
  if c.starts_at > now() then
    return jsonb_build_object('valid', false, 'message', 'This coupon is not active yet.');
  end if;
  if c.expires_at is not null and c.expires_at < now() then
    return jsonb_build_object('valid', false, 'message', 'This coupon has expired.');
  end if;
  if c.usage_limit is not null and c.used_count >= c.usage_limit then
    return jsonb_build_object('valid', false, 'message', 'This coupon has been fully claimed.');
  end if;

  for it in select * from jsonb_array_elements(coalesce(p_items, '[]'::jsonb)) loop
    line := coalesce((it->>'unit_price')::numeric, 0) * coalesce((it->>'qty')::numeric, 0);
    v_subtotal := v_subtotal + line;
    ok := case c.applies_to
      when 'all'      then true
      when 'category' then (it->>'category') = any (c.applies_to_ids)
      when 'product'  then (it->>'product_id') = any (c.applies_to_ids)
    end;
    if ok then v_eligible := v_eligible + line; end if;
  end loop;

  if v_subtotal < c.min_order_amount then
    return jsonb_build_object('valid', false,
      'message', 'Add items worth ₹' || (c.min_order_amount - v_subtotal)::int || ' more to use this coupon.');
  end if;
  if v_eligible <= 0 and c.discount_type <> 'free_shipping' then
    return jsonb_build_object('valid', false, 'message', 'This coupon does not apply to the items in your cart.');
  end if;

  if c.per_customer_limit is not null and p_phone is not null and length(trim(p_phone)) > 0 then
    select count(*) into v_used_by_customer
    from public.coupon_redemptions r
    where r.coupon_id = c.id and r.customer_phone = right(regexp_replace(p_phone, '\D', '', 'g'), 10);
    if v_used_by_customer >= c.per_customer_limit then
      return jsonb_build_object('valid', false, 'message', 'You have already used this coupon.');
    end if;
  end if;

  if c.discount_type = 'percent' then
    v_discount := v_eligible * c.discount_value / 100;
    if c.max_discount is not null then v_discount := least(v_discount, c.max_discount); end if;
  elsif c.discount_type = 'flat' then
    v_discount := least(c.discount_value, v_eligible);
  end if;
  v_discount := least(round(v_discount), v_subtotal);

  return jsonb_build_object(
    'valid', true,
    'coupon_id', c.id,
    'code', upper(c.code),
    'description', c.description,
    'discount_type', c.discount_type,
    'discount', v_discount,
    'free_shipping', c.discount_type = 'free_shipping',
    'message', case c.discount_type
                 when 'free_shipping' then 'Free shipping applied.'
                 else 'You saved ₹' || v_discount::int || '.' end
  );
end $$;

grant execute on function public.quote_coupon(text, jsonb, text) to anon, authenticated, service_role;

-- 5. redeem_coupon: call ONLY after Razorpay payment is verified ----------------
create or replace function public.redeem_coupon(p_code text, p_order_id text, p_phone text, p_discount numeric)
returns boolean
language plpgsql security definer set search_path = public as $$
declare c_id uuid; inserted int;
begin
  select id into c_id from public.coupons where upper(code) = upper(trim(coalesce(p_code,'')));
  if c_id is null then return false; end if;

  insert into public.coupon_redemptions (coupon_id, order_id, customer_phone, discount_amount)
  values (c_id, p_order_id, right(regexp_replace(coalesce(p_phone,''), '\D', '', 'g'), 10), coalesce(p_discount,0))
  on conflict (order_id) do nothing;
  get diagnostics inserted = row_count;
  if inserted = 0 then return true; end if;   -- already redeemed (webhook + verify both fired)

  update public.coupons set used_count = used_count + 1 where id = c_id;
  return true;
end $$;
revoke execute on function public.redeem_coupon(text, text, text, numeric) from public, anon, authenticated;
grant execute on function public.redeem_coupon(text, text, text, numeric) to service_role;

-- 6. release_coupon: call when an order is cancelled (alongside restoring stock) -
create or replace function public.release_coupon(p_order_id text)
returns void
language plpgsql security definer set search_path = public as $$
declare r public.coupon_redemptions%rowtype;
begin
  if coalesce(auth.role(), '') <> 'service_role' and not public.is_admin() then
    raise exception 'not allowed';
  end if;
  delete from public.coupon_redemptions where order_id = p_order_id returning * into r;
  if found then
    update public.coupons set used_count = greatest(used_count - 1, 0) where id = r.coupon_id;
  end if;
end $$;
revoke execute on function public.release_coupon(text) from public, anon;
grant execute on function public.release_coupon(text) to authenticated, service_role;

-- 7. Banner offers: shows text only, never the code ----------------------------
create or replace function public.get_banner_offers()
returns table (banner_text text)
language sql stable security definer set search_path = public as $$
  select banner_text from public.coupons
  where is_active and show_in_banner and banner_text is not null
    and starts_at <= now() and (expires_at is null or expires_at > now())
    and (usage_limit is null or used_count < usage_limit)
  order by created_at desc;
$$;
grant execute on function public.get_banner_offers() to anon, authenticated;
