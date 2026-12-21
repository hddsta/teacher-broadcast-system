import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';

/**
 * 表格分页控件（管理员后台通用）
 * - 面向几百人规模大校：每页条数可调、首/末/上/下页、智能页码（带省略号）、跳页输入、精确区间统计
 * - 视觉延续后台的紧凑信息风格：等宽数字、发丝边框、克制的强调色、完整交互状态
 */
interface TablePaginationProps {
  total: number;              // 当前筛选结果总条数
  page: number;               // 当前页（1 起）
  pageSize: number;           // 每页条数
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
  pageSizeOptions?: number[]; // 默认 10/20/50/100
  unit?: string;              // 计量单位，默认“条”
  className?: string;
}

const DEFAULT_OPTIONS = [10, 20, 50, 100];

/** 生成智能页码序列：首尾恒显，当前页附近展开，其余以省略号收起 */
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

export function TablePagination({
  total,
  page,
  pageSize,
  onPageChange,
  onPageSizeChange,
  pageSizeOptions = DEFAULT_OPTIONS,
  unit = '条',
  className,
}: TablePaginationProps) {
  const [jump, setJump] = useState('');
  const totalPages = Math.max(1, Math.ceil(total / pageSize));
  const safePage = Math.min(Math.max(1, page), totalPages);
  const start = total === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, total);
  const pageItems = buildPageItems(safePage, totalPages);

  useEffect(() => { setJump(''); }, [safePage, totalPages]);

  function goTo(target: number) {
    const clamped = Math.min(Math.max(1, target), totalPages);
    if (clamped !== safePage) onPageChange(clamped);
  }

  function handleJump() {
    const n = Number(jump);
    if (!jump.trim() || !Number.isFinite(n)) return;
    goTo(Math.trunc(n));
    setJump('');
  }

  const navBtn = 'h-8 w-8 p-0';

  return (
    <div className={cn('flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-3', className)}>
      {/* 左：区间统计 + 每页条数 */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
        <span className="tabular-nums">
          共 <span className="font-semibold text-foreground">{total}</span> {unit}
          {total > 0 && <>　显示 <span className="font-semibold text-foreground tabular-nums">{start}–{end}</span></>}
        </span>
        <span className="flex items-center gap-1.5">
          <span>每页</span>
          <Select value={String(pageSize)} onValueChange={v => onPageSizeChange(Number(v))}>
            <SelectTrigger className="h-8 w-[68px] px-2 text-xs tabular-nums" aria-label="每页显示条数">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {pageSizeOptions.map(n => <SelectItem key={n} value={String(n)} className="text-xs tabular-nums">{n}</SelectItem>)}
            </SelectContent>
          </Select>
          <span>{unit}</span>
        </span>
      </div>

      {/* 右：翻页控件 */}
      <div className="flex flex-wrap items-center gap-1.5">
        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className={navBtn} title="首页" aria-label="首页"
            disabled={safePage <= 1} onClick={() => goTo(1)}>
            <ChevronsLeft className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className={navBtn} title="上一页" aria-label="上一页"
            disabled={safePage <= 1} onClick={() => goTo(safePage - 1)}>
            <ChevronLeft className="h-4 w-4" />
          </Button>
        </div>

        <div className="flex items-center gap-1">
          {pageItems.map((item, idx) => item === 'gap' ? (
            <span key={`gap-${idx}`} className="h-8 w-6 flex items-center justify-center text-muted-foreground select-none">…</span>
          ) : (
            <Button
              key={item}
              variant={item === safePage ? 'default' : 'ghost'}
              size="icon"
              className={cn(navBtn, 'tabular-nums text-xs')}
              aria-label={`第 ${item} 页`}
              aria-current={item === safePage ? 'page' : undefined}
              onClick={() => goTo(item)}
            >
              {item}
            </Button>
          ))}
        </div>

        <div className="flex items-center gap-1">
          <Button variant="outline" size="icon" className={navBtn} title="下一页" aria-label="下一页"
            disabled={safePage >= totalPages} onClick={() => goTo(safePage + 1)}>
            <ChevronRight className="h-4 w-4" />
          </Button>
          <Button variant="outline" size="icon" className={navBtn} title="末页" aria-label="末页"
            disabled={safePage >= totalPages} onClick={() => goTo(totalPages)}>
            <ChevronsRight className="h-4 w-4" />
          </Button>
        </div>

        {/* 跳页：大校页码多时快速抵达 */}
        <div className="flex items-center gap-1.5 ml-1 pl-2 border-l text-xs text-muted-foreground">
          <span className="hidden md:inline">跳至</span>
          <Input
            value={jump}
            onChange={e => setJump(e.target.value.replace(/[^0-9]/g, ''))}
            onKeyDown={e => { if (e.key === 'Enter') handleJump(); }}
            onBlur={handleJump}
            inputMode="numeric"
            aria-label="跳转到指定页"
            placeholder={String(safePage)}
            className="h-8 w-12 px-2 text-center text-xs tabular-nums"
          />
          <span className="tabular-nums">/ {totalPages} 页</span>
        </div>
      </div>
    </div>
  );
}

export default TablePagination;
