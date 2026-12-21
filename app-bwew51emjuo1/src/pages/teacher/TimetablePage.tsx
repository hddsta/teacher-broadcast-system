import React, { useMemo, useRef, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import { timetableStore, subjectsStore, periodTimesStore, logStore, genId } from '@/services/store';
import type { TimetableEntry, Subject, PeriodTime } from '@/types/types';
import { toast } from 'sonner';

const DAYS = [
  { key: 1, label: '周一', glyph: '一' },
  { key: 2, label: '周二', glyph: '二' },
  { key: 3, label: '周三', glyph: '三' },
  { key: 4, label: '周四', glyph: '四' },
  { key: 5, label: '周五', glyph: '五' },
  { key: 6, label: '周六', glyph: '六' },
  { key: 7, label: '周日', glyph: '日' },
];

const DEFAULT_SUBJECT_NAMES = [
  '语文', '数学', '英语', '物理', '化学', '生物', '历史', '地理',
  '政治', '体育', '音乐', '美术', '信息技术', '自习', '班会',
];

const DEFAULT_TIMES: Array<[string, string]> = [
  ['08:00', '08:45'], ['08:55', '09:40'], ['10:00', '10:45'], ['10:55', '11:40'],
  ['14:00', '14:45'], ['14:55', '15:40'], ['16:00', '16:45'], ['19:00', '19:45'],
  ['19:55', '20:40'], ['20:50', '21:35'], ['21:45', '22:30'], ['22:40', '23:25'],
];

function currentDay(): number {
  const js = new Date().getDay();
  return js === 0 ? 7 : js;
}

function makePeriod(index: number, stored?: PeriodTime): PeriodTime {
  return stored || {
    id: 'period_' + (index + 1),
    period: index + 1,
    startTime: DEFAULT_TIMES[index][0],
    endTime: DEFAULT_TIMES[index][1],
    updatedAt: '',
  };
}

function buildInitial() {
  const storedSubjects = subjectsStore.getAll();
  const storedPeriods = periodTimesStore.getAll();
  const storedTable = timetableStore.getAll();
  const count = Math.max(8, periodTimesStore.getPeriodCount(), timetableStore.getPeriodCount());

  const subjects: Subject[] = storedSubjects.length
    ? storedSubjects.slice()
    : DEFAULT_SUBJECT_NAMES.map((name, i) => ({
      id: 'sub_' + String(i + 1).padStart(3, '0'),
      name, sortOrder: i + 1, createdAt: '',
    }));
  const nameToId = new Map(subjects.map(s => [s.name, s.id]));
  const ids = new Map<string, string>();
  const grid: Record<number, string[]> = {};
  for (const d of DAYS) grid[d.key] = Array.from({ length: count }, () => '');

  for (const entry of storedTable) {
    if (entry.dayOfWeek < 1 || entry.dayOfWeek > 7 || entry.period < 1 || entry.period > count) continue;
    if (!entry.name) continue;
    ids.set(`${entry.dayOfWeek}-${entry.period}`, entry.id);
    let sid = nameToId.get(entry.name);
    if (!sid) {
      // 历史课表里的科目若不在科目库中，自动补入，避免下拉选项丢失
      sid = genId();
      subjects.push({ id: sid, name: entry.name, sortOrder: subjects.length + 1, createdAt: '' });
      nameToId.set(entry.name, sid);
    }
    grid[entry.dayOfWeek][entry.period - 1] = sid;
  }

  return {
    count,
    subjects,
    grid,
    ids,
    periods: Array.from({ length: count }, (_, i) => makePeriod(i, storedPeriods[i])),
  };
}

export default function TimetablePage() {
  const { user } = useAuth();
  const [initial] = useState(buildInitial);
  const ids = useRef(initial.ids);

  const [periodCount, setPeriodCount] = useState(initial.count);
  const [periods, setPeriods] = useState<PeriodTime[]>(initial.periods);
  const [subjects, setSubjects] = useState<Subject[]>(initial.subjects);
  const [grid, setGrid] = useState<Record<number, string[]>>(initial.grid);
  const [newSubject, setNewSubject] = useState('');
  const [focusDay, setFocusDay] = useState(currentDay);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);

  const today = useMemo(currentDay, []);
  const nameOf = useMemo(() => new Map(subjects.map(s => [s.id, s.name])), [subjects]);

  function patchCell(day: number, period: number, subjectId: string) {
    setGrid(prev => {
      const copy = { ...prev };
      copy[day] = prev[day].map((v, i) => (i === period - 1 ? subjectId : v));
      return copy;
    });
    setDirty(true);
  }

  function patchPeriod(index: number, field: 'startTime' | 'endTime', value: string) {
    setPeriods(prev => prev.map((p, i) => (i === index ? { ...p, [field]: value } : p)));
    setDirty(true);
  }

  function changePeriodCount(delta: number) {
    const next = Math.min(12, Math.max(1, periodCount + delta));
    if (next === periodCount) return;
    setPeriods(prev => Array.from({ length: next }, (_, i) => makePeriod(i, prev[i])));
    setGrid(prev => {
      const copy: Record<number, string[]> = {};
      for (const d of DAYS) {
        const cells = prev[d.key].slice(0, next);
        while (cells.length < next) cells.push('');
        copy[d.key] = cells;
      }
      return copy;
    });
    setPeriodCount(next);
    setDirty(true);
  }

  function resetTimes() {
    setPeriods(prev => prev.map((p, i) => ({
      ...p, startTime: DEFAULT_TIMES[i][0], endTime: DEFAULT_TIMES[i][1],
    })));
    setDirty(true);
    toast.info('已恢复默认节次时间，记得保存');
  }

  function addSubject() {
    const name = newSubject.trim().replace(/\s+/g, ' ').slice(0, 12);
    if (!name) return;
    if (subjects.some(s => s.name === name)) {
      toast.error('科目「' + name + '」已存在');
      return;
    }
    setSubjects(prev => [...prev, {
      id: genId(), name, sortOrder: prev.length + 1, createdAt: new Date().toISOString(),
    }]);
    setNewSubject('');
    setDirty(true);
  }

  function removeSubject(id: string) {
    const name = nameOf.get(id) || '该科目';
    setSubjects(prev => prev.filter(s => s.id !== id));
    setGrid(prev => {
      const copy: Record<number, string[]> = {};
      for (const d of DAYS) copy[d.key] = prev[d.key].map(v => (v === id ? '' : v));
      return copy;
    });
    setDirty(true);
    toast.info('已移除科目「' + name + '」及其课表中的对应格子');
  }

  async function handleSave() {
    setSaving(true);
    const now = new Date().toISOString();
    const okPeriods = await periodTimesStore.saveAll(periods);
    const okSubjects = await subjectsStore.saveAll(subjects);

    const entries: TimetableEntry[] = [];
    for (const d of DAYS) {
      for (let p = 1; p <= periodCount; p++) {
        const sid = grid[d.key][p - 1];
        const name = nameOf.get(sid);
        if (!name) continue;
        const pt = periods[p - 1];
        entries.push({
          id: ids.current.get(`${d.key}-${p}`) || genId(),
          dayOfWeek: d.key,
          period: p,
          name,
          startTime: pt.startTime,
          endTime: pt.endTime,
          updatedAt: now,
          updatedBy: user?.id || 'system',
        });
      }
    }
    const okTable = await timetableStore.saveAll(entries);
    setSaving(false);
    if (!okPeriods || !okSubjects || !okTable) {
      toast.error('保存失败，请检查服务端连接');
      return;
    }
    for (const e of entries) ids.current.set(`${e.dayOfWeek}-${e.period}`, e.id);
    logStore.add({
      userId: user!.id, username: user!.displayName,
      action: '保存课表',
      detail: `保存课表（${periodCount} 节次，${subjects.length} 个科目，${entries.length} 节课）`,
    });
    setDirty(false);
    toast.success('已保存，客户端悬浮栏将自动更新');
  }

  function renderCell(day: number, period: number) {
    const pt = periods[period - 1];
    return (
      <div className="tt-cell" key={`${day}-${period}`}>
        <select
          className="tt-select"
          aria-label={`周${DAYS[day - 1].glyph}第${period}节科目`}
          value={grid[day][period - 1]}
          onChange={e => patchCell(day, period, e.target.value)}
        >
          <option value="">— 空闲 —</option>
          {subjects.map(s => (
            <option key={s.id} value={s.id}>{s.name}</option>
          ))}
        </select>
        <div className="tt-cell-time">{pt.startTime} — {pt.endTime}</div>
      </div>
    );
  }

  // 课表设置仅班主任/管理员可用；科任教师直接输入 URL 也在此拦截
  if (user?.role !== 'head_teacher' && user?.role !== 'admin') {
    return (
      <TeacherLayout>
        <div className="max-w-lg mx-auto mt-16 text-center space-y-3">
          <h2 className="text-lg font-semibold">无权访问课表设置</h2>
          <p className="text-sm text-muted-foreground">
            课表设置仅班主任和管理员可用。科任教师可正常发送消息与文件，但不能添加或修改课表。
          </p>
        </div>
      </TeacherLayout>
    );
  }

  return (
    <TeacherLayout>
      <div className="tt-app">
        <style>{`
          .tt-app {
            --tt-bg: #12141a;
            --tt-surface: #1a1d25;
            --tt-surface-2: #20242e;
            --tt-text: #f3efe8;
            --tt-muted: #9aa1ae;
            --tt-line: rgba(243,239,232,.12);
            --tt-accent: #ff6b2c;
            --tt-accent-soft: rgba(255,107,44,.14);
            --tt-font-display: "Bahnschrift SemiCondensed", "DIN Alternate", "Microsoft YaHei", sans-serif;
            --tt-font-body: "Microsoft YaHei", "PingFang SC", sans-serif;
            --tt-font-mono: "Consolas", "SFMono-Regular", monospace;
            --tt-ease: cubic-bezier(.16,1,.3,1);
            position: relative;
            min-height: 100%;
            padding: 28px 30px 40px;
            overflow: hidden;
            background:
              radial-gradient(60rem 36rem at 8% -12%, rgba(255,107,44,.16), transparent 62%),
              radial-gradient(46rem 34rem at 108% 4%, rgba(94,92,230,.12), transparent 58%),
              var(--tt-bg);
            color: var(--tt-text);
            font-family: var(--tt-font-body);
          }
          .tt-app::before {
            content: ""; position: absolute; inset: 0; pointer-events: none; opacity: .045;
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
          }
          .tt-app::after {
            content: ""; position: absolute; top: 0; left: 0; width: 4px; height: 100%;
            background: linear-gradient(180deg, var(--tt-accent), transparent 42%);
          }
          .tt-inner { position: relative; z-index: 1; max-width: 1560px; margin: 0 auto; }
          .tt-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; flex-wrap: wrap; border-bottom: 1px solid var(--tt-line); padding-bottom: 22px; }
          .tt-kicker { font-family: var(--tt-font-mono); font-size: 11px; letter-spacing: .28em; color: var(--tt-accent); text-transform: uppercase; margin-bottom: 6px; }
          .tt-title { font-family: var(--tt-font-display); font-size: clamp(38px, 4.4vw, 64px); line-height: .98; letter-spacing: -.035em; font-weight: 700; margin: 0; }
          .tt-sub { color: var(--tt-muted); font-size: 13px; margin-top: 12px; line-height: 1.7; letter-spacing: .02em; max-width: 860px; }
          .tt-status { display: inline-flex; align-items: center; gap: 8px; font-family: var(--tt-font-mono); font-size: 12px; letter-spacing: .12em; padding: 9px 14px; border: 1px solid var(--tt-line); background: rgba(0,0,0,.18); white-space: nowrap; }
          .tt-status i { width: 7px; height: 7px; border-radius: 50%; background: var(--tt-muted); }
          .tt-status.dirty { border-color: var(--tt-accent); color: var(--tt-accent); }
          .tt-status.dirty i { background: var(--tt-accent); box-shadow: 0 0 10px var(--tt-accent); animation: ttPulse 1.4s ease-in-out infinite; }
          .tt-toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 26px 0 20px; }
          .tt-stepper { display: inline-flex; align-items: stretch; border: 1px solid var(--tt-line); background: var(--tt-surface); }
          .tt-stepper button { width: 42px; min-height: 44px; background: transparent; border: 0; color: var(--tt-text); font-size: 20px; cursor: pointer; transition: background 160ms ease, color 160ms ease; }
          .tt-stepper button:hover { background: var(--tt-accent-soft); color: var(--tt-accent); }
          .tt-stepper span { min-width: 92px; display: flex; align-items: center; justify-content: center; font-family: var(--tt-font-mono); font-size: 13px; color: var(--tt-muted); border-inline: 1px solid var(--tt-line); }
          .tt-ghost { min-height: 44px; padding: 0 18px; background: transparent; color: var(--tt-muted); border: 1px solid var(--tt-line); font-size: 13px; cursor: pointer; transition: color 160ms ease, border-color 160ms ease, background 160ms ease; }
          .tt-ghost:hover { color: var(--tt-text); border-color: var(--tt-muted); background: rgba(255,255,255,.04); }
          .tt-save { min-height: 44px; padding: 0 26px; background: var(--tt-accent); border: 1px solid var(--tt-accent); color: #1a1208; font-weight: 800; font-size: 13px; letter-spacing: .06em; cursor: pointer; transition: filter 160ms ease, transform 160ms ease; }
          .tt-save:hover:not(:disabled) { filter: brightness(1.12); transform: translateY(-1px); }
          .tt-save:disabled { opacity: .55; cursor: not-allowed; }
          .tt-hint { margin-left: auto; font-family: var(--tt-font-mono); font-size: 11px; color: var(--tt-muted); letter-spacing: .04em; }

          .tt-panel { border: 1px solid var(--tt-line); background: rgba(18,20,26,.72); backdrop-filter: blur(8px); margin-bottom: 18px; }
          .tt-panel-head { display: flex; align-items: center; gap: 14px; padding: 15px 18px; border-bottom: 1px solid var(--tt-line); flex-wrap: wrap; }
          .tt-index { font-family: var(--tt-font-mono); font-size: 11px; letter-spacing: .14em; color: var(--tt-accent); border: 1px solid var(--tt-accent); padding: 4px 8px; }
          .tt-panel-title { font-family: var(--tt-font-display); font-size: 19px; font-weight: 700; letter-spacing: .04em; }
          .tt-panel-note { font-size: 12px; color: var(--tt-muted); margin-left: auto; }
          .tt-panel-body { padding: 16px 18px; }

          .tt-times-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(158px, 1fr)); gap: 10px; }
          .tt-time-row { display: grid; grid-template-columns: 34px 1fr 1fr; align-items: center; gap: 8px; padding: 9px 10px; border: 1px solid var(--tt-line); background: var(--tt-surface); }
          .tt-time-row label { font-family: var(--tt-font-mono); font-size: 12px; color: var(--tt-accent); }
          .tt-time { width: 100%; min-width: 0; background: transparent; border: 0; border-bottom: 1px solid transparent; color: var(--tt-text); outline: 0; font-family: var(--tt-font-mono); font-size: 13px; padding: 3px 0; color-scheme: dark; }
          .tt-time:focus { border-bottom-color: var(--tt-accent); }

          .tt-subject-list { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; min-height: 34px; }
          .tt-chip { display: inline-flex; align-items: center; gap: 8px; padding: 7px 8px 7px 13px; border: 1px solid var(--tt-line); background: var(--tt-surface); font-size: 13px; letter-spacing: .03em; }
          .tt-chip button { width: 20px; height: 20px; line-height: 1; padding: 0; border: 0; background: transparent; color: var(--tt-muted); cursor: pointer; font-size: 15px; transition: color 160ms ease; }
          .tt-chip button:hover { color: var(--tt-accent); }
          .tt-add { display: flex; gap: 8px; flex-wrap: wrap; }
          .tt-add input { flex: 1 1 240px; min-height: 42px; padding: 0 12px; background: var(--tt-surface); border: 1px solid var(--tt-line); color: var(--tt-text); font-size: 13px; outline: 0; }
          .tt-add input:focus { border-color: var(--tt-accent); }
          .tt-add input::placeholder { color: #6b7280; }
          .tt-add button { min-height: 42px; padding: 0 18px; background: var(--tt-surface); border: 1px solid var(--tt-line); color: var(--tt-text); font-size: 13px; cursor: pointer; transition: border-color 160ms ease, color 160ms ease; }
          .tt-add button:hover { border-color: var(--tt-accent); color: var(--tt-accent); }

          .tt-daytabs { display: none; gap: 6px; margin-bottom: 14px; overflow-x: auto; }
          .tt-daytab { min-width: 52px; min-height: 44px; flex: none; background: var(--tt-surface); border: 1px solid var(--tt-line); color: var(--tt-muted); font-size: 13px; cursor: pointer; }
          .tt-daytab.active { border-color: var(--tt-accent); color: var(--tt-accent); background: var(--tt-accent-soft); }
          .tt-grid { display: grid; grid-template-columns: 64px repeat(7, minmax(130px, 1fr)); }
          .tt-grid > div { min-width: 0; }
          .tt-colhead { padding: 13px 10px; border-bottom: 1px solid var(--tt-line); border-right: 1px solid var(--tt-line); font-family: var(--tt-font-display); font-size: 14px; letter-spacing: .12em; color: var(--tt-muted); display: flex; align-items: center; justify-content: space-between; }
          .tt-colhead.today { color: var(--tt-accent); background: var(--tt-accent-soft); }
          .tt-colhead small { font-family: var(--tt-font-mono); font-size: 10px; letter-spacing: 0; opacity: .7; }
          .tt-rowhead { display: flex; align-items: center; justify-content: center; border-bottom: 1px solid var(--tt-line); border-right: 1px solid var(--tt-line); font-family: var(--tt-font-mono); font-size: 13px; color: var(--tt-muted); background: rgba(255,255,255,.02); }
          .tt-cell { padding: 9px 8px; border-bottom: 1px solid var(--tt-line); border-right: 1px solid var(--tt-line); transition: background 180ms var(--tt-ease); }
          .tt-cell:hover { background: rgba(255,107,44,.05); }
          .tt-today-cell .tt-cell { background: rgba(255,107,44,.045); }
          .tt-select { width: 100%; min-height: 34px; padding: 0 6px; background: var(--tt-surface); border: 1px solid var(--tt-line); color: var(--tt-text); font-family: var(--tt-font-body); font-size: 13px; outline: 0; cursor: pointer; color-scheme: dark; }
          .tt-select:focus { border-color: var(--tt-accent); }
          .tt-cell-time { font-family: var(--tt-font-mono); font-size: 10px; color: var(--tt-muted); margin-top: 6px; letter-spacing: -.02em; white-space: nowrap; }
          .tt-daypanel { display: none; }
          .tt-daypanel .tt-colhead { display: none; }
          .tt-daypanel .tt-cell { border-right: 0; display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: center; padding: 10px 14px; }
          .tt-daypanel .tt-cell-time { margin-top: 0; }
          input:focus-visible, button:focus-visible, select:focus-visible { outline: 2px solid var(--tt-accent); outline-offset: 2px; }
          @keyframes ttPulse { 0%,100% { opacity: 1; } 50% { opacity: .35; } }
          .tt-reveal { opacity: 0; transform: translateY(14px); animation: ttIn 520ms var(--tt-ease) forwards; }
          .tt-reveal:nth-child(2) { animation-delay: 80ms; }
          .tt-reveal:nth-child(3) { animation-delay: 160ms; }
          @keyframes ttIn { to { opacity: 1; transform: none; } }
          @media (max-width: 1180px) {
            .tt-grid { display: none; }
            .tt-daytabs { display: flex; }
            .tt-daypanel { display: block; }
            .tt-hint, .tt-panel-note { width: 100%; margin-left: 0; }
          }
          @media (prefers-reduced-motion: reduce) {
            .tt-app *, .tt-app *::before, .tt-app *::after { animation: none !important; transition: none !important; }
          }
        `}</style>

        <div className="tt-inner">
          <header className="tt-head">
            <div>
              <div className="tt-kicker">Timetable / Weekly Schedule</div>
              <h1 className="tt-title">课 表 设 置</h1>
              <p className="tt-sub">先在「科目库」维护所有科目、在「节次时间」设置一次每天统一的上下课时间，然后在下方课表里直接选择科目即可，无需重复输入。</p>
            </div>
            <div className={`tt-status ${dirty ? 'dirty' : ''}`}>
              <i aria-hidden="true" />{dirty ? 'UNSAVED CHANGES' : (saving ? 'SAVING…' : 'ALL CHANGES SAVED')}
            </div>
          </header>

          <div className="tt-toolbar">
            <div className="tt-stepper" aria-label="每日节次数">
              <button type="button" onClick={() => changePeriodCount(-1)} aria-label="减少一节">−</button>
              <span>每日 {periodCount} 节</span>
              <button type="button" onClick={() => changePeriodCount(1)} aria-label="增加一节">+</button>
            </div>
            <button type="button" className="tt-ghost" onClick={resetTimes}>恢复默认时间</button>
            <button type="button" className="tt-save" onClick={handleSave} disabled={saving || !dirty}>{saving ? '正在保存…' : '保存全部'}</button>
            <span className="tt-hint">节次时间全周共用 · 保存后客户端约 5 秒内刷新</span>
          </div>

          <section className="tt-panel tt-reveal">
            <div className="tt-panel-head">
              <span className="tt-index">01</span>
              <span className="tt-panel-title">节次时间</span>
              <span className="tt-panel-note">每天同一节次共用这一组时间，只需设置一次</span>
            </div>
            <div className="tt-panel-body">
              <div className="tt-times-grid">
                {periods.map((p, i) => (
                  <div className="tt-time-row" key={p.id}>
                    <label htmlFor={`start-${i}`}>{String(i + 1).padStart(2, '0')}</label>
                    <input
                      id={`start-${i}`}
                      className="tt-time"
                      type="time"
                      aria-label={`第 ${i + 1} 节开始时间`}
                      value={p.startTime}
                      onChange={e => patchPeriod(i, 'startTime', e.target.value)}
                    />
                    <input
                      className="tt-time"
                      type="time"
                      aria-label={`第 ${i + 1} 节结束时间`}
                      value={p.endTime}
                      onChange={e => patchPeriod(i, 'endTime', e.target.value)}
                    />
                  </div>
                ))}
              </div>
            </div>
          </section>

          <section className="tt-panel tt-reveal">
            <div className="tt-panel-head">
              <span className="tt-index">02</span>
              <span className="tt-panel-title">科目库</span>
              <span className="tt-panel-note">提前添加全部科目，排课时直接选择，不用逐格输入</span>
            </div>
            <div className="tt-panel-body">
              <div className="tt-subject-list">
                {subjects.map(s => (
                  <span className="tt-chip" key={s.id}>
                    {s.name}
                    <button type="button" onClick={() => removeSubject(s.id)} aria-label={`删除科目 ${s.name}`} title="删除科目">×</button>
                  </span>
                ))}
                {subjects.length === 0 && <span className="tt-panel-note">科目库为空，请先在下方添加</span>}
              </div>
              <div className="tt-add">
                <input
                  value={newSubject}
                  onChange={e => setNewSubject(e.target.value)}
                  onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); addSubject(); } }}
                  placeholder="输入科目名称，例如：日语、实验、阅读"
                  maxLength={12}
                  aria-label="新科目名称"
                />
                <button type="button" onClick={addSubject}>+ 添加科目</button>
              </div>
            </div>
          </section>

          <section className="tt-panel tt-reveal">
            <div className="tt-panel-head">
              <span className="tt-index">03</span>
              <span className="tt-panel-title">一周课表</span>
              <span className="tt-panel-note">每格选择科目；留空表示无课</span>
            </div>
            <div className="tt-panel-body">
              <div className="tt-daytabs" role="tablist" aria-label="选择星期">
                {DAYS.map(d => (
                  <button
                    key={d.key}
                    type="button"
                    role="tab"
                    aria-selected={focusDay === d.key}
                    className={`tt-daytab ${focusDay === d.key ? 'active' : ''}`}
                    onClick={() => setFocusDay(d.key)}
                  >{d.label}</button>
                ))}
              </div>

              <div className="tt-grid" aria-label="一周课表">
                <div className="tt-colhead">节次</div>
                {DAYS.map(d => (
                  <div className={`tt-colhead ${d.key === today ? 'today' : ''}`} key={d.key}>
                    {d.label}{d.key === today && <small>今天</small>}
                  </div>
                ))}
                {Array.from({ length: periodCount }, (_, i) => i + 1).map(p => (
                  <React.Fragment key={p}>
                    <div className="tt-rowhead" aria-label={`第 ${p} 节`}>{String(p).padStart(2, '0')}</div>
                    {DAYS.map(d => (
                      <div key={`${d.key}-${p}`} className={d.key === today ? 'tt-today-cell' : ''}>{renderCell(d.key, p)}</div>
                    ))}
                  </React.Fragment>
                ))}
              </div>

              <div className="tt-daypanel" aria-label={`${DAYS[focusDay - 1].label}课表`}>
                <div className="tt-colhead" style={{ gridColumn: '1 / -1' }}>
                  {DAYS[focusDay - 1].label} · {focusDay === today ? '今天' : '课表明细'}
                </div>
                {Array.from({ length: periodCount }, (_, i) => i + 1).map(p => (
                  <div key={p}>{renderCell(focusDay, p)}</div>
                ))}
              </div>
            </div>
          </section>
        </div>
      </div>
    </TeacherLayout>
  );
}
