
-- 系统配置：添加自动清理开关
ALTER TABLE system_config
  ADD COLUMN IF NOT EXISTS auto_clean_enabled boolean NOT NULL DEFAULT false;

-- 客户端下载配置表（管理员设置下载地址/文件名）
CREATE TABLE IF NOT EXISTS client_download (
  id            int PRIMARY KEY DEFAULT 1,
  download_url  text NOT NULL DEFAULT '',
  file_name     text NOT NULL DEFAULT 'electron-client.zip',
  description   text NOT NULL DEFAULT '',
  version       text NOT NULL DEFAULT '',
  updated_at    timestamptz NOT NULL DEFAULT now()
);

-- 确保只有一行
INSERT INTO client_download (id, download_url, file_name, description, version)
VALUES (1,
  'https://backend.appmiaoda.com/projects/supabase318319093683892224/storage/v1/object/public/downloads/electron-client.zip',
  'electron-client.zip',
  'Windows 桌面客户端（Electron），支持消息弹窗、语音播报、自动更新',
  'latest'
)
ON CONFLICT (id) DO NOTHING;

-- RLS：所有人可读，仅管理员可改（通过 service role 写）
ALTER TABLE client_download ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "anyone can read client_download" ON client_download;
CREATE POLICY "anyone can read client_download" ON client_download FOR SELECT USING (true);
