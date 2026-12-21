
-- images 存储桶（公开读，用于二维码等图片）
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('images', 'images', true, 5242880, ARRAY['image/jpeg','image/png','image/webp','image/gif','image/avif']);

CREATE POLICY "images_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'images');

CREATE POLICY "images_anon_insert" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'images');

CREATE POLICY "images_anon_delete" ON storage.objects
  FOR DELETE USING (bucket_id = 'images');

-- system_config 增加打赏相关字段
ALTER TABLE system_config
  ADD COLUMN donation_qrcode_url TEXT NOT NULL DEFAULT '',
  ADD COLUMN donation_description TEXT NOT NULL DEFAULT '';
