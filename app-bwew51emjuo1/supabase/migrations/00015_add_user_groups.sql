
-- 用户分组表
CREATE TABLE user_groups (
  id          text        PRIMARY KEY,
  name        text        NOT NULL,
  description text        NOT NULL DEFAULT '',
  created_at  timestamptz NOT NULL DEFAULT now(),
  created_by  text        NOT NULL DEFAULT ''
);
ALTER TABLE user_groups ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_groups_all" ON user_groups FOR ALL USING (true) WITH CHECK (true);

-- 分组成员表
CREATE TABLE user_group_members (
  group_id   text NOT NULL REFERENCES user_groups(id) ON DELETE CASCADE,
  user_id    text NOT NULL,
  PRIMARY KEY (group_id, user_id)
);
ALTER TABLE user_group_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "user_group_members_all" ON user_group_members FOR ALL USING (true) WITH CHECK (true);
