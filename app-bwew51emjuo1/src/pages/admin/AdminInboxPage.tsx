import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { inboxStore, userStore, userGroupStore, genId } from '@/services/store';
import type { InboxMessage, UserGroup } from '@/types/types';
import { Inbox, Send, MessageSquare, RefreshCw, Trash2, Eraser, Search, Users, UserCheck } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function AdminInboxPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<InboxMessage[]>([]);
  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [replyTarget, setReplyTarget] = useState<InboxMessage | null>(null);

  // 发送表单状态
  const [recipientTab, setRecipientTab] = useState<'user' | 'group' | 'all'>('user');
  const [userSearch, setUserSearch] = useState('');
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<string[]>([]);
  const [formTitle, setFormTitle] = useState('');
  const [formContent, setFormContent] = useState('');
  const [sending, setSending] = useState(false);

  const allUsers = userStore.getAll().filter(u => u.id !== user?.id);
  const filteredUsers = allUsers.filter(u =>
    !userSearch || u.displayName.includes(userSearch) || u.username.includes(userSearch)
  );

  const load = useCallback(async () => {
    setLoading(true);
    const [msgs, grps] = await Promise.all([inboxStore.getAll(), userGroupStore.getAll()]);
    setMessages(msgs);
    setGroups(grps);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  const topMessages = messages.filter(m => !m.parentId)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const getReplies = (parentId: string) =>
    messages.filter(m => m.parentId === parentId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  function openNew() {
    setReplyTarget(null);
    setRecipientTab('user');
    setUserSearch('');
    setSelectedUserIds([]);
    setSelectedGroupIds([]);
    setFormTitle('');
    setFormContent('');
    setDialogOpen(true);
  }

  function openReply(msg: InboxMessage) {
    setReplyTarget(msg);
    const replyTo = msg.senderId === user?.id ? msg.receiverId : msg.senderId;
    setSelectedUserIds([replyTo]);
    setRecipientTab('user');
    setUserSearch('');
    setSelectedGroupIds([]);
    setFormTitle(msg.title.startsWith('Re:') ? msg.title : `Re: ${msg.title}`);
    setFormContent('');
    setDialogOpen(true);
  }

  // 计算实际收件人列表（去重）
  function resolveReceiverIds(): string[] {
    if (recipientTab === 'all') return allUsers.map(u => u.id);
    if (recipientTab === 'group') {
      const ids = new Set<string>();
      selectedGroupIds.forEach(gid => {
        const g = groups.find(x => x.id === gid);
        (g?.memberIds || []).forEach(uid => { if (uid !== user?.id) ids.add(uid); });
      });
      return Array.from(ids);
    }
    return selectedUserIds;
  }

  async function handleSend() {
    const receiverIds = resolveReceiverIds();
    if (receiverIds.length === 0) { toast.error('请至少选择一位收件人'); return; }
    if (!formContent.trim()) { toast.error('消息内容不能为空'); return; }
    setSending(true);
    await Promise.all(receiverIds.map(rid => {
      const receiver = userStore.getById(rid);
      if (!receiver) return Promise.resolve();
      return inboxStore.send({
        id: genId(),
        senderId: user!.id,
        senderName: user!.displayName,
        receiverId: rid,
        receiverName: receiver.displayName,
        title: formTitle.trim() || '来自管理员的消息',
        content: formContent.trim(),
        parentId: replyTarget?.id,
      });
    }));
    setSending(false);
    toast.success(`消息已发送给 ${receiverIds.length} 人`);
    setDialogOpen(false);
    load();
  }

  async function handleDelete(id: string) {
    await inboxStore.deleteById(id);
    toast.success('消息已删除');
    load();
  }

  async function handleClearAll() {
    await inboxStore.clearAll();
    toast.success('所有站内消息已清空');
    load();
  }

  function toggleUser(uid: string) {
    setSelectedUserIds(prev => prev.includes(uid) ? prev.filter(x => x !== uid) : [...prev, uid]);
  }

  function toggleGroup(gid: string) {
    setSelectedGroupIds(prev => prev.includes(gid) ? prev.filter(x => x !== gid) : [...prev, gid]);
  }

  const recipientSummary = () => {
    if (recipientTab === 'all') return `全体用户（${allUsers.length} 人）`;
    if (recipientTab === 'group') {
      const ids = new Set<string>();
      selectedGroupIds.forEach(gid => {
        groups.find(x => x.id === gid)?.memberIds?.forEach(uid => ids.add(uid));
      });
      return selectedGroupIds.length === 0
        ? '未选分组'
        : `${selectedGroupIds.length} 个分组（共 ${ids.size} 人）`;
    }
    return selectedUserIds.length === 0 ? '未选用户' : `${selectedUserIds.length} 位用户`;
  };

  return (
    <AdminLayout>
      <div className="max-w-4xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">站内消息</h2>
            <p className="text-sm text-muted-foreground mt-0.5">向用户发送私信，支持按用户、分组或全体发送</p>
          </div>
          <div className="flex gap-2 flex-wrap">
            <Button variant="outline" size="sm" onClick={load} className="gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" />刷新
            </Button>
            {topMessages.length > 0 && (
              <AlertDialog>
                <AlertDialogTrigger asChild>
                  <Button variant="outline" size="sm" className="gap-1.5 text-destructive hover:text-destructive hover:border-destructive">
                    <Eraser className="w-3.5 h-3.5" />清空全部
                  </Button>
                </AlertDialogTrigger>
                <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
                  <AlertDialogHeader>
                    <AlertDialogTitle>确认清空所有站内消息？</AlertDialogTitle>
                    <AlertDialogDescription>此操作将删除所有站内消息及回复，不可恢复。</AlertDialogDescription>
                  </AlertDialogHeader>
                  <AlertDialogFooter>
                    <AlertDialogCancel>取消</AlertDialogCancel>
                    <AlertDialogAction onClick={handleClearAll} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">确认清空</AlertDialogAction>
                  </AlertDialogFooter>
                </AlertDialogContent>
              </AlertDialog>
            )}
            <Button size="sm" onClick={openNew} className="gap-1.5">
              <Send className="w-4 h-4" />发送消息
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">加载中...</div>
        ) : topMessages.length === 0 ? (
          <Card className="shadow-card">
            <CardContent className="py-12 flex flex-col items-center gap-3">
              <Inbox className="w-10 h-10 text-muted-foreground" />
              <p className="text-muted-foreground text-sm">暂无站内消息</p>
            </CardContent>
          </Card>
        ) : topMessages.map(msg => {
          const replies = getReplies(msg.id);
          const isSentByMe = msg.senderId === user?.id;
          return (
            <Card key={msg.id} className="shadow-card">
              <CardContent className="p-4 space-y-3">
                <div className={cn('rounded-lg p-3 space-y-1.5', isSentByMe ? 'bg-primary/5 border border-primary/20' : 'bg-muted/50')}>
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-xs font-medium text-foreground">
                        {isSentByMe ? `发给：${msg.receiverName}` : `来自：${msg.senderName}`}
                      </span>
                      {!msg.isRead && !isSentByMe && (
                        <Badge variant="destructive" className="text-[10px] h-4 px-1">未读</Badge>
                      )}
                    </div>
                    <span className="text-xs text-muted-foreground">{new Date(msg.createdAt).toLocaleString('zh')}</span>
                  </div>
                  {msg.title && <p className="text-sm font-medium">{msg.title}</p>}
                  <p className="text-sm text-muted-foreground">{msg.content}</p>
                </div>

                {replies.map(r => {
                  const rByMe = r.senderId === user?.id;
                  return (
                    <div key={r.id} className={cn('ml-6 rounded-lg p-3 space-y-1.5 border-l-2', rByMe ? 'border-l-primary bg-primary/5' : 'border-l-muted bg-muted/30')}>
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-medium">{rByMe ? '我回复' : `${r.senderName} 回复`}</span>
                        <span className="text-xs text-muted-foreground">{new Date(r.createdAt).toLocaleString('zh')}</span>
                      </div>
                      <p className="text-sm text-muted-foreground">{r.content}</p>
                    </div>
                  );
                })}

                <div className="flex justify-end gap-2">
                  <AlertDialog>
                    <AlertDialogTrigger asChild>
                      <Button variant="ghost" size="sm" className="h-7 text-xs gap-1 text-destructive hover:text-destructive hover:bg-destructive/10">
                        <Trash2 className="w-3 h-3" />删除
                      </Button>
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
                  <Button variant="outline" size="sm" onClick={() => openReply(msg)} className="h-7 text-xs gap-1">
                    <MessageSquare className="w-3 h-3" />回复
                  </Button>
                </div>
              </CardContent>
            </Card>
          );
        })}
      </div>

      {/* 发送/回复 Dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg">
          <DialogHeader>
            <DialogTitle>{replyTarget ? '回复消息' : '发送站内消息'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-1">
            {/* 收件人选择 */}
            {!replyTarget ? (
              <div className="space-y-2">
                <Label className="text-sm">收件人</Label>
                <Tabs value={recipientTab} onValueChange={v => setRecipientTab(v as 'user' | 'group' | 'all')}>
                  <TabsList className="h-8">
                    <TabsTrigger value="user" className="text-xs h-7 gap-1"><UserCheck className="w-3 h-3" />指定用户</TabsTrigger>
                    <TabsTrigger value="group" className="text-xs h-7 gap-1"><Users className="w-3 h-3" />用户分组</TabsTrigger>
                    <TabsTrigger value="all" className="text-xs h-7">全体用户</TabsTrigger>
                  </TabsList>

                  <TabsContent value="user" className="mt-2 space-y-2">
                    <div className="relative">
                      <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                      <Input
                        placeholder="搜索姓名或用户名..."
                        value={userSearch}
                        onChange={e => setUserSearch(e.target.value)}
                        className="pl-8 h-8 text-sm"
                      />
                    </div>
                    <ScrollArea className="h-44 rounded-md border border-border">
                      <div className="p-1.5 space-y-0.5">
                        {filteredUsers.length === 0 ? (
                          <p className="text-xs text-muted-foreground text-center py-4">无匹配用户</p>
                        ) : filteredUsers.map(u => (
                          <label key={u.id} className="flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-muted cursor-pointer">
                            <Checkbox checked={selectedUserIds.includes(u.id)} onCheckedChange={() => toggleUser(u.id)} className="shrink-0" />
                            <div className="min-w-0">
                              <p className="text-sm font-medium truncate">{u.displayName}</p>
                              <p className="text-xs text-muted-foreground truncate">{u.username}</p>
                            </div>
                          </label>
                        ))}
                      </div>
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent value="group" className="mt-2">
                    <ScrollArea className="h-44 rounded-md border border-border">
                      <div className="p-1.5 space-y-0.5">
                        {groups.length === 0 ? (
                          <p className="text-xs text-muted-foreground text-center py-4">暂无分组，请先在「用户分组」页创建</p>
                        ) : groups.map(g => (
                          <label key={g.id} className="flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-muted cursor-pointer">
                            <Checkbox checked={selectedGroupIds.includes(g.id)} onCheckedChange={() => toggleGroup(g.id)} className="shrink-0" />
                            <div className="min-w-0 flex-1">
                              <p className="text-sm font-medium truncate">{g.name}</p>
                              <p className="text-xs text-muted-foreground">{g.memberIds?.length || 0} 名成员</p>
                            </div>
                          </label>
                        ))}
                      </div>
                    </ScrollArea>
                  </TabsContent>

                  <TabsContent value="all" className="mt-2">
                    <div className="rounded-lg bg-muted/50 border border-border px-4 py-3 flex items-center gap-3">
                      <Users className="w-5 h-5 text-primary shrink-0" />
                      <div>
                        <p className="text-sm font-medium">将发送给全体用户</p>
                        <p className="text-xs text-muted-foreground mt-0.5">共 {allUsers.length} 名用户（不含管理员）</p>
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>

                {/* 收件人摘要 */}
                <p className="text-xs text-muted-foreground flex items-center gap-1">
                  <span className="font-medium text-foreground">已选：</span>{recipientSummary()}
                </p>
              </div>
            ) : (
              <div className="space-y-1.5">
                <Label className="text-sm">回复给</Label>
                <div className="px-3 py-2 rounded-md bg-muted/50 text-sm text-muted-foreground">
                  {allUsers.find(u => u.id === selectedUserIds[0])?.displayName || selectedUserIds[0]}
                </div>
              </div>
            )}

            <div className="space-y-1.5">
              <Label className="text-sm font-normal">标题（可选）</Label>
              <Input placeholder="消息标题" value={formTitle} onChange={e => setFormTitle(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">内容</Label>
              <Textarea placeholder="消息内容..." value={formContent} onChange={e => setFormContent(e.target.value)} rows={4} className="resize-none" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={handleSend} disabled={sending} className="gap-1.5">
              <Send className="w-4 h-4" />{sending ? '发送中...' : '发送'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
