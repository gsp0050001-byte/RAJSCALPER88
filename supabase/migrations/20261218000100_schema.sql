create table public.profiles (
  id uuid primary key references auth.users, name text not null default 'Member', phone text,
  email text,
  avatar text, enabled boolean not null default true, alerts boolean not null default true,
  created_at timestamptz not null default now()
);
alter table profiles enable row level security;
revoke all on profiles from public,anon,authenticated;
grant select on profiles to authenticated;

create table public.roles (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique not null references profiles,
  role text not null default 'USER' check(role in ('USER','ADMIN')),
  created_at timestamptz not null default now()
);
alter table roles enable row level security;
revoke all on roles from public,anon,authenticated;
grant select on roles to authenticated;

create table public.plans (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  benefits text not null default '',
  enabled boolean not null default true,
  free boolean not null default false,
  created_at timestamptz not null default now()
);
alter table plans enable row level security;
revoke all on plans from public,anon,authenticated;
grant select on plans to authenticated;

create table public.plan_options (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans,
  months int not null check(months in(0,1,3,6,12)),
  price bigint not null check(price>0),
  discount bigint not null default 0 check(discount>=0 and discount<price), enabled boolean not null default true,
  created_at timestamptz not null default now()
);
alter table plan_options enable row level security;
revoke all on plan_options from public,anon,authenticated;
grant select on plan_options to authenticated;

create table public.groups (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  enabled boolean not null default true,
  visible boolean not null default true,
  created_at timestamptz not null default now()
);
alter table groups enable row level security;
revoke all on groups from public,anon,authenticated;
grant select on groups to authenticated;

create table public.plan_groups (
  id uuid primary key default gen_random_uuid(),
  plan_id uuid not null references plans,
  group_id uuid not null references groups,unique(plan_id,group_id),
  created_at timestamptz not null default now()
);
alter table plan_groups enable row level security;
revoke all on plan_groups from public,anon,authenticated;
grant select on plan_groups to authenticated;

create table public.group_members (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles,
  group_id uuid not null references groups,
  allowed boolean not null,unique(user_id,group_id),
  created_at timestamptz not null default now()
);
alter table group_members enable row level security;
revoke all on group_members from public,anon,authenticated;
grant select on group_members to authenticated;

create table public.payment_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles,
  option_id uuid not null references plan_options,
  amount bigint not null check(amount>0),
  ref text unique not null check(ref ~ '^[A-Z0-9]{6,64}$'), paid_on date not null,
  proof text unique not null,
  status text not null default 'PENDING' check(status in ('PENDING','APPROVED','REJECTED')),
  reviewer uuid references profiles check(reviewer<>user_id),
  reason text,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
alter table payment_requests enable row level security;
revoke all on payment_requests from public,anon,authenticated;
grant select on payment_requests to authenticated;

create table public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles,
  option_id uuid not null references plan_options,
  payment_id uuid unique references payment_requests,
  starts timestamptz not null default now(),
  expires timestamptz,
  ended timestamptz,check(expires is null or expires>starts),
  created_at timestamptz not null default now()
);
alter table subscriptions enable row level security;
revoke all on subscriptions from public,anon,authenticated;
grant select on subscriptions to authenticated;

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author uuid not null default auth.uid() references profiles,
  title text not null check(length(trim(title)) between 1 and 160),
  body text not null default '',
  everyone boolean not null default false,
  pinned boolean not null default false,
  comments_enabled boolean not null default true,
  reactions_enabled boolean not null default true,
  deleted boolean not null default false,
  created_at timestamptz not null default now()
);
alter table posts enable row level security;
revoke all on posts from public,anon,authenticated;
grant select on posts to authenticated;

create table public.post_groups (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts,
  group_id uuid not null references groups,unique(post_id,group_id),
  created_at timestamptz not null default now()
);
alter table post_groups enable row level security;
revoke all on post_groups from public,anon,authenticated;
grant select on post_groups to authenticated;

create table public.post_images (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts,
  path text unique not null,
  created_at timestamptz not null default now()
);
alter table post_images enable row level security;
revoke all on post_images from public,anon,authenticated;
grant select on post_images to authenticated;

create table public.signals (
  id uuid primary key default gen_random_uuid(),
  post_id uuid unique not null references posts,
  symbol text not null,
  market text not null,
  side text not null check(side in ('BUY','SELL')),
  entry numeric not null check(entry>0),
  entry_high numeric check(entry_high>=entry),target1 numeric not null check(target1>0),target2 numeric not null check(target2>0),
  sl numeric not null check(sl>0),
  timeframe text not null,
  status text not null default 'Active' check(status in ('Active','Target 1 Hit','Target 2 Hit','Stop Loss Hit','Closed','Cancelled')),
  created_at timestamptz not null default now()
);
alter table signals enable row level security;
revoke all on signals from public,anon,authenticated;
grant select on signals to authenticated;

create table public.reactions (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts,
  user_id uuid not null default auth.uid() references profiles,
  emoji text not null check(length(emoji) between 1 and 16),unique(user_id,post_id,emoji),
  created_at timestamptz not null default now()
);
alter table reactions enable row level security;
revoke all on reactions from public,anon,authenticated;
grant select on reactions to authenticated;

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references posts,
  user_id uuid not null default auth.uid() references profiles,
  body text not null check(length(trim(body)) between 1 and 500),
  created_at timestamptz not null default now()
);
alter table comments enable row level security;
revoke all on comments from public,anon,authenticated;
grant select on comments to authenticated;

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles,
  message text not null,
  post_id uuid references posts,
  seen boolean not null default false,
  dedupe text unique,
  created_at timestamptz not null default now()
);
alter table notifications enable row level security;
revoke all on notifications from public,anon,authenticated;
grant select on notifications to authenticated;

create table public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor uuid references profiles,
  action text not null,
  subject uuid,
  created_at timestamptz not null default now()
);
alter table admin_activity_logs enable row level security;
revoke all on admin_activity_logs from public,anon,authenticated;
grant select on admin_activity_logs to authenticated;

create table public.app_settings (
  id uuid primary key default gen_random_uuid(),
  singleton boolean unique default true not null check(singleton),
  upi text,
  qr text,
  bank text,
  comments_enabled boolean not null default true,
  created_at timestamptz not null default now()
);
alter table app_settings enable row level security;
revoke all on app_settings from public,anon,authenticated;
grant select on app_settings to authenticated;

create table public.push_tokens (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references profiles,
  token text unique not null,
  created_at timestamptz not null default now()
);
alter table push_tokens enable row level security;
revoke all on push_tokens from public,anon,authenticated;


create table public.delivery_jobs (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references notifications,
  attempts integer default 0 not null,
  sent timestamptz,
  created_at timestamptz not null default now()
);
alter table delivery_jobs enable row level security;
revoke all on delivery_jobs from public,anon,authenticated;


create unique index one_free on plans(free) where free;
create index terms on subscriptions(user_id,expires) where ended is null;
create index queue on payment_requests(status,created_at);
create index history on payment_requests(user_id,created_at);
create index feed on posts(pinned,created_at) where not deleted;
create index inbox on notifications(user_id,created_at);
create index replies on comments(post_id,created_at);
create index reactions_feed on reactions(post_id);
create function public.register_member() returns trigger language plpgsql security definer set search_path=public,pg_temp as $$
begin
 insert into profiles(id,phone,email) values(new.id,new.phone,new.email);
 insert into roles(user_id) values(new.id);
 return new;
end $$;
create trigger new_member after insert on auth.users for each row execute function register_member();
