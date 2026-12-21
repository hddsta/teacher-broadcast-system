import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { customRoleStore, logStore, genId } from '@/services/store';
import type { CustomRole, Permission } from '@/types/types';
import { Plus, Pencil, Trash2, Shield } from 'lucide-react';
import { toast } from 'sonner';

const ALL_PERMISSIONS: { key: Permission; label: string; desc: string }[] = [
  { key: 'send_message', label: '发送消息', desc: '向教室发送消息' },
  { key: 'manage_classroom', label: '管理教室', desc: '添加、编辑、删除教室' },
  { key: 'view_own_messages', label: '查看消息记录', desc: '查看自己的消息历史' },
  { key: 'bulk_message', label: '批量操作', desc: '批量撤回、删除消息' },
  { key: 'search_message', label: '搜索消息', desc: '搜索历史消息' },
  { key: 'delete_message', label: '删除消息', desc: '删除自己的消息' },
  { key: 'manage_all_classrooms', label: '管理所有教室', desc: '查看和管理全部教室' },
  { key: 'view_all_messages', label: '查看所有消息', desc: '查看全体教师消息记录' },
  { key: 'view_stats', label: '查看统计', desc: '查看统计报表' },
  { key: 'remote_control', label: '远程控制', desc: '远程重启、推送更新' },
  { key: 'manage_users', label: '管理用户', desc: '增删改查用户' },
  { key: 'audit_message', label: '审核消息', desc: '审核通过或驳回消息' },
  { key: 'view_logs', label: '查看操作日志', desc: '查看系统操作日志' },
  { key: 'publish_announcement', label: '发布公告', desc: '发布和撤回系统公告' },
  { key: 'export_data', label: '导出数据', desc: '导出消息记录和报表' },
  { key: 'system_config', label: '系统配置', desc: '修改系统配置项' },
  { key: 'manage_permissions', label: '权限管理', desc: '管理自定义角色和权限' },
  { key: 'hard_delete_message', label: '彻底删除消息', desc: '物理删除消息记录，不可恢复（仅系统管理员）' },
  { key: 'view_delete_audit', label: '查看删除审计日志', desc: '查看硬删除审计记录（仅系统管理员）' },
  { key: 'view_licenses', label: '查看授权信息', desc: '集中查看与维护授权项台账（仅系统管理员）' },
  { key: 'view_reading_stats', label: '查看读书声看板', desc: '按权限范围查看班级读书情况' },
];

export default function PermissionsPage() {
  const { user } = useAuth();
  const [roles, setRoles] = useState<CustomRole[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<CustomRole | null>(null);
  const [formName, setFormName] = useState('');
  const [formPerms, setFormPerms] = useState<Set<Permission>>(new Set());

  useEffect(() => { load(); }, []);
  function load() { setRoles(customRoleStore.getAll()); }

  function openCreate() { setEditing(null); setFormName(''); setFormPerms(new Set()); setDialogOpen(true); }
  function openEdit(r: CustomRole) { setEditing(r); setFormName(r.name); setFormPerms(new Set(r.permissions as Permission[])); setDialogOpen(true); }

  function handleSave() {
    if (!formName.trim()) { toast.error('角色名称不能为空'); return; }
    const r: CustomRole = editing
      ? { ...editing, name: formName.trim(), permissions: Array.from(formPerms) }
      : { id: genId(), name: formName.trim(), permissions: Array.from(formPerms), createdAt: new Date().toISOString() };
    customRoleStore.save(r);
    toast.success(editing ? '角色已更新' : '角色已创建');
    setDialogOpen(false);
    load();
  }

  function handleDelete(id: string) {
    customRoleStore.delete(id);
    toast.success('角色已删除');
    setDeleteId(null);
    load();
  }

  const togglePerm = (p: Permission) => {
    setFormPerms(prev => { const n = new Set(prev); n.has(p) ? n.delete(p) : n.add(p); return n; });
  };

  return (
    <AdminLayout>
      <div className="max-w-4xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">权限配置</h2>
            <p className="text-sm text-muted-foreground mt-0.5">创建自定义角色，自由配置权限组合</p>
          </div>
          <Button size="sm" onClick={openCreate} className="gap-1.5"><Plus className="w-4 h-4" />新建角色</Button>
        </div>

        {roles.length === 0 ? (
          <Card className="shadow-card">
            <CardContent className="py-12 flex flex-col items-center gap-3">
              <Shield className="w-10 h-10 text-muted-foreground" />
              <p className="text-muted-foreground text-sm">暂无自定义角色，点击新建</p>
            </CardContent>
          </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {roles.map(r => {
              const perms = r.permissions as Permission[];
              return (
                <Card key={r.id} className="shadow-card h-full flex flex-col">
                  <CardHeader className="pb-2">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-sm font-semibold flex items-center gap-1.5">
                        <Shield className="w-4 h-4 text-primary shrink-0" />{r.name}
                      </CardTitle>
                      <div className="flex gap-1 shrink-0">
                        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(r)}><Pencil className="w-3.5 h-3.5" /></Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteId(r.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0 flex-1">
                    <div className="flex flex-wrap gap-1">
                      {perms.map(p => {
                        const pd = ALL_PERMISSIONS.find(x => x.key === p);
                        return pd ? <Badge key={p} variant="secondary" className="text-xs h-5">{pd.label}</Badge> : null;
                      })}
                      {perms.length === 0 && <span className="text-xs text-muted-foreground">无权限</span>}
                    </div>
                    <p className="text-xs text-muted-foreground mt-2">{perms.length} 项权限</p>
                  </CardContent>
                </Card>
              );
            })}
          </div>
        )}
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-2xl">
          <DialogHeader><DialogTitle>{editing ? '编辑角色权限' : '新建自定义角色'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">角色名称</Label>
              <Input placeholder="如：年级主任" value={formName} onChange={e => setFormName(e.target.value)} />
            </div>
            <div>
              <Label className="text-sm font-normal block mb-2">权限配置</Label>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2 max-h-80 overflow-y-auto p-1">
                {ALL_PERMISSIONS.map(p => (
                  <label key={p.key} className="flex items-start gap-2.5 p-2.5 rounded hover:bg-muted cursor-pointer border border-transparent hover:border-border transition-colors">
                    <Checkbox className="mt-0.5 shrink-0" checked={formPerms.has(p.key)} onCheckedChange={() => togglePerm(p.key)} />
                    <div className="min-w-0">
                      <div className="text-sm font-medium">{p.label}</div>
                      <div className="text-xs text-muted-foreground">{p.desc}</div>
                    </div>
                  </label>
                ))}
              </div>
              <div className="mt-2 text-xs text-muted-foreground">已选 {formPerms.size} 项权限</div>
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
            <AlertDialogTitle>确认删除角色</AlertDialogTitle>
            <AlertDialogDescription>如该角色已分配给用户，删除后用户将恢复默认权限。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && handleDelete(deleteId)} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
