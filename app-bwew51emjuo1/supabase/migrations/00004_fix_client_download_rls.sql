
-- 认证用户（管理员登录后）可更新/插入下载配置
DROP POLICY IF EXISTS "auth upsert client_download" ON client_download;
CREATE POLICY "auth upsert client_download" ON client_download
  FOR ALL
  USING (auth.role() = 'authenticated')
  WITH CHECK (auth.role() = 'authenticated');
