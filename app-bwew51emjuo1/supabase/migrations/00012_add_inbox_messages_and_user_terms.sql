
-- ─── 站内消息表 ────────────────────────────────────────────────────────────
CREATE TABLE inbox_messages (
  id          text        PRIMARY KEY,
  sender_id   text        NOT NULL,
  sender_name text        NOT NULL,
  receiver_id text        NOT NULL,
  receiver_name text      NOT NULL,
  title       text        NOT NULL DEFAULT '',
  content     text        NOT NULL,
  is_read     boolean     NOT NULL DEFAULT false,
  parent_id   text        REFERENCES inbox_messages(id) ON DELETE SET NULL,
  created_at  timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE inbox_messages ENABLE ROW LEVEL SECURITY;

-- 用户可查看自己收到或发出的消息
CREATE POLICY "inbox_select_own" ON inbox_messages
  FOR SELECT USING (
    sender_id   = current_setting('app.current_user_id', true)
    OR receiver_id = current_setting('app.current_user_id', true)
  );

-- 已认证用户可发送消息
CREATE POLICY "inbox_insert_auth" ON inbox_messages
  FOR INSERT WITH CHECK (true);

-- 收件人可将消息标记为已读
CREATE POLICY "inbox_update_read" ON inbox_messages
  FOR UPDATE USING (
    receiver_id = current_setting('app.current_user_id', true)
  );

-- ─── 用户使用声明表 ────────────────────────────────────────────────────────
CREATE TABLE user_terms (
  id          integer     PRIMARY KEY DEFAULT 1,
  content     text        NOT NULL DEFAULT '',
  updated_at  timestamptz NOT NULL DEFAULT now(),
  updated_by  text        NOT NULL DEFAULT ''
);

ALTER TABLE user_terms ENABLE ROW LEVEL SECURITY;

-- 任何人（含匿名）可查看
CREATE POLICY "terms_select_all" ON user_terms
  FOR SELECT USING (true);

-- 任何人可插入（初始化）
CREATE POLICY "terms_insert_all" ON user_terms
  FOR INSERT WITH CHECK (true);

-- 任何人可更新（由应用层控制只有管理员才会调用）
CREATE POLICY "terms_update_all" ON user_terms
  FOR UPDATE USING (true);

-- 插入默认空记录（id=1）
INSERT INTO user_terms (id, content, updated_at, updated_by)
VALUES (1, '本系统为教师内部使用的课堂消息播报工具，用户须遵守相关法律法规，不得发送违规内容。', now(), 'system')
ON CONFLICT (id) DO NOTHING;
