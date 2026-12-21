
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('downloads', 'downloads', true, 52428800, ARRAY['application/zip','application/octet-stream'])
ON CONFLICT (id) DO UPDATE SET public = true;

CREATE POLICY "downloads_public_read" ON storage.objects
  FOR SELECT USING (bucket_id = 'downloads');

CREATE POLICY "downloads_service_insert" ON storage.objects
  FOR INSERT WITH CHECK (bucket_id = 'downloads');
