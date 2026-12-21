import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { announcementStore, logStore, genId } from '@/services/store';
import type { Announcement } from '@/types/types';
import { Plus, RotateCcw, Megaphone } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function AnnouncementPage() {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [recallId, setRecallId] = useState<string | null>(null);
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [formScheduled, setFormScheduled] = useState('');

  useEffect(() => { load(); }, []);
  function load() {
    setAnnouncements(announcementStore.getAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  function handlePublish() {
    if (!formTitle.trim() || !formContent.trim()) { toast.error('公告标题和内容不能为空'); return; }
    const a: Announcement = {
      id: genId(), title: formTitle.trim(), content: formContent.trim(),
      status: 'published', publishedAt: new Date().toISOString(),
      scheduledAt: formScheduled || undefined,
      createdBy: user!.id, createdAt: new Date().toISOString(),
    };
    announcementStore.save(a);
    logStore.add({ userId: user!.id, username: user!.displayName, action: '发布公告', detail: `发布公告：${formTitle}` });
    toast.success('公告已发布，将推送至所有在线一体机');
    setDialogOpen(false);
    load();
  }

  function handleRecall(id: string) {
    const a = announcementStore.getById(id);
    if (a) announcementStore.save({ ...a, status: 'recalled' });
    logStore.add({ userId: user!.id, username: user!.displayName, action: '撤回公告', detail: `撤回公告：${a?.title}` });
    toast.success('公告已撤回');
    setRecallId(null);
    load();
  }

  return (
    <AdminLayout>
      <div className="max-w-4xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">系统公告</h2>
            <p className="text-sm text-muted-foreground mt-0.5">发布公告将推送至所有在线一体机展示</p>
          </div>
          <Button size="sm" onClick={() => { setFormTitle(''); setFormContent(''); setFormScheduled(''); setDialogOpen(true); }} className="gap-1.5">
            <Plus className="w-4 h-4" />发布公告
          </Button>
        </div>

        <div className="space-y-3">
          {announcements.length === 0 ? (
            <Card className="shadow-card">
              <CardContent className="py-12 flex flex-col items-center gap-3">
                <Megaphone className="w-10 h-10 text-muted-foreground" />
                <p className="text-muted-foreground text-sm">暂无公告</p>
              </CardContent>
            </Card>
          ) : announcements.map(a => (
            <Card key={a.id} className={cn('shadow-card border-l-2', a.status === 'published' ? 'border-l-primary' : 'border-l-muted-foreground')}>
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-semibold">{a.title}</span>
                      <Badge variant={a.status === 'published' ? 'default' : 'secondary'} className="text-xs h-5">
                        {a.status === 'published' ? '已发布' : '已撤回'}
                      </Badge>
                    </div>
                    <p className="text-sm text-muted-foreground mt-1.5">{a.content}</p>
                    <p className="text-xs text-muted-foreground mt-2">{a.publishedAt ? new Date(a.publishedAt).toLocaleString('zh') : '未发布'}</p>
                  </div>
                  {a.status === 'published' && (
                    <Button variant="outline" size="sm" onClick={() => setRecallId(a.id)} className="h-7 text-xs gap-1 shrink-0">
                      <RotateCcw className="w-3 h-3" />撤回
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <DialogHeader><DialogTitle>发布系统公告</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">公告标题</Label>
              <Input placeholder="公告标题" value={formTitle} onChange={e => setFormTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">公告内容</Label>
              <Textarea placeholder="公告内容..." value={formContent} onChange={e => setFormContent(e.target.value)} rows={5} className="resize-none" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={handlePublish} className="gap-1.5"><Megaphone className="w-4 h-4" />立即发布</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!recallId} onOpenChange={open => !open && setRecallId(null)}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>确认撤回</AlertDialogTitle>
            <AlertDialogDescription>撤回后一体机将不再显示此公告。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => recallId && handleRecall(recallId)}>确认撤回</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
