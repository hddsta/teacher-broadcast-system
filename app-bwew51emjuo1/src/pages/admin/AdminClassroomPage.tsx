import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { classroomStore, gradeStore, userStore, logStore, genId } from '@/services/store';
import type { Classroom, User } from '@/types/types';
import { TablePagination } from '@/components/admin/TablePagination';
import { Plus, Pencil, Trash2, Search, SlidersHorizontal, Wifi, WifiOff, Copy, CheckCircle, XCircle, Ban, CircleCheck } from 'lucide-react';
import { toast } from 'sonner';

const STATUS_LABELS: Record<string, string> = { active: '正常', pending: '待审核', disabled: '已禁用' };
const STATUS_COLORS: Record<string, string> = {
  active: 'bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-300',
  pending: 'bg-amber-100 text-amber-700 dark:bg-amber-900/20 dark:text-amber-300',
  disabled: 'bg-destructive/10 text-destructive',
};

export default function AdminClassroomPage() {
  const { user } = useAuth();
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [teachers, setTeachers] = useState<User[]>([]);
  const [search, setSearch] = useState('');
  const [gradeFilter, setGradeFilter] = useState('all');
  const [tab, setTab] = useState<'all' | 'pending'>('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [editing, setEditing] = useState<Classroom | null>(null);
  const [formName, setFormName] = useState('');
  const [formGrade, setFormGrade] = useState('');
  const [formTeacherId, setFormTeacherId] = useState('');

  // 学校由所选教师的注册学校自动推导，无需手填
  const formSchool = useMemo(() => {
    const t = teachers.find(u => u.id === formTeacherId);
    return t?.school || '';
  }, [formTeacherId, teachers]);

  useEffect(() => {
    poll();
    // 每 30s 从数据库拉取最新心跳；每 10s 按本地心跳即时重算在线状态（离线可及时反映）
    const refreshTimer = setInterval(poll, 30000);
    const tickTimer = setInterval(load, 10000);
    return () => { clearInterval(refreshTimer); clearInterval(tickTimer); };
  }, []);

  async function poll() {
    await classroomStore.refresh();
    setTeachers(userStore.getAll().filter(u => u.role !== 'admin' && u.status === 'active'));
    load();
  }

  function load() {
    setClassrooms(classroomStore.getAll().sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (b.status === 'pending' && a.status !== 'pending') return 1;
      return a.name.localeCompare(b.name, 'zh');
    }));
  }

  const pendingCount = useMemo(() => classrooms.filter(c => c.status === 'pending').length, [classrooms]);

  // 筛选项：年级取年级库，并合并教室中已存在的值（兼容手工填写的历史年级）
  const gradeOptions = useMemo(() => {
    const fromStore = gradeStore.getAll().map(g => g.name);
    const fromClassrooms = classrooms.map(c => c.grade).filter(Boolean) as string[];
    return Array.from(new Set([...fromStore, ...fromClassrooms])).sort((a, b) => a.localeCompare(b, 'zh'));
  }, [classrooms]);

  // 关键字匹配教室名称、编号（设备令牌/内部编号）、学校、年级；大小写不敏感
  const keyword = search.trim().toLowerCase();
  const hasFilters = Boolean(keyword) || gradeFilter !== 'all';
  const clearFilters = () => { setSearch(''); setGradeFilter('all'); };

  const filtered = useMemo(() => {
    return classrooms.filter(c => {
      const matchSearch = !keyword || [c.name, c.school, c.grade, c.deviceToken, c.id]
        .some(v => (v || '').toLowerCase().includes(keyword));
      const matchGrade = gradeFilter === 'all' || (gradeFilter === '__none__' ? !c.grade : c.grade === gradeFilter);
      const matchTab = tab === 'pending' ? c.status === 'pending' : c.status !== 'pending';
      return matchSearch && matchGrade && matchTab;
    });
  }, [classrooms, keyword, gradeFilter, tab]);

  // 搜索/年级/标签/每页条数变化时回到第一页；删除后若当前页越界则自动回退
  useEffect(() => { setPage(1); }, [search, gradeFilter, tab, pageSize]);
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const paged = useMemo(() => filtered.slice((safePage - 1) * pageSize, safePage * pageSize), [filtered, safePage, pageSize]);

  function fallbackCopy(text: string) {
    const el = document.createElement('textarea');
    el.value = text;
    el.style.cssText = 'position:fixed;top:0;left:0;opacity:0;pointer-events:none';
    document.body.appendChild(el); el.focus(); el.select();
    try { document.execCommand('copy'); toast.success('已复制'); } catch { toast.error('复制失败，请手动复制'); }
    document.body.removeChild(el);
  }
  function copyToken(token: string) {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard.writeText(token).then(() => toast.success('已复制')).catch(() => fallbackCopy(token));
    } else { fallbackCopy(token); }
  }

  function openCreate() { setEditing(null); setFormName(''); setFormGrade(''); setFormTeacherId(''); setDialogOpen(true); }
  function openEdit(c: Classroom) { setEditing(c); setFormName(c.name); setFormGrade(c.grade || ''); setFormTeacherId(c.createdBy); setDialogOpen(true); }

  function handleSave() {
    if (!formName.trim()) { toast.error('教室名称不能为空'); return; }
    if (editing) {
      // 学校以所选教师的注册学校为准；未指定教师时保留教室原有学校，避免清空
      classroomStore.save({ ...editing, name: formName.trim(), grade: formGrade.trim(), school: formSchool.trim() || editing.school || '', createdBy: formTeacherId || editing.createdBy });
      toast.success('修改成功');
    } else {
      classroomStore.save({
        id: genId(), name: formName.trim(), grade: formGrade.trim(), school: formSchool.trim(),
        deviceToken: genId() + genId(), isOnline: false,
        lastHeartbeat: '', clientVersion: '1.0.0',
        createdBy: formTeacherId || user!.id, groupIds: [],
        status: 'active',
        createdAt: new Date().toISOString(),
      });
      toast.success('添加成功');
    }
    logStore.add({ userId: user!.id, username: user!.displayName, action: editing ? '编辑教室' : '添加教室', detail: `${editing ? '编辑' : '添加'}教室 ${formName}` });
    setDialogOpen(false);
    load();
  }

  function handleApprove(c: Classroom) {
    classroomStore.save({ ...c, status: 'active' });
    logStore.add({ userId: user!.id, username: user!.displayName, action: '审核通过教室', detail: `审核通过教室 ${c.name}${c.school ? ` (${c.school})` : ''}` });
    toast.success(`已通过教室「${c.name}」的申请`);
    load();
  }

  function handleReject(c: Classroom) {
    classroomStore.save({ ...c, status: 'disabled' });
    logStore.add({ userId: user!.id, username: user!.displayName, action: '审核拒绝教室', detail: `拒绝教室 ${c.name}${c.school ? ` (${c.school})` : ''}` });
    toast.success(`已拒绝教室「${c.name}」的申请`);
    load();
  }

  function handleToggleDisable(c: Classroom) {
    const willDisable = c.status === 'active';
    classroomStore.save({ ...c, status: willDisable ? 'disabled' : 'active' });
    logStore.add({
      userId: user!.id, username: user!.displayName,
      action: willDisable ? '禁用教室' : '启用教室',
      detail: `${willDisable ? '禁用' : '启用'}教室 ${c.name}${c.school ? ` (${c.school})` : ''}`,
    });
    toast.success(`已${willDisable ? '禁用' : '启用'}教室「${c.name}」`);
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

  const colHeaders = tab === 'pending'
    ? ['教室名称', '学校', '年级', '申请教师', '申请时间', '操作']
    : ['教室名称', '学校', '年级', '管理教师', '在线状态', '版本', '状态', '设备令牌', '操作'];

  return (
    <AdminLayout>
      <div className="max-w-5xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">教室管理</h2>
            <p className="text-sm text-muted-foreground mt-0.5">管理全部教室及设备</p>
          </div>
          <Button size="sm" onClick={openCreate} className="gap-1.5"><Plus className="w-4 h-4" />添加教室</Button>
        </div>

        <Tabs value={tab} onValueChange={v => setTab(v as 'all' | 'pending')}>
          <TabsList>
            <TabsTrigger value="all">全部教室</TabsTrigger>
            <TabsTrigger value="pending" className="gap-1.5">
              待审核
              {pendingCount > 0 && (
                <span className="inline-flex items-center justify-center w-4 h-4 text-[10px] rounded-full bg-destructive text-destructive-foreground font-bold">{pendingCount}</span>
              )}
            </TabsTrigger>
          </TabsList>
        </Tabs>

        <div className="flex flex-wrap items-center gap-3">
          <div className="relative max-w-xs flex-1 min-w-[200px]">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="搜索教室名称、编号、学校..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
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
          {hasFilters && (
            <Button variant="ghost" size="sm" className="h-8 text-xs text-muted-foreground" onClick={clearFilters}>
              清除筛选
            </Button>
          )}
          <span className="ml-auto text-xs text-muted-foreground tabular-nums">筛选出 {filtered.length} 间</span>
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
                  {paged.map(c => {
                    const teacher = teachers.find(t => t.id === c.createdBy) || userStore.getById(c.createdBy);
                    // 学校优先取教师注册学校，兜底用教室存储的学校字段
                    const schoolDisplay = teacher?.school || c.school;
                    return (
                      <tr key={c.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                        <td className="px-4 py-3 text-sm font-medium">{c.name}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">{schoolDisplay || <span className="text-xs opacity-40">—</span>}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">{c.grade || <span className="text-xs opacity-40">—</span>}</td>
                        <td className="px-4 py-3 text-sm text-muted-foreground">{teacher?.displayName || '-'}</td>
                        {tab === 'pending' ? (
                          <>
                            <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(c.createdAt).toLocaleDateString('zh')}</td>
                            <td className="px-4 py-3">
                              <div className="flex gap-1">
                                <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs text-green-600 hover:text-green-700 hover:bg-green-50 dark:hover:bg-green-900/20" onClick={() => handleApprove(c)}>
                                  <CheckCircle className="w-3.5 h-3.5" />通过
                                </Button>
                                <Button size="sm" variant="ghost" className="h-7 gap-1 text-xs text-destructive hover:text-destructive hover:bg-destructive/10" onClick={() => handleReject(c)}>
                                  <XCircle className="w-3.5 h-3.5" />拒绝
                                </Button>
                              </div>
                            </td>
                          </>
                        ) : (
                          <>
                            <td className="px-4 py-3">
                              {c.isOnline
                                ? <span className="flex items-center gap-1.5 text-xs text-[hsl(var(--success))]"><Wifi className="w-3.5 h-3.5" />在线</span>
                                : <span className="flex items-center gap-1.5 text-xs text-muted-foreground"><WifiOff className="w-3.5 h-3.5" />离线</span>}
                            </td>
                            <td className="px-4 py-3 text-xs text-muted-foreground">v{c.clientVersion}</td>
                            <td className="px-4 py-3">
                              <span className={`text-xs px-2 py-0.5 rounded font-medium ${STATUS_COLORS[c.status] || 'bg-muted text-muted-foreground'}`}>
                                {STATUS_LABELS[c.status] || c.status}
                              </span>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex items-center gap-1">
                                <code className="text-xs font-mono text-muted-foreground">{c.deviceToken.slice(0,12)}...</code>
                                <Button variant="ghost" size="icon" className="h-5 w-5" onClick={() => copyToken(c.deviceToken)}>
                                  <Copy className="w-3 h-3" />
                                </Button>
                              </div>
                            </td>
                            <td className="px-4 py-3">
                              <div className="flex gap-1">
                                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => openEdit(c)}><Pencil className="w-3.5 h-3.5" /></Button>
                                <Button
                                  variant="ghost" size="icon"
                                  className={`h-7 w-7 ${c.status === 'active' ? 'text-orange-500 hover:text-orange-600' : 'text-green-600 hover:text-green-700'}`}
                                  title={c.status === 'active' ? '禁用教室' : '启用教室'}
                                  onClick={() => handleToggleDisable(c)}
                                >
                                  {c.status === 'active' ? <Ban className="w-3.5 h-3.5" /> : <CircleCheck className="w-3.5 h-3.5" />}
                                </Button>
                                <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteId(c.id)}><Trash2 className="w-3.5 h-3.5" /></Button>
                              </div>
                            </td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                  {paged.length === 0 && (
                    <tr><td colSpan={colHeaders.length} className="px-4 py-8 text-center text-sm text-muted-foreground">
                      {filtered.length === 0 ? (
                        hasFilters ? (
                          <div className="flex flex-col items-center gap-2">
                            <span>没有符合当前搜索或年级条件的教室</span>
                            <Button variant="outline" size="sm" className="h-7 text-xs" onClick={clearFilters}>清空筛选</Button>
                          </div>
                        ) : (tab === 'pending' ? '暂无待审核教室' : '暂无教室')
                      ) : '当前页无数据'}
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
                unit="间"
              />
            </div>
          </CardContent>
        </Card>
      </div>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <DialogHeader><DialogTitle>{editing ? '编辑教室' : '添加教室'}</DialogTitle></DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">教室名称</Label>
              <Input placeholder="如：初一(1)班" value={formName} onChange={e => setFormName(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">所属年级</Label>
              <Input placeholder="如：高一、初二（用于年级级长管辖）" value={formGrade} onChange={e => setFormGrade(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">分配给教师</Label>
              <Select value={formTeacherId || 'none'} onValueChange={val => setFormTeacherId(val === 'none' ? '' : val)}>
                <SelectTrigger><SelectValue placeholder="选择教师" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">不指定</SelectItem>
                  {teachers.map(t => <SelectItem key={t.id} value={t.id}>{t.displayName}{t.school ? ` (${t.school})` : ''}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">所属学校</Label>
              <div className={`px-3 py-2 rounded-md border text-sm ${formSchool ? 'border-border bg-muted/50 text-foreground' : 'border-dashed border-border bg-muted/30 text-muted-foreground'}`}>
                {formSchool || '自动调取教师注册学校'}
              </div>
              <p className="text-xs text-muted-foreground">由所分配教师的注册学校自动填充，无需手动输入</p>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>取消</Button>
            <Button onClick={handleSave}>{editing ? '保存' : '添加'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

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
    </AdminLayout>
  );
}
