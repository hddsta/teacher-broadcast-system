import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import IndustrialShell from '@/components/layouts/IndustrialShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { templateStore, logStore, genId } from '@/services/store';
import type { MessageTemplate } from '@/types/types';
import { Plus, Pencil, Trash2, FileText, Copy } from 'lucide-react';
import { toast } from 'sonner';

export default function TemplatePage() {
  const { user } = useAuth();
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<MessageTemplate | null>(null);
  const [formName, setFormName] = useState('');
  const [formContent, setFormContent] = useState('');

  useEffect(() => { load(); }, []);
  function load() {
    setTemplates(templateStore.getAll().filter(t => t.createdBy === user?.id || user?.role === 'admin').sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  function openCreate() { setEditing(null); setFormName(''); setFormContent(''); setDialogOpen(true); }
  function openEdit(t: MessageTemplate) { setEditing(t); setFormName(t.name); setFormContent(t.content); setDialogOpen(true); }

  function handleSave() {
    if (!formName.trim()) { toast.error('模板名称不能为空'); return; }
    if (!formContent.trim()) { toast.error('模板内容不能为空'); return; }
    const t: MessageTemplate = editing
      ? { ...editing, name: formName.trim(), content: formContent.trim() }
      : { id: genId(), name: formName.trim(), content: formContent.trim(), createdBy: user!.id, createdAt: new Date().toISOString() };
    templateStore.save(t);
    logStore.add({ userId: user!.id, username: user!.displayName, action: editing ? '编辑模板' : '创建模板', detail: `${editing ? '编辑' : '创建'}模板 ${formName}` });
    toast.success(editing ? '模板已更新' : '模板已创建');
    setDialogOpen(false);
    load();
  }

  function handleDelete(id: string) {
    templateStore.delete(id);
    toast.success('模板已删除');
    setDeleteId(null);
    load();
  }

  return (
    <TeacherLayout>
      <IndustrialShell
        kicker="Template / Quick Phrases"
        title="消 息 模 板"
        sub="管理常用消息模板，发送时快速选用。模板中的内容可一键复制或直接套用到发送消息。"
        right={<><FileText size={15} />共 <b>{templates.length}</b> 套</>}
      >
        <div className="ip-toolbar">
          <button className="ip-primary" onClick={openCreate}><Plus className="w-4 h-4" />新建模板</button>
          <span className="ip-hint">创建后可在「发送消息」中一键选用</span>
        </div>

        {templates.length === 0 ? (
          <div className="ip-panel ip-empty ip-reveal">
            <FileText />
            <p>暂无模板，点击上方「新建模板」创建</p>
          </div>
        ) : (
          <div className="ip-grid cards">
            {templates.map(t => (
              <section key={t.id} className="ip-panel ip-reveal">
                <div className="ip-panel-head">
                  <span className="ip-index">TPL</span>
                  <span className="ip-panel-title truncate">{t.name}</span>
                  <div className="flex gap-1.5 ml-auto">
                    <button className="ip-icon" title="复制内容" onClick={() => { navigator.clipboard.writeText(t.content); toast.success('内容已复制'); }}><Copy /></button>
                    <button className="ip-icon" title="编辑" onClick={() => openEdit(t)}><Pencil /></button>
                    <button className="ip-icon danger" title="删除" onClick={() => setDeleteId(t.id)}><Trash2 /></button>
                  </div>
                </div>
                <div className="ip-panel-body">
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--ip-muted)' }}>{t.content}</p>
                  <p className="ip-num text-xs mt-3" style={{ color: 'var(--ip-muted)' }}>{new Date(t.createdAt).toLocaleDateString('zh')}</p>
                </div>
              </section>
            ))}
          </div>
        )}
      </IndustrialShell>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <DialogHeader><DialogTitle>{editing ? '编辑模板' : '新建模板'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">模板名称</Label>
              <Input placeholder="如：课间操提醒" value={formName} onChange={e => setFormName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">模板内容</Label>
              <Textarea placeholder="请输入模板内容..." value={formContent} onChange={e => setFormContent(e.target.value)} rows={5} className="resize-none" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={handleSave}>{editing ? '保存' : '创建'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <AlertDialog open={!!deleteId} onOpenChange={open => !open && setDeleteId(null)}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>确认删除该模板？此操作不可撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && handleDelete(deleteId)} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </TeacherLayout>
  );
}
