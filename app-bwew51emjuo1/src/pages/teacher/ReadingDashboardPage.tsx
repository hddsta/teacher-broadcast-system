import React, { useEffect, useMemo, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import IndustrialShell from '@/components/layouts/IndustrialShell';
import { TablePagination } from '@/components/admin/TablePagination';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { visibleReadingEvents, canViewReadingStats, classroomStore, gradeStore, fetchReadingRankings } from '@/services/store';
import type { ReadingEvent, ReadingMetric, ReadingRanking } from '@/types/types';
import { AudioLines, Flame, Clock3, CalendarDays, BarChart3, ShieldCheck } from 'lucide-react';

/**
 * 设计定调：工业实用（与教师端其余页同源）——暖黑底、发丝边框、等宽数字、单一琥珀。
 * 记忆点是「声压热力条」：班级达标次数以琥珀强度编码，一眼看出哪个班读书最响。
 * 指标全部可复算（来自明细），范围前端按角色过滤、服务端 scope-filter 为权威收口。
 */
type Grain = 'day' | 'week' | 'month';

function mondayOf(d: Date): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() - (x.getDay() + 6) % 7);
  return x;
}
function periodKey(ts: string, grain: Grain): string {
  const d = new Date(ts);
  if (isNaN(d.getTime())) return '';
  const p = (n: number) => String(n).padStart(2, '0');
  if (grain === 'day') return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
  if (grain === 'week') { const m = mondayOf(d); return `${m.getFullYear()}-${p(m.getMonth() + 1)}-${p(m.getDate())}`; }
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}`;
}
function labelOf(key: string, grain: Grain): string {
  return grain === 'month' ? key.slice(5) + '月' : key.slice(5);
}

export default function ReadingDashboardPage() {
  const { user } = useAuth();
  const allowed = canViewReadingStats(user);
  const [grain, setGrain] = useState<Grain>('day');
  const [grade, setGrade] = useState('all');
  const [classroom, setClassroom] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [highlight, setHighlight] = useState(-1);

  const events = useMemo(() => visibleReadingEvents(user), [user]);
  const grades = useMemo(() => gradeStore.getAll().map(g => g.name).filter(Boolean), []);
  const classMap = useMemo(() => {
    const m: Record<string, string> = {};
    classroomStore.getAll().forEach(c => { m[c.id] = c.name; });
    return m;
  }, []);

  // 锚点取数据中最新时间，避免"今天无数据=空看板"
  const anchor = useMemo(() => {
    const all = events.map(e => e.triggeredAt).filter(Boolean).sort();
    return all.length ? new Date(all[all.length - 1]) : new Date();
  }, [events]);

  const periodFiltered = useMemo(() => {
    let c: number;
    if (grain === 'day') { const d = new Date(anchor); d.setDate(d.getDate() - 29); c = d.getTime(); }
    else if (grain === 'week') { const d = mondayOf(anchor); d.setDate(d.getDate() - 7 * 8); c = d.getTime(); }
    else { c = new Date(anchor.getFullYear(), anchor.getMonth() - 11, 1).getTime(); }
    return events.filter(e => new Date(e.triggeredAt).getTime() >= c);
  }, [events, grain, anchor]);

  const filtered = useMemo(() => periodFiltered.filter(e => {
    return (grade === 'all' || e.grade === grade) && (classroom === 'all' || e.classroomId === classroom);
  }), [periodFiltered, grade, classroom]);

  const classOptions = useMemo(() => {
    const ids = new Set<string>();
    periodFiltered.forEach(e => { if (grade === 'all' || e.grade === grade) ids.add(e.classroomId); });
    return Array.from(ids);
  }, [periodFiltered, grade]);

  const metrics = useMemo<ReadingMetric[]>(() => {
    const times = filtered.length;
    const holdMin = filtered.reduce((s, e) => s + e.holdSeconds, 0) / 60;
    const peak = filtered.length ? Math.max(...filtered.map(e => e.peakDb)) : 0;
    const avg = filtered.length ? filtered.reduce((s, e) => s + e.avgDb, 0) / filtered.length : 0;
    return [
      { key: 'times', label: '达标次数', value: times, unit: '次' },
      { key: 'hold', label: '累计读书时长', value: Math.round(holdMin * 10) / 10, unit: '分钟' },
      { key: 'peak', label: '峰值声压', value: Math.round(peak * 10) / 10, unit: 'dB' },
      { key: 'avg', label: '平均声压', value: Math.round(avg * 10) / 10, unit: 'dB' },
    ];
  }, [filtered]);

  const trend = useMemo(() => {
    const buckets = new Map<string, number>();
    filtered.forEach(e => { const k = periodKey(e.triggeredAt, grain); if (k) buckets.set(k, (buckets.get(k) || 0) + 1); });
    return Array.from(buckets.entries()).sort((a, b) => a[0].localeCompare(b[0]))
      .map(([k, v]) => ({ key: labelOf(k, grain), times: v })).slice(-12);
  }, [filtered, grain]);

  const heat = useMemo(() => {
    const counts = new Map<string, number>();
    filtered.forEach(e => counts.set(e.classroomId, (counts.get(e.classroomId) || 0) + 1));
    const max = Math.max(1, ...counts.values());
    return Array.from(counts.entries()).map(([id, n]) => ({ id, name: classMap[id] || id, count: n, ratio: n / max }))
      .sort((a, b) => b.count - a.count);
  }, [filtered, classMap]);

  const paged = useMemo(() => filtered.slice((page - 1) * pageSize, page * pageSize), [filtered, page, pageSize]);
  useEffect(() => { setPage(1); }, [grain, grade, classroom, pageSize]);

  // 排行口径与激励台完全一致：服务端按次数→时长→班名结算，前端只展示。
  const [ranking, setRanking] = useState<ReadingRanking | null>(null);
  const rankGrade = user?.role === 'grade_leader' ? String(user.managedGrade || '') : grade;
  useEffect(() => {
    if (!allowed) return;
    let alive = true;
    fetchReadingRankings(rankGrade === 'all' ? '' : rankGrade, grain).then(r => { if (alive) setRanking(r); });
    const timer = window.setInterval(() => {
      fetchReadingRankings(rankGrade === 'all' ? '' : rankGrade, grain).then(r => { if (alive) setRanking(r); });
    }, 30000);
    return () => { alive = false; window.clearInterval(timer); };
  }, [allowed, rankGrade, grain]);

  if (!allowed) {
    return (
      <TeacherLayout>
        <IndustrialShell kicker="Reading / Dashboard" title="读 书 声 看 板" sub="按权限查看班级读书情况。">
          <div className="ip-warn"><ShieldCheck />当前账号无权查看读书声看板，请联系管理员开通「查看读书声看板」权限。</div>
        </IndustrialShell>
      </TeacherLayout>
    );
  }

  const grainLabel = grain === 'day' ? '日' : grain === 'week' ? '周' : '月';

  return (
    <TeacherLayout>
      <IndustrialShell
        kicker="Reading / Data Dashboard"
        title="读 书 声 看 板"
        sub="按日/周/月、年级与班级查看读书声达标情况。所有指标来自聚合数据，明细物理删除不影响长期趋势。"
        right={<><BarChart3 size={15} />明细 <b>{filtered.length}</b> 条</>}
      >
        <div className="ip-toolbar ip-reveal">
          <div className="flex items-center gap-2">
            <CalendarDays size={15} style={{ color: 'var(--ip-accent)' }} />
            <select className="ip-select" style={{ width: 110 }} value={grain} onChange={e => setGrain(e.target.value as Grain)}>
              <option value="day">按日</option><option value="week">按周</option><option value="month">按月</option>
            </select>
          </div>
          <select className="ip-select" style={{ width: 150 }} value={grade} onChange={e => setGrade(e.target.value)}>
            <option value="all">全部年级</option>{grades.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
          <select className="ip-select" style={{ width: 180 }} value={classroom} onChange={e => setClassroom(e.target.value)}>
            <option value="all">全部班级</option>{classOptions.map(id => <option key={id} value={id}>{classMap[id] || id}</option>)}
          </select>
          <span className="ip-hint">口径：{grainLabel} · {grade === 'all' ? '全年级' : grade} · {classroom === 'all' ? '全班级' : (classMap[classroom] || classroom)}</span>
        </div>

        <div className="ip-grid cols-4 ip-reveal">
          {metrics.map((m, i) => (
            <div className="ip-stat" key={m.key}>
              <div className="ip-stat-label">{m.label}</div>
              <div className={`ip-stat-value ${i === 0 ? 'amber' : i === 2 ? 'ok' : ''}`}>
                {m.value}<span style={{ fontSize: 13, marginLeft: 4 }}>{m.unit}</span>
              </div>
            </div>
          ))}
        </div>

        <div className="ip-grid main-side ip-reveal">
          <section className="ip-panel">
            <div className="ip-panel-head"><span className="ip-index">01</span><span className="ip-panel-title">达标趋势</span><span className="ip-panel-note">近 {trend.length} 个{grainLabel}期</span></div>
            <div className="ip-panel-body">
              {trend.length === 0 ? <div className="ip-empty"><BarChart3 />当前筛选无数据</div> : (
                <div style={{ width: '100%', height: 240 }}>
                  <ResponsiveContainer>
                    <BarChart data={trend} margin={{ top: 8, right: 8, bottom: 0, left: -18 }}>
                      <CartesianGrid stroke="rgba(243,239,232,.08)" vertical={false} />
                      <XAxis dataKey="key" tick={{ fill: '#9aa1ae', fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: '#9aa1ae', fontSize: 11 }} axisLine={false} tickLine={false} allowDecimals={false} />
                      <Tooltip contentStyle={{ background: '#20242e', border: '1px solid rgba(243,239,232,.12)', color: '#f3efe8', fontSize: 12 }} cursor={{ fill: 'rgba(255,107,44,.06)' }} />
                      <Bar dataKey="times" name="达标次数" fill="#ff6b2c" radius={[2, 2, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>
          </section>

          <section className="ip-panel">
            <div className="ip-panel-head"><span className="ip-index">02</span><span className="ip-panel-title">班级声压热力</span><span className="ip-panel-note">达标次数降序</span></div>
            <div className="ip-panel-body">
              {heat.length === 0 ? <div className="ip-empty"><Flame />当前筛选无数据</div> : (
                <div style={{ maxHeight: 240, overflow: 'auto' }}>
                  {heat.map((h, i) => (
                    <div key={h.id} onClick={() => { setClassroom(h.id); setHighlight(i); }} style={{ cursor: 'pointer', marginBottom: 10 }}
                      className={highlight === i ? 'ip-row on' : 'ip-row'}>
                      <span className="ip-num" style={{ width: 20, color: 'var(--ip-muted)' }}>{String(i + 1).padStart(2, '0')}</span>
                      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{h.name}</span>
                      <div style={{ width: 90, height: 6, background: 'rgba(243,239,232,.08)', position: 'relative' }}>
                        <div style={{ width: `${Math.round(h.ratio * 100)}%`, height: '100%', background: '#ff6b2c' }} />
                      </div>
                      <span className="ip-num" style={{ color: 'var(--ip-accent)', width: 44, textAlign: 'right' }}>{h.count}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>

        <section className="ip-panel ip-reveal">
          <div className="ip-panel-head">
            <span className="ip-index">03</span>
            <span className="ip-panel-title">本年级各班排行</span>
            <span className="ip-panel-note">{rankGrade === 'all' ? '全部年级' : rankGrade + '年级'} · {grainLabel} · {ranking?.label || '加载中'}</span>
          </div>
          <div className="ip-panel-body">
            {!ranking || ranking.items.length === 0 ? (
              <div className="ip-empty"><Flame />当前周期暂无达标数据</div>
            ) : (
              <>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 10, marginBottom: 16 }}>
                  {ranking.items.slice(0, 3).map((item, idx) => (
                    <div key={item.classroomId} className="ip-bubble" style={{ borderColor: idx === 0 ? 'var(--ip-accent)' : undefined }}>
                      <div className="ip-num" style={{ fontSize: 11, color: 'var(--ip-muted)', letterSpacing: '.12em' }}>NO.{String(item.rank).padStart(2, '0')}</div>
                      <div style={{ fontSize: 15, margin: '6px 0 10px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.classroomName}</div>
                      <div className="ip-num amber" style={{ fontSize: 26 }}>{item.times}<span style={{ fontSize: 11, marginLeft: 4 }}>次</span></div>
                      <div className="ip-hint ip-num">{item.holdMinutes} 分钟 · 峰值 {item.peakDb} dB</div>
                    </div>
                  ))}
                </div>
                <div style={{ maxHeight: 220, overflow: 'auto' }}>
                  {ranking.items.map(item => (
                    <div className="ip-row" key={item.classroomId}>
                      <span className="ip-num" style={{ width: 26, color: item.rank <= 3 ? 'var(--ip-accent)' : 'var(--ip-muted)' }}>{String(item.rank).padStart(2, '0')}</span>
                      <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{item.classroomName}</span>
                      <span className="ip-num amber" style={{ width: 60, textAlign: 'right' }}>{item.times} 次</span>
                      <span className="ip-num" style={{ width: 80, textAlign: 'right', color: 'var(--ip-muted)' }}>{item.holdMinutes} 分钟</span>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>
        </section>

        <section className="ip-panel ip-reveal">
          <div className="ip-panel-head"><span className="ip-index">04</span><span className="ip-panel-title">达标明细</span><span className="ip-panel-note">仅聚合指标，无音频数据</span></div>
          <div className="ip-panel-body" style={{ padding: 0 }}>
            <div style={{ overflowX: 'auto' }}>
              <table className="ip-table">
                <thead><tr><th>班级</th><th>年级</th><th>触发时间</th><th>峰值 dB</th><th>均值 dB</th><th>持续 s</th><th>会话</th></tr></thead>
                <tbody>
                  {paged.map((e: ReadingEvent, i: number) => (
                    <tr key={(e.id || e.sessionKey) + '_' + i}>
                      <td>{classMap[e.classroomId] || e.classroomId}</td>
                      <td>{e.grade || '—'}</td>
                      <td className="ip-num">{e.triggeredAt ? new Date(e.triggeredAt).toLocaleString('zh-CN', { hour12: false }) : '—'}</td>
                      <td className="ip-num">{e.peakDb}</td>
                      <td className="ip-num">{e.avgDb}</td>
                      <td className="ip-num">{e.holdSeconds}</td>
                      <td className="ip-num" style={{ color: 'var(--ip-muted)' }}>{e.sessionKey.slice(0, 12)}</td>
                    </tr>
                  ))}
                  {paged.length === 0 && <tr><td colSpan={7}><div className="ip-empty"><Clock3 />当前筛选无达标记录</div></td></tr>}
                </tbody>
              </table>
            </div>
            <div style={{ padding: '14px 18px' }}>
              <TablePagination total={filtered.length} page={page} pageSize={pageSize} onPageChange={setPage} onPageSizeChange={setPageSize} unit="条" />
            </div>
          </div>
        </section>
      </IndustrialShell>
    </TeacherLayout>
  );
}
