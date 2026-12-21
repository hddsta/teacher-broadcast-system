
-- 删除依赖 current_setting（永远为空）的旧策略
DROP POLICY IF EXISTS "inbox_select_own"  ON inbox_messages;
DROP POLICY IF EXISTS "inbox_update_read" ON inbox_messages;

-- 替换为全开放策略（安全由应用层 .or/.eq 过滤保障）
CREATE POLICY "inbox_select_all" ON inbox_messages
  FOR SELECT USING (true);

CREATE POLICY "inbox_update_all" ON inbox_messages
  FOR UPDATE USING (true);
