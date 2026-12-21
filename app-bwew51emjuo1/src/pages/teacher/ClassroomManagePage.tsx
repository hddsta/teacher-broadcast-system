import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import IndustrialShell from '@/components/layouts/IndustrialShell';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { classroomStore, classroomGroupStore, classroomTeacherStore, getEligibleSubjectTeachers, getVisibleClassrooms, logStore, genId, userStore } from '@/services/store';
import type { Classroom, ClassroomGroup, User, ClassroomTeacher } from '@/types/types';
import { Plus, Pencil, Trash2, Copy, School, UserPlus, Users, X } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function ClassroomManagePage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [groups, setGroups] = useState<ClassroomGroup[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Classroom | null>(null);
  const [formName, setFormName] = useState('');
  const [formGroupIds, setFormGroupIds] = useState<string[]>([]);

  // 科任教师绑定
  const [bindingClassroom, setBindingClassroom] = useState<Classroom | null>(null);
  const [eligibleTeachers, setEligibleTeachers] = useState<User[]>([]);
  const [selectedTeacherIds, setSelectedTeacherIds] = useState<Set<string>>(new Set());

  useEffect(() => {
    load();
    // 班主任在其它标签/其它电脑绑定科任教师后，本页即时刷新可见教室
    const onChange = () => load();
    window.addEventListener('classroom-bindings-changed', onChange);
    return () => window.removeEventListener('classroom-bindings-changed', onChange);
  }, []);

  function load() {
    // 统一可见范围：管理员全部；其他教师=自己创建 + 被绑定为科任教师 + 级长管辖本校本年级。
    // 修复：科任教师被班主任绑定后，原来只看 createdBy 导致这里为空。
    setClassrooms(getVisibleClassrooms(user));
    setGroups(classroomGroupStore.getAll());
  }

  function openCreate() {
    setEditing(null);
    setFormName('');
    setFormGroupIds([]);
    setDialogOpen(true);
  }

  function openEdit(c: Classroom) {
    setEditing(c);
    setFormName(c.name);
    setFormGroupIds(c.groupIds || []);
    setDialogOpen(true);
  }

  function handleSave() {
    if (!formName.trim()) { toast.error('教室名称不能为空'); return; }
    if (editing) {
      const updated: Classroom = { ...editing, name: formName.trim(), groupIds: formGroupIds };
      classroomStore.save(updated);
      // 更新分组关联
      groups.forEach(g => {
        const inGroup = formGroupIds.includes(g.id);
        const wasInGroup = g.classroomIds.includes(editing.id);
        if (inGroup && !wasInGroup) {
          classroomGroupStore.save({ ...g, classroomIds: [...g.classroomIds, editing.id] });
        } else if (!inGroup && wasInGroup) {
          classroomGroupStore.save({ ...g, classroomIds: g.classroomIds.filter(id => id !== editing.id) });
        }
      });
      logStore.add({ userId: user!.id, username: user!.displayName, action: '编辑教室', detail: `修改教室 ${formName}` });
      toast.success('修改成功');
    } else {
      const newC: Classroom = {
        id: genId(),
        name: formName.trim(),
        school: user?.school || '',
        // 年级：随班主任注册年级写入，便于年级级长按年级管辖本班
        grade: user?.grade || '',
        deviceToken: genId() + genId(),
        isOnline: false,
        lastHeartbeat: '',
        clientVersion: '1.0.0',
        createdBy: user!.id,
        groupIds: formGroupIds,
        status: isAdmin ? 'active' : 'pending',  // 管理员直接激活；普通教师需审核
        createdAt: new Date().toISOString(),
      };
      classroomStore.save(newC);
      formGroupIds.forEach(gid => {
        const g = classroomGroupStore.getById(gid);
        if (g) classroomGroupStore.save({ ...g, classroomIds: [...g.classroomIds, newC.id] });
      });
      logStore.add({ userId: user!.id, username: user!.displayName, action: '添加教室', detail: `添加教室 ${formName}${user?.school ? ` (${user?.school})` : ''}` });
      toast.success(isAdmin ? '添加成功' : '申请已提交，等待管理员审核');
    }
    setDialogOpen(false);
    load();
  }

  function handleDelete(id: string) {
    const c = classroomStore.getById(id);
    classroomStore.delete(id);
    if (c) logStore.add({ userId: user!.id, username: user!.displayName, action: '删除教室', detail: `删除教室 ${c.name}` });
    toast.success('删除成功');
    setDeleteId(null);
    load();
  }

  function fallbackCopy(text: string) {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.appendChild(el);
    el.focus();
    el.select();
    try {
      document.execCommand('copy');
      toast.success('设备令牌已复制');
    } catch {
      toast.error('复制失败，请手动选中文本复制');
    }
    document.body.removeChild(el);
  }

  function copyToken(token: string) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(token)
        .then(() => toast.success('设备令牌已复制'))
        .catch(() => fallbackCopy(token));
    } else {
      fallbackCopy(token);
    }
  }

  const toggleGroupSel = (gid: string) => {
    setFormGroupIds(prev => prev.includes(gid) ? prev.filter(id => id !== gid) : [...prev, gid]);
  };

  // 打开绑定弹窗：候选为同校同年级且带学科的在职教师（含班主任身份）
  function openBind(c: Classroom) {
    setBindingClassroom(c);
    const ctx = {
      school: c.school || user?.school || '',
      schoolId: user?.schoolId || '',
      grade: c.grade || user?.grade || '',
      gradeId: user?.gradeId || '',
    };
    setEligibleTeachers(getEligibleSubjectTeachers(ctx));
    const bound = classroomTeacherStore.getByClassroom(c.id);
    setSelectedTeacherIds(new Set(bound.map(b => b.teacherId)));
  }

  function toggleTeacher(id: string) {
    setSelectedTeacherIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  async function handleSaveBindings() {
    if (!bindingClassroom) return;
    const bindings: ClassroomTeacher[] = Array.from(selectedTeacherIds).map(teacherId => {
      const teacher = eligibleTeachers.find(t => t.id === teacherId)!;
      return {
        id: genId(),
        classroomId: bindingClassroom.id,
        teacherId,
        subject: teacher.subject || '',
        createdBy: user!.id,
        createdAt: new Date().toISOString(),
      };
    });
    const ok = await classroomTeacherStore.replaceForClassroom(bindingClassroom.id, bindings);
    if (!ok) { toast.error('绑定保存失败，请重试'); return; }
    // 等待写入落库后主动刷新缓存，避免科任教师端因时序问题取到旧数据
    await classroomTeacherStore.refresh();
    logStore.add({
      userId: user!.id, username: user!.displayName, action: '绑定科任教师',
      detail: `为教室 ${bindingClassroom.name} 绑定 ${bindings.length} 名科任教师`,
    });
    toast.success(`已为 ${bindingClassroom.name} 绑定 ${bindings.length} 名科任教师`);
    setBindingClassroom(null);
    load();
  }

  return (
    <TeacherLayout>
      <IndustrialShell
        kicker="Classroom / Device Registry"
        title="教 室 管 理"
        sub="管理您负责的教室设备、设备令牌与科任教师绑定。教室需审核通过后才能接收消息。"
        right={<><School size={15} />共 <b>{classrooms.length}</b> 间</>}
      >
        <div className="ip-toolbar">
          <button className="ip-primary" onClick={openCreate}><Plus className="w-4 h-4" />添加教室</button>
        </div>

        {classrooms.length === 0 ? (
          <div className="ip-panel ip-empty ip-reveal"><School /><p>暂无教室，点击上方「添加教室」创建</p></div>
        ) : (
          <div className="ip-grid cols-2">
            {classrooms.map(c => {
              const cGroupNames = groups.filter(g => g.classroomIds.includes(c.id)).map(g => g.name);
              // 管理权：管理员或教室创建者（班主任）。科任教师是"被绑定"关系，只读可见，不能改/删/再绑定。
              const canManage = isAdmin || c.createdBy === user?.id;
              return (
                <section key={c.id} className="ip-panel ip-reveal">
                  <div className="ip-panel-head">
                    <span className="ip-index">RM</span>
                    <span className="ip-panel-title truncate">{c.name}</span>
                    <div className="flex items-center gap-1.5 ml-auto flex-wrap">
                      <span className={cn('ip-tag', c.isOnline ? 'ok' : '')}><i />{c.isOnline ? '在线' : '离线'}</span>
                      {c.status === 'pending' && <span className="ip-tag amber">待审核</span>}
                      {isAdmin && c.school && <span className="ip-tag">{c.school}</span>}
                      {canManage ? (
                        <>
                          <button className="ip-icon" title="绑定科任教师" onClick={() => openBind(c)}><UserPlus /></button>
                          <button className="ip-icon" title="编辑" onClick={() => openEdit(c)}><Pencil /></button>
                          <button className="ip-icon danger" title="删除" onClick={() => setDeleteId(c.id)}><Trash2 /></button>
                        </>
                      ) : <span className="ip-tag">科任</span>}
                    </div>
                  </div>
                  <div className="ip-panel-body">
                    <div className="space-y-2.5">
                      <div className="flex items-center gap-2">
                        <span className="text-xs w-16 shrink-0" style={{ color: 'var(--ip-muted)' }}>设备令牌</span>
                        <code className="ip-num text-xs px-1.5 py-0.5 flex-1 min-w-0 truncate" style={{ background: 'var(--ip-surface)', border: '1px solid var(--ip-line)' }}>{c.deviceToken.slice(0,16)}...</code>
                        <button className="ip-icon" title="复制令牌" onClick={() => copyToken(c.deviceToken)}><Copy /></button>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs w-16 shrink-0" style={{ color: 'var(--ip-muted)' }}>客户端</span>
                        <span className="ip-num text-xs" style={{ color: 'var(--ip-muted)' }}>v{c.clientVersion}</span>
                      </div>
                      {c.lastHeartbeat && (
                        <div className="flex items-center gap-2">
                          <span className="text-xs w-16 shrink-0" style={{ color: 'var(--ip-muted)' }}>最后在线</span>
                          <span className="ip-num text-xs">{new Date(c.lastHeartbeat).toLocaleString('zh')}</span>
                        </div>
                      )}
                      {classroomTeacherStore.getByClassroom(c.id).length > 0 && (
                        <div className="flex items-start gap-2">
                          <span className="text-xs w-16 shrink-0 pt-0.5" style={{ color: 'var(--ip-muted)' }}>科任教师</span>
                          <div className="flex flex-wrap gap-1.5">
                            {classroomTeacherStore.getByClassroom(c.id).map(b => {
                              const teacher = userStore.getById(b.teacherId);
                              return <span key={b.id} className="ip-tag">{teacher?.displayName || b.teacherId}{b.subject ? `·${b.subject}` : ''}</span>;
                            })}
                          </div>
                        </div>
                      )}
                      {cGroupNames.length > 0 && (
                        <div className="flex items-start gap-2">
                          <span className="text-xs w-16 shrink-0 pt-0.5" style={{ color: 'var(--ip-muted)' }}>所属分组</span>
                          <div className="flex flex-wrap gap-1.5">{cGroupNames.map(n => <span key={n} className="ip-tag amber">{n}</span>)}</div>
                        </div>
                      )}
                    </div>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </IndustrialShell>

      {/* 新增/编辑对话框 */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing ? '编辑教室' : '添加教室'}</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">教室名称</Label>
              <Input placeholder="如：初一(1)班" value={formName} onChange={e => setFormName(e.target.value)} />
            </div>
            {groups.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-sm font-normal">所属分组（可选）</Label>
                <div className="flex flex-wrap gap-2">
                  {groups.map(g => (
                    <button key={g.id} onClick={() => toggleGroupSel(g.id)}
                      className={`px-2.5 py-1 rounded text-xs border transition-colors ${formGroupIds.includes(g.id) ? 'bg-primary text-primary-foreground border-primary' : 'bg-muted hover:bg-accent border-border'}`}>
                      {g.name}
                    </button>
                  ))}
                </div>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={handleSave}>{editing ? '保存' : '添加'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 绑定科任教师对话框 */}
      <Dialog open={!!bindingClassroom} onOpenChange={open => !open && setBindingClassroom(null)}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Users className="w-4 h-4 text-primary" />绑定科任教师</DialogTitle>
            <p className="text-xs text-muted-foreground">
              为"{bindingClassroom?.name || ''}"绑定本班科任教师。列表仅显示同校、同年级且已设置任教科目的教师。
            </p>
          </DialogHeader>
          <div className="py-2">
            {eligibleTeachers.length === 0 ? (
              <div className="text-center py-8 space-y-2">
                <UserPlus className="w-8 h-8 text-muted-foreground mx-auto" />
                <p className="text-sm text-muted-foreground">暂无符合条件的教师</p>
                <p className="text-xs text-muted-foreground">教师需在注册或个人中心设置同校同年级及任教科目</p>
              </div>
            ) : (
              <div className="space-y-1 max-h-72 overflow-y-auto">
                {eligibleTeachers.map(t => (
                  <label
                    key={t.id}
                    className={`flex items-center gap-3 p-2.5 rounded cursor-pointer transition-colors ${
                      selectedTeacherIds.has(t.id) ? 'bg-primary/5 border border-primary/20' : 'hover:bg-muted'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selectedTeacherIds.has(t.id)}
                      onChange={() => toggleTeacher(t.id)}
                      className="w-4 h-4"
                    />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">
                        {t.displayName}
                        {t.role === 'head_teacher' && <span className="ml-1 text-[10px] text-purple-600 dark:text-purple-400">（班主任）</span>}
                      </div>
                      <div className="text-xs text-muted-foreground truncate">
                        {t.school} {t.grade} · 任教 {t.subject}
                      </div>
                    </div>
                    {selectedTeacherIds.has(t.id) && <X className="w-3.5 h-3.5 text-muted-foreground" />}
                  </label>
                ))}
              </div>
            )}
            <p className="text-xs text-muted-foreground mt-3 pt-3 border-t">
              已选 <span className="font-semibold text-primary">{selectedTeacherIds.size}</span> 名教师。一名教师可被多个班级绑定；绑定后即可向本班发送消息和文件。
            </p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setBindingClassroom(null)}>取消</Button>
            <Button onClick={handleSaveBindings}>保存绑定</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除确认 */}
      <AlertDialog open={!!deleteId} onOpenChange={open => !open && setDeleteId(null)}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>删除后该教室将无法接收消息，此操作不可撤销。</AlertDialogDescription>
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
