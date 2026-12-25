import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import {
  homeworkStore, subjectsStore, logStore, genId, getSendableClassrooms,
} from '@/services/store';
import type { Classroom, Homework } from '@/types/types';
import { useListSelection, ListToolbar, ListPagination, RowCheckbox, DeleteConfirmDialog } from '@/components/common/ListSelection';
import { toast } from 'sonner';
import {
  ClipboardPen, Trash2, BookOpen, CalendarDays, Users, RotateCcw,
  Check, AlertTriangle, Clock3, Inbox, Send, CalendarClock, Pencil,
  CirclePause, CirclePlay, Ban, X,
} from 'lucide-react';

/**
 * 设计定调：工业实用（与课表设置同源）——暖黑底、发丝边框、等宽数字，
 * 唯一强调色琥珀 #ff6b2c。记忆点是「作业布告板」：左侧撰写、右侧发布清单，
 * 学科以彩色标签区分，状态以语义色徽标区分，接收日期用等宽数字强调。
 */

/** 本地日期 YYYY-MM-DD（不依赖 toISOString 的 UTC 偏移） */
function localDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
/** 转成 datetime-local 输入值 YYYY-MM-DDTHH:mm（本地时区） */
function toLocalInput(d: Date): string {
  return `${localDate(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}
/** 默认定时时间：当前时间 +1 小时，取整到分钟 */
function defaultScheduled(): string {
  const d = new Date();
  d.setHours(d.getHours() + 1, 0, 0, 0);
  return toLocalInput(d);
}
/** 显示时间（含兜底，避免 Invalid Date） */
function fmtTime(v?: string): string {
  if (!v) return '—';
  const d = new Date(v);
  return isNaN(d.getTime()) ? '—' : d.toLocaleString('zh-CN', { hour12: false });
}

const SUBJECT_COLORS = ['#ff6b2c', '#38bdf8', '#a78bfa', '#34d399', '#fbbf24', '#f472b6', '#60a5fa', '#fb7185'];
function subjectColor(name: string, subjects: { id: string; name: string }[]): string {
  const idx = subjects.findIndex(s => s.name === name);
  return SUBJECT_COLORS[(idx < 0 ? 0 : idx) % SUBJECT_COLORS.length];
}

export default function HomeworkPage() {
  const { user } = useAuth();

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // 学科 / 布置老师默认带出当前登录教师的任教学科与姓名，用户仍可手动修改
  const [subject, setSubject] = useState(user?.subject || '');
  const [teacherName, setTeacherName] = useState(user?.displayName || '');
  const [content, setContent] = useState('');
  const [receiveDate, setReceiveDate] = useState(() => localDate(new Date()));
  const [sendMode, setSendMode] = useState<'now' | 'scheduled'>('now');
  const [scheduledAt, setScheduledAt] = useState<string>(() => defaultScheduled());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [list, setList] = useState<Homework[]>([]);
  const [saving, setSaving] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string[]>([]);

  // 科目库 + 当前教师任教学科（兼容历史自定义学科，保证默认值能选中）
  const subjects = useMemo(() => {
    const list = subjectsStore.getAll().slice();
    const mySubject = user?.subject?.trim();
    if (mySubject && !list.some(s => s.name === mySubject)) {
      list.push({ id: `self-${mySubject}`, name: mySubject, sortOrder: 999, createdAt: '' });
    }
    return list;
  }, [user?.subject]);

  /** 查询与展示统一按当前登录老师归属隔离：仅拉取本人作业，离线兜底也只取本地缓存中本人记录 */
  async function reload() {
    const teacherId = user?.id || '';
    if (!teacherId) { setList([]); return; }
    try {
      const mine = await homeworkStore.getMineFromDb(teacherId);
      setList(mine.filter(h => h.teacherId === teacherId));
    } catch {
      setList(homeworkStore.getMine(teacherId));
    }
  }

  useEffect(() => {
    const reloadClassrooms = () => setClassrooms(getSendableClassrooms(user));
    reloadClassrooms();
    setSubject(user?.subject || '');
    setTeacherName(user?.displayName || '');
    reload();
    window.addEventListener('classroom-bindings-changed', reloadClassrooms);
    window.addEventListener('homework-changed', reload);
    return () => {
      window.removeEventListener('classroom-bindings-changed', reloadClassrooms);
      window.removeEventListener('homework-changed', reload);
    };
  }, [user?.id, user?.subject, user?.displayName]);

  // 默认选中全部可发送班级
  useEffect(() => {
    setSelectedIds(prev => {
      if (prev.size > 0) return prev;
      return new Set(classrooms.map(c => c.id));
    });
  }, [classrooms]);

  const today = localDate(new Date());
  const visibleList = useMemo(() => {
    // 展示层再兜底一次归属校验，防止实时同步或并发刷新带入他人记录
    const filtered = list.filter(h => h.teacherId === user?.id);
    return filtered.slice().sort((a, b) => {
      // 待发送优先，其次当天优先，再按接收日期倒序、创建时间倒序
      const rank = (h: Homework) => h.status === 'pending' ? 3 : (h.receiveDate === today ? 2 : 1);
      const ra = rank(a), rb = rank(b);
      if (ra !== rb) return rb - ra;
      if (a.receiveDate !== b.receiveDate) return b.receiveDate.localeCompare(a.receiveDate);
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [list, user?.id, today]);

  const sel = useListSelection(visibleList);

  function toggleClass(id: string) {
    setSelectedIds(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }

  /** 定时时间变化时，接收日期自动跟随定时日期 */
  function onScheduledChange(v: string) {
    setScheduledAt(v);
    if (v) setReceiveDate(v.slice(0, 10));
  }

  /** 提交前统一校验，返回错误信息或 null */
  function validate(): string | null {
    if (!content.trim()) return '请填写作业内容 / 要求';
    if (selectedIds.size === 0) return '请至少选择一个接收班级';
    if (sendMode === 'scheduled') {
      if (!scheduledAt) return '请选择定时发送时间';
      const ts = new Date(scheduledAt).getTime();
      if (isNaN(ts)) return '定时时间格式不正确，请重新选择';
      if (ts <= Date.now()) return '定时发送时间必须晚于当前时间';
    }
    return null;
  }

  async function handlePublish() {
    const err = validate();
    if (err) { toast.error(err); return; }
    setSaving(true);
    const ids = Array.from(selectedIds);
    const isScheduled = sendMode === 'scheduled';
    const recvDate = isScheduled ? scheduledAt.slice(0, 10) : receiveDate;
    const now = new Date().toISOString();
    const payload = {
      subject,
      teacherName: teacherName.trim() || user?.displayName || '未知老师',
      content: content.trim(),
      classroomIds: ids,
      classroomNames: ids.map(id => classrooms.find(c => c.id === id)?.name || id),
      receiveDate: recvDate,
      status: isScheduled ? 'pending' as const : 'sent' as const,
      scheduledAt: isScheduled ? new Date(scheduledAt).toISOString() : undefined,
      sentAt: isScheduled ? undefined : now,
    };
    try {
      if (editingId) {
        await homeworkStore.update(editingId, payload);
        logStore.add({
          userId: user!.id, username: user!.displayName,
          action: isScheduled ? '修改定时作业' : '编辑作业',
          detail: `${editingId ? (isScheduled ? '定时至 ' + fmtTime(payload.scheduledAt) : '立即发送') : ''}，接收日期 ${recvDate}`,
        });
        toast.success(isScheduled ? '定时作业已更新' : '作业已更新');
      } else {
        const hw: Homework = { id: genId(), teacherId: user?.id || '', createdAt: now, ...payload };
        await homeworkStore.save(hw);
        logStore.add({
          userId: user!.id, username: user!.displayName,
          action: isScheduled ? '发布定时作业' : '发布作业',
          detail: `发布${subject || '未分类'}作业给 ${ids.length} 个班级，${isScheduled ? '定时 ' + fmtTime(payload.scheduledAt) + ' 发送' : '立即发送'}，接收日期 ${recvDate}`,
        });
        toast.success(isScheduled ? `已设定定时发送：${fmtTime(payload.scheduledAt)}` : '作业已发布，客户端将展示当天的作业');
      }
      resetForm();
      await reload();
    } catch (e) {
      toast.error((editingId ? '保存失败：' : '发布失败：') + (e instanceof Error ? e.message : '请检查服务端连接'));
    } finally {
      setSaving(false);
    }
  }

  /** 进入编辑模式：把已有作业填充到表单 */
  function openEdit(h: Homework) {
    setEditingId(h.id);
    setSubject(h.subject);
    setTeacherName(h.teacherName);
    setContent(h.content);
    setReceiveDate(h.receiveDate);
    setSelectedIds(new Set(h.classroomIds));
    if (h.status === 'pending' && h.scheduledAt) {
      setSendMode('scheduled');
      setScheduledAt(toLocalInput(new Date(h.scheduledAt)));
    } else {
      setSendMode('now');
      setScheduledAt(defaultScheduled());
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async function handleCancelTask(h: Homework) {
    if (!confirm(`确定取消这条定时作业吗？\n取消后客户端将不再展示，定时任务停止。\n\n${h.subject || '未分类'} · 原定 ${fmtTime(h.scheduledAt)}`)) return;
    try {
      await homeworkStore.setStatus(h.id, 'cancelled');
      logStore.add({
        userId: user!.id, username: user!.displayName,
        action: '取消定时作业', detail: `取消 ${h.subject || '未分类'} 定时作业（原定 ${fmtTime(h.scheduledAt)}）`,
      });
      reload();
      toast.success('已取消该定时任务');
    } catch (e) {
      toast.error('取消失败：' + (e instanceof Error ? e.message : '未知错误'));
    }
  }

  async function handleResume(h: Homework) {
    const ts = h.scheduledAt ? new Date(h.scheduledAt).getTime() : 0;
    // 原定时时间已过：引导编辑重新设定，避免恢复后立即过期
    if (!h.scheduledAt || isNaN(ts) || ts <= Date.now()) {
      toast.info('原定时时间已过，请编辑后重新设定发送时间');
      openEdit(h);
      setSendMode('scheduled');
      setScheduledAt(defaultScheduled());
      return;
    }
    if (!confirm(`恢复这条定时作业？\n将在 ${fmtTime(h.scheduledAt)} 自动发送给 ${h.classroomNames.length} 个班级。`)) return;
    try {
      await homeworkStore.setStatus(h.id, 'pending');
      logStore.add({
        userId: user!.id, username: user!.displayName,
        action: '恢复定时作业', detail: `恢复 ${h.subject || '未分类'} 定时作业，定时 ${fmtTime(h.scheduledAt)}`,
      });
      reload();
      toast.success('已恢复定时任务');
    } catch (e) {
      toast.error('恢复失败：' + (e instanceof Error ? e.message : '未知错误'));
    }
  }

  /** 单条与批量删除共用同一确认提示（与发送记录、消息历史一致） */
  function requestDelete(ids: string[]) {
    if (ids.length === 0) return;
    setPendingDelete(ids);
    setConfirmOpen(true);
  }

  function handleDelete(h: Homework) { requestDelete([h.id]); }

  async function doDelete() {
    const ids = pendingDelete;
    setConfirmOpen(false);
    setPendingDelete([]);
    if (ids.length === 0) return;
    try {
      await homeworkStore.removeBulk(ids);
      logStore.add({
        userId: user!.id, username: user!.displayName,
        action: '删除作业', detail: `批量删除 ${ids.length} 条作业`,
      });
      reload();
      sel.clearSelection();
      toast.success(`已删除 ${ids.length} 条作业`);
    } catch (e) {
      toast.error('删除失败：' + (e instanceof Error ? e.message : '未知错误'));
    }
  }

  function resetForm() {
    setEditingId(null);
    setSubject(user?.subject || '');
    setTeacherName(user?.displayName || '');
    setContent('');
    setReceiveDate(localDate(new Date()));
    setSendMode('now');
    setScheduledAt(defaultScheduled());
    setSelectedIds(new Set(classrooms.map(c => c.id)));
  }

  function statusBadge(h: Homework) {
    if (h.status === 'pending') {
      return <span className="hw-st pending"><Clock3 />待发送 · {fmtTime(h.scheduledAt)}</span>;
    }
    if (h.status === 'cancelled') {
      return <span className="hw-st cancelled"><Ban />已取消</span>;
    }
    return <span className="hw-st sent"><Check />已发送</span>;
  }

  return (
    <TeacherLayout>
      <div className="hw-app">
        <style>{`
          .hw-app {
            --hw-bg: #12141a; --hw-surface: #1a1d25; --hw-surface-2: #20242e;
            --hw-text: #f3efe8; --hw-muted: #9aa1ae; --hw-line: rgba(243,239,232,.12);
            --hw-accent: #ff6b2c; --hw-accent-soft: rgba(255,107,44,.14);
            --hw-display: "Bahnschrift SemiCondensed", "DIN Alternate", "Microsoft YaHei", sans-serif;
            --hw-body: "Microsoft YaHei", "PingFang SC", sans-serif;
            --hw-mono: "Consolas", "SFMono-Regular", monospace;
            --hw-ease: cubic-bezier(.16,1,.3,1);
            position: relative; min-height: 100%; padding: 28px 30px 40px; overflow: hidden;
            background:
              radial-gradient(60rem 36rem at 8% -12%, rgba(255,107,44,.16), transparent 62%),
              radial-gradient(46rem 34rem at 108% 4%, rgba(94,92,230,.12), transparent 58%),
              var(--hw-bg);
            color: var(--hw-text); font-family: var(--hw-body);
          }
          .hw-app::before {
            content: ""; position: absolute; inset: 0; pointer-events: none; opacity: .045;
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
          }
          .hw-app::after { content: ""; position: absolute; top: 0; left: 0; width: 4px; height: 100%; background: linear-gradient(180deg, var(--hw-accent), transparent 42%); }
          .hw-inner { position: relative; z-index: 1; max-width: 1560px; margin: 0 auto; }
          .hw-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; flex-wrap: wrap; border-bottom: 1px solid var(--hw-line); padding-bottom: 22px; }
          .hw-kicker { font-family: var(--hw-mono); font-size: 11px; letter-spacing: .28em; color: var(--hw-accent); text-transform: uppercase; margin-bottom: 6px; }
          .hw-title { font-family: var(--hw-display); font-size: clamp(38px, 4.4vw, 64px); line-height: .98; letter-spacing: -.035em; font-weight: 700; margin: 0; }
          .hw-sub { color: var(--hw-muted); font-size: 13px; margin-top: 12px; line-height: 1.7; letter-spacing: .02em; max-width: 880px; }
          .hw-date { display: inline-flex; align-items: center; gap: 9px; font-family: var(--hw-mono); font-size: 12px; letter-spacing: .1em; padding: 9px 14px; border: 1px solid var(--hw-line); background: rgba(0,0,0,.18); white-space: nowrap; }
          .hw-date b { color: var(--hw-accent); font-size: 15px; }
          .hw-grid { display: grid; grid-template-columns: minmax(0, 1.05fr) minmax(0, .95fr); gap: 18px; margin-top: 26px; }
          @media (max-width: 1080px) { .hw-grid { grid-template-columns: 1fr; } }
          .hw-panel { border: 1px solid var(--hw-line); background: rgba(18,20,26,.72); backdrop-filter: blur(8px); }
          .hw-panel-head { display: flex; align-items: center; gap: 14px; padding: 15px 18px; border-bottom: 1px solid var(--hw-line); flex-wrap: wrap; }
          .hw-index { font-family: var(--hw-mono); font-size: 11px; letter-spacing: .14em; color: var(--hw-accent); border: 1px solid var(--hw-accent); padding: 4px 8px; }
          .hw-panel-title { font-family: var(--hw-display); font-size: 19px; font-weight: 700; letter-spacing: .04em; }
          .hw-panel-note { font-size: 12px; color: var(--hw-muted); margin-left: auto; }
          .hw-panel-body { padding: 18px; }
          .hw-field { margin-bottom: 16px; }
          .hw-label { display: flex; align-items: center; gap: 7px; font-size: 12px; color: var(--hw-muted); margin-bottom: 7px; letter-spacing: .04em; }
          .hw-label svg { width: 14px; height: 14px; color: var(--hw-accent); }
          .hw-input, .hw-select, .hw-textarea { width: 100%; background: var(--hw-surface); border: 1px solid var(--hw-line); color: var(--hw-text); outline: 0; font-family: var(--hw-body); font-size: 13px; padding: 10px 12px; border-radius: 0; color-scheme: dark; transition: border-color 160ms ease; }
          .hw-input:focus, .hw-select:focus, .hw-textarea:focus { border-color: var(--hw-accent); }
          .hw-input:disabled { opacity: .5; cursor: not-allowed; }
          .hw-select { cursor: pointer; height: 42px; }
          .hw-textarea { min-height: 116px; resize: vertical; line-height: 1.7; }
          .hw-row2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
          .hw-mode { display: flex; gap: 0; border: 1px solid var(--hw-line); }
          .hw-mode button { flex: 1; min-height: 42px; background: var(--hw-surface); color: var(--hw-muted); border: 0; font-size: 13px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; gap: 7px; transition: background 160ms ease, color 160ms ease; }
          .hw-mode button + button { border-left: 1px solid var(--hw-line); }
          .hw-mode button.on { background: var(--hw-accent-soft); color: var(--hw-accent); box-shadow: inset 0 -2px 0 var(--hw-accent); font-weight: 700; }
          .hw-mode button svg { width: 15px; height: 15px; }
          .hw-sched { margin-top: 12px; padding: 13px 14px; border: 1px solid rgba(255,107,44,.35); background: rgba(255,107,44,.06); }
          .hw-sched .hw-label { color: var(--hw-accent); }
          .hw-sched-hint { font-size: 11px; color: var(--hw-muted); margin-top: 7px; line-height: 1.6; }
          .hw-classes { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 8px; }
          .hw-class { display: flex; align-items: center; gap: 9px; padding: 10px 11px; border: 1px solid var(--hw-line); background: var(--hw-surface); cursor: pointer; font-size: 13px; transition: border-color 160ms ease, background 160ms ease; }
          .hw-class:hover { border-color: var(--hw-muted); }
          .hw-class.on { border-color: var(--hw-accent); background: var(--hw-accent-soft); }
          .hw-class .hw-check { width: 17px; height: 17px; flex: none; border: 1px solid var(--hw-muted); display: flex; align-items: center; justify-content: center; }
          .hw-class.on .hw-check { background: var(--hw-accent); border-color: var(--hw-accent); color: #1a1208; }
          .hw-class .hw-check svg { width: 12px; height: 12px; }
          .hw-tools { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: 4px; }
          .hw-primary { min-height: 44px; padding: 0 26px; background: var(--hw-accent); border: 1px solid var(--hw-accent); color: #1a1208; font-weight: 800; font-size: 13px; letter-spacing: .06em; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; transition: filter 160ms ease, transform 160ms ease; }
          .hw-primary:hover:not(:disabled) { filter: brightness(1.12); transform: translateY(-1px); }
          .hw-primary:disabled { opacity: .5; cursor: not-allowed; }
          .hw-ghost { min-height: 44px; padding: 0 16px; background: transparent; color: var(--hw-muted); border: 1px solid var(--hw-line); font-size: 13px; cursor: pointer; display: inline-flex; align-items: center; gap: 7px; transition: color 160ms ease, border-color 160ms ease; }
          .hw-ghost:hover { color: var(--hw-text); border-color: var(--hw-muted); }
          .hw-toolbar { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
          .hw-toggle { display: inline-flex; align-items: center; gap: 7px; font-size: 12px; color: var(--hw-muted); cursor: pointer; }
          .hw-toggle input { accent-color: var(--hw-accent); width: 15px; height: 15px; }
          .hw-list { border-top: 1px solid var(--hw-line); }
          .hw-card { padding: 15px 17px; border-bottom: 1px solid var(--hw-line); transition: background 160ms ease; }
          .hw-card.selected { background: rgba(255,107,44,.05); }
          .hw-card:hover { background: rgba(255,255,255,.02); }
          .hw-card.editing { background: rgba(255,107,44,.07); box-shadow: inset 3px 0 0 var(--hw-accent); }
          .hw-card:last-child { border-bottom: 0; }
          .hw-card-top { display: flex; align-items: center; gap: 9px; flex-wrap: wrap; }
          .hw-subj { font-size: 11px; font-weight: 700; padding: 3px 9px; border-radius: 2px; color: #12141a; letter-spacing: .06em; }
          .hw-card-date { font-family: var(--hw-mono); font-size: 12px; color: var(--hw-text); }
          .hw-today { font-size: 10px; padding: 2px 7px; border: 1px solid var(--hw-accent); color: var(--hw-accent); letter-spacing: .08em; }
          .hw-st { display: inline-flex; align-items: center; gap: 5px; font-size: 10px; padding: 3px 9px; letter-spacing: .04em; white-space: nowrap; }
          .hw-st svg { width: 12px; height: 12px; }
          .hw-st.pending { color: #fbbf24; border: 1px solid rgba(251,191,36,.4); background: rgba(251,191,36,.08); }
          .hw-st.sent { color: #34d399; border: 1px solid rgba(52,211,153,.4); background: rgba(52,211,153,.08); }
          .hw-st.cancelled { color: var(--hw-muted); border: 1px solid var(--hw-line); background: rgba(255,255,255,.03); }
          .hw-card-ops { margin-left: auto; display: inline-flex; align-items: center; gap: 2px; }
          .hw-op { border: 0; background: none; color: var(--hw-muted); cursor: pointer; padding: 5px; display: inline-flex; align-items: center; transition: color 160ms ease; }
          .hw-op:hover { color: var(--hw-accent); }
          .hw-op.danger:hover { color: #ef4444; }
          .hw-op svg { width: 15px; height: 15px; }
          .hw-content { font-size: 13px; line-height: 1.7; margin-top: 10px; white-space: pre-wrap; color: var(--hw-text); }
          .hw-card-meta { display: flex; align-items: center; gap: 14px; flex-wrap: wrap; margin-top: 10px; font-size: 11px; color: var(--hw-muted); }
          .hw-card-meta span { display: inline-flex; align-items: center; gap: 5px; }
          .hw-card-meta svg { width: 12px; height: 12px; }
          .hw-empty { display: flex; flex-direction: column; align-items: center; gap: 10px; padding: 46px 0; color: var(--hw-muted); text-align: center; }
          .hw-empty svg { width: 34px; height: 34px; opacity: .5; }
          .hw-warn { display: flex; align-items: center; gap: 8px; font-size: 12px; color: #fbbf24; background: rgba(251,191,36,.08); border: 1px solid rgba(251,191,36,.25); padding: 9px 12px; margin-bottom: 14px; }
          .hw-warn svg { width: 15px; height: 15px; flex: none; }
          .hw-editbar { display: flex; align-items: center; gap: 8px; font-size: 12px; color: var(--hw-accent); background: rgba(255,107,44,.1); border: 1px solid rgba(255,107,44,.35); padding: 9px 12px; margin-bottom: 16px; }
          .hw-editbar svg { width: 15px; height: 15px; flex: none; }
          .hw-editbar button { margin-left: auto; border: 0; background: none; color: var(--hw-text); cursor: pointer; display: inline-flex; align-items: center; gap: 5px; font-size: 12px; }
          .hw-editbar button svg { width: 14px; height: 14px; }
          .hw-reveal { opacity: 0; transform: translateY(14px); animation: hwIn 520ms var(--hw-ease) forwards; }
          .hw-reveal:nth-child(2) { animation-delay: 80ms; }
          @keyframes hwIn { to { opacity: 1; transform: none; } }
          input:focus-visible, button:focus-visible, select:focus-visible, textarea:focus-visible { outline: 2px solid var(--hw-accent); outline-offset: 2px; }
          @media (prefers-reduced-motion: reduce) { .hw-app *, .hw-app *::before, .hw-app *::after { animation: none !important; transition: none !important; } }
        `}</style>

        <div className="hw-inner">
          <header className="hw-head">
            <div>
              <div className="hw-kicker">Homework / Assignment Board</div>
              <h1 className="hw-title">作 业 布 置</h1>
              <p className="hw-sub">支持立即发送或定时发送。定时作业在设定时间到点后自动推送到教室客户端；客户端仅展示接收日期为当天、且已发送的作业。清单可编辑、取消或恢复定时任务。</p>
            </div>
            <div className="hw-date"><CalendarDays size={15} />今天 <b>{today}</b></div>
          </header>

          <div className="hw-grid">
            {/* 撰写区 */}
            <section className="hw-panel hw-reveal">
              <div className="hw-panel-head">
                <span className="hw-index">01</span>
                <span className="hw-panel-title">{editingId ? '编辑作业' : '撰写作业'}</span>
                <span className="hw-panel-note">{editingId ? '修改后保存即生效' : '立即发送或设定定时推送'}</span>
              </div>
              <div className="hw-panel-body">
                {editingId && (
                  <div className="hw-editbar"><Pencil />正在编辑已有作业
                    <button onClick={resetForm}><X />取消编辑</button>
                  </div>
                )}
                {classrooms.length === 0 && (
                  <div className="hw-warn"><AlertTriangle />你当前没有可发送班级，请先在「教室管理」创建班级或联系班主任绑定科任教师。</div>
                )}

                {/* 发送方式 */}
                <div className="hw-field">
                  <div className="hw-label"><Send />发送方式</div>
                  <div className="hw-mode" role="group" aria-label="发送方式">
                    <button className={sendMode === 'now' ? 'on' : ''} onClick={() => setSendMode('now')}><Send />立即发送</button>
                    <button className={sendMode === 'scheduled' ? 'on' : ''} onClick={() => setSendMode('scheduled')}><CalendarClock />定时发送</button>
                  </div>
                  {sendMode === 'scheduled' && (
                    <div className="hw-sched">
                      <div className="hw-label"><CalendarClock />发送时间</div>
                      <input className="hw-input" type="datetime-local" value={scheduledAt} onChange={e => onScheduledChange(e.target.value)} />
                      <div className="hw-sched-hint">到点后自动推送到所选班级；接收日期将自动取发送当天。请设定晚于当前时间的时刻。</div>
                    </div>
                  )}
                </div>

                <div className="hw-row2">
                  <div className="hw-field">
                    <div className="hw-label"><BookOpen />学科</div>
                    <select className="hw-select" value={subject} onChange={e => setSubject(e.target.value)}>
                      <option value="">— 选择学科 —</option>
                      {subjects.map(s => <option key={s.id} value={s.name}>{s.name}</option>)}
                    </select>
                  </div>
                  <div className="hw-field">
                    <div className="hw-label"><Users />布置老师</div>
                    <input className="hw-input" value={teacherName} onChange={e => setTeacherName(e.target.value)} maxLength={20} placeholder="老师姓名" />
                  </div>
                </div>
                <div className="hw-field">
                  <div className="hw-label"><CalendarDays />接收日期{sendMode === 'scheduled' && '（定时发送时自动取发送当天）'}</div>
                  <input className="hw-input" type="date" value={receiveDate} onChange={e => setReceiveDate(e.target.value)} disabled={sendMode === 'scheduled'} />
                </div>
                <div className="hw-field">
                  <div className="hw-label"><ClipboardPen />作业内容 / 要求</div>
                  <textarea className="hw-textarea" value={content} onChange={e => setContent(e.target.value)} maxLength={2000} placeholder="例如：完成练习册第 12 页第 1—8 题，明天上课前交。" />
                </div>
                <div className="hw-field">
                  <div className="hw-label"><Users />接收班级（已选 {selectedIds.size} / {classrooms.length}）</div>
                  <div className="hw-classes">
                    {classrooms.map(c => (
                      <div key={c.id} className={`hw-class ${selectedIds.has(c.id) ? 'on' : ''}`} onClick={() => toggleClass(c.id)} role="checkbox" aria-checked={selectedIds.has(c.id)} tabIndex={0}
                        onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggleClass(c.id); } }}>
                        <span className="hw-check">{selectedIds.has(c.id) && <Check />}</span>
                        <span>{c.name}</span>
                      </div>
                    ))}
                    {classrooms.length === 0 && <span className="hw-panel-note">暂无可选班级</span>}
                  </div>
                </div>
                <div className="hw-tools">
                  <button className="hw-primary" onClick={handlePublish} disabled={saving}>
                    {editingId ? <Check size={16} /> : (sendMode === 'scheduled' ? <CalendarClock size={16} /> : <ClipboardPen size={16} />)}
                    {saving ? '正在保存…' : (editingId ? '保存修改' : (sendMode === 'scheduled' ? '设定定时发送' : '发布作业'))}
                  </button>
                  <button className="hw-ghost" onClick={resetForm}><RotateCcw size={14} />{editingId ? '取消编辑' : '重置'}</button>
                </div>
              </div>
            </section>

            {/* 发布清单 */}
            <section className="hw-panel hw-reveal">
              <div className="hw-panel-head">
                <span className="hw-index">02</span>
                <span className="hw-panel-title">作业清单</span>
                <span className="hw-panel-note">共 {visibleList.length} 条 · 待发送 {visibleList.filter(h => h.status === 'pending').length}</span>
              </div>
              <div className="hw-panel-body">
                <div className="hw-toolbar" style={{ marginBottom: 12 }}>
                  <span className="hw-toggle">仅显示我布置的作业</span>
                  <button className="hw-ghost" onClick={reload}><RotateCcw size={13} />刷新</button>
                </div>
                <ListToolbar
                  selectedCount={sel.selectedCount} allOnPage={sel.allOnPage} someOnPage={sel.someOnPage}
                  pageCount={sel.pageItems.length} onToggleAll={sel.toggleAllOnPage}
                  onClear={sel.clearSelection} onDelete={() => requestDelete(Array.from(sel.selected))}
                />
                <div className="hw-list">
                  {sel.total === 0 ? (
                    <div className="hw-empty"><Inbox /><div>暂无我布置的作业记录<br />发布后会出现在这里</div></div>
                  ) : sel.pageItems.map(h => (
                    <div className={`hw-card ${editingId === h.id ? 'editing' : ''} ${sel.selected.has(h.id) ? 'selected' : ''}`} key={h.id}>
                      <div className="hw-card-top">
                        <RowCheckbox checked={sel.selected.has(h.id)} onChange={() => sel.toggleOne(h.id)}
                          label={`选择 ${h.receiveDate} ${h.subject || '未分类'} 作业`} />
                        <span className="hw-subj" style={{ background: subjectColor(h.subject, subjects) }}>{h.subject || '未分类'}</span>
                        <span className="hw-card-date">{h.receiveDate}</span>
                        {statusBadge(h)}
                        {h.status === 'sent' && h.receiveDate === today && <span className="hw-today">今日展示</span>}
                        <span className="hw-card-ops">
                          <button className="hw-op" onClick={() => openEdit(h)} title="编辑作业" aria-label="编辑作业"><Pencil /></button>
                          {h.status === 'pending' && (
                            <button className="hw-op" onClick={() => handleCancelTask(h)} title="取消定时任务" aria-label="取消定时任务"><CirclePause /></button>
                          )}
                          {h.status === 'cancelled' && (
                            <button className="hw-op" onClick={() => handleResume(h)} title="恢复定时任务" aria-label="恢复定时任务"><CirclePlay /></button>
                          )}
                          <button className="hw-op danger" onClick={() => handleDelete(h)} title="删除作业" aria-label="删除作业"><Trash2 /></button>
                        </span>
                      </div>
                      <div className="hw-content">{h.content}</div>
                      <div className="hw-card-meta">
                        <span><Users />{h.teacherName || '未知老师'}</span>
                        <span><Clock3 />创建 {fmtTime(h.createdAt)}</span>
                        {h.status === 'pending' && <span><CalendarClock />定时 {fmtTime(h.scheduledAt)}</span>}
                        {h.status === 'sent' && h.sentAt && <span><Check />发送 {fmtTime(h.sentAt)}</span>}
                        <span>{h.classroomNames.length} 个班级</span>
                      </div>
                    </div>
                  ))}
                </div>
                <ListPagination
                  total={sel.total} page={sel.page} pageSize={sel.pageSize} totalPages={sel.totalPages}
                  onPageChange={sel.setPage} onPageSizeChange={sel.setPageSize}
                />
              </div>
            </section>
          </div>
        </div>
      </div>

      <DeleteConfirmDialog
        open={confirmOpen} onOpenChange={setConfirmOpen} count={pendingDelete.length}
        onConfirm={doDelete}
        description={pendingDelete.length === 1
          ? '确定删除这条作业吗？此操作不可恢复，客户端将不再显示。'
          : `确定删除选中的 ${pendingDelete.length} 条作业吗？此操作不可恢复，客户端将不再显示。`}
      />
    </TeacherLayout>
  );
}
