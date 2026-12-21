import React, { useState, useEffect } from 'react';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { logStore } from '@/services/store';
import type { OperationLog } from '@/types/types';
import { Search, ClipboardList } from 'lucide-react';
import { cn } from '@/lib/utils';

const ACTION_COLORS: Record<string, string> = {
  '登录': 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  '退出登录': 'bg-muted text-muted-foreground',
  '发送消息': 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  '撤回消息': 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-300',
  '删除消息': 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  '审核通过': 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300',
  '驳回消息': 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  '新增用户': 'bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300',
  '删除用户': 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
  '添加教室': 'bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300',
  '删除教室': 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300',
};

export default function LogsPage() {
  const [logs, setLogs] = useState<OperationLog[]>([]);
  const [filtered, setFiltered] = useState<OperationLog[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 20;

  useEffect(() => { setLogs(logStore.getAll()); }, []);
  useEffect(() => {
    let result = logs;
    if (search) result = result.filter(l => l.username.includes(search) || l.action.includes(search) || l.detail?.includes(search));
    setFiltered(result);
    setPage(1);
  }, [logs, search]);

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);

  return (
    <AdminLayout>
      <div className="max-w-5xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">操作日志</h2>
            <p className="text-sm text-muted-foreground mt-0.5">记录系统中所有用户的重要操作</p>
          </div>
        </div>

        <div className="relative max-w-xs">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
          <Input placeholder="搜索用户、操作类型..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
        </div>

        <Card className="shadow-card">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap">
                <thead>
                  <tr className="border-b bg-muted/50">
                    {['操作用户', '操作类型', '操作详情', '操作时间'].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paged.map(l => (
                    <tr key={l.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors">
                      <td className="px-4 py-3 text-sm font-medium">{l.username}</td>
                      <td className="px-4 py-3">
                        <span className={cn('text-xs px-2 py-0.5 rounded font-medium', ACTION_COLORS[l.action] || 'bg-muted text-muted-foreground')}>
                          {l.action}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-sm text-muted-foreground max-w-xs truncate">{l.detail || '-'}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(l.createdAt).toLocaleString('zh')}</td>
                    </tr>
                  ))}
                  {paged.length === 0 && (
                    <tr><td colSpan={4} className="px-4 py-8 text-center">
                      <ClipboardList className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
                      <p className="text-sm text-muted-foreground">暂无日志记录</p>
                    </td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {totalPages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">共 {filtered.length} 条，第 {page}/{totalPages} 页</span>
            <div className="flex gap-1">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                className="px-3 py-1.5 rounded border text-sm disabled:opacity-40 hover:bg-muted transition-colors">上一页</button>
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                className="px-3 py-1.5 rounded border text-sm disabled:opacity-40 hover:bg-muted transition-colors">下一页</button>
            </div>
          </div>
        )}
      </div>
    </AdminLayout>
  );
}
