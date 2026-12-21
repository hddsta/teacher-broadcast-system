
-- 允许所有人删除（安全由应用层控制，与项目其他表保持一致）
CREATE POLICY "inbox_delete_all" ON inbox_messages
  FOR DELETE USING (true);
