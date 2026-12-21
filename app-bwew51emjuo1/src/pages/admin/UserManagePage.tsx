import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { Textarea } from '@/components/ui/textarea';
import { userStore, schoolStore, gradeStore, subjectsStore, customRoleStore, logStore, genId } from '@/services/store';
import type { User, Permission } from '@/types/types';
import { TablePagination } from '@/components/admin/TablePagination';
import { Plus, Pencil, Trash2, Search, School, KeyRound, Ban, CircleCheck, SlidersHorizontal } from 'lucide-react';
import { toast } from 'sonner';

const ROLE_LABELS: Record<string, string> = { admin: '管理员', head_teacher: '班主任', grade_leader: '年级级长', teacher: '教师' };
const ROLE_COLORS: Record<string, string> = {
  admin: 'bg-primary/10 text-primary',
  head_teacher: 'bg-purple-100 text-purple-700 dark:bg-purple-900/20 dark:text-purple-300',
  grade_leader: 'bg-sky-100 text-sky-700 dark:bg-sky-900/20 dark:text-sky-300',
  teacher: 'bg-muted text-muted-foreground',
};
const STATUS_LABELS: Record<string, string> = { active: '正常', disabled: '已禁用' };
const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-300',
  disabled: 'bg-destructive/10 text-destructive',
};
const DEFAULT_TEACHER_PERMS: Permission[] = ['send_message','manage_classroom','view_own_messages','bulk_message','search_message','delete_message'];
const DEFAULT_HEAD_PERMS: Permission[] = [...DEFAULT_TEACHER_PERMS,'manage_all_classrooms'];
// 年级级长：可向本校本年级全部教室发送消息
const DEFAULT_GRADE_LEADER_PERMS: Permission[] = [...DEFAULT_TEACHER_PERMS,'bulk_message','send_message'];
const ADMIN_PERMS: Permission[] = ['send_message','manage_classroom','view_own_messages','bulk_message','search_message','view_stats','remote_control','manage_users','audit_message','view_logs','publish_announcement','export_data','manage_all_classrooms','view_all_messages','system_config','manage_permissions','delete_message'];

export default function UserManagePage() {
  const { user } = useAuth();
  const [users, setUsers] = useState<User[]>([]);
  const [customRoles, setCustomRoles] = useState<ReturnType<typeof customRoleStore.getAll>>([]);
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [resetPwdId, setResetPwdId] = useState<string | null>(null);
  const [newPwd, setNewPwd] = useState('');
  const [disableTarget, setDisableTarget] = useState<User | null>(null);
  const [disableReason, setDisableReason] = useState('');
  const [editing, setEditing] = useState<User | null>(null);
  const [form, setForm] = useState({ username: '', password: '', displayName: '', schoolId: '', gradeId: '', subject: '', notes: '', role: 'teacher', customRoleId: '', managedGrade: '' });

  const primarySchool = schoolStore.getPrimary();
  const subjects = subjectsStore.getAll();
  const formGrades = gradeStore.getBySchool(form.schoolId);

  // 筛选项：年级取年级库；学科取科目库并合并用户中已存在的值（兼容历史自定义科目）
  const gradeOptions = useMemo(() => {
    const fromStore = gradeStore.getAll().map(g => g.name);
    const fromUsers = users.map(u => u.grade).filter(Boolean) as string[];
    return Array.from(new Set([...fromStore, ...fromUsers])).sort((a, b) => a.localeCompare(b, 'zh'));
  }, [users]);
  const subjectOptions = useMemo(() => {
    const fromStore = subjects.map(s => s.name);
    const fromUsers = users.map(u => u.subject).filter(Boolean) as string[];
    return Array.from(new Set([...fromStore, ...fromUsers])).sort((a, b) => a.localeCompare(b, 'zh'));
  }, [users, subjects]);

  useEffect(() => { load(); }, []);

  function load() {
    setUsers(userStore.getAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setCustomRoles(customRoleStore.getAll());
  }

  const filtered = useMemo(() => {
    return users.filter(u => {
      const matchSearch = !search || u.username.includes(search) || u.displayName.includes(search) || u.school.includes(search);
      const matchGrade = gradeFilter === 'all' || (gradeFilter === '__none__' ? !u.grade : u.grade === gradeFilter);
      const matchSubject = subjectFilter === 'all' || (subjectFilter === '__none__' ? !u.subject : u.subject === subjectFilter);
      return matchSearch && matchGrade && matchSubject;
    });
  }, [users, search, gradeFilter, subjectFilter]);

  // 筛选条件变化时回到第一页，避免停留在越界空页
  useEffect(() => { setPage(1); }, [search, gradeFilter, subjectFilter, pageSize]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(() => filtered.slice((safePage - 1) * pageSize, safePage * pageSize), [filtered, safePage, pageSize]);

  function openCreate() {
    setEditing(null);
    setForm({ username: '', password: '', displayName: '', schoolId: schoolStore.getPrimaryId(), gradeId: '', subject: '', notes: '', role: 'teacher', customRoleId: '', managedGrade: '' });
    setDialogOpen(true);
  }
  function openEdit(u: User) {
    setEditing(u);
    setForm({
      username: u.username, password: '', displayName: u.displayName,
      schoolId: schoolStore.getPrimaryId(),
      gradeId: u.gradeId || '', subject: u.subject || '',
      notes: u.notes || '', role: u.role, customRoleId: u.customRoleId || '', managedGrade: u.managedGrade || '',
    });
    setDialogOpen(true);
  }

  function handleSave() {
    const { username, password, displayName, notes, role, customRoleId, managedGrade } = form;
    const schoolId = form.schoolId === '__none__' ? '' : form.schoolId;
    const gradeId = form.gradeId === '__none__' ? '' : form.gradeId;
    const subject = form.subject === '__none__' ? '' : form.subject;
    if (!username.trim() || !displayName.trim()) { toast.error('请填写必填字段'); return; }
    if (!editing && !password) { toast.error('请设置密码'); return; }
    const isTeacherRole = role === 'teacher' || role === 'head_teacher';
    if ((isTeacherRole || role === 'grade_leader') && !schoolId) { toast.error('本校信息未就绪，请联系管理员'); return; }
    if (isTeacherRole && !gradeId) { toast.error('请选择年级'); return; }
    if (isTeacherRole && !subject) { toast.error('请选择任教科目'); return; }
    if (role === 'grade_leader' && !managedGrade.trim()) { toast.error('请填写年级级长所管辖的年级'); return; }

    const school = schoolId ? schoolStore.getById(schoolId) : null;
    const grade = gradeId ? gradeStore.getById(gradeId) : null;

    let perms: Permission[] = role === 'admin' ? ADMIN_PERMS : role === 'head_teacher' ? DEFAULT_HEAD_PERMS : role === 'grade_leader' ? DEFAULT_GRADE_LEADER_PERMS : DEFAULT_TEACHER_PERMS;
    if (customRoleId) {
      const cr = customRoles.find(r => r.id === customRoleId);
      if (cr) perms = cr.permissions as Permission[];
    }

    const attributes = {
      school: school?.name || '',
      schoolId: schoolId || '',
      grade: grade?.name || '',
      gradeId: gradeId || '',
      subject: subject || '',
    };

    if (editing) {
      const updated: User = {
        ...editing, displayName: displayName.trim(), notes: notes.trim(),
        role: role as User['role'], customRoleId: customRoleId || undefined, permissions: perms,
        managedGrade: role === 'grade_leader' ? managedGrade.trim() : '',
        ...attributes,
      };
      if (password) updated.password = password;
      userStore.save(updated);
      logStore.add({ userId: user!.id, username: user!.displayName, action: '编辑用户', detail: `修改用户 ${displayName}` });
      toast.success('用户已更新');
    } else {
      if (userStore.getByUsername(username.trim())) { toast.error('账号已存在'); return; }
      const newUser: User = {
        id: genId(), username: username.trim(), password, displayName: displayName.trim(),
        notes: notes.trim(), status: 'active',
        role: role as User['role'], customRoleId: customRoleId || undefined,
        managedGrade: role === 'grade_leader' ? managedGrade.trim() : '',
        permissions: perms, createdAt: new Date().toISOString(),
        ...attributes,
      };
      userStore.save(newUser);
      logStore.add({ userId: user!.id, username: user!.displayName, action: '新增用户', detail: `新增用户 ${displayName}${school ? ` (${school.name})` : ''}` });
      toast.success('用户已创建');
    }
    setDialogOpen(false);
    load();
  }

  function handleToggleDisable(u: User) {
    const willDisable = u.status === 'active';
    if (willDisable && u.id === user?.id) { toast.error('不能禁用当前登录账号'); return; }
    if (willDisable) {
      // 禁用时弹窗填原因
      setDisableTarget(u);
      setDisableReason('');
      return;
    }
    // 直接启用
    userStore.save({ ...u, status: 'active', disableReason: '' });
    logStore.add({ userId: user!.id, username: user!.displayName, action: '启用用户', detail: `启用用户 ${u.displayName}` });
    toast.success(`已启用 ${u.displayName}`);
    load();
  }

  function confirmDisable() {
    if (!disableTarget) return;
    userStore.save({ ...disableTarget, status: 'disabled', disableReason: disableReason.trim() });
    logStore.add({
      userId: user!.id, username: user!.displayName,
      action: '禁用用户',
      detail: `禁用用户 ${disableTarget.displayName}${disableReason.trim() ? `，原因：${disableReason.trim()}` : ''}`,
    });
    toast.success(`已禁用 ${disableTarget.displayName}`);
    setDisableTarget(null);
    setDisableReason('');
    load();
  }

  function handleDelete(id: string) {
    if (id === user?.id) { toast.error('不能删除当前登录账号'); return; }
    const u = userStore.getById(id);
    userStore.delete(id);
    if (u) logStore.add({ userId: user!.id, username: user!.displayName, action: '删除用户', detail: `删除用户 ${u.displayName}` });
    toast.success('用户已删除');
    setDeleteId(null);
    load();
  }

  function handleResetPwd() {
    if (!newPwd || newPwd.length < 6) { toast.error('新密码至少6位'); return; }
    const u = userStore.getById(resetPwdId!);
    if (!u) return;
    userStore.save({ ...u, password: newPwd });
    logStore.add({ userId: user!.id, username: user!.displayName, action: '重置密码', detail: `重置用户 ${u.displayName} 的密码` });
    toast.success('密码已重置');
    setResetPwdId(null);
    setNewPwd('');
  }

  const colHeaders = ['账号', '姓名', '学校', '年级', '科目', '角色', '状态', '备注', '注册时间', '操作'];

  return (
    <AdminLayout>
      <div className="max-w-5xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">用户管理</h2>
            <p className="text-sm text-muted-foreground mt-0.5">管理系统用户账号、学校和角色</p>
          </div>
          <Button size="sm" onClick={openCreate} className="gap-1.5"><Plus className="w-4 h-4" />新增用户</Button>
        </div>

        {/* 搜索 + 年级/学科筛选（单校模式，无需按学校筛选） */}
        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="搜索账号、姓名..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
          </div>
          <div className="flex items-center gap-2 px-3 py-2 rounded-md border bg-muted/50 text-sm text-muted-foreground shrink-0">
            <School className="w-4 h-4" />{primarySchool?.name || '本校'}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="flex items-center gap-1.5 text-xs text-muted-foreground mr-0.5">
            <SlidersHorizontal className="w-3.5 h-3.5" />筛选
          </span>
          <Select value={gradeFilter} onValueChange={setGradeFilter}>
            <SelectTrigger className="h-8 w-[140px] text-xs"><SelectValue placeholder="全部年级" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">全部年级</SelectItem>
              {gradeOptions.map(g => <SelectItem key={g} value={g} className="text-xs">{g}</SelectItem>)}
              <SelectItem value="__none__" className="text-xs">未设年级</SelectItem>
            </SelectContent>
          </Select>
          <Select value={subjectFilter} onValueChange={setSubjectFilter}>
            <SelectTrigger className="h-8 w-[140px] text-xs"><SelectValue placeholder="全部学科" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all" className="text-xs">全部学科</SelectItem>
              {subjectOptions.map(s => <SelectItem key={s} value={s} className="text-xs">{s}</SelectItem>)}
              <SelectItem value="__none__" className="text-xs">未设学科</SelectItem>
            </SelectContent>
          </Select>
          {(gradeFilter !== 'all' || subjectFilter !== 'all' || search) && (
            <Button variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground" onClick={() => { setGradeFilter('all'); setSubjectFilter('all'); setSearch(''); }}>
              清除筛选
            </Button>
          )}
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">筛选出 {filtered.length} 条</span>
        </div>

        <Card className="shadow-card">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap">
                <thead>
                  <tr className="border-b bg-muted/50">
                    {colHeaders.map(h => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paged.map(u => (
                    <tr key={u.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 text-sm font-mono">{u.username}</td>
                      <td className="px-4 py-3 text-sm font-medium">{u.displayName}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{u.school || <span className="text-xs opacity-40">—</span>}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground">{u.grade || <span className="text-xs opacity-40">—</span>}</td>
                      <td className="px-4 py-3 text-sm">{u.subject ? <Badge variant="secondary" className="text-xs">{u.subject}</Badge> : <span className="text-xs opacity-40">—</span>}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded font-medium ${ROLE_COLORS[u.role] || 'bg-muted text-muted-foreground'}`}>
                          {ROLE_LABELS[u.role] || u.role}{u.role === 'grade_leader' && u.managedGrade ? `·${u.managedGrade}` : ''}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                            <span className={`text-xs px-2 py-0.5 rounded font-medium ${STATUS_COLORS[u.status] || 'bg-muted text-muted-foreground'}`}>
                              {STATUS_LABELS[u.status] || u.status}
                            </span>
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground max-w-[120px] truncate" title={u.notes || ''}>
                            {u.notes || <span className="opacity-40">—</span>}
                          </td>
                          <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(u.createdAt).toLocaleDateString('zh')}</td>
                          <td className="px-4 py-3">
                            <div className="flex gap-1">
                              <Button variant="ghost" size="icon" className="h-7 w-7" title="编辑" onClick={() => openEdit(u)}>
                                <Pencil className="w-3.5 h-3.5" />
                              </Button>
                              <Button variant="ghost" size="icon" className="h-7 w-7 text-amber-600 hover:text-amber-700" title="重置密码" onClick={() => { setResetPwdId(u.id); setNewPwd(''); }}>
                                <KeyRound className="w-3.5 h-3.5" />
                              </Button>
                              {u.id !== user?.id && (
                                <Button
                                  variant="ghost" size="icon" className={`h-7 w-7 ${u.status === 'active' ? 'text-orange-500 hover:text-orange-600' : 'text-green-600 hover:text-green-700'}`}
                                  title={u.status === 'active' ? '禁用账号' : '启用账号'}
                                  onClick={() => handleToggleDisable(u)}
                                >
                                  {u.status === 'active' ? <Ban className="w-3.5 h-3.5" /> : <CircleCheck className="w-3.5 h-3.5" />}
                                </Button>
                              )}
                              {u.id !== user?.id && (
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" title="删除" onClick={() => setDeleteId(u.id)}>
                                  <Trash2 className="w-3.5 h-3.5" />
                                </Button>
                              )}
                            </div>
                          </td>
                    </tr>
                  ))}
                  {paged.length === 0 && (
                    <tr><td colSpan={colHeaders.length} className="px-4 py-8 text-center text-sm text-muted-foreground">
                      {filtered.length === 0 ? '暂无用户' : '当前页无数据'}
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-4 pb-3">
              <TablePagination
                total={filtered.length}
                page={safePage}
                pageSize={pageSize}
                onPageChange={setPage}
                onPageSizeChange={setPageSize}
                unit="人"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* 新增/编辑弹窗 */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <DialogHeader><DialogTitle>{editing ? '编辑用户' : '新增用户'}</DialogTitle></DialogHeader>
          <div className="space-y-3 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">账号</Label>
              <Input placeholder="请输入账号" value={form.username} onChange={e => setForm(f => ({ ...f, username: e.target.value }))} disabled={!!editing} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">姓名</Label>
              <Input placeholder="请输入姓名" value={form.displayName} onChange={e => setForm(f => ({ ...f, displayName: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">学校</Label>
              <div className="px-3 py-2 rounded-md border bg-muted/50 text-sm flex items-center gap-2">
                <span className="text-muted-foreground">本校：</span>
                <span className="font-medium">{primarySchool?.name || '未设置'}</span>
              </div>
              <p className="text-xs text-muted-foreground">单校模式，用户自动归属本校</p>
            </div>
            {(form.role === 'teacher' || form.role === 'head_teacher' || form.role === 'grade_leader') && (
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-sm font-normal">年级</Label>
                  <Select value={form.gradeId} onValueChange={val => setForm(f => ({ ...f, gradeId: val }))} disabled={!form.schoolId}>
                    <SelectTrigger><SelectValue placeholder="请选择" /></SelectTrigger>
                    <SelectContent>
                      {formGrades.length === 0 && <SelectItem value="__none__" disabled>该校暂无年级</SelectItem>}
                      {formGrades.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-normal">任教科目</Label>
                  <Select value={form.subject} onValueChange={val => setForm(f => ({ ...f, subject: val }))}>
                    <SelectTrigger><SelectValue placeholder="请选择" /></SelectTrigger>
                    <SelectContent>
                      {subjects.length === 0 && <SelectItem value="__none__" disabled>暂无科目</SelectItem>}
                      {subjects.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">备注</Label>
              <Textarea placeholder="可填写备注信息（如：联系方式、职位等）" value={form.notes} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={2} className="resize-none" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">{editing ? '新密码（留空不修改）' : '密码'}</Label>
              <Input type="password" placeholder={editing ? '留空则不修改' : '请设置密码'} value={form.password} onChange={e => setForm(f => ({ ...f, password: e.target.value }))} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">角色</Label>
              <Select value={form.role} onValueChange={val => setForm(f => ({ ...f, role: val, customRoleId: '' }))}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="teacher">教师</SelectItem>
                  <SelectItem value="head_teacher">班主任</SelectItem>
                  <SelectItem value="grade_leader">年级级长</SelectItem>
                  <SelectItem value="admin">管理员</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {form.role === 'grade_leader' && (
              <div className="space-y-1.5">
                <Label className="text-sm font-normal">管辖年级</Label>
                <Input
                  placeholder="如：高一、初二"
                  value={form.managedGrade}
                  onChange={e => setForm(f => ({ ...f, managedGrade: e.target.value }))}
                />
                <p className="text-xs text-muted-foreground">级长可向本校该年级的所有教室发送消息</p>
              </div>
            )}
            {customRoles.length > 0 && (
              <div className="space-y-1.5">
                <Label className="text-sm font-normal">自定义角色（可覆盖默认权限）</Label>
                <Select value={form.customRoleId || 'none'} onValueChange={val => setForm(f => ({ ...f, customRoleId: val === 'none' ? '' : val }))}>
                  <SelectTrigger><SelectValue placeholder="不使用自定义角色" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">不使用</SelectItem>
                    {customRoles.map(r => <SelectItem key={r.id} value={r.id}>{r.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={handleSave}>{editing ? '保存' : '创建'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 重置密码弹窗 */}
      <Dialog open={!!resetPwdId} onOpenChange={open => { if (!open) { setResetPwdId(null); setNewPwd(''); } }}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><KeyRound className="w-4 h-4" />重置密码</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              为用户 <span className="font-medium text-foreground">{userStore.getById(resetPwdId || '')?.displayName}</span> 设置新密码
            </p>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">新密码</Label>
              <Input type="password" placeholder="至少6位" value={newPwd} onChange={e => setNewPwd(e.target.value)} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setResetPwdId(null); setNewPwd(''); }}>取消</Button>
            <Button onClick={handleResetPwd}>确认重置</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除确认 */}
      <AlertDialog open={!!deleteId} onOpenChange={open => !open && setDeleteId(null)}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>确认删除该用户？此操作不可撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteId && handleDelete(deleteId)} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
      {/* 禁用确认弹窗（填写原因） */}
      <Dialog open={!!disableTarget} onOpenChange={open => { if (!open) { setDisableTarget(null); setDisableReason(''); } }}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-sm">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2"><Ban className="w-4 h-4 text-destructive" />禁用账号</DialogTitle>
          </DialogHeader>
          <div className="space-y-3 py-2">
            <p className="text-sm text-muted-foreground">
              确认禁用用户 <span className="font-medium text-foreground">{disableTarget?.displayName}</span>？禁用后该用户将无法登录。
            </p>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">禁用原因（可选）</Label>
              <Input
                placeholder="填写原因将在用户登录时展示"
                value={disableReason}
                onChange={e => setDisableReason(e.target.value)}
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => { setDisableTarget(null); setDisableReason(''); }}>取消</Button>
            <Button variant="destructive" onClick={confirmDisable}>确认禁用</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

    </AdminLayout>
  );
}
