import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import IndustrialShell from '@/components/layouts/IndustrialShell';
import { useListSelection, ListToolbar, ListPagination, RowCheckbox, DeleteConfirmDialog } from '@/components/common/ListSelection';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { messageStore, messageGroupStore, logStore } from '@/services/store';
import type { Message, MessageGroup } from '@/types/types';
import { Trash2, RotateCcw, CheckCircle, Clock, XCircle, AlertCircle, CalendarRange } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

const statusConfig = {
  sent: { label: '已发送', icon: CheckCircle, tone: 'ok' },
  pending: { label: '待发送', icon: Clock, tone: 'amber' },
  pending_audit: { label: '待审核', icon: Clock, tone: '' },
  recalled: { label: '已撤回', icon: RotateCcw, tone: '' },
  rejected: { label: '已驳回', icon: XCircle, tone: 'bad' },
  failed: { label: '发送失败', icon: AlertCircle, tone: 'bad' },
};

const priorityConfig = {
  normal: { label: '普通', tone: '' },
  urgent: { label: '紧急', tone: 'amber' },
  critical: { label: '特急', tone: 'bad' },
};

export default function MessageHistoryPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [filtered, setFiltered] = useState<Message[]>([]);
  const [groups, setGroups] = useState<MessageGroup[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [groupFilter, setGroupFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [batchAction, setBatchAction] = useState<'recall' | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [singleAction, setSingleAction] = useState<{ type: 'recall'; id: string } | null>(null);
  const [deleteRangeOpen, setDeleteRangeOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string[]>([]);

  const sel = useListSelection(filtered);

  useEffect(() => { load(); }, []);
  useEffect(() => { applyFilter(); }, [messages, statusFilter, groupFilter, dateFrom, dateTo]);

  function load() {
    const canViewAll = user?.permissions.includes('view_all_messages');
    const msgs = canViewAll ? messageStore.getAll() : messageStore.getBySender(user?.id || '');
    setMessages(msgs.sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
    setGroups(messageGroupStore.getAll());
  }

  function applyFilter() {
    let result = [...messages];
    if (statusFilter !== 'all') result = result.filter(m => m.status === statusFilter);
    if (groupFilter !== 'all') result = result.filter(m => (groupFilter === '__none__' ? !m.groupId : m.groupId === groupFilter));
    if (dateFrom) result = result.filter(m => m.createdAt >= dateFrom);
    if (dateTo) result = result.filter(m => m.createdAt <= dateTo + 'T23:59:59');
    setFiltered(result);
  }

  // 仅筛选条件变化时回到第一页并清空选择；删除后的数据刷新只做页码收敛，不强制跳回首页
  useEffect(() => { sel.setPage(1); sel.clearSelection(); },
    [statusFilter, groupFilter, dateFrom, dateTo]);

  const canManageAll = user?.permissions.includes('view_all_messages') ?? false;

  /** 当前用户是否有权操作该条消息 */
  function canOperate(msgId: string): boolean {
    if (canManageAll) return true;
    const m = messageStore.getById(msgId);
    return !!m && m.senderId === user!.id;
  }

  function recall(ids: string[]) {
    // 仅操作属于当前用户的消息
    const ownIds = ids.filter(id => canOperate(id));
    const skipped = ids.length - ownIds.length;
    if (skipped > 0) toast.warning(`已跳过 ${skipped} 条无权操作的消息`);
    let cnt = 0;
    ownIds.forEach(id => {
      const m = messageStore.getById(id);
      if (m && m.status === 'sent' && m.readBy.length === 0) {
        messageStore.save({ ...m, status: 'recalled', recalledAt: new Date().toISOString() });
        cnt++;
      }
    });
    logStore.add({ userId: user!.id, username: user!.displayName, action: '撤回消息', detail: `撤回 ${cnt} 条消息` });
    if (cnt === 0) toast.warning('所选消息均无法撤回（已读或非已发送状态）');
    else     toast.success(`成功撤回 ${cnt} 条消息`);
    load();
    sel.clearSelection();
  }

  async function deleteMsgs(ids: string[]) {
    // 仅删除属于当前用户的消息
    const ownIds = ids.filter(id => canOperate(id));
    const skipped = ids.length - ownIds.length;
    if (skipped > 0) toast.warning(`已跳过 ${skipped} 条无权删除的消息`);
    if (ownIds.length === 0) { load(); return; }
    // 软删除：移入回收站，数据在后台完整保留；等待服务端确认
    const ok = await messageStore.softDeleteBulk(ownIds, user!.id);
    if (!ok) {
      toast.error('删除失败，请检查网络后重试');
      load();
      return;
    }
    logStore.add({ userId: user!.id, username: user!.displayName, action: '删除消息', detail: `移入回收站 ${ownIds.length} 条消息` });
    toast.success(`已移入回收站 ${ownIds.length} 条消息`);
    load();
    sel.clearSelection();
  }

  /** 撤回确认（沿用原有弹窗语义） */
  function handleBatchConfirm() {
    if (singleAction?.type === 'recall') recall([singleAction.id]);
    else if (batchAction === 'recall') recall(Array.from(sel.selected));
    setSingleAction(null);
    setBatchAction(null);
    setConfirmOpen(false);
  }

  /** 删除统一走与另外两个模块一致的确认对话框 */
  function requestDelete(ids: string[]) {
    if (ids.length === 0) return;
    setPendingDelete(ids);
    setDeleteOpen(true);
  }
  function doDelete() {
    const ids = pendingDelete;
    setDeleteOpen(false);
    setPendingDelete([]);
    if (ids.length) deleteMsgs(ids);
  }

  function handleDeleteRange() {
    if (!dateFrom && !dateTo) { toast.warning('请先设置时间范围'); return; }
    const ids = filtered.map(m => m.id);
    if (ids.length === 0) { toast.warning('当前筛选范围内无记录'); return; }
    deleteMsgs(ids);
    setDeleteRangeOpen(false);
  }

  const readCount = (m: Message) => m.readBy.length;
  const totalCount = (m: Message) => m.classroomIds.length;

  return (
    <TeacherLayout>
      <IndustrialShell
        kicker="Message History / Archive"
        title="消 息 历 史"
        sub={canManageAll ? '查看和管理所有用户的消息记录，支持按状态、分组、时间范围筛选与批量操作。' : '查看和管理您自己发送的消息记录，支持按状态、分组、时间范围筛选。'}
        right={<><CalendarRange size={15} />共 <b>{filtered.length}</b> 条</>}
      >
        <div className="ip-toolbar">
          <button className="ip-icon danger" title="按时间范围删除" onClick={() => setDeleteRangeOpen(true)}><CalendarRange /></button>
          <span className="ip-hint">可按时间范围批量移入回收站</span>
        </div>

        {/* 筛选栏：状态、分组与时间范围 */}
        <section className="ip-panel ip-reveal">
          <div className="ip-panel-body space-y-3">
            <div className="flex flex-col md:flex-row gap-3">
              <Select value={statusFilter} onValueChange={setStatusFilter}>
                <SelectTrigger className="w-full md:w-36 ip-select"><SelectValue placeholder="状态筛选" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部状态</SelectItem>
                  <SelectItem value="sent">已发送</SelectItem>
                  <SelectItem value="pending">待发送</SelectItem>
                  <SelectItem value="pending_audit">待审核</SelectItem>
                  <SelectItem value="recalled">已撤回</SelectItem>
                  <SelectItem value="rejected">已驳回</SelectItem>
                </SelectContent>
              </Select>
              <Select value={groupFilter} onValueChange={setGroupFilter}>
                <SelectTrigger className="w-full md:w-36 ip-select"><SelectValue placeholder="分组筛选" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">全部分组</SelectItem>
                  <SelectItem value="__none__">未分组</SelectItem>
                  {groups.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <span className="text-sm shrink-0" style={{ color: 'var(--ip-muted)' }}>时间范围：</span>
              <input type="date" className="ip-input w-40" style={{ width: 160 }} value={dateFrom} onChange={e => setDateFrom(e.target.value)} />
              <span style={{ color: 'var(--ip-muted)' }}>—</span>
              <input type="date" className="ip-input" style={{ width: 160 }} value={dateTo} onChange={e => setDateTo(e.target.value)} />
              {(dateFrom || dateTo) && <button className="ip-btn" onClick={() => { setDateFrom(''); setDateTo(''); }}>清除</button>}
            </div>
          </div>
        </section>

        {/* 多选工具栏：与发送记录、作业清单共用同一交互与样式 */}
        {filtered.length > 0 && (
          <div className="ip-toolbar" style={{ display: 'block' }}>
            <ListToolbar
              selectedCount={sel.selectedCount} allOnPage={sel.allOnPage} someOnPage={sel.someOnPage}
              pageCount={sel.pageItems.length} onToggleAll={sel.toggleAllOnPage}
              onClear={sel.clearSelection} onDelete={() => requestDelete(Array.from(sel.selected))}
              extra={sel.selectedCount > 0 ? (
                <button type="button" className="tbs-sel-btn"
                  onClick={() => { setBatchAction('recall'); setSingleAction(null); setConfirmOpen(true); }}>
                  <RotateCcw size={14} />批量撤回
                </button>
              ) : null}
            />
          </div>
        )}

        {/* 消息列表 */}
        <div>
          {sel.total === 0 ? (
            <div className="ip-panel ip-empty ip-reveal"><p>暂无消息记录</p></div>
          ) : sel.pageItems.map(m => {
            const sc = statusConfig[m.status] || statusConfig.sent;
            const StatusIcon = sc.icon;
            const group = groups.find(g => g.id === m.groupId);
            const isSelected = sel.selected.has(m.id);

            return (
              <section key={m.id} className={cn('ip-panel ip-reveal ip-row', isSelected && 'on')}>
                <div className="flex items-start gap-3 w-full">
                  <RowCheckbox checked={isSelected} onChange={() => sel.toggleOne(m.id)} label={`选择消息 ${m.id}`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={cn('ip-tag', sc.tone)}><StatusIcon className="w-3.5 h-3.5" />{sc.label}</span>
                        {m.priority !== 'normal' && <span className={cn('ip-tag', priorityConfig[m.priority].tone)}>{priorityConfig[m.priority].label}</span>}
                        {group && <span className="ip-tag">{group.name}</span>}
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {m.status === 'sent' && m.readBy.length === 0 && (
                          <button className="ip-icon" title="撤回" onClick={() => { setSingleAction({ type: 'recall', id: m.id }); setBatchAction(null); setConfirmOpen(true); }}><RotateCcw /></button>
                        )}
                        <button className="ip-icon danger" title="删除" onClick={() => requestDelete([m.id])}><Trash2 /></button>
                      </div>
                    </div>

                    <p className="text-sm mt-2 text-pretty">{m.content}</p>

                    <div className="flex items-center gap-3 mt-2 text-xs flex-wrap ip-num" style={{ color: 'var(--ip-muted)' }}>
                      <span>{new Date(m.createdAt).toLocaleString('zh')}</span>
                      <span>发至：{m.classroomNames.join('、')}</span>
                      <span style={{ color: readCount(m) > 0 ? 'var(--ip-ok)' : undefined }}>已读 {readCount(m)}/{totalCount(m)}</span>
                    </div>

                    {m.status === 'rejected' && m.rejectedReason && (
                      <div className="ip-warn mt-2">驳回原因：{m.rejectedReason}</div>
                    )}
                    {m.scheduledAt && m.status === 'pending' && (
                      <div className="ip-tag amber mt-2" style={{ display: 'inline-flex' }}>定时发送：{new Date(m.scheduledAt).toLocaleString('zh')}</div>
                    )}
                  </div>
                </div>
              </section>
            );
          })}
        </div>
        <ListPagination
          total={sel.total} page={sel.page} pageSize={sel.pageSize} totalPages={sel.totalPages}
          onPageChange={sel.setPage} onPageSizeChange={sel.setPageSize}
        />
      </IndustrialShell>

      {/* 撤回确认对话框 */}
      <AlertDialog open={confirmOpen} onOpenChange={open => { if (!open) { setConfirmOpen(false); setSingleAction(null); setBatchAction(null); } }}>
        <AlertDialogContent className="tbs-sel-dialog max-w-[calc(100%-2rem)] md:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>确认撤回</AlertDialogTitle>
            <AlertDialogDescription>撤回后消息将从一体机移除（仅未读消息可撤回）。</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleBatchConfirm}>确认撤回</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* 删除确认：与发送记录、作业清单共用同一组件与样式 */}
      <DeleteConfirmDialog
        open={deleteOpen} onOpenChange={setDeleteOpen} count={pendingDelete.length}
        onConfirm={doDelete} confirmText="确认删除"
        description={`确定删除选中的 ${pendingDelete.length} 条消息吗？删除后消息将移入回收站（数据保留），可随时恢复。`}
      />

      {/* 按时间范围删除确认 */}
      <AlertDialog open={deleteRangeOpen} onOpenChange={setDeleteRangeOpen}>
        <AlertDialogContent className="tbs-sel-dialog max-w-[calc(100%-2rem)] md:max-w-md">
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
    </TeacherLayout>
  );
}
