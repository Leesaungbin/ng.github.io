
-- 농작 발주몰 Supabase DB 스키마
-- Supabase SQL Editor에 전체 붙여넣고 Run 하세요.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  role text not null default 'seller' check (role in ('seller','admin')),
  manager_name text,
  manager_phone text,
  business_name text,
  representative_name text,
  business_no text,
  business_type text,
  business_item text,
  postal_code text,
  address1 text,
  address2 text,
  approved boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  code text,
  name text not null,
  category text,
  description text,
  image_url text,
  unit text default '1박스',
  supply_price numeric not null default 0,
  retail_price numeric not null default 0,
  tax_type text default '비과세',
  courier text default '한진택배',
  shipping_policy text default '3,000원',
  cutoff_time text default '10:00',
  origin text,
  is_published boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_no text not null unique,
  total_amount numeric not null default 0,
  status text not null default '주문대기',
  receiver_name text,
  receiver_phone text,
  postal_code text,
  address1 text,
  address2 text,
  courier text,
  tracking_no text,
  created_at timestamptz not null default now()
);

create table if not exists public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name text not null,
  quantity integer not null default 1,
  unit_price numeric not null default 0,
  line_total numeric not null default 0
);

create table if not exists public.cs_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  order_no text,
  type text,
  message text,
  status text default '접수',
  created_at timestamptz not null default now()
);

create table if not exists public.settlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  period_start date not null,
  period_end date not null,
  order_count integer not null default 0,
  purchase_amount numeric not null default 0,
  settlement_amount numeric not null default 0,
  status text default '진행중',
  created_at timestamptz not null default now()
);

create table if not exists public.notices (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  content text,
  is_published boolean not null default true,
  created_at timestamptz not null default now()
);

-- 회원가입 시 profiles 자동 생성
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles(
    id, manager_name, manager_phone, business_name, representative_name,
    business_no, business_type, business_item, postal_code, address1, address2
  )
  values(
    new.id,
    new.raw_user_meta_data->>'manager_name',
    new.raw_user_meta_data->>'manager_phone',
    new.raw_user_meta_data->>'business_name',
    new.raw_user_meta_data->>'representative_name',
    new.raw_user_meta_data->>'business_no',
    new.raw_user_meta_data->>'business_type',
    new.raw_user_meta_data->>'business_item',
    new.raw_user_meta_data->>'postal_code',
    new.raw_user_meta_data->>'address1',
    new.raw_user_meta_data->>'address2'
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute procedure public.handle_new_user();

alter table public.profiles enable row level security;
alter table public.products enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.cs_requests enable row level security;
alter table public.settlements enable row level security;
alter table public.notices enable row level security;

-- 프로필: 본인 조회
drop policy if exists "profile self read" on public.profiles;
create policy "profile self read" on public.profiles for select using (auth.uid() = id);

-- 공개 상품/공지 조회
drop policy if exists "published products public read" on public.products;
create policy "published products public read" on public.products for select using (is_published = true);

drop policy if exists "published notices public read" on public.notices;
create policy "published notices public read" on public.notices for select using (is_published = true);

-- 주문: 본인만
drop policy if exists "orders self select" on public.orders;
create policy "orders self select" on public.orders for select using (auth.uid() = user_id);
drop policy if exists "orders self insert" on public.orders;
create policy "orders self insert" on public.orders for insert with check (auth.uid() = user_id);

drop policy if exists "order items self select" on public.order_items;
create policy "order items self select" on public.order_items for select using (
  exists(select 1 from public.orders o where o.id = order_items.order_id and o.user_id = auth.uid())
);
drop policy if exists "order items self insert" on public.order_items;
create policy "order items self insert" on public.order_items for insert with check (
  exists(select 1 from public.orders o where o.id = order_items.order_id and o.user_id = auth.uid())
);

drop policy if exists "cs self select" on public.cs_requests;
create policy "cs self select" on public.cs_requests for select using (auth.uid() = user_id);
drop policy if exists "cs self insert" on public.cs_requests;
create policy "cs self insert" on public.cs_requests for insert with check (auth.uid() = user_id);

drop policy if exists "settlements self select" on public.settlements;
create policy "settlements self select" on public.settlements for select using (auth.uid() = user_id);

-- 관리자 정책
drop policy if exists "admin profiles all" on public.profiles;
create policy "admin profiles all" on public.profiles for all using (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
) with check (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
);

drop policy if exists "admin products all" on public.products;
create policy "admin products all" on public.products for all using (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
) with check (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
);

drop policy if exists "admin orders all" on public.orders;
create policy "admin orders all" on public.orders for all using (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
) with check (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
);

drop policy if exists "admin items all" on public.order_items;
create policy "admin items all" on public.order_items for all using (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
) with check (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
);

drop policy if exists "admin cs all" on public.cs_requests;
create policy "admin cs all" on public.cs_requests for all using (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
) with check (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
);

drop policy if exists "admin settlements all" on public.settlements;
create policy "admin settlements all" on public.settlements for all using (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
) with check (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
);

drop policy if exists "admin notices all" on public.notices;
create policy "admin notices all" on public.notices for all using (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
) with check (
  exists(select 1 from public.profiles p where p.id = auth.uid() and p.role='admin')
);

-- 샘플 공지
insert into public.notices(title,content) values
('발주 마감시간 안내','상품별 발주 마감시간을 확인해주세요.'),
('배송 일정 안내','공휴일 및 택배사 사정에 따라 배송 일정이 변경될 수 있습니다.')
on conflict do nothing;

-- 샘플 상품
insert into public.products(code,name,category,description,supply_price,retail_price,tax_type,courier,shipping_policy,cutoff_time,origin,sort_order)
select * from (values
('C-04','무화과','국산 과일','국내산 신선 과일 · 산지직송',18500,23900,'비과세','한진택배','3,000원','09:30','전남',1),
('A-01','샤인머스캣','국산 과일','프리미엄 선별 상품',28900,36900,'비과세','한진택배','3,000원','09:30','국내산',2),
('A-02','미니 단호박','농산물','선별 포장 · 산지직송',16800,21900,'비과세','한진택배','3,000원','10:00','국내산',3),
('B-02','표고버섯 특품','농산물','국내산 원목 표고버섯',23800,29900,'비과세','한진택배','무료','10:30','국내산',4),
('S-01','두번구운 곱창돌김','식품','국내산 김 · 20봉 구성',25500,32900,'과세','한진택배','2,200원','13:00','국내산',5),
('F-02','영광 굴비 선물세트','수산물','선물용 포장',35800,44900,'비과세','한진택배','무료','09:30','영광',6)
) as v(code,name,category,description,supply_price,retail_price,tax_type,courier,shipping_policy,cutoff_time,origin,sort_order)
where not exists (select 1 from public.products);


-- ===== 운영 안정화 및 보안 강화 v2 =====
-- 관리자 판별은 RLS 재귀를 피하기 위해 private schema의 SECURITY DEFINER 함수로 처리합니다.
create schema if not exists private;
create or replace function private.is_admin()
returns boolean language sql stable security definer set search_path = public, pg_temp
as $$ select exists(select 1 from public.profiles where id=(select auth.uid()) and role='admin'); $$;
grant usage on schema private to anon, authenticated;
grant execute on function private.is_admin() to anon, authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;

create index if not exists idx_orders_user_id on public.orders(user_id);
create index if not exists idx_order_items_order_id on public.order_items(order_id);
create index if not exists idx_order_items_product_id on public.order_items(product_id);
create index if not exists idx_cs_requests_user_id on public.cs_requests(user_id);
create index if not exists idx_settlements_user_id on public.settlements(user_id);
create index if not exists idx_orders_created_at on public.orders(created_at desc);
create index if not exists idx_products_sort_order on public.products(sort_order);

-- 초기 정책 제거 후 역할별 최소 권한으로 재구성
drop policy if exists "profile self read" on public.profiles;
drop policy if exists "admin profiles all" on public.profiles;
drop policy if exists "published products public read" on public.products;
drop policy if exists "admin products all" on public.products;
drop policy if exists "orders self select" on public.orders;
drop policy if exists "orders self insert" on public.orders;
drop policy if exists "admin orders all" on public.orders;
drop policy if exists "order items self select" on public.order_items;
drop policy if exists "order items self insert" on public.order_items;
drop policy if exists "admin items all" on public.order_items;
drop policy if exists "cs self select" on public.cs_requests;
drop policy if exists "cs self insert" on public.cs_requests;
drop policy if exists "admin cs all" on public.cs_requests;
drop policy if exists "settlements self select" on public.settlements;
drop policy if exists "admin settlements all" on public.settlements;
drop policy if exists "published notices public read" on public.notices;
drop policy if exists "admin notices all" on public.notices;

create policy profiles_select on public.profiles for select to authenticated using ((select auth.uid())=id or private.is_admin());
create policy profiles_admin_update on public.profiles for update to authenticated using (private.is_admin()) with check (private.is_admin());

create policy products_anon_select on public.products for select to anon using (is_published=true);
create policy products_authenticated_select on public.products for select to authenticated using (is_published=true or private.is_admin());
create policy products_admin_insert on public.products for insert to authenticated with check (private.is_admin());
create policy products_admin_update on public.products for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy products_admin_delete on public.products for delete to authenticated using (private.is_admin());

create policy orders_select on public.orders for select to authenticated using (user_id=(select auth.uid()) or private.is_admin());
create policy orders_insert on public.orders for insert to authenticated with check (user_id=(select auth.uid()) and coalesce(total_amount,0)=0 and status='주문대기');
create policy orders_admin_update on public.orders for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy orders_admin_delete on public.orders for delete to authenticated using (private.is_admin());

create policy order_items_select on public.order_items for select to authenticated using (exists(select 1 from public.orders o where o.id=order_items.order_id and (o.user_id=(select auth.uid()) or private.is_admin())));
create policy order_items_insert on public.order_items for insert to authenticated with check (exists(select 1 from public.orders o where o.id=order_items.order_id and o.user_id=(select auth.uid())));
create policy order_items_admin_update on public.order_items for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy order_items_admin_delete on public.order_items for delete to authenticated using (private.is_admin());

create policy cs_select on public.cs_requests for select to authenticated using (user_id=(select auth.uid()) or private.is_admin());
create policy cs_insert on public.cs_requests for insert to authenticated with check (user_id=(select auth.uid()) and coalesce(status,'접수')='접수');
create policy cs_admin_update on public.cs_requests for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy cs_admin_delete on public.cs_requests for delete to authenticated using (private.is_admin());

create policy settlements_select on public.settlements for select to authenticated using (user_id=(select auth.uid()) or private.is_admin());
create policy settlements_admin_insert on public.settlements for insert to authenticated with check (private.is_admin());
create policy settlements_admin_update on public.settlements for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy settlements_admin_delete on public.settlements for delete to authenticated using (private.is_admin());

create policy notices_anon_select on public.notices for select to anon using (is_published=true);
create policy notices_authenticated_select on public.notices for select to authenticated using (is_published=true or private.is_admin());
create policy notices_admin_insert on public.notices for insert to authenticated with check (private.is_admin());
create policy notices_admin_update on public.notices for update to authenticated using (private.is_admin()) with check (private.is_admin());
create policy notices_admin_delete on public.notices for delete to authenticated using (private.is_admin());

create or replace function private.normalize_order_item()
returns trigger language plpgsql security definer set search_path=public,pg_temp
as $$
declare p public.products%rowtype;
begin
  select * into p from public.products where id=new.product_id and is_published=true;
  if not found then raise exception '유효한 판매 상품이 아닙니다.'; end if;
  if new.quantity is null or new.quantity < 1 then raise exception '수량은 1개 이상이어야 합니다.'; end if;
  new.product_name:=p.name; new.unit_price:=p.supply_price; new.line_total:=p.supply_price*new.quantity; return new;
end; $$;
revoke execute on function private.normalize_order_item() from public, anon, authenticated;
drop trigger if exists trg_normalize_order_item on public.order_items;
create trigger trg_normalize_order_item before insert or update on public.order_items for each row execute procedure private.normalize_order_item();

create or replace function private.recalculate_order_total()
returns trigger language plpgsql security definer set search_path=public,pg_temp
as $$
declare target_order uuid;
begin
  target_order:=coalesce(new.order_id,old.order_id);
  update public.orders set total_amount=coalesce((select sum(line_total) from public.order_items where order_id=target_order),0) where id=target_order;
  return coalesce(new,old);
end; $$;
revoke execute on function private.recalculate_order_total() from public, anon, authenticated;
drop trigger if exists trg_recalculate_order_total on public.order_items;
create trigger trg_recalculate_order_total after insert or update or delete on public.order_items for each row execute procedure private.recalculate_order_total();

create or replace function public.create_order(p_product_id uuid,p_quantity integer,p_receiver_name text,p_receiver_phone text,p_address1 text)
returns uuid language plpgsql security invoker set search_path=public,pg_temp
as $$
declare v_order_id uuid; v_order_no text;
begin
  if (select auth.uid()) is null then raise exception '로그인이 필요합니다.'; end if;
  if p_quantity is null or p_quantity<1 then raise exception '수량은 1개 이상이어야 합니다.'; end if;
  if coalesce(trim(p_receiver_name),'')='' or coalesce(trim(p_receiver_phone),'')='' or coalesce(trim(p_address1),'')='' then raise exception '수령인, 연락처, 배송지를 모두 입력해주세요.'; end if;
  v_order_no:='NJ-'||to_char(clock_timestamp(),'YYYYMMDDHH24MISSMS')||'-'||substr(replace(gen_random_uuid()::text,'-',''),1,6);
  insert into public.orders(user_id,order_no,total_amount,status,receiver_name,receiver_phone,address1)
  values((select auth.uid()),v_order_no,0,'주문대기',trim(p_receiver_name),trim(p_receiver_phone),trim(p_address1)) returning id into v_order_id;
  insert into public.order_items(order_id,product_id,product_name,quantity,unit_price,line_total) values(v_order_id,p_product_id,'',p_quantity,0,0);
  return v_order_id;
end; $$;
revoke execute on function public.create_order(uuid,integer,text,text,text) from public,anon;
grant execute on function public.create_order(uuid,integer,text,text,text) to authenticated;
