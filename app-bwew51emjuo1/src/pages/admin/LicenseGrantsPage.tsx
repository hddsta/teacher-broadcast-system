import React, { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Separator } from '@/components/ui/separator';
import { fetchLicenseStatus } from '@/services/store';
import type { LicenseStatus, LicenseState } from '@/types/types';
import {
  KeyRound, ShieldAlert, ShieldCheck, Clock3, RefreshCw, School,
  Cpu, Hash, CalendarDays, Info, CircleCheck, CircleX, AlertTriangle, FileQuestion,
} from 'lucide-react';

const STATE_META: Record<LicenseState, { label: string; tone: 'ok' | 'warn' | 'danger' | 'muted'; Icon: React.ComponentType<{ className?: string }>; hint: string }> = {
  valid: { label: '授权有效', tone: 'ok', Icon: CircleCheck, hint: '许可证签名、有效期与本机绑定均通过校验，系统可正常使用。' },
  expiring: { label: '即将到期', tone: 'warn', Icon: AlertTriangle, hint: '授权仍在有效期内，但剩余不足 30 天，请尽快联系授权方续期。' },
  expired: { label: '已过期', tone: 'danger', Icon: Clock3, hint: '许可证已超过有效期，请联系授权方重新签发以继续使用。' },
  machine_mismatch: { label: '机器不匹配', tone: 'danger', Icon: Cpu, hint: '许可证绑定的是另一台服务器，复制到本机无效，请联系授权方按本机机器码重新签发。' },
  invalid: { label: '授权无效', tone: 'danger', Icon: CircleX, hint: '许可证签名校验未通过，文件可能被篡改或并非本系统签发。' },
  missing: { label: '未找到授权', tone: 'muted', Icon: FileQuestion, hint: '服务端未找到授权文件，请将签发的 license.json 放到 server/data/ 目录。' },
};

function fmt(iso?: string): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('zh-CN', { hour12: false });
}

function toneClass(tone: 'ok' | 'warn' | 'danger' | 'muted'): string {
  if (tone === 'ok') return 'text-green-600';
  if (tone === 'warn') return 'text-amber-600';
  if (tone === 'danger') return 'text-destructive';
  return 'text-muted-foreground';
}

/**
 * 本机授权状态（只读）：展示当前学校授权状态、授权范围、有效期与必要说明。
 * 数据来自服务端 /api/license/status（读取并验签 server/data/license.json）。
 * 仅持有 view_licenses 权限的管理员可访问；不提供任何新增/编辑/删除入口。
 */
export default function LicenseGrantsPage() {
  const { user } = useAuth();
  const authorized = user?.permissions.includes('view_licenses') ?? false;
  const [status, setStatus] = useState<LicenseStatus | null>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    const s = await fetchLicenseStatus();
    setStatus(s);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (!authorized) { setLoading(false); return; }
    load();
  }, [authorized, load]);

  if (!authorized) {
    return (
      <AdminLayout>
        <div className="max-w-3xl mx-auto">
          <Card className="shadow-card">
            <CardContent className="py-16 text-center">
              <ShieldAlert className="w-12 h-12 mx-auto text-destructive opacity-60 mb-3" />
              <p className="text-sm text-muted-foreground">无权限查看授权状态（仅系统管理员可访问）</p>
            </CardContent>
          </Card>
        </div>
      </AdminLayout>
    );
  }

  const meta = status ? STATE_META[status.state] : null;
  const MetaIcon = meta?.Icon || ShieldAlert;

  return (
    <AdminLayout>
      <div className="max-w-4xl space-y-4">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-base font-semibold flex items-center gap-2"><KeyRound className="w-4 h-4" />授权状态</h2>
            <p className="text-sm text-muted-foreground mt-0.5">查看本校授权状态、授权范围与有效期（只读，授权由授权方统一签发）</p>
          </div>
          <Button size="sm" variant="outline" onClick={load} disabled={loading} className="gap-1.5">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />刷新
          </Button>
        </div>

        {loading ? (
          <Card className="shadow-card"><CardContent className="py-16 text-center text-sm text-muted-foreground">正在读取授权状态…</CardContent></Card>
        ) : !status || !meta ? (
          <Card className="shadow-card"><CardContent className="py-16 text-center text-sm text-muted-foreground">无法读取授权状态，请确认服务端正常运行</CardContent></Card>
        ) : (
          <>
            {/* 状态主卡 */}
            <Card className="shadow-card">
              <CardContent className="p-6">
                <div className="flex items-start gap-4 flex-wrap">
                  <div className={`p-3 rounded-xl bg-muted ${toneClass(meta.tone)}`}>
                    <MetaIcon className="w-8 h-8" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-xl font-semibold">{status.schoolName || '未指定学校'}</h3>
                      <Badge variant={meta.tone === 'ok' ? 'default' : meta.tone === 'muted' ? 'secondary' : 'destructive'} className="gap-1">
                        <MetaIcon className="w-3 h-3" />{meta.label}
                      </Badge>
                    </div>
                    <p className={`text-sm mt-1.5 ${toneClass(meta.tone)}`}>{status.reason || meta.hint}</p>
                  </div>
                </div>
                <div className="mt-4 flex items-start gap-2 text-xs text-muted-foreground bg-muted/50 rounded-lg p-3">
                  <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                  <span>{meta.hint}</span>
                </div>
              </CardContent>
            </Card>

            {/* 授权范围与有效期 */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Card className="shadow-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2"><ShieldCheck className="w-4 h-4 text-primary" />授权范围</CardTitle>
                  <CardDescription className="text-xs">本许可证授权使用的对象与功能范围</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5 text-sm">
                  <div className="flex items-start gap-2">
                    <School className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div><p className="text-xs text-muted-foreground">授权对象</p><p className="font-medium">{status.schoolName || '—'}</p></div>
                  </div>
                  <div className="flex items-start gap-2">
                    <KeyRound className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div><p className="text-xs text-muted-foreground">授权编号</p><p className="font-mono text-xs">{status.licenseId || '—'}</p></div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Info className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div><p className="text-xs text-muted-foreground">功能范围</p><p className="text-sm">{status.scope || '—'}</p></div>
                  </div>
                </CardContent>
              </Card>

              <Card className="shadow-card">
                <CardHeader className="pb-2">
                  <CardTitle className="text-sm flex items-center gap-2"><CalendarDays className="w-4 h-4 text-primary" />有效期</CardTitle>
                  <CardDescription className="text-xs">本许可证的签发与到期时间</CardDescription>
                </CardHeader>
                <CardContent className="space-y-2.5 text-sm">
                  <div className="flex items-start gap-2">
                    <CalendarDays className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div><p className="text-xs text-muted-foreground">签发时间</p><p>{fmt(status.issuedAt)}</p></div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Clock3 className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs text-muted-foreground">到期时间</p>
                      <p>{fmt(status.expiresAt)}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Hash className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs text-muted-foreground">剩余天数</p>
                      <p className={status.daysLeft !== null && status.daysLeft <= 30 ? 'text-amber-600 font-medium' : 'font-medium'}>
                        {status.daysLeft === null ? '永久有效' : `${status.daysLeft} 天`}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </div>

            {/* 机器绑定 */}
            <Card className="shadow-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2"><Cpu className="w-4 h-4 text-primary" />机器绑定</CardTitle>
                <CardDescription className="text-xs">一校一码与服务器绑定，复制许可证到其他电脑无效</CardDescription>
              </CardHeader>
              <CardContent className="space-y-3">
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-sm">
                  <div className="flex items-start gap-2">
                    <KeyRound className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div><p className="text-xs text-muted-foreground">许可证绑定机器码</p><p className="font-mono text-xs">{status.machineId || '—'}</p></div>
                  </div>
                  <div className="flex items-start gap-2">
                    <Cpu className="w-4 h-4 text-muted-foreground mt-0.5 shrink-0" />
                    <div><p className="text-xs text-muted-foreground">本机机器码</p><p className="font-mono text-xs">{status.localMachineId || '—'}</p></div>
                  </div>
                </div>
                <Separator />
                <div className="flex items-center gap-2 text-sm">
                  {status.machineMatch
                    ? <><CircleCheck className="w-4 h-4 text-green-600" /><span className="text-green-600">许可证与本机匹配</span></>
                    : <><CircleX className="w-4 h-4 text-destructive" /><span className="text-destructive">许可证与本机不匹配</span></>}
                </div>
              </CardContent>
            </Card>

            {/* 必要说明 */}
            <Card className="shadow-card">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2"><Info className="w-4 h-4 text-primary" />必要说明</CardTitle>
              </CardHeader>
              <CardContent>
                <ul className="text-sm text-muted-foreground space-y-2 list-disc pl-5">
                  <li>本页面为只读状态展示，授权由授权方用私钥统一签发，管理员无法在此新增、修改或删除授权。</li>
                  <li>授权文件位于服务端的 <code className="font-mono text-xs bg-muted px-1 py-0.5 rounded">server/data/license.json</code>，请勿删除或替换。</li>
                  <li>一校一码与服务器机器绑定，将程序连同许可证复制到其他电脑无法正常使用。</li>
                  <li>授权到期或状态异常时，请将本机机器码提供给授权方重新签发，不要把私钥或授权中心目录交给他人。</li>
                </ul>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
