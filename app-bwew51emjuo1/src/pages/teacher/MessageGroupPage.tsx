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
import { messageGroupStore, messageStore, logStore, genId } from '@/services/store';
import type { MessageGroup } from '@/types/types';
import { Plus, Pencil, Trash2, FolderOpen } from 'lucide-react';
import { toast } from 'sonner';

export default function MessageGroupPage() {
  const { user } = useAuth();
  const [groups, setGroups] = useState<MessageGroup[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<MessageGroup | null>(null);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');

  useEffect(() => { load(); }, []);
  function load() {
    setGroups(messageGroupStore.getAll().filter(g => g.createdBy === user?.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
  }

  function openCreate() { setEditing(null); setFormName(''); setFormDesc(''); setDialogOpen(true); }
  function openEdit(g: MessageGroup) { setEditing(g); setFormName(g.name); setFormDesc(g.description); setDialogOpen(true); }

  function handleSave() {
    if (!formName.trim()) { toast.error('分组名称不能为空'); return; }
    const g: MessageGroup = editing
      ? { ...editing, name: formName.trim(), description: formDesc.trim() }
      : { id: genId(), name: formName.trim(), description: formDesc.trim(), createdBy: user!.id, createdAt: new Date().toISOString() };
    messageGroupStore.save(g);
    toast.success(editing ? '分组已更新' : '分组已创建');
    setDialogOpen(false);
    load();
  }

  function handleDelete(id: string) {
    messageGroupStore.delete(id);
    // 取消关联
    messageStore.getAll().forEach(m => {
      if (m.groupId === id) messageStore.save({ ...m, groupId: undefined });
    });
    toast.success('分组已删除');
    setDeleteId(null);
    load();
  }

  return (
    <TeacherLayout>
      <IndustrialShell
        kicker="Message Group / Categories"
        title="消 息 分 组"
        sub="将消息按类别归组，便于管理和搜索。删除分组不会删除其中的消息，仅取消关联。"
        right={<><FolderOpen size={15} />共 <b>{groups.length}</b> 组</>}
      >
        <div className="ip-toolbar">
          <button className="ip-primary" onClick={openCreate}><Plus className="w-4 h-4" />新建分组</button>
        </div>

        {groups.length === 0 ? (
          <div className="ip-panel ip-empty ip-reveal">
            <FolderOpen />
            <p>暂无消息分组，点击上方「新建分组」创建</p>
          </div>
        ) : (
          <div className="ip-grid cards">
            {groups.map(g => {
              const count = messageStore.getAll().filter(m => m.groupId === g.id && m.senderId === user?.id).length;
              return (
                <section key={g.id} className="ip-panel ip-reveal">
                  <div className="ip-panel-head">
                    <span className="ip-index">GRP</span>
                    <span className="ip-panel-title truncate">{g.name}</span>
                    <div className="flex gap-1.5 ml-auto">
                      <button className="ip-icon" title="编辑" onClick={() => openEdit(g)}><Pencil /></button>
                      <button className="ip-icon danger" title="删除" onClick={() => setDeleteId(g.id)}><Trash2 /></button>
                    </div>
                  </div>
                  <div className="ip-panel-body">
                    {g.description && <p className="text-xs leading-relaxed" style={{ color: 'var(--ip-muted)' }}>{g.description}</p>}
                    <p className="text-xs mt-2" style={{ color: 'var(--ip-muted)' }}>包含 <span className="ip-num font-semibold" style={{ color: 'var(--ip-accent)' }}>{count}</span> 条消息</p>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </IndustrialShell>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <DialogHeader><DialogTitle>{editing ? '编辑分组' : '新建消息分组'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">分组名称</Label>
              <Input placeholder="如：紧急通知" value={formName} onChange={e => setFormName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">描述（可选）</Label>
              <Textarea placeholder="分组描述..." value={formDesc} onChange={e => setFormDesc(e.target.value)} rows={3} className="resize-none" />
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
            <AlertDialogDescription>删除后该分组下的消息将取消分组关联，消息本身不受影响。</AlertDialogDescription>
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
