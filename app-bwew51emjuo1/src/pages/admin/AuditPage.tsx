import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { messageStore, logStore } from '@/services/store';
import type { Message } from '@/types/types';
import { CheckCircle, XCircle, CheckSquare } from 'lucide-react';
import { toast } from 'sonner';

export default function AuditPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [rejectDialogOpen, setRejectDialogOpen] = useState(false);
  const [rejectId, setRejectId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  useEffect(() => { load(); }, []);
  function load() {
    setMessages(messageStore.getAll().filter(m => m.status === 'pending_audit').sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setSelected(new Set());
  }

  const toggle = (id: string) => setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => setSelected(selected.size === messages.length ? new Set() : new Set(messages.map(m => m.id)));

  function approve(ids: string[]) {
    ids.forEach(id => {
      const m = messageStore.getById(id);
      if (m) messageStore.save({ ...m, status: 'sent', sentAt: new Date().toISOString() });
    });
    logStore.add({ userId: user!.id, username: user!.displayName, action: '审核通过', detail: `审核通过 ${ids.length} 条消息` });
    toast.success(`已通过 ${ids.length} 条消息`);
    load();
  }

  function openReject(id: string) { setRejectId(id); setRejectReason(''); setRejectDialogOpen(true); }

  function handleReject() {
    if (!rejectReason.trim()) { toast.error('请填写驳回原因'); return; }
    const m = messageStore.getById(rejectId!);
    if (m) messageStore.save({ ...m, status: 'rejected', rejectedReason: rejectReason.trim() });
    logStore.add({ userId: user!.id, username: user!.displayName, action: '驳回消息', detail: `驳回消息，原因：${rejectReason}` });
    toast.success('已驳回');
    setRejectDialogOpen(false);
    load();
  }

  const priorityColors: Record<string, string> = {
    normal: 'bg-muted text-muted-foreground',
    urgent: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
    critical: 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  };

  return (
    <AdminLayout>
      <div className="max-w-4xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">消息审核</h2>
            <p className="text-sm text-muted-foreground mt-0.5">审核待发送的消息，通过后消息将自动发送</p>
          </div>
          <Badge variant="secondary">{messages.length} 条待审核</Badge>
        </div>

        {messages.length > 0 && (
          <div className="flex items-center gap-3 flex-wrap">
            <label className="flex items-center gap-2 cursor-pointer">
              <Checkbox checked={selected.size === messages.length} onCheckedChange={toggleAll} />
              <span className="text-sm text-muted-foreground">全选 ({messages.length})</span>
            </label>
            {selected.size > 0 && (
              <>
                <span className="text-sm font-medium">已选 {selected.size} 条</span>
                <Button size="sm" onClick={() => approve(Array.from(selected))} className="gap-1.5 h-8 bg-[hsl(var(--success))] hover:bg-[hsl(var(--success))]/90 text-white">
                  <CheckCircle className="w-3.5 h-3.5" />批量通过
                </Button>
              </>
            )}
          </div>
        )}

        <div className="space-y-3">
          {messages.length === 0 ? (
            <Card className="shadow-card">
              <CardContent className="py-12 flex flex-col items-center gap-3">
                <CheckSquare className="w-10 h-10 text-muted-foreground" />
                <p className="text-muted-foreground text-sm">暂无待审核消息</p>
              </CardContent>
            </Card>
          ) : messages.map(m => (
            <Card key={m.id} className="shadow-card">
              <CardContent className="p-4">
                <div className="flex items-start gap-3">
                  <Checkbox className="mt-0.5 shrink-0" checked={selected.has(m.id)} onCheckedChange={() => toggle(m.id)} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium">{m.senderName}</span>
                      <span className={`text-xs px-2 py-0.5 rounded font-medium ${priorityColors[m.priority]}`}>
                        {m.priority === 'critical' ? '特急' : m.priority === 'urgent' ? '紧急' : '普通'}
                      </span>
                      <span className="text-xs text-muted-foreground">→ {m.classroomNames.join('、')}</span>
                    </div>
                    <p className="text-sm mt-1.5">{m.content}</p>
                    <p className="text-xs text-muted-foreground mt-1">{new Date(m.createdAt).toLocaleString('zh')}</p>
                  </div>
                  <div className="flex gap-1.5 shrink-0">
                    <Button size="sm" onClick={() => approve([m.id])} className="h-7 text-xs gap-1 bg-[hsl(var(--success))] hover:bg-[hsl(var(--success))]/90 text-white">
                      <CheckCircle className="w-3 h-3" />通过
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => openReject(m.id)} className="h-7 text-xs gap-1 text-destructive hover:text-destructive border-destructive/30">
                      <XCircle className="w-3 h-3" />驳回
                    </Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>

      <Dialog open={rejectDialogOpen} onOpenChange={setRejectDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <DialogHeader><DialogTitle>填写驳回原因</DialogTitle></DialogHeader>
          <Textarea placeholder="请填写驳回原因..." value={rejectReason} onChange={e => setRejectReason(e.target.value)} rows={4} className="resize-none" />
          <DialogFooter>
            <Button variant="outline" onClick={() => setRejectDialogOpen(false)}>取消</Button>
            <Button onClick={handleReject} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">确认驳回</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
