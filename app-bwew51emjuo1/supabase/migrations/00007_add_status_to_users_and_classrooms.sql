
-- 用户状态：active=正常使用，pending=待审核，disabled=已禁用
ALTER TABLE users ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

-- 教室状态：active=正常，pending=待审核，disabled=已禁用
ALTER TABLE classrooms ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'active';

-- 将已有数据设为 active
UPDATE users SET status = 'active' WHERE status IS NULL OR status = '';
UPDATE classrooms SET status = 'active' WHERE status IS NULL OR status = '';
