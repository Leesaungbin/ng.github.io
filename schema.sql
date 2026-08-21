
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
