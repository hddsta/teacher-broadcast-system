import React, { useState, useEffect, useMemo } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Bell, Eye, EyeOff, CheckCircle } from 'lucide-react';
import { userStore, schoolStore, gradeStore, subjectsStore, genId, logStore } from '@/services/store';
import type { User } from '@/types/types';
import { CaptchaImage, generateCode, CODE_LEN } from '@/components/ui/captcha';

type FormState = {
  username: string;
  password: string;
  confirmPassword: string;
  displayName: string;
  schoolId: string;
  gradeId: string;
  subject: string;
  role: string;
};

const EMPTY_FORM: FormState = {
  username: '', password: '', confirmPassword: '', displayName: '',
  schoolId: '', gradeId: '', subject: '', role: 'teacher',
};

export default function RegisterPage() {
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [captchaCode, setCaptchaCode] = useState(() => generateCode());
  const [captchaInput, setCaptchaInput] = useState('');
  const [tick, setTick] = useState(0);
  const navigate = useNavigate();

  // 单校模式：学校自动取本校，无需选择；年级/科目仍从维护库中选择
  useEffect(() => {
    setForm(f => ({ ...f, schoolId: schoolStore.getPrimaryId() }));
    setTick(n => n + 1);
  }, []);
  const primarySchool = useMemo(() => schoolStore.getPrimary(), [tick]);
  const grades = useMemo(() => gradeStore.getBySchool(form.schoolId), [tick, form.schoolId]);
  const subjects = useMemo(() => subjectsStore.getAll(), [tick]);

  const setField = (key: keyof FormState, val: string) => setForm(f => ({ ...f, [key]: val }));
  const refreshCaptcha = () => setCaptchaCode(generateCode());

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const { username, password, confirmPassword, displayName, schoolId, gradeId, subject, role } = form;
    if (!username.trim()) { setError('请填写账号'); return; }
    if (!displayName.trim()) { setError('请填写姓名'); return; }
    if (!schoolId) { setError('本校信息未就绪，请联系管理员'); return; }
    if (!gradeId) { setError('请选择年级'); return; }
    if (!subject) { setError('请选择任教科目'); return; }
    if (!password) { setError('请填写密码'); return; }
    if (password !== confirmPassword) { setError('两次输入的密码不一致'); return; }
    if (password.length < 6) { setError('密码至少6位'); return; }
    if (captchaInput.trim().toUpperCase() !== captchaCode.trim().toUpperCase()) {
      setError('验证码不正确');
      setCaptchaCode(generateCode());
      setCaptchaInput('');
      return;
    }

    const school = schoolStore.getById(schoolId);
    const grade = gradeStore.getById(gradeId);
    if (!school || !grade) { setError('学校或年级信息已失效，请重新选择'); return; }
    if (userStore.getByUsername(username.trim())) { setError('账号已存在'); return; }

    setLoading(true);
    const permissions: import('@/types/types').Permission[] = role === 'head_teacher'
      ? ['send_message','manage_classroom','view_own_messages','bulk_message','search_message','delete_message','manage_all_classrooms']
      : ['send_message','manage_classroom','view_own_messages','bulk_message','search_message','delete_message'];

    const newUser: User = {
      id: genId(),
      username: username.trim(),
      password,
      displayName: displayName.trim(),
      role: role as User['role'],
      school: school.name,
      schoolId: school.id,
      grade: grade.name,
      gradeId: grade.id,
      subject,
      notes: '',
      status: 'active',
      permissions,
      createdAt: new Date().toISOString(),
    };
    userStore.save(newUser);
    logStore.add({ userId: newUser.id, username: newUser.displayName, action: '注册账号', detail: `注册 ${role === 'head_teacher' ? '班主任' : '科任教师'} ${newUser.displayName}（${school.name} ${grade.name} ${subject}）` });
    setLoading(false);
    setDone(true);
  }

  if (done) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background p-4">
        <Card className="w-full max-w-sm shadow-card text-center">
          <CardContent className="py-10 flex flex-col items-center gap-3">
            <CheckCircle className="w-12 h-12 text-[hsl(var(--success))]" />
            <h2 className="text-lg font-semibold">注册成功</h2>
            <p className="text-sm text-muted-foreground">注册申请已提交，管理员审核后即可登录使用。</p>
            <Button className="w-full mt-2" onClick={() => navigate('/login')}>返回登录</Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-background flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-8">
          <div className="w-14 h-14 rounded-xl bg-primary flex items-center justify-center mb-3 shadow-hover">
            <Bell className="w-7 h-7 text-primary-foreground" />
          </div>
          <h1 className="text-xl font-bold text-balance text-center">注册账号</h1>
          <p className="text-sm text-muted-foreground mt-1">教师喊话系统</p>
        </div>

        <Card className="shadow-card">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">创建账号</CardTitle>
            <CardDescription>填写信息并提交，等待管理员审核</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {error && (
                <Alert variant="destructive" className="py-2">
                  <AlertDescription className="text-sm">{error}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label className="text-sm font-normal">账号</Label>
                <Input placeholder="请输入账号" value={form.username} onChange={e => setField('username', e.target.value)} />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-normal">姓名</Label>
                <Input placeholder="请输入真实姓名" value={form.displayName} onChange={e => setField('displayName', e.target.value)} />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-normal">角色</Label>
                <Select value={form.role} onValueChange={val => setField('role', val)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="teacher">科任教师</SelectItem>
                    <SelectItem value="head_teacher">班主任</SelectItem>
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">班主任同时具备科任教师身份，可被其他班级绑定</p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-normal">学校</Label>
                <div className="px-3 py-2 rounded-md border bg-muted/50 text-sm flex items-center gap-2">
                  <span className="text-muted-foreground">本校：</span>
                  <span className="font-medium">{primarySchool?.name || '未设置（请联系管理员）'}</span>
                </div>
                <p className="text-xs text-muted-foreground">系统仅在本校范围内运行，学校自动归属，无需选择</p>
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-normal">年级 <span className="text-destructive">*</span></Label>
                <Select value={form.gradeId} onValueChange={val => setField('gradeId', val)} disabled={!form.schoolId}>
                  <SelectTrigger><SelectValue placeholder={form.schoolId ? '请选择年级' : '本校信息未就绪'} /></SelectTrigger>
                  <SelectContent>
                    {grades.length === 0 && <SelectItem value="__none__" disabled>本校暂无年级</SelectItem>}
                    {grades.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-normal">任教科目 <span className="text-destructive">*</span></Label>
                <Select value={form.subject} onValueChange={val => setField('subject', val)}>
                  <SelectTrigger><SelectValue placeholder="请选择任教科目" /></SelectTrigger>
                  <SelectContent>
                    {subjects.length === 0 && <SelectItem value="__none__" disabled>暂无科目，请联系管理员</SelectItem>}
                    {subjects.map(s => <SelectItem key={s.id} value={s.name}>{s.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-normal">密码</Label>
                <div className="relative">
                  <Input
                    type={showPwd ? 'text' : 'password'}
                    placeholder="至少6位"
                    value={form.password}
                    onChange={e => setField('password', e.target.value)}
                    className="pr-9"
                  />
                  <button type="button" onClick={() => setShowPwd(!showPwd)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground">
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-normal">确认密码</Label>
                <Input
                  type="password"
                  placeholder="再次输入密码"
                  value={form.confirmPassword}
                  onChange={e => setField('confirmPassword', e.target.value)}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-sm font-normal">验证码</Label>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder="请输入右侧验证码"
                    value={captchaInput}
                    onChange={e => setCaptchaInput(e.target.value)}
                    maxLength={CODE_LEN}
                    className="flex-1"
                    autoComplete="off"
                  />
                  <CaptchaImage code={captchaCode} onRefresh={refreshCaptcha} />
                </div>
              </div>

              <Button type="submit" className="w-full" disabled={loading}>
                {loading ? '提交中...' : '提交注册申请'}
              </Button>

              <div className="text-center text-sm text-muted-foreground">
                已有账号？{' '}
                <Link to="/login" className="text-primary hover:underline font-medium">返回登录</Link>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}