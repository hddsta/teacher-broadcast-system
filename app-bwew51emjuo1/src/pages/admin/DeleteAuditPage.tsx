import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { deleteAuditStore } from '@/services/store';
import type { DeleteAuditLog } from '@/types/types';
import { ScrollText, ShieldAlert, Search } from 'lucide-react';

export default function DeleteAuditPage() {
  const { user } = useAuth();
  const [logs, setLogs] = useState<DeleteAuditLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [operatorFilter, setOperatorFilter] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const authorized = user?.permissions.includes('view_delete_audit') ?? false;

  useEffect(() => {
    if (!authorized) { setLoading(false); return; }
    deleteAuditStore.getAll().then(setLogs).finally(() => setLoading(false));
  }, [authorized]);

  const filtered = logs.filter(l => {
    if (operatorFilter.trim() && !l.operatorName.includes(operatorFilter.trim())) return false;
    if (dateFrom && l.createdAt < dateFrom) return false;
    if (dateTo && l.createdAt > dateTo + 'T23:59:59') return false;
    return true;
  });

  if (!authorized) {
    return (
      <AdminLayout>
        <div className="max-w-3xl mx-auto">
          <Card className="shadow-card">
            <CardContent className="py-16 text-center">
              <ShieldAlert className="w-12 h-12 mx-auto text-destructive opacity-60 mb-3" />
              <p className="text-sm text-muted-foreground">无权限查看删除审计日志（仅系统管理员可访问）</p>
            </CardContent>
          </Card>
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="max-w-5xl space-y-4">
        <div>
          <h2 className="text-base font-semibold flex items-center gap-2"><ScrollText className="w-4 h-4" />删除审计日志</h2>
          <p className="text-sm text-muted-foreground mt-0.5">系统管理员彻底删除（物理删除）操作的合规追踪记录，日志不可修改或删除</p>
        </div>

        {/* 筛选栏 */}
        <Card className="shadow-card">
          <CardContent className="p-4 flex flex-col md:flex-row gap-3">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
              <Input placeholder="按操作人搜索..." value={operatorFilter} onChange={e => setOperatorFilter(e.target.value)} className="pl-9" />
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-40 h-9 text-sm" />
              <span className="text-muted-foreground text-sm">—</span>
              <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-40 h-9 text-sm" />
            </div>
          </CardContent>
        </Card>

        {/* 列表 */}
        <div className="space-y-2">
          {loading ? (
            <Card className="shadow-card"><CardContent className="py-12 text-center text-sm text-muted-foreground">加载中...</CardContent></Card>
          ) : filtered.length === 0 ? (
            <Card className="shadow-card"><CardContent className="py-16 text-center text-sm text-muted-foreground">暂无删除审计记录</CardContent></Card>
          ) : filtered.map(l => (
            <Card key={l.id} className="shadow-card">
              <CardContent className="p-4">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    <Badge variant="destructive" className="text-xs h-5">物理删除</Badge>
                    <span className="text-sm font-medium">{l.operatorName}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">{new Date(l.createdAt).toLocaleString('zh')}</span>
                </div>
                <div className="mt-2 space-y-1 text-sm text-muted-foreground">
                  <p>删除数量：<span className="text-foreground font-medium">{l.deletedCount}</span> 条</p>
                  {l.scope && <p className="text-pretty">删除范围：{l.scope}</p>}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    </AdminLayout>
  );
}
