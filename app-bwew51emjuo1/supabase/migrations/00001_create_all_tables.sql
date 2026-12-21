
-- 用户表
create table users (
  id text primary key,
  username text unique not null,
  password_hash text not null,
  display_name text not null,
  role text not null default 'teacher',
  permissions text[] not null default '{}',
  classroom_ids text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- 教室表
create table classrooms (
  id text primary key,
  name text not null,
  device_token text unique not null,
  is_online boolean not null default false,
  last_heartbeat timestamptz,
  client_version text not null default '1.0.0',
  created_by text not null,
  group_ids text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- 教室分组表
create table classroom_groups (
  id text primary key,
  name text not null,
  classroom_ids text[] not null default '{}',
  created_by text not null,
  created_at timestamptz not null default now()
);

-- 消息表
create table messages (
  id text primary key,
  sender_id text not null,
  sender_name text not null,
  classroom_ids text[] not null default '{}',
  classroom_names text[] not null default '{}',
  content text not null,
  type text not null default 'text',
  priority text not null default 'normal',
  status text not null default 'sent',
  scheduled_at timestamptz,
  sent_at timestamptz,
  read_by text[] not null default '{}',
  group_id text,
  media_url text,
  encrypted boolean not null default false,
  created_at timestamptz not null default now()
);

-- 消息分组表
create table message_groups (
  id text primary key,
  name text not null,
  created_by text not null,
  created_at timestamptz not null default now()
);

-- 消息模板表
create table message_templates (
  id text primary key,
  title text not null,
  content text not null,
  priority text not null default 'normal',
  created_by text not null,
  created_at timestamptz not null default now()
);

-- 系统公告表
create table announcements (
  id text primary key,
  title text not null,
  content text not null,
  status text not null default 'draft',
  published_at timestamptz,
  created_by text not null,
  created_at timestamptz not null default now()
);

-- 系统配置表（单行）
create table system_config (
  id integer primary key default 1,
  encryption_enabled boolean not null default false,
  message_retention_days integer not null default 90,
  heartbeat_interval_seconds integer not null default 30,
  audit_mode_enabled boolean not null default false,
  rate_limit_per_minute integer not null default 10,
  updated_at timestamptz not null default now(),
  constraint single_row check (id = 1)
);

-- 远程指令表
create table remote_commands (
  id text primary key,
  classroom_id text not null,
  command text not null,
  status text not null default 'pending',
  created_by text not null,
  created_at timestamptz not null default now()
);

-- 操作日志表
create table operation_logs (
  id text primary key,
  user_id text not null,
  username text not null,
  action text not null,
  detail text not null default '',
  created_at timestamptz not null default now()
);

-- 开启 realtime 同步（messages 最重要）
alter publication supabase_realtime add table messages;
alter publication supabase_realtime add table announcements;
alter publication supabase_realtime add table remote_commands;

-- 允许匿名访问所有表（系统自行管理认证）
alter table users enable row level security;
alter table classrooms enable row level security;
alter table classroom_groups enable row level security;
alter table messages enable row level security;
alter table message_groups enable row level security;
alter table message_templates enable row level security;
alter table announcements enable row level security;
alter table system_config enable row level security;
alter table remote_commands enable row level security;
alter table operation_logs enable row level security;

create policy "allow_all_users" on users for all using (true) with check (true);
create policy "allow_all_classrooms" on classrooms for all using (true) with check (true);
create policy "allow_all_classroom_groups" on classroom_groups for all using (true) with check (true);
create policy "allow_all_messages" on messages for all using (true) with check (true);
create policy "allow_all_message_groups" on message_groups for all using (true) with check (true);
create policy "allow_all_message_templates" on message_templates for all using (true) with check (true);
create policy "allow_all_announcements" on announcements for all using (true) with check (true);
create policy "allow_all_system_config" on system_config for all using (true) with check (true);
create policy "allow_all_remote_commands" on remote_commands for all using (true) with check (true);
create policy "allow_all_operation_logs" on operation_logs for all using (true) with check (true);

-- 初始化系统配置
insert into system_config (id, encryption_enabled, message_retention_days, heartbeat_interval_seconds, audit_mode_enabled, rate_limit_per_minute)
values (1, false, 90, 30, false, 10);

-- 初始化管理员账号（密码：admin123，明文存储保持与原系统一致）
insert into users (id, username, password_hash, display_name, role, permissions, classroom_ids)
values (
  'u_admin',
  'admin',
  'admin123',
  '系统管理员',
  'admin',
  array['send_message','manage_classroom','view_own_messages','bulk_message','search_message','view_stats','remote_control','manage_users','audit_message','view_logs','publish_announcement','export_data','manage_all_classrooms','view_all_messages','system_config','manage_permissions','delete_message'],
  '{}'
);

-- 初始化系统公告
insert into announcements (id, title, content, status, published_at, created_by)
values ('a1', '系统维护公告', '本周六晚22:00-24:00系统维护，期间无法使用。', 'published', now(), 'u_admin');
