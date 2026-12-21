import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import IndustrialShell from '@/components/layouts/IndustrialShell';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { inboxStore, userStore, genId } from '@/services/store';
import type { InboxMessage } from '@/types/types';
import { Inbox, MessageSquare, RefreshCw, Send, Trash2, Eraser } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

function getAdminUser() {
  return userStore.getAll().find(u => u.role === 'admin') || null;
}

export default function UserInboxPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [replyTarget, setReplyTarget] = useState<InboxMessage | null>(null);
  const [replyContent, setReplyContent] = useState('');
  const [sending, setSending] = useState(false);

  const load = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    const data = await inboxStore.getByUser(user.id);
    setMessages(data);
    setLoading(false);
    data.filter(m => m.receiverId === user.id && !m.isRead).forEach(m => inboxStore.markRead(m.id));
  }, [user]);

  useEffect(() => { load(); }, [load]);

  const topMessages = messages.filter(m => !m.parentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const getReplies = (parentId: string) =>
    messages.filter(m => m.parentId === parentId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  async function handleReply() {
    if (!replyContent.trim()) { toast.error('回复内容不能为空'); return; }
    if (!replyTarget) return;
    const admin = getAdminUser();
    const receiverId = replyTarget.senderId === user?.id ? replyTarget.receiverId : replyTarget.senderId;
    const receiverName = replyTarget.senderId === user?.id ? replyTarget.receiverName : replyTarget.senderName;
    setSending(true);
    await inboxStore.send({
      id: genId(),
      senderId: user!.id,
      senderName: user!.displayName,
      receiverId: admin?.id || receiverId,
      receiverName: admin?.displayName || receiverName,
      title: replyTarget.title.startsWith('Re:') ? replyTarget.title : `Re: ${replyTarget.title}`,
      content: replyContent.trim(),
      parentId: replyTarget.id,
    });
    setSending(false);
    toast.success('回复已发送');
    setReplyTarget(null);
    setReplyContent('');
    load();
  }

  async function handleDelete(id: string) {
    await inboxStore.deleteById(id);
    toast.success('消息已删除');
    load();
  }

  async function handleClear() {
    if (!user) return;
    await inboxStore.clearByUser(user.id);
    toast.success('收件箱已清空');
    load();
  }

  const unreadCount = messages.filter(m => m.receiverId === user?.id && !m.isRead).length;

  return (
    <TeacherLayout>
      <IndustrialShell
        kicker="Inbox / Internal Messages"
        title="消 息 收 件 箱"
        sub="来自管理员及其他教师的站内消息，可在此查看与回复。"
        right={<><Inbox size={15} />{unreadCount > 0 ? <>未读 <b>{unreadCount}</b> 条</> : <>全部已读</>}</>}
      >
        <div className="ip-toolbar">
          <button className="ip-btn" onClick={load}><RefreshCw className="w-3.5 h-3.5" />刷新</button>
          {topMessages.length > 0 && (
            <AlertDialog>
              <AlertDialogTrigger asChild>
                <button className="ip-icon danger" title="清空收件箱"><Eraser /></button>
              </AlertDialogTrigger>
              <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
                <AlertDialogHeader>
                  <AlertDialogTitle>确认清空收件箱？</AlertDialogTitle>
                  <AlertDialogDescription>将删除您所有的站内消息记录，不可恢复。</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel>取消</AlertDialogCancel>
                  <AlertDialogAction onClick={handleClear} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">确认清空</AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
          <span className="ip-hint">共 {topMessages.length} 条会话</span>
        </div>

        {loading ? (
          <div className="ip-panel ip-empty ip-reveal"><p>加载中...</p></div>
        ) : topMessages.length === 0 ? (
          <div className="ip-panel ip-empty ip-reveal"><Inbox /><p>暂无消息</p></div>
        ) : topMessages.map(msg => {
          const isSentByMe = msg.senderId === user?.id;
          const replies = getReplies(msg.id);
          return (
            <section key={msg.id} className="ip-panel ip-reveal" style={{ marginBottom: 14 }}>
              <div className="ip-panel-body space-y-3">
                <div className={cn('ip-bubble', !isSentByMe && 'in')}>
                  <div className="ip-meta">
                    <span>{isSentByMe ? `发给：${msg.receiverName}` : `来自：${msg.senderName}`}</span>
                    <span className="ip-num">{new Date(msg.createdAt).toLocaleString('zh')}</span>
                  </div>
                  {msg.title && <p className="ip-body" style={{ fontWeight: 600 }}>{msg.title}</p>}
                  <p className="ip-body" style={{ color: 'var(--ip-muted)' }}>{msg.content}</p>
                </div>

                {replies.map(r => {
                  const rByMe = r.senderId === user?.id;
                  return (
                    <div key={r.id} className={cn('ip-bubble reply', rByMe && 'mine')}>
                      <div className="ip-meta">
                        <span>{rByMe ? '我回复' : `${r.senderName} 回复`}</span>
                        <span className="ip-num">{new Date(r.createdAt).toLocaleString('zh')}</span>
                      </div>
                      <p className="ip-body" style={{ color: 'var(--ip-muted)' }}>{r.content}</p>
                    </div>
                  );
                })}

                <div className="flex justify-end gap-2">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <button className="ip-icon danger" title="删除"><Trash2 /></button>
                    </AlertDialogTrigger>
                    <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
                      <AlertDialogHeader>
                        <AlertDialogTitle>确认删除这条消息？</AlertDialogTitle>
                        <AlertDialogDescription>删除后该消息及所有回复将不可恢复。</AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel>取消</AlertDialogCancel>
                        <AlertDialogAction onClick={() => handleDelete(msg.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">确认删除</AlertDialogAction>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                  {!isSentByMe && (
                    <button className="ip-btn" onClick={() => { setReplyTarget(msg); setReplyContent(''); }}><MessageSquare className="w-3 h-3" />回复</button>
                  )}
                </div>
              </div>
            </section>
          );
        })}
      </IndustrialShell>

      <Dialog open={!!replyTarget} onOpenChange={open => !open && setReplyTarget(null)}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <DialogHeader>
            <DialogTitle>回复消息</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            {replyTarget && (
              <div className="rounded bg-muted/50 p-3 text-sm text-muted-foreground">
                <p className="font-medium text-foreground mb-1">{replyTarget.title || '原消息'}</p>
                <p className="line-clamp-3">{replyTarget.content}</p>
              </div>
            )}
            <Textarea
              placeholder="输入回复内容..."
              value={replyContent}
              onChange={e => setReplyContent(e.target.value)}
              rows={5}
              className="resize-none"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setReplyTarget(null)}>取消</Button>
            <Button onClick={handleReply} disabled={sending} className="gap-1.5">
              <Send className="w-4 h-4" />{sending ? '发送中...' : '发送回复'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </TeacherLayout>
  );
}
