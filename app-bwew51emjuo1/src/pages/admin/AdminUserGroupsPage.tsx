import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger } from '@/components/ui/alert-dialog';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { userGroupStore, userStore, genId } from '@/services/store';
import type { UserGroup } from '@/types/types';
import { Users, Plus, Pencil, Trash2, RefreshCw, Search, UserCheck } from 'lucide-react';
import { toast } from 'sonner';

export default function AdminUserGroupsPage() {
  const { user } = useAuth();
  const [groups, setGroups] = useState<UserGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editTarget, setEditTarget] = useState<UserGroup | null>(null);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formMemberIds, setFormMemberIds] = useState<string[]>([]);
  const [userSearch, setUserSearch] = useState('');
  const [saving, setSaving] = useState(false);

  const allUsers = userStore.getAll().filter(u => u.role !== 'admin');

  const filteredUsers = allUsers.filter(u =>
    !userSearch ||
    u.displayName.includes(userSearch) ||
    u.username.includes(userSearch)
  );

  const load = useCallback(async () => {
    setLoading(true);
    const data = await userGroupStore.getAll();
    setGroups(data);
    setLoading(false);
  }, []);

  useEffect(() => { load(); }, [load]);

  function openCreate() {
    setEditTarget(null);
    setFormName('');
    setFormDesc('');
    setFormMemberIds([]);
    setUserSearch('');
    setDialogOpen(true);
  }

  function openEdit(g: UserGroup) {
    setEditTarget(g);
    setFormName(g.name);
    setFormDesc(g.description);
    setFormMemberIds(g.memberIds || []);
    setUserSearch('');
    setDialogOpen(true);
  }

  function toggleMember(uid: string) {
    setFormMemberIds(prev =>
      prev.includes(uid) ? prev.filter(id => id !== uid) : [...prev, uid]
    );
  }

  async function handleSave() {
    if (!formName.trim()) { toast.error('请填写分组名称'); return; }
    setSaving(true);
    if (editTarget) {
      await userGroupStore.update(editTarget.id, formName.trim(), formDesc.trim(), formMemberIds);
      toast.success('分组已更新');
    } else {
      await userGroupStore.create(
        { id: genId(), name: formName.trim(), description: formDesc.trim(), createdBy: user!.id },
        formMemberIds
      );
      toast.success('分组已创建');
    }
    setSaving(false);
    setDialogOpen(false);
    load();
  }

  async function handleDelete(id: string) {
    await userGroupStore.delete(id);
    toast.success('分组已删除');
    load();
  }

  return (
    <AdminLayout>
      <div className="max-w-4xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">用户分组</h2>
            <p className="text-sm text-muted-foreground mt-0.5">对用户进行分组管理，发站内消息时可按组群发</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={load} className="gap-1.5">
              <RefreshCw className="w-3.5 h-3.5" />刷新
            </Button>
            <Button size="sm" onClick={openCreate} className="gap-1.5">
              <Plus className="w-4 h-4" />新建分组
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">加载中...</div>
        ) : groups.length === 0 ? (
          <Card className="shadow-card">
            <CardContent className="py-12 flex flex-col items-center gap-3">
              <Users className="w-10 h-10 text-muted-foreground" />
              <p className="text-muted-foreground text-sm">暂无用户分组，点击「新建分组」创建</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {groups.map(g => {
              const members = allUsers.filter(u => (g.memberIds || []).includes(u.id));
              return (
                <Card key={g.id} className="shadow-card">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <CardTitle className="text-sm font-semibold truncate">{g.name}</CardTitle>
                        {g.description && (
                          <CardDescription className="text-xs mt-0.5 line-clamp-2">{g.description}</CardDescription>
                        )}
                      </div>
                      <div className="flex gap-1 shrink-0">
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => openEdit(g)}>
                          <Pencil className="w-3.5 h-3.5" />
                        </Button>
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive hover:text-destructive hover:bg-destructive/10">
                              <Trash2 className="w-3.5 h-3.5" />
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
                            <AlertDialogHeader>
                              <AlertDialogTitle>确认删除分组「{g.name}」？</AlertDialogTitle>
                              <AlertDialogDescription>删除后成员不受影响，仅分组本身被移除。</AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel>取消</AlertDialogCancel>
                              <AlertDialogAction onClick={() => handleDelete(g.id)} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
                                确认删除
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    <div className="flex items-center gap-1.5 mb-2">
                      <UserCheck className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                      <span className="text-xs text-muted-foreground">{members.length} 名成员</span>
                    </div>
                    {members.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {members.slice(0, 6).map(m => (
                          <Badge key={m.id} variant="secondary" className="text-[10px] h-5 px-1.5">{m.displayName}</Badge>
                        ))}
                        {members.length > 6 && (
                          <Badge variant="secondary" className="text-[10px] h-5 px-1.5">+{members.length - 6}</Badge>
                        )}
                      </div>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editTarget ? '编辑分组' : '新建用户分组'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm">分组名称</Label>
              <Input placeholder="如：高一年级、班主任组..." value={formName} onChange={e => setFormName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm">描述（可选）</Label>
              <Textarea placeholder="分组说明..." value={formDesc} onChange={e => setFormDesc(e.target.value)} rows={2} className="resize-none" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm">选择成员（已选 {formMemberIds.length} 人）</Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground pointer-events-none" />
                <Input
                  placeholder="搜索姓名或用户名..."
                  value={userSearch}
                  onChange={e => setUserSearch(e.target.value)}
                  className="pl-8"
                />
              </div>
              <ScrollArea className="h-52 rounded-md border border-border">
                <div className="p-2 space-y-0.5">
                  {filteredUsers.length === 0 ? (
                    <p className="text-xs text-muted-foreground text-center py-4">无匹配用户</p>
                  ) : filteredUsers.map(u => (
                    <label
                      key={u.id}
                      className="flex items-center gap-2.5 px-2 py-1.5 rounded hover:bg-muted cursor-pointer"
                    >
                      <Checkbox
                        checked={formMemberIds.includes(u.id)}
                        onCheckedChange={() => toggleMember(u.id)}
                        className="shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium truncate">{u.displayName}</p>
                        <p className="text-xs text-muted-foreground truncate">{u.username}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </ScrollArea>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={handleSave} disabled={saving} className="gap-1.5">
              {saving ? '保存中...' : (editTarget ? '保存修改' : '创建分组')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}
