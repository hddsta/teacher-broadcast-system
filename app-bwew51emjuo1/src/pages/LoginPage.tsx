import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Bell, Eye, EyeOff, Lock, User, MonitorDown, Ban } from 'lucide-react';
import { toast } from 'sonner';
import { clientDownloadStore } from '@/services/store';
import type { ClientDownloadConfig } from '@/types/types';
import { CaptchaImage, generateCode, CODE_LEN } from '@/components/ui/captcha';

export default function LoginPage() {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [errorType, setErrorType] = useState<'disabled' | 'normal'>('normal');
  const [dlConfig, setDlConfig] = useState<ClientDownloadConfig | null>(null);
  const [captchaCode, setCaptchaCode] = useState(() => generateCode());
  const [captchaInput, setCaptchaInput] = useState('');
  const { login, user } = useAuth();
  const navigate = useNavigate();

  React.useEffect(() => {
    if (user) {
      navigate(user.role === 'admin' ? '/admin/stats' : '/teacher/send', { replace: true });
    }
  }, [user, navigate]);

  useEffect(() => {
    clientDownloadStore.get().then(cfg => {
      if (cfg.downloadUrl) setDlConfig(cfg);
    });
  }, []);

  const refreshCaptcha = () => setCaptchaCode(generateCode());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!username.trim() || !password.trim()) {
      setError('请填写账号和密码');
      return;
    }
    if (!captchaInput.trim()) {
      setError('请填写验证码');
      return;
    }
    if (captchaInput.trim().toLowerCase() !== captchaCode.toLowerCase()) {
      setError('验证码错误，请重新输入');
      setCaptchaInput('');
      refreshCaptcha();
      return;
    }
    setLoading(true);
    setError('');
    setErrorType('normal');
    const result = await login(username.trim(), password.trim());
    setLoading(false);
    if (result.success) {
      toast.success('登录成功');
      const loggedUser = (await (async () => {
        const { userStore } = await import('@/services/store');
        return userStore.getByUsername(username.trim());
      })());
      navigate(loggedUser?.role === 'admin' ? '/admin/stats' : '/teacher/send');
    } else {
      const msg = result.message;
      if (msg.startsWith('账号已被禁用')) setErrorType('disabled');
      else setErrorType('normal');
      setError(msg);
      setCaptchaInput('');
      refreshCaptcha();
    }
  };

  return (
    <div className="tbs-login min-h-screen flex items-center justify-center p-4">
      <div className="tbs-login-wrap w-full max-w-sm">
        <div className="tbs-hud">
          <span className="tbs-hud-tag">SECURE ACCESS / 01</span>
          <span className="tbs-hud-wave" />
        </div>
        {/* Logo */}
        <div className="tbs-brand flex flex-col items-center mb-8">
          <span className="tbs-mark lg">TBS</span>
          <h1 className="tbs-title text-xl font-bold text-foreground text-balance text-center">教师喊话系统</h1>
          <p className="tbs-sub text-sm text-muted-foreground mt-1">TEACHER BROADCAST SYSTEM</p>
        </div>

        <Card className="tbs-card shadow-card">
          <CardHeader className="pb-4">
            <CardTitle className="text-lg">登录</CardTitle>
            <CardDescription>请输入您的账号和密码</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="tbs-form space-y-4">
              {error && errorType === 'disabled' && (
                <div className="rounded-md border border-destructive/40 bg-destructive/5 p-3 space-y-1">
                  <div className="flex items-center gap-2 text-destructive">
                    <Ban className="w-4 h-4 shrink-0" />
                    <span className="text-sm font-medium">账号已被禁用</span>
                  </div>
                  <p className="text-xs text-destructive/80 pl-6">{error.replace('账号已被禁用：', '').replace('账号已被禁用，请联系管理员', '请联系管理员处理')}</p>
                </div>
              )}
              {error && errorType === 'normal' && (
                <Alert variant="destructive" className="py-2">
                  <AlertDescription className="text-sm">{error}</AlertDescription>
                </Alert>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="username" className="text-sm font-normal">账号</Label>
                <div className="relative">
                  <User className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="username"
                    placeholder="请输入账号"
                    value={username}
                    onChange={e => setUsername(e.target.value)}
                    className="pl-9"
                    autoComplete="username"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="password" className="text-sm font-normal">密码</Label>
                <div className="relative">
                  <Lock className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    id="password"
                    type={showPwd ? 'text' : 'password'}
                    placeholder="请输入密码"
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    className="pl-9 pr-9"
                    autoComplete="current-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd(!showPwd)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                  >
                    {showPwd ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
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
                {loading ? '登录中...' : '登录'}
              </Button>

              <div className="text-center text-sm text-muted-foreground">
                还没有账号？{' '}
                <Link to="/register" className="text-primary hover:underline font-medium">
                  立即注册
                </Link>
              </div>
            </form>

            <div className="mt-4 text-center text-xs text-muted-foreground">
              使用本系统即表示您已阅读并同意{' '}
              <Link to="/terms" className="text-primary hover:underline" target="_blank">
                用户使用声明
              </Link>
            </div>

            {dlConfig?.downloadUrl && (
              <a
                href={dlConfig.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-3 flex items-center gap-2.5 p-3 rounded border border-border hover:bg-muted/50 transition-colors group"
              >
                <MonitorDown className="w-4 h-4 text-muted-foreground shrink-0 group-hover:text-primary transition-colors" />
                <div className="flex-1 min-w-0">
                  <div className="text-xs font-medium text-foreground">下载一体机客户端</div>
                  <div className="text-xs text-muted-foreground truncate">
                    {dlConfig.fileName}{dlConfig.version ? ` · ${dlConfig.version}` : ''}
                  </div>
                </div>
              </a>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
