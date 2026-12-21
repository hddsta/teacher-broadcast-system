-- 一体机在线状态回收器：
-- 心跳（last_heartbeat）超过 90 秒未更新的“在线”教室，自动置为离线。
-- 解决客户端断开/异常关机后 is_online 永远为 true 的问题。
create or replace function refresh_classroom_online_status()
returns void
language sql
as $$
  update classrooms
  set is_online = false
  where is_online = true
    and (last_heartbeat is null or last_heartbeat < now() - interval '90 seconds');
$$;

-- 每分钟扫描一次（pg_cron 最小粒度为分钟；前端另按最近心跳即时重算，保证显示无延迟）
select cron.schedule(
  'refresh-classroom-online-status',
  '* * * * *',
  'select refresh_classroom_online_status();'
);
