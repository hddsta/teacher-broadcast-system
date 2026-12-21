import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { messageStore, userStore, logStore } from '@/services/store';
import type { Message, User } from '@/types/types';
import { Search, Trash2, CalendarRange, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import HardDeleteDialog from '@/components/HardDeleteDialog';

const STATUS_LABELS: Record<string, string> = {
  sent: '已发送', pending: '待发送', pending_audit: '待审核',
  recalled: '已撤回', rejected: '已驳回', failed: '失败',
};
const PRIORITY_LABELS: Record<string, string> = { normal: '普通', urgent: '紧急', critical: '特急' };

export default function AdminMessagesPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [filtered, setFiltered] = useState<Message[]>([]);
  const [users, setUsers] = useState<User[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [senderFilter, setSenderFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [deleteRangeOpen, setDeleteRangeOpen] = useState(false);
  const [hardDeleteIds, setHardDeleteIds] = useState<string[]>([]);
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 15;
  // 彻底删除（物理删除）仅系统管理员可执行
  const canHardDelete = user?.permissions.includes('hard_delete_message') ?? false;

  useEffect(() => { load(); }, []);
  useEffect(() => { applyFilter(); setPage(1); }, [messages, search, statusFilter, senderFilter, dateFrom, dateTo]);

  function load() {
    setMessages(messageStore.getAll().sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setUsers(userStore.getAll());
    setSelected(new Set());
  }

  function applyFilter() {
    let r = [...messages];
    if (search) r = r.filter(m => m.content.includes(search) || m.classroomNames.some(n => n.includes(search)));
    if (statusFilter !== 'all') r = r.filter(m => m.status === statusFilter);
    if (senderFilter !== 'all') r = r.filter(m => m.senderId === senderFilter);
    if (dateFrom) r = r.filter(m => m.createdAt >= dateFrom);
    if (dateTo) r = r.filter(m => m.createdAt <= dateTo + 'T23:59:59');
    setFiltered(r);
    setSelected(new Set());
  }

  const paged = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const totalPages = Math.ceil(filtered.length / PAGE_SIZE);
  const toggle = (id: string) => setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => setSelected(selected.size === paged.length ? new Set() : new Set(paged.map(m => m.id)));

  async function handleDelete(ids: string[]) {
    // 软删除：移入回收站，数据在后台完整保留；等待服务端确认
    const ok = await messageStore.softDeleteBulk(ids, user!.id);
    if (!ok) {
      toast.error('删除失败，请检查网络后重试');
      load();
      return;
    }
    logStore.add({ userId: user!.id, username: user!.displayName, action: '删除消息', detail: `移入回收站 ${ids.length} 条消息记录` });
    toast.success(`已移入回收站 ${ids.length} 条记录`);
    setDeleteIds(null);
    load();
  }

  function handleDeleteRange() {
    if (!dateFrom && !dateTo) { toast.warning('请先设置时间范围'); return; }
    const ids = filtered.map(m => m.id);
    if (ids.length === 0) { toast.warning('当前筛选范围内无记录'); return; }
    setDeleteIds(ids);
    setDeleteRangeOpen(false);
  }

  return (
    <AdminLayout>
      <div className="max-w-5xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">消息记录管理</h2>
            <p className="text-sm text-muted-foreground mt-0.5">查看和管理全部消息记录</p>
          </div>
          <Button variant="outline" size="sm" className="gap-1.5 text-destructive hover:text-destructive" onClick={() => setDeleteRangeOpen(true)}>
            <CalendarRange className="w-4 h-4" />按时间范围删除
          </Button>
        </div>

        <div className="flex flex-col md:flex-row gap-3">
          <div className="relative flex-1">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="搜索消息内容或教室名称..." value={search} onChange={e => setSearch(e.target.value)} className="pl-9" />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full md:w-36"><SelectValue placeholder="状态" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部状态</SelectItem>
              {Object.entries(STATUS_LABELS).map(([v, l]) => <SelectItem key={v} value={v}>{l}</SelectItem>)}
            </SelectContent>
          </Select>
          <Select value={senderFilter} onValueChange={setSenderFilter}>
            <SelectTrigger className="w-full md:w-36"><SelectValue placeholder="发送人" /></SelectTrigger>
            <SelectContent>
              <SelectItem value="all">全部教师</SelectItem>
              {users.map(u => <SelectItem key={u.id} value={u.id}>{u.displayName}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        {/* 时间筛选行 */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm text-muted-foreground shrink-0">时间范围：</span>
          <Input type="date" value={dateFrom} onChange={e => setDateFrom(e.target.value)} className="w-40 h-8 text-sm" />
          <span className="text-muted-foreground text-sm">—</span>
          <Input type="date" value={dateTo} onChange={e => setDateTo(e.target.value)} className="w-40 h-8 text-sm" />
          {(dateFrom || dateTo) && (
            <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={() => { setDateFrom(''); setDateTo(''); }}>清除</Button>
          )}
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox checked={selected.size === paged.length && paged.length > 0} onCheckedChange={toggleAll} />
            <span className="text-sm text-muted-foreground">全选当页</span>
          </label>
          {selected.size > 0 && (
            <>
              <span className="text-sm font-medium">已选 {selected.size} 条</span>
              <Button variant="outline" size="sm" onClick={() => setDeleteIds(Array.from(selected))} className="gap-1.5 h-8 text-destructive hover:text-destructive">
                <Trash2 className="w-3.5 h-3.5" />批量删除
              </Button>
              {canHardDelete && (
                <Button variant="outline" size="sm" onClick={() => setHardDeleteIds(Array.from(selected))} className="gap-1.5 h-8 border-destructive/40 text-destructive hover:text-destructive">
                  <ShieldAlert className="w-3.5 h-3.5" />彻底删除
                </Button>
              )}
            </>
          )}
          <span className="text-xs text-muted-foreground ml-auto">共 {filtered.length} 条</span>
        </div>

        <Card className="shadow-card">
          <CardContent className="p-0">
            <div className="overflow-x-auto">
              <table className="w-full whitespace-nowrap">
                <thead>
                  <tr className="border-b bg-muted/50">
                    <th className="px-4 py-3 w-8"></th>
                    {['发送人', '接收教室', '消息内容', '优先级', '状态', '已读', '时间', '操作'].map(h => (
                      <th key={h} className="px-4 py-3 text-left text-xs font-medium text-muted-foreground">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {paged.map(m => (
                    <tr key={m.id} className={cn('border-b last:border-0 hover:bg-muted/30 transition-colors', selected.has(m.id) && 'bg-primary/2')}>
                      <td className="px-4 py-3">
                        <Checkbox checked={selected.has(m.id)} onCheckedChange={() => toggle(m.id)} />
                      </td>
                      <td className="px-4 py-3 text-sm font-medium">{m.senderName}</td>
                      <td className="px-4 py-3 text-sm text-muted-foreground max-w-xs truncate">{m.classroomNames.join('、')}</td>
                      <td className="px-4 py-3 text-sm max-w-[160px] truncate">{m.content}</td>
                      <td className="px-4 py-3">
                        <span className={`text-xs px-2 py-0.5 rounded ${m.priority === 'critical' ? 'bg-red-100 text-red-700' : m.priority === 'urgent' ? 'bg-amber-100 text-amber-700' : 'bg-muted text-muted-foreground'}`}>
                          {PRIORITY_LABELS[m.priority]}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <span className="text-xs text-muted-foreground">{STATUS_LABELS[m.status] || m.status}</span>
                      </td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{m.readBy.length}/{m.classroomIds.length}</td>
                      <td className="px-4 py-3 text-xs text-muted-foreground">{new Date(m.createdAt).toLocaleDateString('zh')}</td>
                      <td className="px-4 py-3">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-destructive hover:text-destructive" onClick={() => setDeleteIds([m.id])}>
                          <Trash2 className="w-3.5 h-3.5" />
                        </Button>
                      </td>
                    </tr>
                  ))}
                  {paged.length === 0 && (
                    <tr><td colSpan={9} className="px-4 py-8 text-center text-sm text-muted-foreground">暂无消息记录</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>

        {totalPages > 1 && (
          <div className="flex items-center justify-between text-sm">
            <span className="text-muted-foreground">第 {page}/{totalPages} 页</span>
            <div className="flex gap-1">
              <button onClick={() => setPage(p => Math.max(1, p - 1))} disabled={page === 1}
                className="px-3 py-1.5 rounded border text-sm disabled:opacity-40 hover:bg-muted transition-colors">上一页</button>
              <button onClick={() => setPage(p => Math.min(totalPages, p + 1))} disabled={page === totalPages}
                className="px-3 py-1.5 rounded border text-sm disabled:opacity-40 hover:bg-muted transition-colors">下一页</button>
            </div>
          </div>
        )}
      </div>

      {/* 确认删除 */}
      <AlertDialog open={!!deleteIds} onOpenChange={open => !open && setDeleteIds(null)}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>确认删除</AlertDialogTitle>
            <AlertDialogDescription>将把 {deleteIds?.length} 条消息记录移入回收站（数据保留，可在回收站恢复）。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={() => deleteIds && handleDelete(deleteIds)} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 按时间范围删除确认 */}
      <AlertDialog open={deleteRangeOpen} onOpenChange={setDeleteRangeOpen}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>按时间范围删除</AlertDialogTitle>
            <AlertDialogDescription>
              将把当前筛选条件（{dateFrom || '最早'} — {dateTo || '最新'}）下的 <strong>{filtered.length}</strong> 条记录移入回收站（数据保留，可恢复）。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteRange} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">确认删除</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 彻底删除（物理删除）——仅系统管理员 */}
      <HardDeleteDialog
        open={hardDeleteIds.length > 0}
        onOpenChange={open => { if (!open) setHardDeleteIds([]); }}
        ids={hardDeleteIds}
        scope={`消息记录管理彻底删除 ${hardDeleteIds.length} 条消息记录`}
        onSuccess={load}
      />
    </AdminLayout>
  );
}

