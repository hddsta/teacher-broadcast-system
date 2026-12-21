-- 消息软删除字段：deleted_at 非空表示已软删除（移入回收站），deleted_by 记录软删除操作人
alter table messages add column deleted_at timestamptz;
alter table messages add column deleted_by text;

-- 删除审计日志表：记录系统管理员的硬删除（物理删除）操作，不可删除或修改
create table delete_audit_logs (
  id text primary key,
  operator_id text not null,
  operator_name text not null,
  deleted_count integer not null default 0,
  message_ids text[] not null default '{}',
  scope text not null default '',
  created_at timestamptz not null default now()
);
alter table delete_audit_logs enable row level security;
create policy "allow_all_delete_audit_logs" on delete_audit_logs for all using (true) with check (true);

-- 授予系统管理员（u_admin）彻底删除与查看删除审计日志权限
update users set permissions = array_append(permissions, 'hard_delete_message')
where id = 'u_admin' and not ('hard_delete_message' = any(permissions));
update users set permissions = array_append(permissions, 'view_delete_audit')
where id = 'u_admin' and not ('view_delete_audit' = any(permissions));
