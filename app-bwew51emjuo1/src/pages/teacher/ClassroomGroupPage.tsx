import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import IndustrialShell from '@/components/layouts/IndustrialShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { classroomGroupStore, classroomStore, logStore, genId } from '@/services/store';
import type { ClassroomGroup, Classroom } from '@/types/types';
import { Plus, Pencil, Trash2, Layers } from 'lucide-react';
import { toast } from 'sonner';

export default function ClassroomGroupPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [groups, setGroups] = useState<ClassroomGroup[]>([]);
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<ClassroomGroup | null>(null);
  const [formName, setFormName] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formClassroomIds, setFormClassroomIds] = useState<string[]>([]);

  useEffect(() => { load(); }, []);
  function load() {
    // 分组：管理员看全部，普通用户只看自己创建的
    setGroups(
      (isAdmin
        ? classroomGroupStore.getAll()
        : classroomGroupStore.getAll().filter(g => g.createdBy === user?.id)
      ).sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    );
    const all = classroomStore.getAll().filter(c => c.status === 'active');
    // 教室：管理员看全部，普通用户只看自己名下的（分组写回 classroom.groupIds，故科任教师只读可见，不在此页写回）
    setClassrooms(isAdmin ? all : all.filter(c => c.createdBy === user?.id));
  }

  function openCreate() { setEditing(null); setFormName(''); setFormDesc(''); setFormClassroomIds([]); setDialogOpen(true); }
  function openEdit(g: ClassroomGroup) { setEditing(g); setFormName(g.name); setFormDesc(g.description); setFormClassroomIds([...g.classroomIds]); setDialogOpen(true); }

  function handleSave() {
    if (!formName.trim()) { toast.error('分组名称不能为空'); return; }
    const g: ClassroomGroup = editing
      ? { ...editing, name: formName.trim(), description: formDesc.trim(), classroomIds: formClassroomIds }
      : { id: genId(), name: formName.trim(), description: formDesc.trim(), classroomIds: formClassroomIds, createdBy: user!.id, createdAt: new Date().toISOString() };
    classroomGroupStore.save(g);
    logStore.add({ userId: user?.id || '', username: user?.displayName || '系统', action: editing ? '编辑分组' : '新建分组', detail: `${editing ? '编辑' : '新建'}分组「${g.name}」` });
    // 同步教室的 groupIds
    classrooms.forEach(c => {
      const inGroup = formClassroomIds.includes(c.id);
      const hadGroup = editing ? editing.classroomIds.includes(c.id) : false;
      if (inGroup !== hadGroup) {
        const newGroupIds = inGroup
          ? [...(c.groupIds || []).filter(id => id !== g.id), g.id]
          : (c.groupIds || []).filter(id => id !== g.id);
        classroomStore.save({ ...c, groupIds: newGroupIds });
      }
    });
    toast.success(editing ? '分组已更新' : '分组已创建');
    setDialogOpen(false);
    load();
  }

  function handleDelete(id: string) {
    const g = classroomGroupStore.getById(id);
    if (g) {
      g.classroomIds.forEach(cid => {
        const c = classroomStore.getById(cid);
        if (c) classroomStore.save({ ...c, groupIds: c.groupIds.filter(gid => gid !== id) });
      });
    }
    classroomGroupStore.delete(id);
    logStore.add({ userId: user?.id || '', username: user?.displayName || '系统', action: '删除分组', detail: `删除分组「${g?.name || id}」` });
    toast.success('分组已删除');
    setDeleteId(null);
    load();
  }

  const toggleC = (cid: string) => setFormClassroomIds(prev => prev.includes(cid) ? prev.filter(id => id !== cid) : [...prev, cid]);

  return (
    <TeacherLayout>
      <IndustrialShell
        kicker="Classroom Group / Year Groups"
        title="教 室 分 组"
        sub="按年级或自定义分组管理本校教室，发送时可按分组批量选择接收教室。"
        right={<><Layers size={15} />共 <b>{groups.length}</b> 组</>}
      >
        <div className="ip-toolbar">
          <button className="ip-primary" onClick={openCreate}><Plus className="w-4 h-4" />新建分组</button>
        </div>

        {groups.length === 0 ? (
          <div className="ip-panel ip-empty ip-reveal">
            <Layers />
            <p>暂无教室分组，点击上方「新建分组」创建</p>
          </div>
        ) : (
          <div className="ip-grid cols-2">
            {groups.map(g => {
              const members = classrooms.filter(c => g.classroomIds.includes(c.id));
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
                    {g.description && <p className="text-xs mb-2" style={{ color: 'var(--ip-muted)' }}>{g.description}</p>}
                    <div className="flex flex-wrap gap-1.5">
                      {members.map(c => (
                        <span key={c.id} className="ip-tag"><i style={{ background: c.isOnline ? 'var(--ip-ok)' : 'var(--ip-muted)' }} />{c.name}</span>
                      ))}
                      {members.length === 0 && <span className="text-xs" style={{ color: 'var(--ip-muted)' }}>暂无教室</span>}
                    </div>
                    <p className="text-xs mt-2" style={{ color: 'var(--ip-muted)' }}><span className="ip-num font-semibold" style={{ color: 'var(--ip-accent)' }}>{members.length}</span> 个教室</p>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </IndustrialShell>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-lg">
          <DialogHeader><DialogTitle>{editing ? '编辑分组' : '新建教室分组'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">分组名称（年级）</Label>
              <Input placeholder="如：初一年级" value={formName} onChange={e => setFormName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">描述（可选）</Label>
              <Input placeholder="分组描述..." value={formDesc} onChange={e => setFormDesc(e.target.value)} />
            </div>
            <div className="space-y-2">
              <Label className="text-sm font-normal">选择教室</Label>
              <div className="max-h-56 overflow-y-auto p-1 grid grid-cols-2 gap-1">
                {classrooms.map(c => (
                  <label key={c.id} className="flex items-center gap-2 p-2 rounded hover:bg-muted cursor-pointer">
                    <Checkbox checked={formClassroomIds.includes(c.id)} onCheckedChange={() => toggleC(c.id)} />
                    <span className="text-sm truncate">{c.name}</span>
                  </label>
                ))}
                {classrooms.length === 0 && <p className="text-sm text-muted-foreground text-center py-4 col-span-2">暂无可选教室</p>}
              </div>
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
            <AlertDialogDescription>删除分组后，教室不受影响，仅取消分组关联。</AlertDialogDescription>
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
