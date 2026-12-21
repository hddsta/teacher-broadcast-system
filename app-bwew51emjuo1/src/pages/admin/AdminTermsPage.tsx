import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { userTermsStore } from '@/services/store';
import { FileText, Save, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';

export default function AdminTermsPage() {
  const { user } = useAuth();
  const [content, setContent] = useState('');
  const [updatedAt, setUpdatedAt] = useState('');
  const [updatedBy, setUpdatedBy] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    userTermsStore.get().then(terms => {
      setContent(terms.content);
      setUpdatedAt(terms.updatedAt);
      setUpdatedBy(terms.updatedBy);
      setLoading(false);
    });
  }, []);

  async function handleSave() {
    if (!content.trim()) { toast.error('声明内容不能为空'); return; }
    setSaving(true);
    await userTermsStore.save(content.trim(), user!.displayName);
    setSaving(false);
    setUpdatedAt(new Date().toISOString());
    setUpdatedBy(user!.displayName);
    toast.success('用户使用声明已保存');
  }

  return (
    <AdminLayout>
      <div className="max-w-3xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">用户使用声明</h2>
            <p className="text-sm text-muted-foreground mt-0.5">编辑后将显示在登录页底部链接与声明页面</p>
          </div>
          <a
            href="/terms"
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center gap-1.5 text-sm text-primary hover:underline"
          >
            <ExternalLink className="w-3.5 h-3.5" />预览声明页面
          </a>
        </div>

        <Card className="shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm flex items-center gap-2">
              <FileText className="w-4 h-4" />声明正文
            </CardTitle>
            {updatedAt && (
              <CardDescription className="text-xs">
                最后更新：{new Date(updatedAt).toLocaleString('zh')}
                {updatedBy ? `（${updatedBy}）` : ''}
              </CardDescription>
            )}
          </CardHeader>
          <CardContent className="space-y-4">
            {loading ? (
              <div className="py-8 text-center text-sm text-muted-foreground">加载中...</div>
            ) : (
              <>
                <Textarea
                  value={content}
                  onChange={e => setContent(e.target.value)}
                  rows={18}
                  className="resize-y font-mono text-sm"
                  placeholder="请输入用户使用声明内容..."
                />
                <div className="flex justify-end">
                  <Button onClick={handleSave} disabled={saving} className="gap-1.5">
                    <Save className="w-4 h-4" />{saving ? '保存中...' : '保存声明'}
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
