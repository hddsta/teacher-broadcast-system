
-- users 表增加学校和备注字段
ALTER TABLE users ADD COLUMN IF NOT EXISTS school TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS notes TEXT NOT NULL DEFAULT '';

-- classrooms 表增加学校字段（冗余存储，便于独立查询）
ALTER TABLE classrooms ADD COLUMN IF NOT EXISTS school TEXT NOT NULL DEFAULT '';
