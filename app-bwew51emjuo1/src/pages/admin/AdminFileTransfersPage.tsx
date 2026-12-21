import React, { useState, useEffect, useMemo } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { fileTransferStore, logStore } from '@/services/store';
import type { FileTransfer } from '@/types/types';
import { formatBytes } from '@/lib/file-rules';
import { File as FileIcon, Search, Trash2, ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const PAGE_SIZE = 12;

/**
 * 后台发送文件记录：展示全系统所有文件传输，只有管理员（admin）可真正删除服务端数据。
 * 风格与教师端「发送文件」页一致——工业暖黑底、发丝边框、琥珀强调、等宽字节数。
 */
export default function AdminFileTransfersPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [rows, setRows] = useState<FileTransfer[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [deleteIds, setDeleteIds] = useState<string[] | null>(null);
  const [busy, setBusy] = useState(false);

  function load() {
    setRows(fileTransferStore.getAll().slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setSelected(new Set());
  }
  useEffect(() => { load(); }, []);
  useEffect(() => { setPage(1); }, [search]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter(f =>
      f.fileName.toLowerCase().includes(q) ||
      f.senderName.toLowerCase().includes(q) ||
      f.classroomNames.some(n => n.toLowerCase().includes(q))
    );
  }, [rows, search]);

  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const current = Math.min(page, pages);
  const paged = filtered.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  const allChecked = paged.length > 0 && paged.every(f => selected.has(f.id));

  function toggleAll() {
    setSelected(prev => {
      const next = new Set(prev);
      if (allChecked) paged.forEach(f => next.delete(f.id));
      else paged.forEach(f => next.add(f.id));
      return next;
    });
  }
  function toggle(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  }

  async function handleDelete(ids: string[]) {
    if (!isAdmin) { toast.error('仅管理员可删除文件记录'); return; }
    setBusy(true);
    let ok = 0, fail = 0;
    for (const id of ids) {
      try {
        await fileTransferStore.remove(id);
        ok++;
      } catch (e) { fail++; }
    }
    logStore.add({
      userId: user!.id, username: user!.displayName,
      action: '删除发送文件记录',
      detail: `管理员删除 ${ok} 条文件传输记录${fail ? `（${fail} 条失败）` : ''}`,
    });
    setBusy(false);
    setDeleteIds(null);
    load();
    if (fail) toast.error(`已删除 ${ok} 条，${fail} 条失败`);
    else toast.success(`已真正删除 ${ok} 条文件记录`);
  }

  return (
    <AdminLayout>
      <style>{`
        .af-root { --af-bg:#151412; --af-surface:#1b1917; --af-line:rgba(243,239,232,.11);
          --af-text:#efeae1; --af-muted:#948d84; --af-amber:#ff6b2c; --af-ok:#86d3a2;
          --af-font:"Bahnschrift SemiCondensed","DIN Alternate","Microsoft YaHei",sans-serif;
          color:var(--af-text); font-family:var(--af-font); }
        .af-root .af-panel { background:var(--af-bg); border:1px solid var(--af-line); border-radius:10px;
          box-shadow:0 2px 8px rgba(0,0,0,.24),0 18px 44px rgba(0,0,0,.20); }
        .af-root .af-title { font-size:14px; font-weight:600; letter-spacing:.06em; }
        .af-root .af-label { font-size:11px; letter-spacing:.16em; color:var(--af-muted); text-transform:uppercase; }
        .af-root .af-num { font-family:Consolas,"Courier New",monospace; font-variant-numeric:tabular-nums; }
        .af-root .af-table { width:100%; border-collapse:collapse; font-size:12px; }
        .af-root .af-table th { text-align:left; font-weight:500; color:var(--af-muted); font-size:10px;
          letter-spacing:.14em; padding:9px 10px; border-bottom:1px solid var(--af-line); white-space:nowrap; }
        .af-root .af-table td { padding:10px; border-bottom:1px solid rgba(243,239,232,.05); }
        .af-root .af-table tr:last-child td { border-bottom:0; }
        .af-root .af-chip { font-size:10px; padding:2px 7px; border-radius:10px; border:1px solid var(--af-line); }
        .af-root .af-chip.ok { border-color:rgba(134,211,162,.4); color:var(--af-ok); }
        .af-root .af-chip.wait { border-color:rgba(255,107,44,.4); color:var(--af-amber); }
        .af-root .af-del { border:1px solid transparent; background:none; color:var(--af-muted); cursor:pointer;
          border-radius:5px; padding:4px 6px; }
        .af-root .af-del:hover:not(:disabled) { color:#ff7862; border-color:rgba(255,120,98,.4); }
        .af-root .af-del:disabled { opacity:.35; cursor:not-allowed; }
        .af-root .af-search { background:var(--af-surface); border:1px solid var(--af-line); color:var(--af-text);
          border-radius:6px; padding:7px 11px; font-size:12px; outline:none; min-width:220px; }
        .af-root .af-search:focus { border-color:var(--af-amber); }
        .af-root .af-search::placeholder { color:var(--af-muted); }
        .af-root .af-pager button { border:1px solid var(--af-line); background:var(--af-surface); color:var(--af-text);
          border-radius:6px; padding:4px 10px; font-size:12px; cursor:pointer; }
        .af-root .af-pager button:hover:not(:disabled) { border-color:var(--af-amber); }
        .af-root .af-pager button:disabled { opacity:.4; cursor:default; }
        @media (max-width:900px) { .af-root .af-scroll { overflow-x:auto; } }
      `}</style>

      <div className="af-root max-w-6xl space-y-4">
        <div className="af-panel p-4">
          <div className="flex items-center justify-between flex-wrap gap-3">
            <div>
              <div className="af-title">发送文件记录</div>
              <div className="af-label mt-1">File transfer log · 全系统</div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-[var(--af-muted)]" />
                <input className="af-search pl-8" placeholder="搜索文件 / 教师 / 教室"
                  value={search} onChange={e => setSearch(e.target.value)} />
              </div>
              {!isAdmin && (
                <span className="af-chip wait inline-flex items-center gap-1" title="仅管理员可真正删除">
                  <ShieldAlert className="w-3 h-3" />只读
                </span>
              )}
            </div>
          </div>

          <div className="mt-3 flex items-center justify-between flex-wrap gap-2">
            <span className="af-num text-[10px] text-muted-foreground">共 {filtered.length} 条 · 第 {current}/{pages} 页</span>
            <div className="flex gap-2 items-center">
              {isAdmin && selected.size > 0 && (
                <Button variant="destructive" size="sm" className="h-8 text-xs gap-1.5"
                  onClick={() => setDeleteIds(Array.from(selected))}>
                  <Trash2 className="w-3.5 h-3.5" />删除所选 {selected.size}
                </Button>
              )}
            </div>
          </div>

          {filtered.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center py-12">暂无文件传输记录</p>
          ) : (
            <div className="af-scroll mt-2 overflow-x-auto">
              <table className="af-table">
                <thead><tr>
                  {isAdmin && <th className="w-8"><Checkbox checked={allChecked} onCheckedChange={toggleAll} aria-label="全选本页" /></th>}
                  <th>文件</th><th>发送教师</th><th>大小</th>
                  <th>教室</th><th>接收</th><th>时间</th><th className="w-14">操作</th>
                </tr></thead>
                <tbody>
                  {paged.map(f => {
                    const rooms = f.classroomIds.length;
                    const got = f.receivedBy.length;
                    return (
                      <tr key={f.id}>
                        {isAdmin && <td><Checkbox checked={selected.has(f.id)} onCheckedChange={() => toggle(f.id)} aria-label="选择" /></td>}
                        <td className="max-w-[220px] truncate" title={f.fileName}>
                          <span className="inline-flex items-center gap-1.5">
                            <FileIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                            {f.fileName}
                          </span>
                        </td>
                        <td>{f.senderName || '—'}</td>
                        <td className="af-num text-muted-foreground">{formatBytes(f.fileSize)}</td>
                        <td className="af-num" title={f.classroomNames.join('、')}>{rooms}</td>
                        <td>
                          <span className={cn('af-chip', got >= rooms && rooms > 0 ? 'ok' : 'wait')}>
                            {got}/{rooms}
                          </span>
                        </td>
                        <td className="af-num text-muted-foreground">
                          {new Date(f.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td>
                          <button type="button" disabled={!isAdmin || busy}
                            onClick={() => setDeleteIds([f.id])}
                            className="af-del" title={isAdmin ? '真正删除该记录' : '仅管理员可删除'}>
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {filtered.length > PAGE_SIZE && (
            <div className="af-pager flex items-center justify-center gap-2 mt-4">
              <button disabled={current <= 1} onClick={() => setPage(current - 1)}>上一页</button>
              <span className="af-num text-[11px] text-muted-foreground">{current} / {pages}</span>
              <button disabled={current >= pages} onClick={() => setPage(current + 1)}>下一页</button>
            </div>
          )}
        </div>
      </div>

      <AlertDialog open={!!deleteIds} onOpenChange={open => !open && setDeleteIds(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>确认真正删除</AlertDialogTitle>
            <AlertDialogDescription>
              将从服务端永久删除 {deleteIds?.length} 条文件传输记录，所有教师和管理员都不再可见，此操作不可恢复。
              客户端本机已接收的文件不受影响。
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction disabled={busy} onClick={() => deleteIds && handleDelete(deleteIds)}>
              确认删除
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
