
-- 本项目使用自定义用户体系，Supabase 客户端始终以 anon 角色运行
-- 写权限由应用层（管理员角色判断）保证，RLS 只需放行即可
DROP POLICY IF EXISTS "auth upsert client_download" ON client_download;
CREATE POLICY "allow all client_download" ON client_download
  FOR ALL
  USING (true)
  WITH CHECK (true);
