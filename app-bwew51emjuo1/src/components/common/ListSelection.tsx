import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Trash2, X, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { cn } from '@/lib/utils';

/**
 * 列表多选 + 分页共用层
 *
 * 设计定调（Direction Lock）
 * - 受众：教师端三个列表（发送记录 / 作业清单 / 消息历史）的使用者。
 * - 调性：Industrial / utilitarian，延续各页的暖黑底、发丝边框、等宽数字、唯一琥珀强调色。
 * - 记忆点：一条「选择态工具条」——平时是低调的信息条，勾选后转为琥珀描边操作条；
 *           下方是同色的刻度式分页条，三处交互与视觉完全一致。
 * - 约束：自带 CSS 变量与样式注入，不依赖页面各自的 fb-/hw-/ip- 前缀或 shadcn 明暗主题；
 *         只裁剪「当前页数据」，不改变数据源、查询、筛选与展示内容。
 */

const STYLE_ID = 'tbs-list-selection-style';
const PAGE_SIZE_OPTIONS = [10, 20, 50];

const CSS = `
:root{
  --tbs-sel-surface:#1a1d25;--tbs-sel-text:#f3efe8;--tbs-sel-muted:#9aa1ae;
  --tbs-sel-line:rgba(243,239,232,.12);--tbs-sel-accent:#ff6b2c;--tbs-sel-bad:#ff7862;
}
.tbs-sel-toolbar,.tbs-sel-pager{
  font-family:"Microsoft YaHei","PingFang SC",sans-serif;font-size:12px;color:var(--tbs-sel-muted);
}
.tbs-sel-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 12px;
  border:1px solid var(--tbs-sel-line);border-radius:6px;background:rgba(26,29,37,.72);
  transition:border-color 160ms ease,background 160ms ease;}
.tbs-sel-toolbar.on{border-color:rgba(255,107,44,.45);background:rgba(255,107,44,.06)}
.tbs-sel-check{display:inline-flex;align-items:center;gap:8px;cursor:pointer;color:var(--tbs-sel-text);white-space:nowrap}
.tbs-sel-check input,.tbs-sel-rowcheck{appearance:none;-webkit-appearance:none;width:16px;height:16px;flex:none;
  border:1px solid var(--tbs-sel-line);border-radius:3px;background:rgba(0,0,0,.2);cursor:pointer;
  position:relative;transition:border-color 160ms ease,background 160ms ease;margin:0}
.tbs-sel-check input:checked,.tbs-sel-check input:indeterminate,.tbs-sel-rowcheck:checked{
  background:var(--tbs-sel-accent);border-color:var(--tbs-sel-accent)}
.tbs-sel-check input:checked::after,.tbs-sel-rowcheck:checked::after{
  content:"";position:absolute;left:4px;top:1px;width:5px;height:9px;
  border:solid #1a1208;border-width:0 2px 2px 0;transform:rotate(45deg)}
.tbs-sel-check input:indeterminate::after{content:"";position:absolute;left:3px;top:6px;width:8px;height:2px;background:#1a1208}
.tbs-sel-count{font-family:Consolas,"Courier New",monospace;font-variant-numeric:tabular-nums;letter-spacing:.04em}
.tbs-sel-count b{color:var(--tbs-sel-accent);font-size:15px}
.tbs-sel-spacer{flex:1 1 auto}
.tbs-sel-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;
  border:1px solid var(--tbs-sel-line);border-radius:5px;background:transparent;color:var(--tbs-sel-muted);
  font-size:12px;font-family:inherit;cursor:pointer;
  transition:color 160ms ease,border-color 160ms ease,background 160ms ease}
.tbs-sel-btn:hover:not(:disabled){color:var(--tbs-sel-text);border-color:var(--tbs-sel-muted);background:rgba(243,239,232,.05)}
.tbs-sel-btn:disabled{opacity:.38;cursor:not-allowed}
.tbs-sel-btn svg{width:14px;height:14px}
.tbs-sel-del{color:var(--tbs-sel-bad);border-color:rgba(255,120,98,.4);background:rgba(255,120,98,.07)}
.tbs-sel-del:hover:not(:disabled){color:#ffb3a6;border-color:var(--tbs-sel-bad);background:rgba(255,120,98,.14)}
.tbs-sel-pager{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:12px}
.tbs-sel-pager-left,.tbs-sel-pager-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tbs-sel-pager b{color:var(--tbs-sel-text);font-family:Consolas,monospace;font-variant-numeric:tabular-nums;font-weight:600}
.tbs-sel-size{display:inline-flex;align-items:center;gap:6px}
.tbs-sel-size select,.tbs-sel-jump input{height:30px;background:var(--tbs-sel-surface);
  border:1px solid var(--tbs-sel-line);border-radius:5px;color:var(--tbs-sel-text);
  font-family:inherit;font-size:12px;padding:0 8px;color-scheme:dark;outline:0}
.tbs-sel-page-btn{min-width:30px;height:30px;padding:0 6px;border:1px solid var(--tbs-sel-line);border-radius:5px;
  background:transparent;color:var(--tbs-sel-muted);font-family:Consolas,monospace;font-variant-numeric:tabular-nums;
  font-size:12px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;
  transition:color 160ms ease,border-color 160ms ease,background 160ms ease}
.tbs-sel-page-btn:hover:not(:disabled){color:var(--tbs-sel-text);border-color:var(--tbs-sel-muted)}
.tbs-sel-page-btn:disabled{opacity:.3;cursor:not-allowed}
.tbs-sel-page-btn.on{background:var(--tbs-sel-accent);border-color:var(--tbs-sel-accent);color:#1a1208;font-weight:700}
.tbs-sel-gap{width:18px;text-align:center;color:var(--tbs-sel-muted)}
.tbs-sel-jump{display:inline-flex;align-items:center;gap:6px;margin-left:2px;padding-left:10px;
  border-left:1px solid var(--tbs-sel-line);font-family:Consolas,monospace}
.tbs-sel-jump input{width:44px;text-align:center;padding:0 4px}
/* 确认框由 Radix Portal 挂到 body，样式需全局生效 */
.tbs-sel-dialog{background:#1a1d25!important;color:#f3efe8!important;
  border:1px solid rgba(243,239,232,.16)!important;border-radius:8px!important;
  box-shadow:0 24px 64px rgba(0,0,0,.5)!important;font-family:"Microsoft YaHei",sans-serif}
.tbs-sel-dialog [data-radix-alert-dialog-title]{color:#f3efe8}
.tbs-sel-dialog [data-radix-alert-dialog-description]{color:#9aa1ae}
.tbs-sel-dialog button:focus-visible,.tbs-sel-toolbar button:focus-visible,.tbs-sel-pager button:focus-visible,
.tbs-sel-check input:focus-visible,.tbs-sel-rowcheck:focus-visible,
.tbs-sel-size select:focus-visible,.tbs-sel-jump input:focus-visible{
  outline:2px solid #ff6b2c;outline-offset:2px}
@media (max-width:640px){.tbs-sel-jump{display:none}.tbs-sel-pager{gap:8px}}
`;

function ensureStyle() {
  if (typeof document === 'undefined') return;
  if (document.getElementById(STYLE_ID)) return;
  const el = document.createElement('style');
  el.id = STYLE_ID;
  el.textContent = CSS;
  document.head.appendChild(el);
}

/** 生成智能页码：首尾恒显，当前页附近展开，其余省略 */
function buildPageItems(current: number, totalPages: number): (number | 'gap')[] {
  if (totalPages <= 7) return Array.from({ length: totalPages }, (_, i) => i + 1);
  const items: (number | 'gap')[] = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(totalPages - 1, current + 1);
  if (start > 2) items.push('gap');
  for (let i = start; i <= end; i++) items.push(i);
  if (end < totalPages - 1) items.push('gap');
  items.push(totalPages);
  return items;
}

export interface ListSelectionApi<T> {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  pageItems: T[];
  selected: Set<string>;
  selectedCount: number;
  allOnPage: boolean;
  someOnPage: boolean;
  setPage: (p: number) => void;
  setPageSize: (n: number) => void;
  toggleOne: (id: string) => void;
  toggleAllOnPage: () => void;
  clearSelection: () => void;
}

/** 多选 + 分页状态机：只裁剪当前页数据，数据源与筛选逻辑仍由各页面掌控 */
export function useListSelection<T extends { id: string }>(items: T[], initialPageSize = 10): ListSelectionApi<T> {
  const [page, setPage] = useState(1);
  const [pageSize, setPageSizeRaw] = useState(initialPageSize);
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const total = items.length;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  // 删除或筛选导致数据变少时，自动把页码收敛到合法范围
  useEffect(() => { if (page !== safePage) setPage(safePage); }, [page, safePage]);

  const pageItems = useMemo(
    () => items.slice((safePage - 1) * pageSize, safePage * pageSize),
    [items, safePage, pageSize],
  );

  // 数据源变化后剔除已不存在的选中项，避免删掉的记录仍留在选择集里
  useEffect(() => {
    const valid = new Set(items.map(i => i.id));
    setSelected(prev => {
      const next = new Set([...prev].filter(id => valid.has(id)));
      return next.size === prev.size ? prev : next;
    });
  }, [items]);

  const pageIds = pageItems.map(i => i.id);
  const allOnPage = pageIds.length > 0 && pageIds.every(id => selected.has(id));
  const someOnPage = pageIds.some(id => selected.has(id));

  function toggleOne(id: string) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  /** 全选/取消全选「当前页」，跨页已勾选项保留 */
  function toggleAllOnPage() {
    setSelected(prev => {
      const next = new Set(prev);
      const all = pageIds.length > 0 && pageIds.every(id => next.has(id));
      pageIds.forEach(id => all ? next.delete(id) : next.add(id));
      return next;
    });
  }

  /** 改每页数量时回到第一页并清空选择，避免选中项散落在新旧分页里 */
  function setPageSize(n: number) {
    setPageSizeRaw(n);
    setPage(1);
    setSelected(new Set());
  }

  return {
    page: safePage, pageSize, total, totalPages, pageItems, selected,
    selectedCount: selected.size, allOnPage, someOnPage,
    setPage, setPageSize, toggleOne, toggleAllOnPage,
    clearSelection: () => setSelected(new Set()),
  };
}

/** 行内复选框：三个列表共用的同一外观与命中区域 */
export function RowCheckbox({ checked, onChange, label = '选择该条' }: {
  checked: boolean; onChange: () => void; label?: string;
}) {
  ensureStyle();
  return (
    <input
      type="checkbox"
      className="tbs-sel-rowcheck"
      checked={checked}
      onChange={onChange}
      onClick={e => e.stopPropagation()}
      aria-label={label}
    />
  );
}

export function ListToolbar({
  selectedCount, allOnPage, someOnPage, pageCount,
  onToggleAll, onClear, onDelete, extra,
}: {
  selectedCount: number;
  allOnPage: boolean;
  someOnPage: boolean;
  pageCount: number;
  onToggleAll: () => void;
  onClear: () => void;
  onDelete: () => void;
  extra?: React.ReactNode;
}) {
  ensureStyle();
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = someOnPage && !allOnPage; }, [someOnPage, allOnPage]);
  const active = selectedCount > 0;

  return (
    <div className={cn('tbs-sel-toolbar', active && 'on')}>
      <label className="tbs-sel-check">
        <input ref={ref} type="checkbox" checked={allOnPage} onChange={onToggleAll} aria-label="全选本页" />
        <span>全选本页 ({pageCount})</span>
      </label>
      <span className="tbs-sel-count">已选 <b>{selectedCount}</b> 条</span>
      {extra}
      <span className="tbs-sel-spacer" />
      {active && (
        <button type="button" className="tbs-sel-btn" onClick={onClear}><X />取消选择</button>
      )}
      <button type="button" className="tbs-sel-btn tbs-sel-del" disabled={!active} onClick={onDelete}>
        <Trash2 />批量删除
      </button>
    </div>
  );
}

export function ListPagination({
  total, page, pageSize, totalPages, onPageChange, onPageSizeChange, unit = '条',
}: {
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  onPageChange: (p: number) => void;
  onPageSizeChange: (n: number) => void;
  unit?: string;
}) {
  ensureStyle();
  const [jump, setJump] = useState('');
  const start = total === 0 ? 0 : (page - 1) * pageSize + 1;
  const end = Math.min(page * pageSize, total);
  const items = buildPageItems(page, totalPages);
  useEffect(() => { setJump(''); }, [page, totalPages]);

  function goTo(target: number) {
    const clamped = Math.min(Math.max(1, target), totalPages);
    if (clamped !== page) onPageChange(clamped);
  }
  function handleJump() {
    const n = Number(jump);
    if (!jump.trim() || !Number.isFinite(n)) return;
    goTo(Math.trunc(n));
    setJump('');
  }
  const nav = 'tbs-sel-page-btn';

  return (
    <div className="tbs-sel-pager">
      <div className="tbs-sel-pager-left">
        <span>共 <b>{total}</b> {unit}{total > 0 && <> · 显示 <b>{start}–{end}</b></>}</span>
        <label className="tbs-sel-size">
          每页
          <select value={pageSize} onChange={e => onPageSizeChange(Number(e.target.value))} aria-label="每页显示条数">
            {PAGE_SIZE_OPTIONS.map(n => <option key={n} value={n}>{n}</option>)}
          </select>
          {unit}
        </label>
      </div>
      <div className="tbs-sel-pager-right">
        <button className={nav} title="首页" aria-label="首页" disabled={page <= 1} onClick={() => goTo(1)}><ChevronsLeft /></button>
        <button className={nav} title="上一页" aria-label="上一页" disabled={page <= 1} onClick={() => goTo(page - 1)}><ChevronLeft /></button>
        {items.map((it, i) => it === 'gap' ? (
          <span key={`gap-${i}`} className="tbs-sel-gap">…</span>
        ) : (
          <button key={it} className={cn(nav, it === page && 'on')} aria-label={`第 ${it} 页`}
            aria-current={it === page ? 'page' : undefined} onClick={() => goTo(it)}>{it}</button>
        ))}
        <button className={nav} title="下一页" aria-label="下一页" disabled={page >= totalPages} onClick={() => goTo(page + 1)}><ChevronRight /></button>
        <button className={nav} title="末页" aria-label="末页" disabled={page >= totalPages} onClick={() => goTo(totalPages)}><ChevronsRight /></button>
        <span className="tbs-sel-jump">
          跳至
          <input value={jump} onChange={e => setJump(e.target.value.replace(/[^0-9]/g, ''))}
            onKeyDown={e => { if (e.key === 'Enter') handleJump(); }} onBlur={handleJump}
            inputMode="numeric" aria-label="跳转到指定页" placeholder={String(page)} />
          / {totalPages} 页
        </span>
      </div>
    </div>
  );
}

export function DeleteConfirmDialog({
  open, onOpenChange, count, onConfirm, description, title = '确认删除', confirmText = '确认删除',
}: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  count: number;
  onConfirm: () => void;
  description?: string;
  title?: string;
  confirmText?: string;
}) {
  ensureStyle();
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="tbs-sel-dialog max-w-[calc(100%-2rem)] md:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            {description ?? `确定删除选中的 ${count} 条记录吗？此操作不可恢复。`}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>取消</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm} className="bg-destructive hover:bg-destructive/90 text-destructive-foreground">
            {confirmText}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
