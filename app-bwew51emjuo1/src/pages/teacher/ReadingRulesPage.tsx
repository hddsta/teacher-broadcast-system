import React, { useEffect, useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import IndustrialShell from '@/components/layouts/IndustrialShell';
import {
  readingRuleStore, visibleReadingRules, canManageReadingRules, canEditReadingRule,
  gradeStore, schoolStore, fetchReadingPrivacyStatus, logStore, genId,
} from '@/services/store';
import type { ReadingRule, ReadingTimeWindow } from '@/types/types';
import { toast } from 'sonner';
import {
  Plus, Pencil, Trash2, ShieldCheck, AudioLines, Timer, Gauge, RotateCcw,
  Info, X, Check, AlertTriangle, CalendarClock, Clock3, LockKeyhole,
} from 'lucide-react';

/**
 * 设计定调（Direction Lock）：工业实用——暖黑底、发丝边框、等宽数字、单一琥珀强调色。
 * 记忆点是「周时段矩阵」：七天方格 + 精确时间窗一眼可读，级长排课式配置读书时段。
 * 规则边界：全校默认只读兜底；年级规则由本级长制定；排行口径为次数→时长→班名。
 */

const DAY_LABELS = ['一', '二', '三', '四', '五', '六', '日'];
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

const emptyDraft = (schoolId: string, grade: string): ReadingRule => ({
  id: '', scope: grade ? 'grade' : 'school', grade, schoolId,
  thresholdDb: 60, holdSeconds: 5, windowSeconds: 30, frameRatio: 0.6,
  cooldownSeconds: 10, maxRewardsPerSession: 5, activeWindows: '', timeWindows: [],
  enabled: true, updatedBy: '', updatedAt: '', createdAt: '',
});

function newWindow(): ReadingTimeWindow {
  // 默认读书时段 20 分钟（贴合早读/午读常见课时），级长可按需调整起止时间
  return { id: 'tw_' + genId(), days: [1, 2, 3, 4, 5], start: '08:00', end: '08:20', autoStage: true, enabled: true };
}
function fmtDays(days: number[]): string {
  if (!days.length) return '未选';
  if (days.length === 7) return '每天';
  if (days.join(',') === '1,2,3,4,5') return '工作日';
  return days.slice().sort((a, b) => a - b).map(d => '周' + DAY_LABELS[d - 1]).join(' ');
}
function fmtWindows(rule: ReadingRule): string {
  const list = (rule.timeWindows || []).filter(w => w.enabled);
  if (!list.length) return '未配置（仅手动开启）';
  return list.map(w => fmtDays(w.days) + ' ' + w.start + '-' + w.end + (w.autoStage ? ' [自动]' : '')).join(' · ');
}
function validateWindows(list: ReadingTimeWindow[]): string | null {
  for (const w of list) {
    if (!w.days.length) return '每个读书时段至少选择一天';
    if (!HHMM.test(w.start) || !HHMM.test(w.end) || w.start === w.end) return '时段起止时间无效：' + w.start + '-' + w.end;
  }
  const active = list.filter(w => w.enabled);
  for (let d = 1; d <= 7; d++) {
    const mins = active.filter(w => w.days.includes(d)).map(w => {
      const [sh, sm] = w.start.split(':').map(Number), [eh, em] = w.end.split(':').map(Number);
      return [sh * 60 + sm, eh * 60 + em];
    }).sort((a, b) => a[0] - b[0]);
    for (let i = 1; i < mins.length; i++) if (mins[i][0] < mins[i - 1][1]) return '周' + DAY_LABELS[d - 1] + '的读书时段存在重叠';
  }
  return null;
}

export default function ReadingRulesPage() {
  const { user } = useAuth();
  const canEdit = canManageReadingRules(user);
  const [rules, setRules] = useState<ReadingRule[]>([]);
  const [draft, setDraft] = useState<ReadingRule | null>(null);
  const [privacy, setPrivacy] = useState({ minimizeEnabled: true, noticePending: true, noticeText: '', retentionDays: 365 });
  const managedGrade = user?.role === 'grade_leader' ? String(user?.managedGrade || '') : '';
  const formScope: ReadingRule['scope'] = managedGrade ? 'grade' : (draft?.scope || 'grade');
  const formGrade = managedGrade || draft?.grade || '';

  useEffect(() => {
    reload();
    fetchReadingPrivacyStatus().then(setPrivacy);
  }, [user]);

  function reload() {
    readingRuleStore.refresh().finally(() => setRules(visibleReadingRules(user)));
  }

  function openCreate() {
    const d = emptyDraft(schoolStore.getPrimaryId(), managedGrade);
    d.scope = 'grade';
    d.grade = managedGrade;
    d.timeWindows = [newWindow()];
    setDraft(d);
  }

  function openEdit(r: ReadingRule) {
    if (!canEditReadingRule(user, r)) { toast.error('全校默认规则只读，仅本级级长可编辑年级规则'); return; }
    setDraft({ ...r, timeWindows: (r.timeWindows || []).length ? r.timeWindows.map(w => ({ ...w, days: [...w.days] })) : [newWindow()] });
  }

  async function save() {
    if (!draft || !user || !canEdit) return;
    if (!managedGrade) { toast.error('当前账号未绑定所辖年级，请联系管理员维护后再配置'); return; }
    if (!Number.isFinite(draft.thresholdDb) || draft.thresholdDb < 30 || draft.thresholdDb > 120) {
      toast.error('分贝阈值应在 30–120 之间'); return;
    }
    if (draft.holdSeconds < 1 || draft.holdSeconds > 120) {
      toast.error('持续时长应在 1–120 秒之间'); return;
    }
    // 无论草稿来自旧状态还是新状态，级长一律按本年级落库，避免残留草稿写成全校规则。
    const scope: ReadingRule['scope'] = managedGrade ? 'grade' : draft.scope;
    const grade = managedGrade || draft.grade;
    if (scope === 'grade' && !grade) {
      toast.error('年级规则需选择年级'); return;
    }
    const windowError = validateWindows(draft.timeWindows || []);
    if (windowError) { toast.error(windowError); return; }

    const now = new Date().toISOString();
    const saved: ReadingRule = {
      ...draft,
      scope,
      grade,
      id: draft.id || ('rr_' + genId()),
      schoolId: draft.schoolId || schoolStore.getPrimaryId(),
      timeWindows: (draft.timeWindows || []).map(w => ({ ...w, enabled: w.enabled !== false })),
      updatedBy: user.id, updatedAt: now, createdAt: draft.createdAt || now,
    };
    try {
      await readingRuleStore.saveAs(user, saved);
      logStore.add({
        userId: user.id, username: user.displayName, action: '配置读书声规则',
        detail: (draft.id ? '更新' : '新增') + ' ' + (saved.scope === 'grade' ? saved.grade + '年级' : '全校') + ' · ' + saved.timeWindows.length + ' 个读书时段',
      });
      setDraft(null);
      reload();
      toast.success('规则与读书时段已保存，将下发到一体机客户端');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : '规则保存失败');
    }
  }

  async function remove(r: ReadingRule) {
    if (!user) return;
    if (r.scope === 'school') { toast.error('全校默认规则不可删除'); return; }
    try {
      await readingRuleStore.removeAs(user, r.id);
      logStore.add({ userId: user.id, username: user.displayName, action: '删除读书声规则', detail: r.grade || '全校' });
      reload();
      toast.success('规则已删除');
    } catch (e) { toast.error(e instanceof Error ? e.message : '删除失败'); }
  }

  async function toggle(r: ReadingRule) {
    if (!user || !canEditReadingRule(user, r)) return;
    try {
      await readingRuleStore.saveAs(user, { ...r, enabled: !r.enabled, updatedBy: user.id, updatedAt: new Date().toISOString() });
      reload();
      toast.success(r.enabled ? '规则已停用' : '规则已启用');
    } catch (e) { toast.error(e instanceof Error ? e.message : '操作失败'); }
  }

  const setNum = (k: keyof ReadingRule, v: string) => setDraft(d => d ? { ...d, [k]: Number(v) } as ReadingRule : d);
  const patchWindow = (id: string, patch: Partial<ReadingTimeWindow>) => setDraft(d => d ? {
    ...d, timeWindows: (d.timeWindows || []).map(w => w.id === id ? { ...w, ...patch } : w),
  } : d);

  if (!canEdit) {
    const reason = user?.role === 'grade_leader'
      ? '当前级长账号未绑定所辖年级，无法配置读书规则。请联系管理员在用户管理中补充“所辖年级”。'
      : '读书规则仅年级级长可配置，管理员与其他角色无需维护。';
    return (
      <TeacherLayout>
        <IndustrialShell kicker="Reading / Rule Console" title="读 书 声 规 则" sub="规则配置权限说明">
          <div className="ip-warn ip-reveal"><AlertTriangle />{reason}</div>
        </IndustrialShell>
      </TeacherLayout>
    );
  }

  return (
    <TeacherLayout>
      <IndustrialShell
        kicker="Reading / Rule Console"
        title="读 书 声 规 则"
        sub="各年级级长制定本级读书规则与读书时段；时段内一体机自动进入全屏激励台。全校默认规则仅作兜底，不提供配置入口。"
        right={<><AudioLines size={15} />规则 <b>{rules.length}</b> 条</>}
      >
        <div className="ip-grid cols-3 ip-reveal">
          <div className="ip-stat">
            <div className="ip-stat-label">配置权限</div>
            <div className="ip-stat-value ok" style={{ fontSize: 18 }}>{managedGrade ? managedGrade + '级长' : '未绑定年级'}</div>
          </div>
          <div className="ip-stat">
            <div className="ip-stat-label">明细保留期（P3 已确认）</div>
            <div className="ip-stat-value amber">{privacy.retentionDays}<span style={{ fontSize: 13 }}> 天</span></div>
          </div>
          <div className="ip-stat">
            <div className="ip-stat-label">告知状态（P1/P2）</div>
            <div className="ip-stat-value" style={{ fontSize: 16, color: '#ffb3a6' }}>{privacy.noticePending ? '待校方确认' : '已配置'}</div>
          </div>
        </div>

        {privacy.noticePending && (
          <div className="ip-warn ip-reveal" style={{ marginTop: 16 }}>
            <AlertTriangle />合规声明：读书时段内会自动开启麦克风采集与全屏激励台，P1/P2 告知口径待确认；当前仅按数据最小化落地，不对外宣称已合规。
          </div>
        )}

        <div className="ip-toolbar ip-reveal">
          <button className="ip-primary" onClick={openCreate}><Plus className="w-4 h-4" />新增本年级规则</button>
          {managedGrade && <span className="ip-hint"><LockKeyhole size={13} style={{ display: 'inline', marginRight: 4 }} />已锁定 {managedGrade} 年级</span>}
          <span className="ip-hint">阈值与时长为占位值（Q1 定标后调整）</span>
        </div>

        <section className="ip-panel ip-reveal">
          <div className="ip-panel-head">
            <span className="ip-index">01</span>
            <span className="ip-panel-title">规则与读书时段</span>
            <span className="ip-panel-note">scope=school 全校兜底（只读） / grade 级长制定</span>
          </div>
          <div className="ip-panel-body">
            {rules.length === 0 ? (
              <div className="ip-empty"><Gauge />暂无本年级规则，点击"新增本年级规则"创建</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="ip-table">
                  <thead>
                    <tr>
                      <th>范围</th><th>阈值 dB</th><th>持续 s</th><th>冷却 s</th>
                      <th style={{ minWidth: 260 }}>读书时段</th><th>状态</th><th>操作</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rules.map(r => {
                      const editable = canEditReadingRule(user, r);
                      return (
                        <tr key={r.id}>
                          <td>{r.scope === 'school'
                            ? <span className="ip-tag amber">全校兜底 <LockKeyhole size={11} style={{ verticalAlign: -1 }} /></span>
                            : <span className="ip-tag">{r.grade}年级</span>}</td>
                          <td className="ip-num">{r.thresholdDb}</td>
                          <td className="ip-num">{r.holdSeconds}</td>
                          <td className="ip-num">{r.cooldownSeconds}</td>
                          <td style={{ maxWidth: 360, whiteSpace: 'normal', lineHeight: 1.6 }}>{fmtWindows(r)}</td>
                          <td>
                            <button className={`ip-tag ${r.enabled ? 'ok' : ''}`} onClick={() => editable && toggle(r)} style={{ cursor: editable ? 'pointer' : 'default' }}>
                              <i />{r.enabled ? '启用' : '停用'}
                            </button>
                          </td>
                          <td>
                            {editable ? (
                              <div className="flex gap-1.5">
                                <button className="ip-icon" title="编辑" onClick={() => openEdit(r)}><Pencil /></button>
                                {r.scope !== 'school' && <button className="ip-icon danger" title="删除" onClick={() => remove(r)}><Trash2 /></button>}
                              </div>
                            ) : <span className="ip-hint">只读</span>}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        <section className="ip-panel ip-reveal">
          <div className="ip-panel-head">
            <span className="ip-index">02</span>
            <span className="ip-panel-title">排行与隐私口径</span>
          </div>
          <div className="ip-panel-body" style={{ fontSize: 13, lineHeight: 1.9, color: 'var(--ip-muted)' }}>
            <div><Clock3 size={14} style={{ display: 'inline', color: 'var(--ip-accent)' }} /> 日榜=今日 00:00 起；周榜=本周一 00:00 起；月榜=本月 1 日 00:00 起。实时按服务端时间结算。</div>
            <div><Gauge size={14} style={{ display: 'inline', color: 'var(--ip-accent)' }} /> 名次口径：达标次数降序 → 累计读书时长降序 → 班级名升序；仅聚合指标，可复算。</div>
            <div><ShieldCheck size={14} style={{ display: 'inline', color: 'var(--ip-ok)' }} /> 音频帧仅在一体机内存驻留 ≤250ms，即算即弃；不落盘、不上报。</div>
            <div><Info size={14} style={{ display: 'inline' }} /> 明细 {privacy.retentionDays} 天物理删除；日聚合长期保留，排行不随明细删除而下降。</div>
          </div>
        </section>
      {draft && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={() => setDraft(null)}>
          <div className="ip-panel" style={{
            width: 'min(760px, 100%)', maxHeight: '92vh', overflow: 'auto',
            background: '#15171e', border: '1px solid rgba(255,107,44,.45)',
            boxShadow: '0 24px 90px rgba(0,0,0,.72)',
            color: '#ffffff',
            '--ip-text': '#ffffff',
            '--ip-muted': '#cdd3de',
            '--ip-surface': '#20242e',
            '--ip-line': 'rgba(243,239,232,.24)',
          } as React.CSSProperties} onClick={e => e.stopPropagation()}>
            <div className="ip-panel-head">
              <span className="ip-index">{draft.id ? 'EDIT' : 'NEW'}</span>
              <span className="ip-panel-title">{draft.id ? '编辑本年级规则' : '新增本年级规则'}</span>
              <button className="ip-icon" style={{ marginLeft: 'auto' }} onClick={() => setDraft(null)}><X /></button>
            </div>
            <div className="ip-panel-body">
              <div className="ip-grid cols-2">
                <div className="ip-field">
                  <label className="ip-label"><Gauge />作用域</label>
                  <select className="ip-select" value={formScope} disabled={!!managedGrade}
                    onChange={e => setDraft({ ...draft, scope: e.target.value as ReadingRule['scope'] })}>
                    <option value="school">全校默认（兜底）</option>
                    <option value="grade">年级规则</option>
                  </select>
                  {managedGrade && <div className="ip-hint" style={{ marginTop: 5 }}>已按当前级长锁定为本年级</div>}
                </div>
                {formScope === 'grade' && (
                  <div className="ip-field">
                    <label className="ip-label"><Info />年级</label>
                    <select className="ip-select" value={formGrade} disabled={!!managedGrade}
                      onChange={e => setDraft({ ...draft, grade: e.target.value })}>
                      <option value="">请选择年级</option>
                      {gradeStore.getAll().map(g => <option key={g.id} value={g.name}>{g.name}</option>)}
                      {managedGrade && !gradeStore.getAll().some(g => g.name === managedGrade) && (
                        <option value={managedGrade}>{managedGrade}</option>
                      )}
                    </select>
                  </div>
                )}
                <div className="ip-field">
                  <label className="ip-label"><AudioLines />分贝阈值 dB（30–120）</label>
                  <input className="ip-input ip-num" type="number" min={30} max={120} value={draft.thresholdDb} onChange={e => setNum('thresholdDb', e.target.value)} />
                </div>
                <div className="ip-field">
                  <label className="ip-label"><Timer />持续时长 s（1–120）</label>
                  <input className="ip-input ip-num" type="number" min={1} max={120} value={draft.holdSeconds} onChange={e => setNum('holdSeconds', e.target.value)} />
                </div>
                <div className="ip-field">
                  <label className="ip-label">判定窗口 s</label>
                  <input className="ip-input ip-num" type="number" min={1} max={300} value={draft.windowSeconds} onChange={e => setNum('windowSeconds', e.target.value)} />
                </div>
                <div className="ip-field">
                  <label className="ip-label">达标帧占比 %</label>
                  <input className="ip-input ip-num" type="number" min={1} max={100} value={Math.round(draft.frameRatio * 100)} onChange={e => setDraft({ ...draft, frameRatio: Number(e.target.value) / 100 })} />
                </div>
                <div className="ip-field">
                  <label className="ip-label">奖励冷却 s</label>
                  <input className="ip-input ip-num" type="number" min={0} max={600} value={draft.cooldownSeconds} onChange={e => setNum('cooldownSeconds', e.target.value)} />
                </div>
                <div className="ip-field">
                  <label className="ip-label">单场最多奖励次数</label>
                  <input className="ip-input ip-num" type="number" min={1} max={99} value={draft.maxRewardsPerSession} onChange={e => setNum('maxRewardsPerSession', e.target.value)} />
                </div>
              </div>

              <div className="ip-panel" style={{ marginTop: 18, background: 'rgba(255,107,44,.03)' }}>
                <div className="ip-panel-head">
                  <span className="ip-index"><CalendarClock size={13} /></span>
                  <span className="ip-panel-title">读书时段</span>
                  <span className="ip-panel-note">一周多时段 · 时段内自动打开全屏激励台</span>
                  <button className="ip-primary" style={{ marginLeft: 'auto' }} onClick={() => setDraft({ ...draft, timeWindows: [...(draft.timeWindows || []), newWindow()] })}>
                    <Plus className="w-4 h-4" />添加时段
                  </button>
                </div>
                <div className="ip-panel-body">
                  {(draft.timeWindows || []).length === 0 && (
                    <div className="ip-hint">尚未配置读书时段：客户端不会自动开窗，仅老师手动开启时采集。</div>
                  )}
                  {(draft.timeWindows || []).map((w, i) => (
                    <div key={w.id} style={{ borderTop: i ? '1px solid var(--ip-line)' : 'none', padding: '14px 0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span className="ip-num" style={{ width: 26, color: 'var(--ip-accent)' }}>{String(i + 1).padStart(2, '0')}</span>
                        <div className="flex gap-1" style={{ flexWrap: 'wrap' }}>
                          {DAY_LABELS.map((label, idx) => {
                            const day = idx + 1;
                            const on = w.days.includes(day);
                            return (
                              <button key={day} type="button" className={`ip-tag ${on ? 'ok' : ''}`}
                                style={{ cursor: 'pointer', minWidth: 34, justifyContent: 'center' }}
                                onClick={() => patchWindow(w.id, { days: on ? w.days.filter(d => d !== day) : [...w.days, day].sort((a, b) => a - b) })}>
                                周{label}
                              </button>
                            );
                          })}
                        </div>
                        <input className="ip-input ip-num" type="time" style={{ width: 110 }} value={w.start} onChange={e => patchWindow(w.id, { start: e.target.value })} />
                        <span className="ip-hint">→</span>
                        <input className="ip-input ip-num" type="time" style={{ width: 110 }} value={w.end} onChange={e => patchWindow(w.id, { end: e.target.value })} />
                        <label className="ip-hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <input type="checkbox" checked={w.autoStage} onChange={e => patchWindow(w.id, { autoStage: e.target.checked })} />自动开窗
                        </label>
                        <label className="ip-hint" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          <input type="checkbox" checked={w.enabled} onChange={e => patchWindow(w.id, { enabled: e.target.checked })} />启用
                        </label>
                        <button className="ip-icon danger" style={{ marginLeft: 'auto' }} title="删除时段"
                          onClick={() => setDraft({ ...draft, timeWindows: (draft.timeWindows || []).filter(x => x.id !== w.id) })}>
                          <Trash2 />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="flex gap-2 justify-end" style={{ marginTop: 20 }}>
                <button className="ip-btn" onClick={() => setDraft(null)}><X className="w-4 h-4" />取消</button>
                <button className="ip-primary" onClick={save}><Check className="w-4 h-4" />保存规则</button>
              </div>
            </div>
          </div>
        </div>
      )}
      </IndustrialShell>
    </TeacherLayout>
  );
}
