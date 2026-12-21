import React, { useState, useEffect } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useAuth } from '@/contexts/AuthContext';
import { userStore, schoolStore, gradeStore, subjectsStore, logStore } from '@/services/store';
import type { User as UserType } from '@/types/types';
import { User, Shield, KeyRound, School, Eye, EyeOff } from 'lucide-react';
import { toast } from 'sonner';
import AdminLayout from '@/components/layouts/AdminLayout';
import TeacherLayout from '@/components/layouts/TeacherLayout';

const ROLE_LABELS: Record<string, string> = { admin: '管理员', head_teacher: '班主任', grade_leader: '年级级长', teacher: '教师' };
const ROLE_COLORS: Record<string, string> = {
  admin: 'bg-primary/10 text-primary',
  head_teacher: 'bg-purple-100 text-purple-700 dark:bg-purple-900/20 dark:text-purple-300',
  grade_leader: 'bg-sky-100 text-sky-700 dark:bg-sky-900/20 dark:text-sky-300',
  teacher: 'bg-muted text-muted-foreground',
};

function ProfileContent() {
  const { user, refreshUser } = useAuth();

  // 个人信息表单（单校模式：学校固定为本校，教师可修改年级/学科，便于学年升级）
  const [infoForm, setInfoForm] = useState({ displayName: '', schoolId: '', gradeId: '', subject: '', notes: '' });
  const [infoLoading, setInfoLoading] = useState(false);

  const primarySchool = schoolStore.getPrimary();
  const subjects = subjectsStore.getAll();
  const grades = gradeStore.getBySchool(infoForm.schoolId);
  const isTeacher = user && (user.role === 'teacher' || user.role === 'head_teacher');

  // 修改密码表单
  const [pwdForm, setPwdForm] = useState({ current: '', newPwd: '', confirm: '' });
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [pwdLoading, setPwdLoading] = useState(false);

  useEffect(() => {
    if (user) {
      setInfoForm({
        displayName: user.displayName || '',
        schoolId: schoolStore.getPrimaryId(),
        gradeId: user.gradeId || '',
        subject: user.subject || '',
        notes: user.notes || '',
      });
    }
  }, [user]);

  function handleSaveInfo(e: React.FormEvent) {
    e.preventDefault();
    if (!infoForm.displayName.trim()) { toast.error('姓名不能为空'); return; }
    if (!user) return;
    if (isTeacher) {
      if (!infoForm.schoolId) { toast.error('本校信息未就绪，请联系管理员'); return; }
      if (!infoForm.gradeId) { toast.error('请选择年级'); return; }
      if (!infoForm.subject) { toast.error('请选择任教科目'); return; }
    }
    setInfoLoading(true);
    const school = infoForm.schoolId ? schoolStore.getById(infoForm.schoolId) : null;
    const grade = infoForm.gradeId ? gradeStore.getById(infoForm.gradeId) : null;
    const updated: UserType = {
      ...user,
      displayName: infoForm.displayName.trim(),
      notes: infoForm.notes.trim(),
      ...(isTeacher ? {
        school: school?.name || user.school,
        schoolId: infoForm.schoolId,
        grade: grade?.name || '',
        gradeId: infoForm.gradeId,
        subject: infoForm.subject,
      } : {}),
    };
    userStore.save(updated);
    refreshUser();
    logStore.add({
      userId: user.id, username: user.displayName, action: '修改个人信息',
      detail: isTeacher
        ? `更新学校/年级/学科为 ${school?.name || ''} ${grade?.name || ''} ${infoForm.subject}`
        : '修改了个人信息',
    });
    setInfoLoading(false);
    toast.success('个人信息已更新');
  }

  function handleChangePwd(e: React.FormEvent) {
    e.preventDefault();
    if (!user) return;
    if (!pwdForm.current) { toast.error('请输入当前密码'); return; }
    if (user.password !== pwdForm.current) { toast.error('当前密码不正确'); return; }
    if (pwdForm.newPwd.length < 6) { toast.error('新密码至少6位'); return; }
    if (pwdForm.newPwd !== pwdForm.confirm) { toast.error('两次新密码不一致'); return; }
    if (pwdForm.newPwd === pwdForm.current) { toast.error('新密码不能与当前密码相同'); return; }
    setPwdLoading(true);
    userStore.save({ ...user, password: pwdForm.newPwd });
    refreshUser();
    logStore.add({ userId: user.id, username: user.displayName, action: '修改密码', detail: '用户主动修改了密码' });
    setPwdLoading(false);
    setPwdForm({ current: '', newPwd: '', confirm: '' });
    toast.success('密码已更新');
  }

  if (!user) return null;

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-base font-semibold">个人中心</h2>
        <p className="text-sm text-muted-foreground mt-0.5">查看和修改您的个人信息</p>
      </div>

      {/* 账号概览 */}
      <Card className="shadow-card">
        <CardContent className="p-5">
          <div className="flex items-center gap-4">
            <Avatar className="w-14 h-14 shrink-0">
              <AvatarFallback className="bg-primary text-primary-foreground text-lg font-semibold">
                {user.displayName?.charAt(0) || 'U'}
              </AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-base font-semibold text-foreground">{user.displayName}</span>
                <span className={`text-xs px-2 py-0.5 rounded font-medium ${ROLE_COLORS[user.role] || 'bg-muted text-muted-foreground'}`}>
                  {ROLE_LABELS[user.role] || user.role}
                </span>
              </div>
              <div className="flex items-center gap-1.5 mt-1 text-sm text-muted-foreground">
                <User className="w-3.5 h-3.5 shrink-0" />
                <span className="font-mono text-xs">{user.username}</span>
              </div>
              {user.school && (
                <div className="flex items-center gap-1.5 mt-0.5 text-sm text-muted-foreground">
                  <School className="w-3.5 h-3.5 shrink-0" />
                  <span className="text-xs">{user.school}</span>
                </div>
              )}
            </div>
            <Badge variant="secondary" className="shrink-0 text-xs bg-green-100 text-green-700 dark:bg-green-900/20 dark:text-green-300">
              账号正常
            </Badge>
          </div>
        </CardContent>
      </Card>

      {/* 修改个人信息 */}
      <Card className="shadow-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <User className="w-4 h-4 text-primary" />
            基本信息
          </CardTitle>
          <CardDescription className="text-xs">修改您的显示名称、学校和备注信息</CardDescription>
        </CardHeader>
        <Separator />
        <CardContent className="pt-4">
          <form onSubmit={handleSaveInfo} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">账号</Label>
              <Input value={user.username} disabled className="bg-muted/50 text-muted-foreground font-mono text-sm" />
              <p className="text-xs text-muted-foreground">账号创建后不可修改</p>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">显示姓名 <span className="text-destructive">*</span></Label>
              <Input
                placeholder="请输入您的姓名"
                value={infoForm.displayName}
                onChange={e => setInfoForm(f => ({ ...f, displayName: e.target.value }))}
              />
            </div>
            {isTeacher ? (
              <>
                <div className="space-y-1.5">
                  <Label className="text-sm font-normal">学校</Label>
                  <div className="px-3 py-2 rounded-md border bg-muted/50 text-sm flex items-center gap-2">
                    <span className="text-muted-foreground">本校：</span>
                    <span className="font-medium">{primarySchool?.name || user.school || '未设置'}</span>
                  </div>
                  <p className="text-xs text-muted-foreground">系统仅在本校范围内运行，学校自动归属，无需选择</p>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-normal">年级 <span className="text-destructive">*</span></Label>
                  <Select value={infoForm.gradeId} onValueChange={val => setInfoForm(f => ({ ...f, gradeId: val }))} disabled={!infoForm.schoolId}>
                    <SelectTrigger><SelectValue placeholder={infoForm.schoolId ? '请选择年级' : '本校信息未就绪'} /></SelectTrigger>
                    <SelectContent>
                      {grades.length === 0 && <SelectItem value="__none__" disabled>本校暂无年级</SelectItem>}
                      {grades.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-sm font-normal">任教科目 <span className="text-destructive">*</span></Label>
                  <Select value={infoForm.subject} onValueChange={val => setInfoForm(f => ({ ...f, subject: val }))}>
                    <SelectTrigger><SelectValue placeholder="请选择任教科目" /></SelectTrigger>
                    <SelectContent>
                      {subjects.length === 0 && <SelectItem value="__none__" disabled>暂无科目</SelectItem>}
                      {subjects.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                    </SelectContent>
                  </Select>
                  <p className="text-xs text-muted-foreground">学年升级后可在此更新年级与科目，学校随系统固定为本校，binding 关系不受影响</p>
                </div>
              </>
            ) : (
              <div className="space-y-1.5">
                <Label className="text-sm font-normal">学校名称</Label>
                <Input
                  placeholder="请输入所在学校"
                  value={user.school || ''}
                  disabled
                  className="bg-muted/50 text-muted-foreground"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">备注</Label>
              <Input
                placeholder="可填写联系方式等备注信息"
                value={infoForm.notes}
                onChange={e => setInfoForm(f => ({ ...f, notes: e.target.value }))}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm" disabled={infoLoading}>
                {infoLoading ? '保存中...' : '保存信息'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* 修改密码 */}
      <Card className="shadow-card">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-semibold flex items-center gap-2">
            <KeyRound className="w-4 h-4 text-primary" />
            修改密码
          </CardTitle>
          <CardDescription className="text-xs">建议定期更换密码以保障账号安全</CardDescription>
        </CardHeader>
        <Separator />
        <CardContent className="pt-4">
          <form onSubmit={handleChangePwd} className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">当前密码</Label>
              <div className="relative">
                <Input
                  type={showCurrent ? 'text' : 'password'}
                  placeholder="请输入当前密码"
                  value={pwdForm.current}
                  onChange={e => setPwdForm(f => ({ ...f, current: e.target.value }))}
                  className="pr-9"
                />
                <button type="button" onClick={() => setShowCurrent(!showCurrent)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showCurrent ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">新密码</Label>
              <div className="relative">
                <Input
                  type={showNew ? 'text' : 'password'}
                  placeholder="至少6位"
                  value={pwdForm.newPwd}
                  onChange={e => setPwdForm(f => ({ ...f, newPwd: e.target.value }))}
                  className="pr-9"
                />
                <button type="button" onClick={() => setShowNew(!showNew)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                  {showNew ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-sm font-normal">确认新密码</Label>
              <Input
                type="password"
                placeholder="再次输入新密码"
                value={pwdForm.confirm}
                onChange={e => setPwdForm(f => ({ ...f, confirm: e.target.value }))}
              />
            </div>
            <div className="flex justify-end">
              <Button type="submit" size="sm" variant="outline" disabled={pwdLoading}>
                <Shield className="w-3.5 h-3.5 mr-1.5" />
                {pwdLoading ? '更新中...' : '更新密码'}
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}

// 根据角色自动选择布局
export default function ProfilePage() {
  const { user } = useAuth();
  if (user?.role === 'admin') {
    return <AdminLayout><ProfileContent /></AdminLayout>;
  }
  return <TeacherLayout><ProfileContent /></TeacherLayout>;
}
