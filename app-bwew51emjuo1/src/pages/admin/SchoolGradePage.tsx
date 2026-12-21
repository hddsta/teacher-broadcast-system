import React, { useState, useEffect } from 'react';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { schoolStore, gradeStore, userStore, logStore, genId } from '@/services/store';
import type { School, Grade } from '@/types/types';
import { Pencil, GraduationCap, Building2, Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

/**
 * 本校与年级管理（单校模式）。
 * 系统围绕唯一一所学校运行：校名可维护，年级名称自定义，供教师注册与属性选择使用。
 */
export default function SchoolGradePage() {
  const [school, setSchool] = useState<School | null>(null);
  const [grades, setGrades] = useState<Grade[]>([]);

  // 校名弹窗
  const [schoolDialog, setSchoolDialog] = useState(false);
  const [schoolName, setSchoolName] = useState('');

  // 年级弹窗
  const [gradeDialog, setGradeDialog] = useState(false);
  const [editingGrade, setEditingGrade] = useState<Grade | null>(null);
  const [gradeName, setGradeName] = useState('');

  const [deleteGradeId, setDeleteGradeId] = useState<string | null>(null);

  useEffect(() => { load(); }, []);

  function load() {
    const primary = schoolStore.getPrimary();
    setSchool(primary);
    setGrades(primary ? gradeStore.getBySchool(primary.id) : gradeStore.getAll());
  }

  const schoolId = school?.id || '';

  function openSchoolEdit() {
    if (!school) return;
    setSchoolName(school.name);
    setSchoolDialog(true);
  }

  function handleSaveSchool() {
    const name = schoolName.trim();
    if (!name) { toast.error('学校名称不能为空'); return; }
    if (!school) { toast.error('未找到本校信息'); return; }
    const dup = schoolStore.getAll().find(s => s.name === name && s.id !== school.id);
    if (dup) { toast.error('学校名称已存在'); return; }
    const updated = { ...school, name };
    schoolStore.save(updated);
    userStore.getAll().filter(u => u.schoolId === school.id).forEach(u => {
      userStore.save({ ...u, school: name });
    });
    logStore.add({ userId: '', username: '系统', action: '编辑学校', detail: `本校名称由 ${school.name} 更名为 ${name}` });
    toast.success('本校名称已更新');
    setSchoolDialog(false);
    load();
  }

  function openGradeCreate() {
    if (!schoolId) { toast.error('未找到本校信息，无法新增年级'); return; }
    setEditingGrade(null);
    setGradeName('');
    setGradeDialog(true);
  }
  function openGradeEdit(g: Grade) {
    setEditingGrade(g);
    setGradeName(g.name);
    setGradeDialog(true);
  }
  function handleSaveGrade() {
    const name = gradeName.trim();
    if (!name) { toast.error('年级名称不能为空'); return; }
    if (!schoolId) { toast.error('未找到本校信息'); return; }
    const dup = grades.find(g => g.schoolId === schoolId && g.name === name && g.id !== editingGrade?.id);
    if (dup) { toast.error('本校下已存在同名年级'); return; }
    if (editingGrade) {
      const updated = { ...editingGrade, name };
      gradeStore.save(updated);
      userStore.getAll().filter(u => u.gradeId === editingGrade.id).forEach(u => {
        userStore.save({ ...u, grade: name });
      });
      logStore.add({ userId: '', username: '系统', action: '编辑年级', detail: `年级 ${editingGrade.name} 更名为 ${name}` });
      toast.success('年级已更新');
    } else {
      const grade: Grade = {
        id: genId(), schoolId, name,
        sortOrder: gradeStore.getBySchool(schoolId).length + 1,
        createdAt: new Date().toISOString(),
      };
      gradeStore.save(grade);
      logStore.add({ userId: '', username: '系统', action: '新增年级', detail: `本校新增年级 ${name}` });
      toast.success('年级已创建');
    }
    setGradeDialog(false);
    load();
  }

  function handleDeleteGrade() {
    if (!deleteGradeId) return;
    const grade = grades.find(g => g.id === deleteGradeId);
    const inUse = userStore.getAll().filter(u => u.gradeId === deleteGradeId).length;
    if (inUse > 0) {
      toast.error(`该年级下仍有 ${inUse} 名教师，请先调整教师年级后再删除`);
      setDeleteGradeId(null);
      return;
    }
    gradeStore.remove(deleteGradeId);
    logStore.add({ userId: '', username: '系统', action: '删除年级', detail: `删除年级 ${grade?.name || deleteGradeId}` });
    toast.success('年级已删除');
    setDeleteGradeId(null);
    load();
  }

  return (
    <AdminLayout>
      <div className="max-w-4xl space-y-4">
        <div>
          <h2 className="text-base font-semibold">本校与年级管理</h2>
          <p className="text-sm text-muted-foreground mt-0.5">系统围绕唯一一所学校运行，年级名称可自定义，供教师注册与属性选择使用</p>
        </div>

        {/* 本校信息（单校，只读展示 + 可改名） */}
        <Card className="shadow-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between gap-3 flex-wrap">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Building2 className="w-5 h-5 text-primary" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground">当前学校（本校）</p>
                  <p className="text-base font-semibold">{school?.name || '未设置学校名称'}</p>
                </div>
                {school && <Badge variant="secondary" className="text-[10px]">单校模式</Badge>}
              </div>
              {school && (
                <Button size="sm" variant="outline" className="h-8 text-xs gap-1" onClick={openSchoolEdit}>
                  <Pencil className="w-3.5 h-3.5" />修改校名
                </Button>
              )}
            </div>
            {!school && (
              <p className="text-xs text-amber-600 mt-3">数据库中暂无学校记录，请在服务端 db.json 的 schools 表中确认本校数据。</p>
            )}
          </CardContent>
        </Card>

        {/* 年级列表 */}
        <Card className="shadow-card">
          <CardContent className="p-4">
            <div className="flex items-center justify-between mb-3 flex-wrap gap-2">
              <div className="flex items-center gap-2 text-sm font-semibold">
                <GraduationCap className="w-4 h-4 text-primary" />
                本校年级 <span className="text-xs font-normal text-muted-foreground">（{grades.length} 个）</span>
              </div>
              <Button size="sm" variant="outline" className="h-7 text-xs gap-1" onClick={openGradeCreate} disabled={!schoolId}>
                <Plus className="w-3.5 h-3.5" />新增年级
              </Button>
            </div>
            {!schoolId ? (
              <p className="text-sm text-muted-foreground text-center py-10">未找到本校信息，无法管理年级</p>
            ) : grades.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-10">本校暂无年级，点击"新增年级"创建</p>
            ) : (
              <div className="grid grid-cols-2 md:grid-cols-3 gap-2">
                {grades.map(g => (
                  <div key={g.id} className="flex items-center gap-2 p-3 rounded border bg-muted/30">
                    <GraduationCap className="w-4 h-4 shrink-0 text-muted-foreground" />
                    <span className="flex-1 text-sm truncate">{g.name}</span>
                    <button className="p-1 rounded hover:bg-muted-foreground/10" title="编辑" onClick={() => openGradeEdit(g)}>
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                    <button className="p-1 rounded hover:bg-destructive/10 text-destructive" title="删除" onClick={() => setDeleteGradeId(g.id)}>
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* 校名弹窗 */}
      <Dialog open={schoolDialog} onOpenChange={setSchoolDialog}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-sm">
          <DialogHeader><DialogTitle>修改本校名称</DialogTitle></DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-sm font-normal">学校名称 <span className="text-destructive">*</span></Label>
            <Input placeholder="如：第一中学" value={schoolName} onChange={e => setSchoolName(e.target.value)} />
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setSchoolDialog(false)}>取消</Button>
            <Button onClick={handleSaveSchool}>保存</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 年级弹窗 */}
      <Dialog open={gradeDialog} onOpenChange={setGradeDialog}>
        <DialogContent className="max-w-[calc(100%-2rem)] md:max-w-sm">
          <DialogHeader><DialogTitle>{editingGrade ? '编辑年级' : '新增年级'}</DialogTitle></DialogHeader>
          <div className="space-y-2 py-2">
            <Label className="text-sm font-normal">年级名称 <span className="text-destructive">*</span></Label>
            <Input placeholder="如：高一、七年级、三年级" value={gradeName} onChange={e => setGradeName(e.target.value)} />
            <p className="text-xs text-muted-foreground">名称可自定义，例如"高一""初二""六年级"</p>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setGradeDialog(false)}>取消</Button>
            <Button onClick={handleSaveGrade}>{editingGrade ? '保存' : '创建'}</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 删除年级确认 */}
      <AlertDialog open={!!deleteGradeId} onOpenChange={open => !open && setDeleteGradeId(null)}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除年级</AlertDialogTitle>
            <AlertDialogDescription>确认删除"{grades.find(g => g.id === deleteGradeId)?.name}"？此操作不可撤销。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteGrade} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
