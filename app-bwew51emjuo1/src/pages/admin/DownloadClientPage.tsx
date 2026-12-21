import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Separator } from '@/components/ui/separator';
import {
  ExternalLink, Upload, Link2, Save, PackageOpen, RotateCcw, HardDriveDownload, Info,
} from 'lucide-react';
import { toast } from 'sonner';
import { clientDownloadStore } from '@/services/store';
import { supabase } from '@/db/supabase';
import type { ClientDownloadConfig } from '@/types/types';

export default function DownloadClientPage() {
  const [dlConfig, setDlConfig] = useState<ClientDownloadConfig>({
    downloadUrl: '',
    fileName: 'electron-client.zip',
    description: '',
    version: 'latest',
  });
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    clientDownloadStore.get().then(cfg => setDlConfig(cfg));
  }, []);

  async function handleSaveDlConfig() {
    if (!dlConfig.downloadUrl.trim()) { toast.warning('请填写下载地址'); return; }
    setSaving(true);
    try {
      await clientDownloadStore.save({
        downloadUrl: dlConfig.downloadUrl.trim(),
        fileName: dlConfig.fileName.trim() || 'electron-client.zip',
        description: dlConfig.description.trim(),
        version: dlConfig.version.trim() || 'latest',
      });
      toast.success('下载配置已保存');
    } catch {
      toast.error('保存失败，请重试');
    } finally {
      setSaving(false);
    }
  }

  // 一键使用服务端自带的客户端安装包（无需上传，始终指向最新版）
  function handleUseDefault() {
    setDlConfig(prev => ({
      ...prev,
      downloadUrl: '/downloads/client-setup.exe',
      fileName: '教师喊话系统客户端 Setup 1.0.0.exe',
      description: prev.description || '教室一体机客户端（局域网版安装包）',
      version: prev.version && prev.version !== 'latest' ? prev.version : '1.0.0',
    }));
    toast.success('已选择服务端默认客户端安装包，点「保存配置」生效');
  }

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    // 安装包通常较大，提前给出明确边界，避免上传一半才失败
    if (file.size > 250 * 1024 * 1024) {
      toast.error('文件超过 250 MB 上限；建议直接用「使用默认安装包」，无需上传');
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }
    setUploading(true);
    setUploadProgress(0);
    try {
      const fileName = file.name;
      // 上传到服务端 Storage（downloads bucket），服务端上限已放宽到 250MB
      const { error } = await supabase.storage
        .from('downloads')
        .upload(fileName, file, { upsert: true, contentType: file.type || 'application/octet-stream' });
      if (error) throw error;
      setUploadProgress(80);
      // 局域网版使用相对路径，确保在任意 IP / 端口下都能访问
      const publicUrl = '/storage/v1/object/public/downloads/' + encodeURIComponent(fileName);
      setDlConfig(prev => ({ ...prev, downloadUrl: publicUrl, fileName }));
      setUploadProgress(100);
      toast.success(`上传成功：${fileName}（记得点「保存配置」）`);
      setTimeout(() => setUploadProgress(0), 1500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error(`上传失败：${msg}。建议直接用「使用默认安装包」，无需上传`);
      setUploadProgress(0);
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  return (
    <div className="p-4 md:p-6 space-y-6 max-w-4xl">
      {/* 页头 */}
      <div>
        <h1 className="text-xl font-semibold text-foreground text-balance">一体机部署</h1>
        <p className="text-sm text-muted-foreground mt-1 text-pretty">
          管理教室一体机客户端的下载地址，一键使用服务端自带安装包。
        </p>
      </div>

      {/* ── 客户端下载管理（管理员设置） ── */}
      <Card className="border-primary/30 bg-primary/5">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <PackageOpen className="w-5 h-5 text-primary" />
            <CardTitle className="text-base font-semibold text-balance">Electron 客户端下载管理</CardTitle>
            <Badge variant="default" className="h-5 text-[10px]">管理员</Badge>
          </div>
          <CardDescription className="text-pretty">
            设置桌面客户端的下载地址，用户登录后可在菜单中看到下载入口。默认使用服务端自带的客户端安装包，无需上传。
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* 推荐：使用服务端默认安装包 */}
          <div className="flex items-start gap-3 p-3 rounded-lg border border-primary/30 bg-primary/5">
            <HardDriveDownload className="w-5 h-5 text-primary shrink-0 mt-0.5" />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium text-foreground">使用服务端默认安装包（推荐）</p>
              <p className="text-xs text-muted-foreground mt-0.5 text-pretty">
                直接下载部署目录「客户端安装包」里的最新 exe，更新安装包后自动生效，无需手动上传。
              </p>
              <Button variant="secondary" size="sm" className="gap-1.5 h-8 mt-2" onClick={handleUseDefault}>
                <RotateCcw className="w-3.5 h-3.5" />使用默认安装包
              </Button>
            </div>
          </div>

          {/* 上传文件（可选） */}
          <div className="space-y-1.5">
            <Label className="text-sm font-medium flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5" />或上传自定义安装包（可选）
            </Label>
            <div className="flex items-center gap-2 flex-wrap">
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,.exe,.dmg,.AppImage,.deb,.rpm"
                className="hidden"
                onChange={handleFileUpload}
              />
              <Button
                variant="outline"
                size="sm"
                className="gap-1.5 h-9"
                disabled={uploading}
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload className="w-3.5 h-3.5" />
                {uploading ? `上传中 ${uploadProgress}%` : '选择文件上传'}
              </Button>
              <p className="text-xs text-muted-foreground">支持 .zip / .exe 等，单个最大 250 MB，上传后填入下方地址</p>
            </div>
            {uploadProgress > 0 && uploadProgress < 100 && (
              <div className="h-1.5 w-full bg-muted rounded-full overflow-hidden">
                <div className="h-full bg-primary transition-all duration-300" style={{ width: `${uploadProgress}%` }} />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Separator className="flex-1" /><span>或直接填写下载链接</span><Separator className="flex-1" />
          </div>

          {/* 下载地址 */}
          <div className="space-y-1.5">
            <Label className="text-sm font-medium flex items-center gap-1.5">
              <Link2 className="w-3.5 h-3.5" />下载地址 URL
            </Label>
            <Input
              placeholder="/downloads/client-setup.exe 或 https://..."
              value={dlConfig.downloadUrl}
              onChange={e => setDlConfig(prev => ({ ...prev, downloadUrl: e.target.value }))}
              className="font-mono text-xs"
            />
            <p className="text-xs text-muted-foreground flex items-start gap-1.5">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              局域网版推荐用相对路径（如 <code className="font-mono">/downloads/client-setup.exe</code>），换 IP / 端口无需重配；相对路径可直接点下方「预览下载链接」验证。
            </p>
          </div>

          {/* 文件名 / 版本号 / 描述 */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">文件名称</Label>
              <Input
                placeholder="electron-client.zip"
                value={dlConfig.fileName}
                onChange={e => setDlConfig(prev => ({ ...prev, fileName: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-medium">版本号</Label>
              <Input
                placeholder="v1.0.0"
                value={dlConfig.version}
                onChange={e => setDlConfig(prev => ({ ...prev, version: e.target.value }))}
              />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label className="text-sm font-medium">描述（可选）</Label>
            <Input
              placeholder="客户端功能说明..."
              value={dlConfig.description}
              onChange={e => setDlConfig(prev => ({ ...prev, description: e.target.value }))}
            />
          </div>

          <div className="flex items-center justify-between flex-wrap gap-2 pt-1">
            {dlConfig.downloadUrl && (
              <a
                href={dlConfig.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 text-xs text-primary hover:underline"
              >
                <ExternalLink className="w-3 h-3" />预览下载链接
              </a>
            )}
            <Button size="sm" className="gap-1.5 ml-auto" onClick={handleSaveDlConfig} disabled={saving}>
              <Save className="w-3.5 h-3.5" />
              {saving ? '保存中...' : '保存配置'}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
