/**
 * 数据存储层 —— 基于 Supabase 数据库
 * 所有 store 方法均为同步风格（内部使用同步缓存 + 异步写入），
 * 保持与上层组件调用接口完全兼容。
 */
import { supabase } from '@/db/supabase';
import type {
  User, Classroom, ClassroomGroup, Message, MessageGroup,
  MessageTemplate, OperationLog, Announcement, SystemConfig,
  RemoteCommand, CustomRole, Permission, ClientDownloadConfig,
  InboxMessage, UserTerms, UserGroup, DeleteAuditLog, TimetableEntry,
  Subject, PeriodTime, FileTransfer, School, Grade, ClassroomTeacher, Homework, HomeworkStatus,
  LicenseGrant, LicenseStatus, StatsCounters, CounterStat,
  ReadingRule, ReadingEvent, ReadingDaily, ReadingTimeWindow,
  ReadingScheduleState, ReadingRanking
} from '@/types/types';

export function genId(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2);
}

/**
 * 兼容 Supabase Realtime 与 PostgREST 两种数组格式：
 *   - PostgREST: ["a","b"]（JSON 数组）
 *   - Realtime : {a,b}（PostgreSQL text[] 文本格式）
 */
function parseTextArray(val: unknown): string[] {
  if (Array.isArray(val)) return val as string[];
  if (typeof val === 'string') {
    const s = val.trim();
    if (!s || s === '{}') return [];
    // {a,b,c} 格式
    return s.replace(/^\{|}$/g, '').split(',').map(v => v.replace(/^"|"$/g, '')).filter(Boolean);
  }
  return [];
}

// ─── 本地内存缓存（让同步调用立即可读） ──────────────────────────────────
const cache: {
  users: User[];
  classrooms: Classroom[];
  classroomGroups: ClassroomGroup[];
  messages: Message[];
  messageGroups: MessageGroup[];
  templates: MessageTemplate[];
  logs: OperationLog[];
  announcements: Announcement[];
  subjects: Subject[];
  periodTimes: PeriodTime[];
  timetable: TimetableEntry[];
  fileTransfers: FileTransfer[];
  schools: School[];
  grades: Grade[];
  classroomTeachers: ClassroomTeacher[];
  homework: Homework[];
  licenseGrants: LicenseGrant[];
  readingRules: ReadingRule[];
  readingEvents: ReadingEvent[];
  readingDaily: ReadingDaily[];
  config: SystemConfig | null;
  remoteCommands: RemoteCommand[];
  customRoles: CustomRole[];
} = {
  users: [], classrooms: [], classroomGroups: [], messages: [],
  messageGroups: [], templates: [], logs: [], announcements: [],
  subjects: [], periodTimes: [], timetable: [], fileTransfers: [],
  schools: [], grades: [], classroomTeachers: [], homework: [], licenseGrants: [],
  readingRules: [], readingEvents: [], readingDaily: [],
  config: null, remoteCommands: [], customRoles: [],
};

// ─── 数据库行 <-> 前端类型 转换器 ────────────────────────────────────────

function rowToUser(r: Record<string, unknown>): User {
  return {
    id: r.id as string,
    username: r.username as string,
    password: r.password_hash as string,
    displayName: r.display_name as string,
    role: r.role as User['role'],
    managedGrade: (r.managed_grade as string) || '',
    permissions: (r.permissions as string[]) as Permission[],
    school: (r.school as string) || '',
    schoolId: (r.school_id as string) || '',
    grade: (r.grade as string) || '',
    gradeId: (r.grade_id as string) || '',
    subject: (r.subject as string) || '',
    notes: (r.notes as string) || '',
    status: ((r.status as string) || 'active') as User['status'],
    disableReason: (r.disable_reason as string) || '',
    createdAt: r.created_at as string,
    lastLoginAt: (r.last_login_at as string) || '',
  };
}
function userToRow(u: User): Record<string, unknown> {
  return {
    id: u.id,
    username: u.username,
    password_hash: u.password || '',
    display_name: u.displayName,
    role: u.role,
    managed_grade: u.managedGrade || '',
    permissions: u.permissions,
    classroom_ids: [],
    school: u.school || '',
    school_id: u.schoolId || '',
    grade: u.grade || '',
    grade_id: u.gradeId || '',
    subject: u.subject || '',
    notes: u.notes || '',
    status: u.status || 'active',
    disable_reason: u.disableReason || '',
    created_at: u.createdAt,
    last_login_at: u.lastLoginAt || null,
  };
}

function rowToClassroom(r: Record<string, unknown>): Classroom {
  return {
    id: r.id as string,
    name: r.name as string,
    school: (r.school as string) || '',
    grade: (r.grade as string) || '',
    deviceToken: r.device_token as string,
    isOnline: r.is_online as boolean,
    lastHeartbeat: r.last_heartbeat as string || '',
    clientVersion: r.client_version as string,
    createdBy: r.created_by as string,
    groupIds: (r.group_ids as string[]) || [],
    status: ((r.status as string) || 'active') as Classroom['status'],
    createdAt: r.created_at as string,
  };
}
function classroomToRow(c: Classroom): Record<string, unknown> {
  return {
    id: c.id,
    name: c.name,
    school: c.school || '',
    grade: c.grade || '',
    device_token: c.deviceToken,
    is_online: c.isOnline,
    last_heartbeat: c.lastHeartbeat || null,
    client_version: c.clientVersion,
    created_by: c.createdBy,
    group_ids: c.groupIds,
    status: c.status || 'active',
    created_at: c.createdAt,
  };
}

function rowToClassroomGroup(r: Record<string, unknown>): ClassroomGroup {
  return {
    id: r.id as string,
    name: r.name as string,
    description: (r.description as string) || '',
    classroomIds: (r.classroom_ids as string[]) || [],
    createdBy: r.created_by as string,
    createdAt: r.created_at as string,
  };
}
function classroomGroupToRow(g: ClassroomGroup): Record<string, unknown> {
  return {
    id: g.id, name: g.name, classroom_ids: g.classroomIds,
    created_by: g.createdBy, created_at: g.createdAt,
  };
}

function rowToMessage(r: Record<string, unknown>): Message {
  return {
    id: r.id as string,
    senderId: r.sender_id as string,
    senderName: r.sender_name as string,
    classroomIds: parseTextArray(r.classroom_ids),
    classroomNames: parseTextArray(r.classroom_names),
    content: r.content as string,
    type: (r.type as Message['type']) || 'text',
    mediaUrl: r.media_url as string | undefined,
    priority: (r.priority as Message['priority']) || 'normal',
    status: (r.status as Message['status']) || 'sent',
    scheduledAt: r.scheduled_at as string | undefined,
    sentAt: r.sent_at as string | undefined,
    readBy: parseTextArray(r.read_by),
    groupId: r.group_id as string | undefined,
    createdAt: r.created_at as string,
    encrypted: (r.encrypted as boolean) || false,
    deletedAt: (r.deleted_at as string) || undefined,
    deletedBy: (r.deleted_by as string) || undefined,
  };
}
function messageToRow(m: Message): Record<string, unknown> {
  return {
    id: m.id,
    sender_id: m.senderId,
    sender_name: m.senderName,
    classroom_ids: m.classroomIds,
    classroom_names: m.classroomNames,
    content: m.content,
    type: m.type,
    media_url: m.mediaUrl || null,
    priority: m.priority,
    status: m.status,
    scheduled_at: m.scheduledAt || null,
    sent_at: m.sentAt || null,
    read_by: m.readBy,
    group_id: m.groupId || null,
    created_at: m.createdAt,
    encrypted: m.encrypted,
    deleted_at: m.deletedAt || null,
    deleted_by: m.deletedBy || null,
  };
}

function rowToMessageGroup(r: Record<string, unknown>): MessageGroup {
  return {
    id: r.id as string, name: r.name as string,
    description: (r.description as string) || '',
    createdBy: r.created_by as string, createdAt: r.created_at as string,
  };
}
function messageGroupToRow(g: MessageGroup): Record<string, unknown> {
  return { id: g.id, name: g.name, created_by: g.createdBy, created_at: g.createdAt };
}

function rowToTemplate(r: Record<string, unknown>): MessageTemplate {
  return {
    id: r.id as string, name: (r.title as string) || (r.name as string),
    content: r.content as string,
    createdBy: r.created_by as string, createdAt: r.created_at as string,
  };
}
function templateToRow(t: MessageTemplate): Record<string, unknown> {
  return { id: t.id, title: t.name, content: t.content, priority: 'normal', created_by: t.createdBy, created_at: t.createdAt };
}

function rowToLog(r: Record<string, unknown>): OperationLog {
  return {
    id: r.id as string, userId: r.user_id as string,
    username: r.username as string, action: r.action as string,
    detail: (r.detail as string) || '', createdAt: r.created_at as string,
  };
}

function rowToAnnouncement(r: Record<string, unknown>): Announcement {
  return {
    id: r.id as string, title: r.title as string,
    content: r.content as string,
    status: r.status as Announcement['status'],
    publishedAt: r.published_at as string | undefined,
    createdBy: r.created_by as string, createdAt: r.created_at as string,
  };
}
function announcementToRow(a: Announcement): Record<string, unknown> {
  return {
    id: a.id, title: a.title, content: a.content, status: a.status,
    published_at: a.publishedAt || null, created_by: a.createdBy, created_at: a.createdAt,
  };
}

function rowToSubject(r: Record<string, unknown>): Subject {
  return {
    id: r.id as string,
    name: (r.name as string) || '',
    sortOrder: Number(r.sort_order) || 0,
    createdAt: (r.created_at as string) || '',
  };
}
function subjectToRow(s: Subject): Record<string, unknown> {
  return { id: s.id, name: s.name, sort_order: s.sortOrder, created_at: s.createdAt };
}

function rowToSchool(r: Record<string, unknown>): School {
  return {
    id: r.id as string,
    name: (r.name as string) || '',
    createdAt: (r.created_at as string) || '',
  };
}
function schoolToRow(s: School): Record<string, unknown> {
  return { id: s.id, name: s.name, created_at: s.createdAt };
}

function rowToGrade(r: Record<string, unknown>): Grade {
  return {
    id: r.id as string,
    schoolId: (r.school_id as string) || '',
    name: (r.name as string) || '',
    sortOrder: Number(r.sort_order) || 0,
    createdAt: (r.created_at as string) || '',
  };
}
function gradeToRow(g: Grade): Record<string, unknown> {
  return { id: g.id, school_id: g.schoolId, name: g.name, sort_order: g.sortOrder, created_at: g.createdAt };
}

function rowToLicenseGrant(r: Record<string, unknown>): LicenseGrant {
  return {
    id: r.id as string,
    name: (r.name as string) || '',
    target: (r.target as string) || '',
    authorized: Boolean(r.authorized),
    licenseKey: (r.license_key as string) || '',
    machineCode: (r.machine_code as string) || '',
    authorizedAt: (r.authorized_at as string) || '',
    expiresAt: (r.expires_at as string) || '',
    updatedAt: (r.updated_at as string) || '',
    operatorId: (r.operator_id as string) || '',
    operatorName: (r.operator_name as string) || '',
    notes: (r.notes as string) || '',
    createdAt: (r.created_at as string) || '',
  };
}

// ─── 读书声行转换器（Q2：仅指标字段）────────────────────────────────────
/** 服务端把读书时段以 JSON 字符串落库；老库缺字段时从 activeWindows 迁移一份只读视图。 */
function parseTimeWindows(raw: unknown, legacy: string): ReadingTimeWindow[] {
  const asLegacy = (): ReadingTimeWindow[] => String(legacy || '').split(',').map((s, i) => {
    const m = s.trim().match(/^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/);
    if (!m) return null;
    const p = (n: string) => String(Number(n)).padStart(2, '0');
    return {
      id: 'legacy_' + i,
      days: [1, 2, 3, 4, 5],
      start: p(m[1]) + ':' + m[2], end: p(m[3]) + ':' + m[4],
      autoStage: true, enabled: true,
    };
  }).filter(Boolean) as ReadingTimeWindow[];
  if (!raw) return asLegacy();
  try {
    const list = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!Array.isArray(list)) return asLegacy();
    return list.filter((x): x is ReadingTimeWindow => !!x && typeof x === 'object')
      .map(x => ({
        id: String(x.id || genId()),
        days: Array.isArray(x.days) ? x.days.map(Number).filter(d => d >= 1 && d <= 7) : [],
        start: String(x.start || '08:00'), end: String(x.end || '08:45'),
        autoStage: x.autoStage !== false, enabled: x.enabled !== false,
      }));
  } catch (_) { return asLegacy(); }
}

function readingRowToRule(r: Record<string, unknown>): ReadingRule {
  return {
    id: r.id as string,
    scope: ((r.scope as ReadingRule['scope']) || 'school'),
    grade: (r.grade as string) || '',
    schoolId: (r.school_id as string) || '',
    thresholdDb: Number(r.threshold_db) || 0,
    holdSeconds: Number(r.hold_seconds) || 0,
    windowSeconds: Number(r.window_seconds) || 0,
    frameRatio: Number(r.frame_ratio) || 0,
    cooldownSeconds: Number(r.cooldown_seconds) || 0,
    maxRewardsPerSession: Number(r.max_rewards_per_session) || 0,
    activeWindows: (r.active_windows as string) || '',
    timeWindows: parseTimeWindows(r.time_windows, (r.active_windows as string) || ''),
    enabled: r.enabled !== false,
    updatedBy: (r.updated_by as string) || '',
    updatedAt: (r.updated_at as string) || '',
    createdAt: (r.created_at as string) || '',
  };
}
function readingRuleToRow(x: ReadingRule): Record<string, unknown> {
  return {
    id: x.id, scope: x.scope, grade: x.grade || '', school_id: x.schoolId || '',
    threshold_db: x.thresholdDb, hold_seconds: x.holdSeconds, window_seconds: x.windowSeconds,
    frame_ratio: x.frameRatio, cooldown_seconds: x.cooldownSeconds,
    max_rewards_per_session: x.maxRewardsPerSession, active_windows: x.activeWindows || '',
    time_windows: JSON.stringify((x.timeWindows || []).filter(w => w.enabled && w.days.length)),
    enabled: x.enabled, updated_by: x.updatedBy || '', updated_at: x.updatedAt || new Date().toISOString(),
  };
}
function readingRowToEvent(r: Record<string, unknown>): ReadingEvent {
  return {
    classroomId: (r.classroom_id as string) || '', grade: (r.grade as string) || '',
    schoolId: (r.school_id as string) || '', triggeredAt: (r.triggered_at as string) || '',
    peakDb: Number(r.peak_db) || 0, avgDb: Number(r.avg_db) || 0,
    holdSeconds: Number(r.hold_seconds) || 0, sessionKey: (r.session_key as string) || '',
    clientVersion: (r.client_version as string) || '',
    id: r.id as string, createdAt: r.created_at as string,
  };
}
function readingRowToDaily(r: Record<string, unknown>): ReadingDaily {
  return {
    id: r.id as string, classroomId: (r.classroom_id as string) || '',
    grade: (r.grade as string) || '', schoolId: (r.school_id as string) || '',
    date: (r.date as string) || '', times: Number(r.times) || 0,
    holdMinutes: Number(r.hold_minutes) || 0, peakDb: Number(r.peak_db) || 0,
    avgDbWeighted: Number(r.avg_db_weighted) || 0, updatedAt: r.updated_at as string,
  };
}
function licenseGrantToRow(g: LicenseGrant): Record<string, unknown> {
  return {
    id: g.id,
    name: g.name,
    target: g.target,
    authorized: g.authorized,
    license_key: g.licenseKey || '',
    machine_code: g.machineCode || '',
    authorized_at: g.authorizedAt || null,
    expires_at: g.expiresAt || null,
    updated_at: g.updatedAt,
    operator_id: g.operatorId || '',
    operator_name: g.operatorName || '',
    notes: g.notes || '',
    created_at: g.createdAt,
  };
}

function rowToClassroomTeacher(r: Record<string, unknown>): ClassroomTeacher {
  return {
    id: r.id as string,
    classroomId: (r.classroom_id as string) || '',
    teacherId: (r.teacher_id as string) || '',
    subject: (r.subject as string) || '',
    createdBy: (r.created_by as string) || '',
    createdAt: (r.created_at as string) || '',
  };
}
function classroomTeacherToRow(b: ClassroomTeacher): Record<string, unknown> {
  return {
    id: b.id, classroom_id: b.classroomId, teacher_id: b.teacherId,
    subject: b.subject, created_by: b.createdBy, created_at: b.createdAt,
  };
}

function rowToHomework(r: Record<string, unknown>): Homework {
  const rawStatus = r.status as string | undefined;
  // 历史作业无 status 字段，按已发送处理，保证向后兼容
  const status: HomeworkStatus =
    rawStatus === 'pending' || rawStatus === 'cancelled' ? rawStatus : 'sent';
  return {
    id: r.id as string,
    subject: (r.subject as string) || '',
    teacherId: (r.teacher_id as string) || '',
    teacherName: (r.teacher_name as string) || '',
    content: (r.content as string) || '',
    classroomIds: parseTextArray(r.classroom_ids),
    classroomNames: parseTextArray(r.classroom_names),
    receiveDate: (r.receive_date as string) || '',
    status,
    scheduledAt: (r.scheduled_at as string) || undefined,
    sentAt: (r.sent_at as string) || undefined,
    createdAt: (r.created_at as string) || '',
  };
}
function homeworkToRow(h: Homework): Record<string, unknown> {
  return {
    id: h.id, subject: h.subject,
    teacher_id: h.teacherId, teacher_name: h.teacherName,
    content: h.content,
    classroom_ids: h.classroomIds, classroom_names: h.classroomNames,
    receive_date: h.receiveDate,
    status: h.status || 'sent',
    scheduled_at: h.scheduledAt || null,
    sent_at: h.sentAt || null,
    created_at: h.createdAt,
  };
}

function rowToPeriodTime(r: Record<string, unknown>): PeriodTime {
  return {
    id: r.id as string,
    period: Number(r.period) || 1,
    startTime: (r.start_time as string) || '',
    endTime: (r.end_time as string) || '',
    updatedAt: (r.updated_at as string) || '',
  };
}
function periodTimeToRow(p: PeriodTime): Record<string, unknown> {
  return {
    id: p.id, period: p.period,
    start_time: p.startTime, end_time: p.endTime,
    updated_at: p.updatedAt,
  };
}

function rowToTimetable(r: Record<string, unknown>): TimetableEntry {
  return {
    id: r.id as string,
    dayOfWeek: Number(r.day_of_week) || 1,
    period: Number(r.period) || 1,
    name: (r.name as string) || '',
    startTime: (r.start_time as string) || '',
    endTime: (r.end_time as string) || '',
    updatedAt: (r.updated_at as string) || '',
    updatedBy: (r.updated_by as string) || '',
  };
}
function timetableToRow(t: TimetableEntry): Record<string, unknown> {
  return {
    id: t.id, day_of_week: t.dayOfWeek, period: t.period,
    name: t.name, start_time: t.startTime, end_time: t.endTime,
    updated_at: t.updatedAt, updated_by: t.updatedBy,
  };
}

function rowToFileTransfer(r: Record<string, unknown>): FileTransfer {
  return {
    id: r.id as string,
    fileName: (r.file_name as string) || '',
    fileSize: Number(r.file_size) || 0,
    mimeType: (r.mime_type as string) || '',
    extension: (r.extension as string) || '',
    storagePath: (r.storage_path as string) || '',
    publicUrl: (r.public_url as string) || '',
    senderId: (r.sender_id as string) || '',
    senderName: (r.sender_name as string) || '',
    classroomIds: parseTextArray(r.classroom_ids),
    classroomNames: parseTextArray(r.classroom_names),
    status: (r.status as FileTransfer['status']) || 'sent',
    receivedBy: parseTextArray(r.received_by),
    createdAt: (r.created_at as string) || '',
  };
}
function fileTransferToRow(f: FileTransfer): Record<string, unknown> {
  return {
    id: f.id, file_name: f.fileName, file_size: f.fileSize,
    mime_type: f.mimeType, extension: f.extension,
    storage_path: f.storagePath, public_url: f.publicUrl,
    sender_id: f.senderId, sender_name: f.senderName,
    classroom_ids: f.classroomIds, classroom_names: f.classroomNames,
    status: f.status, received_by: f.receivedBy, created_at: f.createdAt,
  };
}

function rowToConfig(r: Record<string, unknown>): SystemConfig {
  return {
    encryptionEnabled: r.encryption_enabled as boolean,
    messageRetentionDays: r.message_retention_days as number,
    heartbeatIntervalSeconds: r.heartbeat_interval_seconds as number,
    auditModeEnabled: r.audit_mode_enabled as boolean,
    rateLimitPerMinute: r.rate_limit_per_minute as number,
    autoCleanEnabled: (r.auto_clean_enabled as boolean) ?? false,
    donationQrcodeUrl: (r.donation_qrcode_url as string) || '',
    donationDescription: (r.donation_description as string) || '',
    donationVisible: (r.donation_visible as boolean) ?? true,
  };
}

function rowToRemoteCommand(r: Record<string, unknown>): RemoteCommand {
  return {
    id: r.id as string,
    classroomId: r.classroom_id as string,
    classroomName: (r.classroom_name as string) || '',
    command: r.command as RemoteCommand['command'],
    status: r.status as RemoteCommand['status'],
    createdBy: r.created_by as string,
    createdAt: r.created_at as string,
  };
}
function remoteCommandToRow(cmd: RemoteCommand): Record<string, unknown> {
  return {
    id: cmd.id, classroom_id: cmd.classroomId,
    command: cmd.command, status: cmd.status,
    created_by: cmd.createdBy || 'system', created_at: cmd.createdAt,
  };
}

// ─── 初始化：从数据库预加载缓存 ──────────────────────────────────────────

let _initPromise: Promise<void> | null = null;

export async function initStore(): Promise<void> {
  if (_initPromise) return _initPromise;
  _initPromise = (async () => {
    const [
      { data: users }, { data: classrooms }, { data: cgroups },
      { data: messages }, { data: mgroups }, { data: templates },
      { data: logs }, { data: annos }, { data: cfgRows },
      { data: cmds }, { data: timetableRows },
      { data: subjectRows }, { data: periodTimeRows }, { data: fileRows },
      { data: schoolRows }, { data: gradeRows }, { data: bindingRows },
      { data: homeworkRows }, { data: licenseGrantRows },
      readingRuleRows, readingEventRows, readingDailyRows,
    ] = await Promise.all([
      supabase.from('users').select('*').order('created_at'),
      supabase.from('classrooms').select('*').order('name'),
      supabase.from('classroom_groups').select('*').order('created_at'),
      supabase.from('messages').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('message_groups').select('*').order('created_at'),
      supabase.from('message_templates').select('*').order('created_at'),
      supabase.from('operation_logs').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('announcements').select('*').order('created_at'),
      supabase.from('system_config').select('*').limit(1),
      supabase.from('remote_commands').select('*').order('created_at', { ascending: false }).limit(50),
      supabase.from('timetable').select('*').order('period'),
      supabase.from('subjects').select('*').order('sort_order'),
      supabase.from('period_times').select('*').order('period'),
      supabase.from('file_transfers').select('*').order('created_at', { ascending: false }).limit(200),
      supabase.from('schools').select('*').order('created_at'),
      supabase.from('grades').select('*').order('sort_order'),
      supabase.from('classroom_teachers').select('*').order('created_at'),
      supabase.from('homework').select('*').order('created_at', { ascending: false }).limit(300),
      supabase.from('license_grants').select('*').order('updated_at', { ascending: false }).limit(500),
      // 读书声三表：老服务端未升级时会 404，降级为空集合，不影响其余数据加载
      supabase.from('reading_rules').select('*').order('updated_at', { ascending: false }).then(r => ({ data: r.error ? [] : r.data })),
      supabase.from('reading_events').select('*').order('triggered_at', { ascending: false }).limit(2000).then(r => ({ data: r.error ? [] : r.data })),
      supabase.from('reading_daily').select('*').order('date', { ascending: false }).limit(3000).then(r => ({ data: r.error ? [] : r.data })),
    ]);
    cache.users = (users || []).map(r => rowToUser(r as Record<string, unknown>));
    cache.classrooms = (classrooms || []).map(r => rowToClassroom(r as Record<string, unknown>));
    cache.classroomGroups = (cgroups || []).map(r => rowToClassroomGroup(r as Record<string, unknown>));
    cache.messages = (messages || []).map(r => rowToMessage(r as Record<string, unknown>));
    cache.messageGroups = (mgroups || []).map(r => rowToMessageGroup(r as Record<string, unknown>));
    cache.templates = (templates || []).map(r => rowToTemplate(r as Record<string, unknown>));
    cache.logs = (logs || []).map(r => rowToLog(r as Record<string, unknown>));
    cache.announcements = (annos || []).map(r => rowToAnnouncement(r as Record<string, unknown>));
    cache.config = cfgRows && cfgRows.length > 0 ? rowToConfig(cfgRows[0] as Record<string, unknown>) : null;
    cache.remoteCommands = (cmds || []).map(r => rowToRemoteCommand(r as Record<string, unknown>));
    cache.timetable = (timetableRows || []).map(r => rowToTimetable(r as Record<string, unknown>));
    cache.subjects = (subjectRows || []).map(r => rowToSubject(r as Record<string, unknown>));
    cache.periodTimes = (periodTimeRows || []).map(r => rowToPeriodTime(r as Record<string, unknown>));
    cache.fileTransfers = (fileRows || []).map(r => rowToFileTransfer(r as Record<string, unknown>));
    cache.schools = (schoolRows || []).map(r => rowToSchool(r as Record<string, unknown>));
    cache.grades = (gradeRows || []).map(r => rowToGrade(r as Record<string, unknown>));
    cache.classroomTeachers = (bindingRows || []).map(r => rowToClassroomTeacher(r as Record<string, unknown>));
    cache.homework = (homeworkRows || []).map(r => rowToHomework(r as Record<string, unknown>));
    cache.licenseGrants = (licenseGrantRows || []).map(r => rowToLicenseGrant(r as Record<string, unknown>));
    cache.readingRules = ((readingRuleRows?.data || []) as Record<string, unknown>[]).map(r => readingRowToRule(r));
    cache.readingEvents = ((readingEventRows?.data || []) as Record<string, unknown>[]).map(r => readingRowToEvent(r));
    cache.readingDaily = ((readingDailyRows?.data || []) as Record<string, unknown>[]).map(r => readingRowToDaily(r));
    // 自动清理过期消息（如已开启）
    if (cache.config?.autoCleanEnabled && cache.config.messageRetentionDays > 0) {
      const cutoff = new Date();
      cutoff.setDate(cutoff.getDate() - cache.config.messageRetentionDays);
      const cutoffStr = cutoff.toISOString();
      cache.messages = cache.messages.filter(m => m.createdAt >= cutoffStr);
    }
  })();
  return _initPromise;
}

/** 当前用户存在 sessionStorage（单标签会话），不需要跨设备 */
const SESSION_KEY = 'tts_current_user';

// ─── 用户操作 ────────────────────────────────────────────────────────────
export const userStore = {
  getAll: () => cache.users,
  getById: (id: string) => cache.users.find(u => u.id === id) || null,
  getByUsername: (username: string) => cache.users.find(u => u.username === username) || null,
  getBySchool: (school: string) => cache.users.filter(u => u.school === school),
  save: (user: User) => {
    const exists = cache.users.some(u => u.id === user.id);
    cache.users = [...cache.users.filter(u => u.id !== user.id), user];
    const row = userToRow(user);
    if (exists) {
      supabase.from('users').update(row).eq('id', user.id).then();
    } else {
      supabase.from('users').insert(row).then();
    }
  },
  delete: (id: string) => {
    cache.users = cache.users.filter(u => u.id !== id);
    supabase.from('users').delete().eq('id', id).then();
  },
  getCurrentUser: (): User | null => {
    try {
      const raw = sessionStorage.getItem(SESSION_KEY);
      return raw ? JSON.parse(raw) as User : null;
    } catch { return null; }
  },
  setCurrentUser: (user: User | null) => {
    if (user) sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
    else sessionStorage.removeItem(SESSION_KEY);
  },
};

// ─── 在线状态判定 ─────────────────────────────────────────────────────────
// 一体机每 30s 上报一次心跳；超过该阈值未收到心跳即视为离线。
// 前端按最近心跳时间即时重算在线状态，后端 pg_cron 回收器同步维护 is_online 字段，
// 两处使用同一阈值，保证状态判定一致、准确。
export const ONLINE_THRESHOLD_MS = 90 * 1000;

export function isDeviceOnline(
  lastHeartbeat: string | null | undefined,
  thresholdMs: number = ONLINE_THRESHOLD_MS,
): boolean {
  if (!lastHeartbeat) return false;
  const t = new Date(lastHeartbeat).getTime();
  if (Number.isNaN(t)) return false;
  return Date.now() - t < thresholdMs;
}

// 依据最近心跳时间重算单条教室的在线状态（不改动其它字段）
function withFreshOnline(c: Classroom): Classroom {
  const online = isDeviceOnline(c.lastHeartbeat);
  return online === c.isOnline ? c : { ...c, isOnline: online };
}

// ─── 教室操作 ────────────────────────────────────────────────────────────
export const classroomStore = {
  getAll: () => cache.classrooms.map(withFreshOnline),
  getById: (id: string) => {
    const c = cache.classrooms.find(x => x.id === id);
    return c ? withFreshOnline(c) : null;
  },
  getBySchool: (school: string) => cache.classrooms.filter(c => c.school === school).map(withFreshOnline),
  // 从数据库拉取最新心跳并刷新缓存（供监控页定时调用，保证在线状态实时同步）
  refresh: async () => {
    const { data } = await supabase.from('classrooms').select('*').order('name');
    if (data) cache.classrooms = data.map(r => rowToClassroom(r as Record<string, unknown>));
  },
  save: (c: Classroom) => {
    const exists = cache.classrooms.some(x => x.id === c.id);
    cache.classrooms = [...cache.classrooms.filter(x => x.id !== c.id), c];
    const row = classroomToRow(c);
    if (exists) {
      supabase.from('classrooms').update(row).eq('id', c.id).then();
    } else {
      supabase.from('classrooms').insert(row).then();
    }
  },
  delete: (id: string) => {
    cache.classrooms = cache.classrooms.filter(c => c.id !== id);
    supabase.from('classrooms').delete().eq('id', id).then();
  },
  updateHeartbeat: (id: string) => {
    const now = new Date().toISOString();
    cache.classrooms = cache.classrooms.map(c =>
      c.id === id ? { ...c, isOnline: true, lastHeartbeat: now } : c
    );
    supabase.from('classrooms').update({ is_online: true, last_heartbeat: now }).eq('id', id).then();
  },
};

// ─── 教室分组操作 ────────────────────────────────────────────────────────
export const classroomGroupStore = {
  getAll: () => cache.classroomGroups,
  getById: (id: string) => cache.classroomGroups.find(g => g.id === id) || null,
  save: (g: ClassroomGroup) => {
    const exists = cache.classroomGroups.some(x => x.id === g.id);
    cache.classroomGroups = [...cache.classroomGroups.filter(x => x.id !== g.id), g];
    const row = classroomGroupToRow(g);
    if (exists) {
      supabase.from('classroom_groups').update(row).eq('id', g.id).then();
    } else {
      supabase.from('classroom_groups').insert(row).then();
    }
  },
  delete: (id: string) => {
    cache.classroomGroups = cache.classroomGroups.filter(g => g.id !== id);
    supabase.from('classroom_groups').delete().eq('id', id).then();
  },
};

// ─── 学校 ────────────────────────────────────────────────────────────────
export const schoolStore = {
  getAll: () => cache.schools.slice().sort((a, b) => a.name.localeCompare(b.name, 'zh')),
  /** 单校模式：返回本校唯一学校（按创建时间取最早一条，历史多校数据下稳定取主校）。无学校时返回 null。 */
  getPrimary: (): School | null => {
    if (cache.schools.length === 0) return null;
    return cache.schools.slice().sort((a, b) =>
      (a.createdAt || '').localeCompare(b.createdAt || ''))[0];
  },
  /** 单校模式：本校 ID，方便页面直接填入表单，免去择校 */
  getPrimaryId: (): string => schoolStore.getPrimary()?.id || '',
  getById: (id: string) => cache.schools.find(s => s.id === id) || null,
  getByName: (name: string) => cache.schools.find(s => s.name === name) || null,
  save: (school: School) => {
    const exists = cache.schools.some(s => s.id === school.id);
    cache.schools = [...cache.schools.filter(s => s.id !== school.id), school];
    const row = schoolToRow(school);
    if (exists) supabase.from('schools').update(row).eq('id', school.id).then();
    else supabase.from('schools').insert(row).then();
  },
  remove: (id: string) => {
    cache.schools = cache.schools.filter(s => s.id !== id);
    supabase.from('schools').delete().eq('id', id).then();
  },
};

// ─── 年级 ────────────────────────────────────────────────────────────────
export const gradeStore = {
  getAll: () => cache.grades.slice().sort((a, b) => a.sortOrder - b.sortOrder),
  getById: (id: string) => cache.grades.find(g => g.id === id) || null,
  getBySchool: (schoolId: string) => cache.grades
    .filter(g => g.schoolId === schoolId)
    .sort((a, b) => a.sortOrder - b.sortOrder),
  /** 兼容旧数据：按学校名称找到学校后返回其年级 */
  getBySchoolName: (schoolName: string) => {
    const school = cache.schools.find(s => s.name === schoolName);
    return school ? gradeStore.getBySchool(school.id) : [];
  },
  save: (grade: Grade) => {
    const exists = cache.grades.some(g => g.id === grade.id);
    cache.grades = [...cache.grades.filter(g => g.id !== grade.id), grade];
    const row = gradeToRow(grade);
    if (exists) supabase.from('grades').update(row).eq('id', grade.id).then();
    else supabase.from('grades').insert(row).then();
  },
  remove: (id: string) => {
    cache.grades = cache.grades.filter(g => g.id !== id);
    supabase.from('grades').delete().eq('id', id).then();
  },
};

// ─── 班级—科任教师绑定 ────────────────────────────────────────────────────
export const classroomTeacherStore = {
  getAll: () => cache.classroomTeachers,
  getByClassroom: (classroomId: string) => cache.classroomTeachers.filter(b => b.classroomId === classroomId),
  getByTeacher: (teacherId: string) => cache.classroomTeachers.filter(b => b.teacherId === teacherId),
  /** 某教师被绑定为科任教师的班级 ID 集合 */
  getClassroomIdsOfTeacher: (teacherId: string) =>
    cache.classroomTeachers.filter(b => b.teacherId === teacherId).map(b => b.classroomId),
  save: (binding: ClassroomTeacher) => {
    const exists = cache.classroomTeachers.some(b => b.id === binding.id);
    cache.classroomTeachers = [...cache.classroomTeachers.filter(b => b.id !== binding.id), binding];
    const row = classroomTeacherToRow(binding);
    if (exists) supabase.from('classroom_teachers').update(row).eq('id', binding.id).then();
    else supabase.from('classroom_teachers').insert(row).then();
  },
  remove: (id: string) => {
    cache.classroomTeachers = cache.classroomTeachers.filter(b => b.id !== id);
    supabase.from('classroom_teachers').delete().eq('id', id).then();
  },
  /** 从数据库重新拉取绑定（实时订阅回调 / 页面重新聚焦时调用） */
  refresh: async () => {
    const { data } = await supabase.from('classroom_teachers').select('*').order('created_at');
    if (data) cache.classroomTeachers = (data || []).map(r => rowToClassroomTeacher(r as Record<string, unknown>));
  },
  /**
   * 班主任为本班替换全部绑定。
   * 关键：必须先删旧、再插新，且等待删除完成 —— 否则两个异步请求并发，
   * 服务端可能先处理 insert 再处理 delete，导致刚写入的绑定被删除（表现为"绑定后科任教师仍看不见教室"）。
   */
  replaceForClassroom: async (classroomId: string, bindings: ClassroomTeacher[]): Promise<boolean> => {
    const removed = cache.classroomTeachers.filter(b => b.classroomId === classroomId);
    cache.classroomTeachers = [...cache.classroomTeachers.filter(b => b.classroomId !== classroomId), ...bindings];
    if (removed.length) {
      const { error } = await supabase.from('classroom_teachers').delete().eq('classroom_id', classroomId);
      if (error) { console.error('清除旧科任教师绑定失败:', error.message); return false; }
    }
    if (bindings.length) {
      const { error } = await supabase.from('classroom_teachers').insert(bindings.map(classroomTeacherToRow));
      if (error) { console.error('保存科任教师绑定失败:', error.message); return false; }
    }
    return true;
  },
};

/**
 * 统一权限规则：某用户可发送消息/文件的教室集合。
 * - 班主任 / 科任教师 / 管理员：自己创建的 + 被绑定为科任教师的
 * - 年级级长：在上述基础上，追加本校本年级的全部教室
 * 班主任同时具备科任教师角色，因此同样吃到"被绑定"范围。
 */
/**
 * 判断一个教室是否属于某年级级长的管辖范围（本校 + 本年级）。
 * 兼容旧数据：教室可能未写 grade，或 school 为历史缩写；此时回退到教室创建者（通常是班主任）的年级/学校属性。
 * 学校匹配优先用 schoolId（精确），再回退名称；年级匹配优先教室自身 grade，再回退创建者 grade/年级ID 对应名称。
 */
export function isGradeLeaderClassroom(user: User | null, c: Classroom): boolean {
  if (!user || user.role !== 'grade_leader') return false;
  const managed = String(user.managedGrade || '').trim();
  if (!managed) return false;
  const creator = userStore.getById(c.createdBy) || null;

  // —— 学校匹配 ——
  const leaderSchoolId = user.schoolId || schoolStore.getByName(user.school)?.id || '';
  const creatorSchoolId = creator && (creator.schoolId || schoolStore.getByName(creator.school)?.id || '');
  const cSchoolId = schoolStore.getByName(c.school)?.id || '';
  let schoolOk = false;
  if (leaderSchoolId && (creatorSchoolId || cSchoolId)) {
    schoolOk = leaderSchoolId === creatorSchoolId || leaderSchoolId === cSchoolId;
  }
  if (!schoolOk) {
    // 名称回退：级长学校 vs 教室学校 / 创建者学校
    const schoolNames = [c.school, creator?.school].filter(Boolean).map(s => String(s).trim());
    schoolOk = !!user.school && schoolNames.some(n => n === user.school);
  }

  // —— 年级匹配 ——
  let gradeOk = false;
  const cGrade = String(c.grade || '').trim();
  if (cGrade) gradeOk = cGrade === managed;
  if (!gradeOk && creator) {
    // 创建者年级名称，或其 gradeId 对应的年级名称
    let creatorGrade = String(creator.grade || '').trim();
    if (!creatorGrade && creator.gradeId) creatorGrade = gradeStore.getById(creator.gradeId)?.name || '';
    gradeOk = creatorGrade === managed;
  }

  return schoolOk && gradeOk;
}

/**
 * 统一的"我能看到的教室"判定，供教室管理 / 监控 / 分组 / 发送等所有教师端页面共用。
 * 覆盖范围与 getSendableClassrooms 完全一致：
 *   - 管理员：全部教室
 *   - 其他教师：自己创建的 + 被绑定为科任教师的 + 级长管辖的本校本年级教室
 * 这样科任教师被绑定后，在任何页面都能看到该教室，不再只限于发送页。
 */
export function canSeeClassroom(user: User | null, c: Classroom): boolean {
  if (!user) return false;
  if (user.role === 'admin') return true;
  if (c.createdBy === user.id) return true;
  if (classroomTeacherStore.getClassroomIdsOfTeacher(user.id).includes(c.id)) return true;
  if (user.role === 'grade_leader') return isGradeLeaderClassroom(user, c);
  return false;
}

/** 按统一可见范围过滤教室集合（含待审核教室，供管理页展示状态用） */
export function getVisibleClassrooms(user: User | null): Classroom[] {
  if (!user) return [];
  return classroomStore.getAll()
    .filter(c => canSeeClassroom(user, c))
    .sort((a, b) => a.name.localeCompare(b.name, 'zh'));
}

/** 统一的"我能发送"教室集合（仅 active，供发送消息/文件页使用） */
export function getSendableClassrooms(user: User | null): Classroom[] {
  if (!user) return [];
  const all = classroomStore.getAll().filter(c => c.status === 'active');
  const boundIds = new Set(classroomTeacherStore.getClassroomIdsOfTeacher(user.id));
  const result = all.filter(c => {
    if (c.createdBy === user.id) return true;
    if (boundIds.has(c.id)) return true;
    if (user.role === 'grade_leader') return isGradeLeaderClassroom(user, c);
    return false;
  });
  return result.sort((a, b) => a.name.localeCompare(b.name, 'zh'));
}

/**
 * 候选科任教师：同校、同年级、且带任教科目属性的教师。
 * 班主任同时具备科任教师角色，故 teacher 与 head_teacher 均可作为候选。
 * ctx 传入"本班"的学校/年级上下文（通常取班主任自身属性）。
 * 兼容旧数据：ID 缺失时回退到名称匹配。
 */
export function getEligibleSubjectTeachers(
  ctx: { school: string; schoolId?: string; grade?: string; gradeId?: string },
  excludeUserId?: string,
): User[] {
  const schoolId = ctx.schoolId || schoolStore.getByName(ctx.school)?.id || '';
  const gradeId = ctx.gradeId || (ctx.grade
    ? gradeStore.getBySchool(schoolId).find(g => g.name === ctx.grade)?.id || ''
    : '');
  return userStore.getAll().filter(u => {
    if (excludeUserId && u.id === excludeUserId) return false;
    if (u.status !== 'active') return false;
    if (u.role !== 'teacher' && u.role !== 'head_teacher') return false;
    if (!u.subject || !u.subject.trim()) return false;
    const uSchoolId = u.schoolId || schoolStore.getByName(u.school)?.id || '';
    if (schoolId && uSchoolId && uSchoolId !== schoolId) return false;
    if (!schoolId && u.school !== ctx.school) return false;
    const uGradeId = u.gradeId || (u.grade ? gradeStore.getBySchool(uSchoolId).find(g => g.name === u.grade)?.id || '' : '');
    if (gradeId && uGradeId && uGradeId !== gradeId) return false;
    if (!gradeId && (u.grade || '') !== (ctx.grade || '')) return false;
    return true;
  });
}

// ─── 消息操作 ────────────────────────────────────────────────────────────
export const messageStore = {
  // 正常消息（排除已软删除/移入回收站的消息）
  getAll: () => cache.messages.filter(m => !m.deletedAt),
  getById: (id: string) => cache.messages.find(m => m.id === id) || null,
  save: (m: Message) => {
    const exists = cache.messages.some(x => x.id === m.id);
    cache.messages = [...cache.messages.filter(x => x.id !== m.id), m];
    const row = messageToRow(m);
    if (exists) {
      supabase.from('messages').update(row).eq('id', m.id).then();
    } else {
      supabase.from('messages').insert(row).then();
    }
  },
  // 硬删除（物理删除）单条：仅系统管理员使用，等待服务端确认
  delete: async (id: string): Promise<boolean> => {
    const { error } = await supabase.from('messages').delete().eq('id', id);
    if (error) {
      console.error('删除消息失败:', error.message);
      return false;
    }
    cache.messages = cache.messages.filter(m => m.id !== id);
    return true;
  },
  // 硬删除（物理删除）批量：仅系统管理员使用，分批提交避免 in() 列表过长
  deleteBulk: async (ids: string[]): Promise<boolean> => {
    if (ids.length === 0) return true;
    const CHUNK = 100;
    for (let i = 0; i < ids.length; i += CHUNK) {
      const slice = ids.slice(i, i + CHUNK);
      const { error } = await supabase.from('messages').delete().in('id', slice);
      if (error) {
        console.error('批量删除消息失败:', error.message);
        return false;
      }
    }
    const idSet = new Set(ids);
    cache.messages = cache.messages.filter(m => !idSet.has(m.id));
    return true;
  },
  // 软删除：标记 deleted_at/deleted_by 移入回收站，数据在数据库完整保留；等待服务端确认
  softDeleteBulk: async (ids: string[], userId: string): Promise<boolean> => {
    if (ids.length === 0) return true;
    const now = new Date().toISOString();
    const { error } = await supabase.from('messages').update({ deleted_at: now, deleted_by: userId }).in('id', ids);
    if (error) {
      console.error('软删除消息失败:', error.message);
      return false;
    }
    const idSet = new Set(ids);
    cache.messages = cache.messages.map(m => idSet.has(m.id) ? { ...m, deletedAt: now, deletedBy: userId } : m);
    return true;
  },
  // 恢复软删除的消息：清除 deleted_at/deleted_by，重新出现在消息历史
  restoreBulk: async (ids: string[]): Promise<boolean> => {
    if (ids.length === 0) return true;
    const { error } = await supabase.from('messages').update({ deleted_at: null, deleted_by: null }).in('id', ids);
    if (error) {
      console.error('恢复消息失败:', error.message);
      return false;
    }
    const idSet = new Set(ids);
    cache.messages = cache.messages.map(m => idSet.has(m.id) ? { ...m, deletedAt: undefined, deletedBy: undefined } : m);
    return true;
  },
  // 回收站：直接查库获取已软删除的消息（保证准确，不受缓存 limit 影响）
  getDeleted: async (opts?: { senderId?: string; canViewAll?: boolean }): Promise<Message[]> => {
    let query = supabase
      .from('messages')
      .select('*')
      .not('deleted_at', 'is', null)
      .order('deleted_at', { ascending: false })
      .limit(200);
    if (!opts?.canViewAll && opts?.senderId) query = query.eq('sender_id', opts.senderId);
    const { data } = await query;
    return (data || []).map(r => rowToMessage(r as Record<string, unknown>));
  },
  getBySender: (senderId: string) => cache.messages.filter(m => m.senderId === senderId && !m.deletedAt),
  // 定时消息处理已移至 processScheduledMessages()，此处保留只读查询供调试使用
  getPendingScheduled: () => {
    const now = new Date();
    return cache.messages.filter(m =>
      m.status === 'pending' && m.scheduledAt && new Date(m.scheduledAt) <= now
    );
  },
};

// ─── 消息分组操作 ────────────────────────────────────────────────────────
export const messageGroupStore = {
  getAll: () => cache.messageGroups,
  getById: (id: string) => cache.messageGroups.find(g => g.id === id) || null,
  save: (g: MessageGroup) => {
    const exists = cache.messageGroups.some(x => x.id === g.id);
    cache.messageGroups = [...cache.messageGroups.filter(x => x.id !== g.id), g];
    const row = messageGroupToRow(g);
    if (exists) {
      supabase.from('message_groups').update(row).eq('id', g.id).then();
    } else {
      supabase.from('message_groups').insert(row).then();
    }
  },
  delete: (id: string) => {
    cache.messageGroups = cache.messageGroups.filter(g => g.id !== id);
    supabase.from('message_groups').delete().eq('id', id).then();
  },
};

// ─── 消息模板操作 ────────────────────────────────────────────────────────
export const templateStore = {
  getAll: () => cache.templates,
  getById: (id: string) => cache.templates.find(t => t.id === id) || null,
  save: (t: MessageTemplate) => {
    const exists = cache.templates.some(x => x.id === t.id);
    cache.templates = [...cache.templates.filter(x => x.id !== t.id), t];
    const row = templateToRow(t);
    if (exists) {
      supabase.from('message_templates').update(row).eq('id', t.id).then();
    } else {
      supabase.from('message_templates').insert(row).then();
    }
  },
  delete: (id: string) => {
    cache.templates = cache.templates.filter(t => t.id !== id);
    supabase.from('message_templates').delete().eq('id', id).then();
  },
};

// ─── 操作日志 ────────────────────────────────────────────────────────────
export const logStore = {
  getAll: () => [...cache.logs].sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
  add: (log: Omit<OperationLog, 'id' | 'createdAt'>) => {
    const entry: OperationLog = { ...log, id: genId(), createdAt: new Date().toISOString() };
    cache.logs.unshift(entry);
    if (cache.logs.length > 500) cache.logs = cache.logs.slice(0, 500);
    supabase.from('operation_logs').insert({
      id: entry.id, user_id: entry.userId, username: entry.username,
      action: entry.action, detail: entry.detail, created_at: entry.createdAt,
    }).then();
  },
};

// ─── 公告操作 ────────────────────────────────────────────────────────────
export const announcementStore = {
  getAll: () => cache.announcements,
  getById: (id: string) => cache.announcements.find(a => a.id === id) || null,
  save: (a: Announcement) => {
    const exists = cache.announcements.some(x => x.id === a.id);
    cache.announcements = [...cache.announcements.filter(x => x.id !== a.id), a];
    const row = announcementToRow(a);
    if (exists) {
      supabase.from('announcements').update(row).eq('id', a.id).then();
    } else {
      supabase.from('announcements').insert(row).then();
    }
  },
};

// ─── 科目库 ──────────────────────────────────────────────────────────────
export const subjectsStore = {
  getAll: () => cache.subjects,
  /** 整表覆盖保存科目库 */
  saveAll: async (subjects: Subject[]): Promise<boolean> => {
    const { error: delError } = await supabase.from('subjects').delete().neq('id', '');
    if (delError) {
      console.error('清空科目库失败:', delError.message);
      return false;
    }
    cache.subjects = subjects;
    if (subjects.length === 0) return true;
    const { error } = await supabase.from('subjects').insert(subjects.map(subjectToRow));
    if (error) {
      console.error('保存科目库失败:', error.message);
      return false;
    }
    return true;
  },
};

// ─── 全局节次时间 ────────────────────────────────────────────────────────
export const periodTimesStore = {
  getAll: () => cache.periodTimes,
  getPeriodCount: () => cache.periodTimes.reduce((max, p) => Math.max(max, p.period), 0),
  /** 整表覆盖保存：全周每天共用这一份节次时间 */
  saveAll: async (periods: PeriodTime[]): Promise<boolean> => {
    const { error: delError } = await supabase.from('period_times').delete().neq('id', '');
    if (delError) {
      console.error('清空节次时间失败:', delError.message);
      return false;
    }
    cache.periodTimes = periods;
    if (periods.length === 0) return true;
    const { error } = await supabase.from('period_times').insert(periods.map(periodTimeToRow));
    if (error) {
      console.error('保存节次时间失败:', error.message);
      return false;
    }
    return true;
  },
};

// ─── 课表 ────────────────────────────────────────────────────────────────
export const timetableStore = {
  getAll: () => cache.timetable,
  getByDay: (dayOfWeek: number) => cache.timetable
    .filter(t => t.dayOfWeek === dayOfWeek)
    .sort((a, b) => a.period - b.period),
  getPeriodCount: () => cache.timetable.reduce((max, t) => Math.max(max, t.period), 0),
  /** 整表覆盖保存：先清空再批量写入，保证多端看到一致结果 */
  saveAll: async (entries: TimetableEntry[]): Promise<boolean> => {
    const { error: delError } = await supabase.from('timetable').delete().neq('id', '');
    if (delError) {
      console.error('清空课表失败:', delError.message);
      return false;
    }
    cache.timetable = entries;
    if (entries.length === 0) return true;
    const { error } = await supabase.from('timetable').insert(entries.map(timetableToRow));
    if (error) {
      console.error('保存课表失败:', error.message);
      return false;
    }
    return true;
  },
};

// ─── 文件传输 ────────────────────────────────────────────────────────────
export const fileTransferStore = {
  getAll: () => cache.fileTransfers,
  getMine: (userId: string) => cache.fileTransfers.filter(f => f.senderId === userId),
  /** 等待服务端确认后写入缓存，失败时抛出异常交给界面展示 */
  save: async (f: FileTransfer): Promise<void> => {
    const { error } = await supabase.from('file_transfers').insert(fileTransferToRow(f));
    if (error) throw new Error(error.message || '写入文件传输记录失败');
    cache.fileTransfers = [f, ...cache.fileTransfers.filter(x => x.id !== f.id)];
  },
  markReceived: async (id: string, classroomId: string): Promise<void> => {
    const target = cache.fileTransfers.find(f => f.id === id);
    if (!target || target.receivedBy.includes(classroomId)) return;
    const receivedBy = [...target.receivedBy, classroomId];
    const { error } = await supabase.from('file_transfers').update({ received_by: receivedBy }).eq('id', id);
    if (error) throw new Error(error.message || '更新接收回执失败');
    cache.fileTransfers = cache.fileTransfers.map(f => f.id === id ? { ...f, receivedBy } : f);
  },
  remove: async (id: string): Promise<void> => {
    const { error } = await supabase.from('file_transfers').delete().eq('id', id);
    if (error) throw new Error(error.message || '删除文件记录失败');
    cache.fileTransfers = cache.fileTransfers.filter(f => f.id !== id);
  },
  /** 批量删除：一次请求删除多条，等待服务端确认后同步更新本地缓存 */
  removeBulk: async (ids: string[]): Promise<void> => {
    if (ids.length === 0) return;
    const { error } = await supabase.from('file_transfers').delete().in('id', ids);
    if (error) throw new Error(error.message || '批量删除文件记录失败');
    const idSet = new Set(ids);
    cache.fileTransfers = cache.fileTransfers.filter(f => !idSet.has(f.id));
  },
};

// ─── 作业 ────────────────────────────────────────────────────────────────
export const homeworkStore = {
  getAll: () => cache.homework,
  /** 某位老师布置的作业（按创建时间倒序） */
  getMine: (teacherId: string) => cache.homework.filter(h => h.teacherId === teacherId),
  /** 按归属老师直查数据库（权限隔离：请求本身不拉取其他老师的作业） */
  getMineFromDb: async (teacherId: string): Promise<Homework[]> => {
    if (!teacherId) return [];
    const { data } = await supabase
      .from('homework')
      .select('*')
      .eq('teacher_id', teacherId)
      .order('created_at', { ascending: false })
      .limit(300);
    return (data || []).map(r => rowToHomework(r as Record<string, unknown>));
  },
  /** 对指定老师可见的作业：自己布置的，或布置给自己所带班级的 */
  getVisible: (user: User | null): Homework[] => {
    if (!user) return [];
    const myClassIds = new Set(getSendableClassrooms(user).map(c => c.id));
    return cache.homework.filter(h =>
      h.teacherId === user.id || h.classroomIds.some(id => myClassIds.has(id))
    );
  },
  save: async (h: Homework): Promise<void> => {
    const { error } = await supabase.from('homework').insert(homeworkToRow(h));
    if (error) throw new Error(error.message || '发布作业失败');
    cache.homework = [h, ...cache.homework.filter(x => x.id !== h.id)];
  },
  /** 更新作业（编辑内容/定时配置/状态）。只提交可编辑字段，避免覆盖服务端回滚的状态 */
  update: async (id: string, patch: Partial<Homework>): Promise<void> => {
    const current = cache.homework.find(h => h.id === id);
    if (!current) throw new Error('作业不存在或已被删除');
    const next: Homework = { ...current, ...patch, id };
    const rowPatch: Record<string, unknown> = {};
    if (patch.subject !== undefined) rowPatch.subject = next.subject;
    if (patch.teacherName !== undefined) rowPatch.teacher_name = next.teacherName;
    if (patch.content !== undefined) rowPatch.content = next.content;
    if (patch.classroomIds !== undefined) rowPatch.classroom_ids = next.classroomIds;
    if (patch.classroomNames !== undefined) rowPatch.classroom_names = next.classroomNames;
    if (patch.receiveDate !== undefined) rowPatch.receive_date = next.receiveDate;
    if (patch.status !== undefined) rowPatch.status = next.status;
    if (patch.scheduledAt !== undefined) rowPatch.scheduled_at = next.scheduledAt || null;
    if (patch.sentAt !== undefined) rowPatch.sent_at = next.sentAt || null;
    const { error } = await supabase.from('homework').update(rowPatch).eq('id', id);
    if (error) throw new Error(error.message || '更新作业失败');
    cache.homework = cache.homework.map(h => h.id === id ? next : h);
  },
  /** 取消或恢复定时作业（仅改状态，不影响其他字段） */
  setStatus: async (id: string, status: HomeworkStatus): Promise<void> => {
    await homeworkStore.update(id, { status });
  },
  remove: async (id: string): Promise<void> => {
    const { error } = await supabase.from('homework').delete().eq('id', id);
    if (error) throw new Error(error.message || '删除作业失败');
    cache.homework = cache.homework.filter(h => h.id !== id);
  },
  /** 批量删除：一次请求删除多条，等待服务端确认后同步更新本地缓存 */
  removeBulk: async (ids: string[]): Promise<void> => {
    if (ids.length === 0) return;
    const { error } = await supabase.from('homework').delete().in('id', ids);
    if (error) throw new Error(error.message || '批量删除作业失败');
    const idSet = new Set(ids);
    cache.homework = cache.homework.filter(h => !idSet.has(h.id));
  },
  refresh: async (): Promise<void> => {
    const { data } = await supabase.from('homework').select('*').order('created_at', { ascending: false }).limit(300);
    if (data) cache.homework = (data || []).map(r => rowToHomework(r as Record<string, unknown>));
  },
};

// ─── 系统配置 ────────────────────────────────────────────────────────────
const DEFAULT_CONFIG: SystemConfig = {
  encryptionEnabled: false,
  messageRetentionDays: 90,
  heartbeatIntervalSeconds: 30,
  auditModeEnabled: false,
  rateLimitPerMinute: 10,
  autoCleanEnabled: false,
  donationQrcodeUrl: '',
  donationDescription: '',
  donationVisible: true,
};

export const configStore = {
  get: (): SystemConfig => cache.config || DEFAULT_CONFIG,
  save: (cfg: SystemConfig) => {
    cache.config = cfg;
    supabase.from('system_config').update({
      encryption_enabled: cfg.encryptionEnabled,
      message_retention_days: cfg.messageRetentionDays,
      heartbeat_interval_seconds: cfg.heartbeatIntervalSeconds,
      audit_mode_enabled: cfg.auditModeEnabled,
      rate_limit_per_minute: cfg.rateLimitPerMinute,
      auto_clean_enabled: cfg.autoCleanEnabled,
      donation_qrcode_url: cfg.donationQrcodeUrl || '',
      donation_description: cfg.donationDescription || '',
      donation_visible: cfg.donationVisible,
      updated_at: new Date().toISOString(),
    }).eq('id', 1).then();
  },
};

// ─── 远程指令 ────────────────────────────────────────────────────────────
export const remoteCommandStore = {
  getAll: () => cache.remoteCommands,
  save: (cmd: RemoteCommand) => {
    const exists = cache.remoteCommands.some(x => x.id === cmd.id);
    cache.remoteCommands = [...cache.remoteCommands.filter(x => x.id !== cmd.id), cmd];
    const row = remoteCommandToRow(cmd);
    if (exists) {
      supabase.from('remote_commands').update(row).eq('id', cmd.id).then();
    } else {
      supabase.from('remote_commands').insert(row).then();
    }
  },
};

// ─── 自定义角色 ────────────────────────────────────────────────────────
export const customRoleStore = {
  getAll: () => cache.customRoles,
  getById: (id: string) => cache.customRoles.find(r => r.id === id) || null,
  save: (r: CustomRole) => { cache.customRoles = [...cache.customRoles.filter(x => x.id !== r.id), r]; },
  delete: (id: string) => { cache.customRoles = cache.customRoles.filter(r => r.id !== id); },
};

// ─── 供 Realtime 模块增量更新缓存（ClassroomClientPage 使用）────────────
export function applyMessagePatch(row: Record<string, unknown>, eventType: 'INSERT' | 'UPDATE' | 'DELETE') {
  if (eventType === 'DELETE') {
    cache.messages = cache.messages.filter(m => m.id !== (row.id as string));
  } else {
    const msg = rowToMessage(row);
    cache.messages = [...cache.messages.filter(m => m.id !== msg.id), msg];
  }
}
export function applyAnnouncementPatch(row: Record<string, unknown>, eventType: 'INSERT' | 'UPDATE' | 'DELETE') {
  if (eventType === 'DELETE') {
    cache.announcements = cache.announcements.filter(a => a.id !== (row.id as string));
  } else {
    const anno = rowToAnnouncement(row);
    cache.announcements = [...cache.announcements.filter(a => a.id !== anno.id), anno];
  }
}
export function applyRemoteCommandPatch(row: Record<string, unknown>, eventType: 'INSERT' | 'UPDATE' | 'DELETE') {
  if (eventType === 'DELETE') {
    cache.remoteCommands = cache.remoteCommands.filter(c => c.id !== (row.id as string));
  } else {
    const cmd = rowToRemoteCommand(row);
    cache.remoteCommands = [...cache.remoteCommands.filter(c => c.id !== cmd.id), cmd];
  }
}
/** 科任教师绑定实时变更：班主任保存绑定后，已打开的科任教师页面立即更新可见教室 */
export function applyClassroomTeacherPatch(row: Record<string, unknown>, eventType: 'INSERT' | 'UPDATE' | 'DELETE') {
  if (eventType === 'DELETE') {
    // 服务端按 classroom_id 删除时回执可能无 id，按 classroom_id 兜底清理
    const id = row.id as string | undefined;
    const classroomId = row.classroom_id as string | undefined;
    cache.classroomTeachers = cache.classroomTeachers.filter(b =>
      !(id ? b.id === id : false) && !(classroomId ? b.classroomId === classroomId : false)
    );
  } else {
    const b = rowToClassroomTeacher(row);
    cache.classroomTeachers = [...cache.classroomTeachers.filter(x => x.id !== b.id), b];
  }
}

/** 作业实时变更：任意教师发布/删除作业后，已打开的页面立即更新 */
export function applyHomeworkPatch(row: Record<string, unknown>, eventType: 'INSERT' | 'UPDATE' | 'DELETE') {
  if (eventType === 'DELETE') {
    cache.homework = cache.homework.filter(h => h.id !== (row.id as string));
  } else {
    const h = rowToHomework(row);
    cache.homework = [h, ...cache.homework.filter(x => x.id !== h.id)];
  }
}

// ─── 自动清理过期消息 ─────────────────────────────────────────────────────
export async function autoCleanMessages(): Promise<number> {
  const cfg = configStore.get();
  if (!cfg.autoCleanEnabled || cfg.messageRetentionDays <= 0) return 0;
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - cfg.messageRetentionDays);
  const cutoffStr = cutoff.toISOString();
  const toDelete = cache.messages.filter(m => m.createdAt < cutoffStr).map(m => m.id);
  if (toDelete.length === 0) return 0;
  cache.messages = cache.messages.filter(m => m.createdAt >= cutoffStr);
  await supabase.from('messages').delete().lt('created_at', cutoffStr);
  return toDelete.length;
}

// ─── 定时消息调度：将到期的 pending 消息升级为 sent ────────────────────────
// 通过 Edge Function 执行（service_role 权限，可靠绕过客户端权限限制）
export async function processScheduledMessages(): Promise<number> {
  try {
    const { data, error } = await supabase.functions.invoke('process-scheduled-messages');
    if (error) return 0;
    const promoted: number = (data as { promoted: number }).promoted ?? 0;
    if (promoted > 0) {
      // 将本地缓存中对应的 pending 消息也同步更新，保持一致性
      const now = new Date().toISOString();
      const ids: string[] = (data as { ids?: string[] }).ids ?? [];
      cache.messages = cache.messages.map(m =>
        ids.includes(m.id) ? { ...m, status: 'sent' as const, sentAt: now } : m
      );
    }
    return promoted;
  } catch {
    return 0;
  }
}

// ─── 定时作业调度：到点的 pending 作业升级为 sent ─────────────────────────
// 服务端有常驻定时器兜底；此处为网页端打开时的即时触发，双保险。
// 服务端函数返回升级后的 id 列表，本地缓存同步，避免等待 realtime 往返。
export async function processScheduledHomework(): Promise<number> {
  try {
    const { data, error } = await supabase.functions.invoke('process-scheduled-homework');
    if (error) return 0;
    const promoted: number = (data as { promoted: number }).promoted ?? 0;
    if (promoted > 0) {
      const now = new Date().toISOString();
      const ids: string[] = (data as { ids?: string[] }).ids ?? [];
      cache.homework = cache.homework.map(h =>
        ids.includes(h.id) ? { ...h, status: 'sent' as const, sentAt: now } : h
      );
      window.dispatchEvent(new CustomEvent('homework-changed'));
    }
    return promoted;
  } catch {
    return 0;
  }
}

// ─── 客户端下载配置 ───────────────────────────────────────────────────────
const DEFAULT_DOWNLOAD: ClientDownloadConfig = {
  // 局域网版：默认直接使用服务端"客户端安装包"目录里的最新 exe（免上传）
  // 服务端 /downloads/client-setup.exe 会实时指向该目录的最新安装包
  downloadUrl: '/downloads/client-setup.exe',
  fileName: '教师喊话系统客户端 Setup 1.0.0.exe',
  description: 'Windows 桌面客户端（Electron），默认使用服务端最新客户端安装包',
  version: '1.0.0',
};

export const clientDownloadStore = {
  get: async (): Promise<ClientDownloadConfig> => {
    const { data } = await supabase.from('client_download').select('*').eq('id', 1).maybeSingle();
    if (!data) return DEFAULT_DOWNLOAD;
    return {
      // 只有字段为 null/undefined 时才使用默认值，空字符串视为已清空
      downloadUrl: data.download_url != null ? (data.download_url as string) : DEFAULT_DOWNLOAD.downloadUrl,
      fileName: data.file_name != null ? (data.file_name as string) : DEFAULT_DOWNLOAD.fileName,
      description: data.description != null ? (data.description as string) : DEFAULT_DOWNLOAD.description,
      version: data.version != null ? (data.version as string) : DEFAULT_DOWNLOAD.version,
      updatedAt: data.updated_at as string | undefined,
    };
  },
  save: async (cfg: Omit<ClientDownloadConfig, 'updatedAt'>): Promise<void> => {
    await supabase.from('client_download').upsert({
      id: 1,
      download_url: cfg.downloadUrl,
      file_name: cfg.fileName,
      description: cfg.description,
      version: cfg.version,
      updated_at: new Date().toISOString(),
    });
  },
};

// ─── 站内消息 ─────────────────────────────────────────────────────────────
function rowToInboxMessage(r: Record<string, unknown>): InboxMessage {
  return {
    id: r.id as string,
    senderId: r.sender_id as string,
    senderName: r.sender_name as string,
    receiverId: r.receiver_id as string,
    receiverName: r.receiver_name as string,
    title: (r.title as string) || '',
    content: r.content as string,
    isRead: (r.is_read as boolean) || false,
    parentId: (r.parent_id as string) || undefined,
    createdAt: r.created_at as string,
  };
}

export const inboxStore = {
  // 管理员：查询所有消息（发给指定用户或某用户回复的）
  getByUser: async (userId: string): Promise<InboxMessage[]> => {
    const { data } = await supabase
      .from('inbox_messages')
      .select('*')
      .or(`sender_id.eq.${userId},receiver_id.eq.${userId}`)
      .order('created_at', { ascending: false });
    return (data || []).map(r => rowToInboxMessage(r as Record<string, unknown>));
  },
  // 查询所有站内消息（管理员视图）
  getAll: async (): Promise<InboxMessage[]> => {
    const { data } = await supabase
      .from('inbox_messages')
      .select('*')
      .order('created_at', { ascending: false });
    return (data || []).map(r => rowToInboxMessage(r as Record<string, unknown>));
  },
  // 发送消息
  send: async (msg: Omit<InboxMessage, 'isRead' | 'createdAt'>): Promise<void> => {
    await supabase.from('inbox_messages').insert({
      id: msg.id,
      sender_id: msg.senderId,
      sender_name: msg.senderName,
      receiver_id: msg.receiverId,
      receiver_name: msg.receiverName,
      title: msg.title,
      content: msg.content,
      is_read: false,
      parent_id: msg.parentId || null,
      created_at: new Date().toISOString(),
    });
  },
  // 标记已读
  markRead: async (id: string): Promise<void> => {
    await supabase.from('inbox_messages').update({ is_read: true }).eq('id', id);
  },
  // 删除单条消息（同时删除其所有回复）
  deleteById: async (id: string): Promise<void> => {
    // 先删子回复，再删主消息
    await supabase.from('inbox_messages').delete().eq('parent_id', id);
    await supabase.from('inbox_messages').delete().eq('id', id);
  },
  // 删除某用户相关的所有消息（发件 + 收件）
  clearByUser: async (userId: string): Promise<void> => {
    await supabase.from('inbox_messages').delete().eq('sender_id', userId);
    await supabase.from('inbox_messages').delete().eq('receiver_id', userId);
  },
  // 清空所有站内消息（管理员专用）
  clearAll: async (): Promise<void> => {
    await supabase.from('inbox_messages').delete().neq('id', '');
  },
  // 统计未读数
  unreadCount: async (userId: string): Promise<number> => {
    const { count } = await supabase
      .from('inbox_messages')
      .select('*', { count: 'exact', head: true })
      .eq('receiver_id', userId)
      .eq('is_read', false);
    return count || 0;
  },
};

// ─── 用户使用声明 ──────────────────────────────────────────────────────────
export const userTermsStore = {
  get: async (): Promise<UserTerms> => {
    const { data } = await supabase.from('user_terms').select('*').eq('id', 1).maybeSingle();
    if (!data) return { id: 1, content: '', updatedAt: '', updatedBy: '' };
    return {
      id: data.id as number,
      content: (data.content as string) || '',
      updatedAt: (data.updated_at as string) || '',
      updatedBy: (data.updated_by as string) || '',
    };
  },
  save: async (content: string, updatedBy: string): Promise<void> => {
    await supabase.from('user_terms').upsert({
      id: 1,
      content,
      updated_at: new Date().toISOString(),
      updated_by: updatedBy,
    });
  },
};

// ─── 用户分组 ──────────────────────────────────────────────────────────────
export const userGroupStore = {
  getAll: async (): Promise<UserGroup[]> => {
    const { data: groups } = await supabase
      .from('user_groups')
      .select('*')
      .order('created_at', { ascending: false });
    if (!groups || groups.length === 0) return [];
    const groupIds = groups.map(g => g.id as string);
    const { data: members } = await supabase
      .from('user_group_members')
      .select('group_id, user_id')
      .in('group_id', groupIds);
    return groups.map(g => ({
      id: g.id as string,
      name: g.name as string,
      description: (g.description as string) || '',
      createdAt: g.created_at as string,
      createdBy: (g.created_by as string) || '',
      memberIds: (members || []).filter(m => m.group_id === g.id).map(m => m.user_id as string),
    }));
  },
  create: async (group: Omit<UserGroup, 'createdAt' | 'memberIds'>, memberIds: string[]): Promise<void> => {
    await supabase.from('user_groups').insert({
      id: group.id,
      name: group.name,
      description: group.description,
      created_at: new Date().toISOString(),
      created_by: group.createdBy,
    });
    if (memberIds.length > 0) {
      await supabase.from('user_group_members').insert(
        memberIds.map(uid => ({ group_id: group.id, user_id: uid }))
      );
    }
  },
  update: async (groupId: string, name: string, description: string, memberIds: string[]): Promise<void> => {
    await supabase.from('user_groups').update({ name, description }).eq('id', groupId);
    await supabase.from('user_group_members').delete().eq('group_id', groupId);
    if (memberIds.length > 0) {
      await supabase.from('user_group_members').insert(
        memberIds.map(uid => ({ group_id: groupId, user_id: uid }))
      );
    }
  },
  delete: async (groupId: string): Promise<void> => {
    await supabase.from('user_groups').delete().eq('id', groupId);
  },
};

// ─── 删除审计日志（系统管理员硬删除记录）──────────────────────────────────
export const deleteAuditStore = {
  getAll: async (): Promise<DeleteAuditLog[]> => {
    const { data } = await supabase
      .from('delete_audit_logs')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(200);
    return (data || []).map(r => {
      const row = r as Record<string, unknown>;
      return {
        id: row.id as string,
        operatorId: row.operator_id as string,
        operatorName: row.operator_name as string,
        deletedCount: (row.deleted_count as number) || 0,
        messageIds: parseTextArray(row.message_ids),
        scope: (row.scope as string) || '',
        createdAt: row.created_at as string,
      };
    });
  },
  add: async (log: {
    operatorId: string; operatorName: string; deletedCount: number; messageIds: string[]; scope: string;
  }): Promise<boolean> => {
    const { error } = await supabase.from('delete_audit_logs').insert({
      id: genId(),
      operator_id: log.operatorId,
      operator_name: log.operatorName,
      deleted_count: log.deletedCount,
      message_ids: log.messageIds,
      scope: log.scope,
      created_at: new Date().toISOString(),
    });
    if (error) { console.error('写入删除审计日志失败:', error.message); return false; }
    return true;
  },
};

// ─── 授权信息台账（license_grants）────────────────────────────────────────
export const licenseGrantStore = {
  getAll: (): LicenseGrant[] => cache.licenseGrants.slice(),
  getById: (id: string): LicenseGrant | null => cache.licenseGrants.find(g => g.id === id) || null,
  /** 从数据库重新拉取，保证列表数据准确 */
  refresh: async (): Promise<LicenseGrant[]> => {
    const { data } = await supabase.from('license_grants').select('*').order('updated_at', { ascending: false }).limit(500);
    cache.licenseGrants = (data || []).map(r => rowToLicenseGrant(r as Record<string, unknown>));
    return cache.licenseGrants.slice();
  },
  save: (grant: LicenseGrant): void => {
    const exists = cache.licenseGrants.some(g => g.id === grant.id);
    cache.licenseGrants = [grant, ...cache.licenseGrants.filter(g => g.id !== grant.id)];
    const row = licenseGrantToRow(grant);
    if (exists) {
      supabase.from('license_grants').update(row).eq('id', grant.id).then();
    } else {
      supabase.from('license_grants').insert(row).then();
    }
  },
  remove: (id: string): void => {
    cache.licenseGrants = cache.licenseGrants.filter(g => g.id !== id);
    supabase.from('license_grants').delete().eq('id', id).then();
  },
};

/** 实时频道收到 license_grants 变更时同步缓存，页面监听 license-grants-changed 重取 */
export function applyLicenseGrantPatch(row: Record<string, unknown>, eventType: 'INSERT' | 'UPDATE' | 'DELETE'): void {
  if (eventType === 'DELETE') {
    cache.licenseGrants = cache.licenseGrants.filter(g => g.id !== row.id);
    return;
  }
  const next = rowToLicenseGrant(row);
  if (cache.licenseGrants.some(g => g.id === next.id)) {
    cache.licenseGrants = cache.licenseGrants.map(g => (g.id === next.id ? next : g));
  } else {
    cache.licenseGrants = [next, ...cache.licenseGrants];
  }
}

// ─── 本机授权状态（只读）────────────────────────────────────────────────
/** 从服务端读取本机 license.json 的验签状态；服务端地址为 /config.js 动态注入 */
export async function fetchLicenseStatus(): Promise<LicenseStatus> {
  type Cfg = Window & { __LOCAL_CONFIG__?: { serverUrl?: string; supabaseUrl?: string } };
  const base = (typeof window !== 'undefined'
    ? (window as Cfg).__LOCAL_CONFIG__?.serverUrl || (window as Cfg).__LOCAL_CONFIG__?.supabaseUrl
    : '') || '';
  const fallback: LicenseStatus = {
    state: 'missing', schoolName: '', schoolCode: '', licenseId: '', machineId: '', localMachineId: '',
    issuedAt: '', expiresAt: '', daysLeft: null, scope: '', version: 1, machineMatch: false,
    reason: '无法连接服务端读取授权状态',
  };
  try {
    const resp = await fetch(`${base}/api/license/status`, { cache: 'no-store' });
    if (!resp.ok) return fallback;
    return await resp.json() as LicenseStatus;
  } catch (_) {
    return fallback;
  }
}

/** 读取文件发送量 / 作业布置量的只增不减累计统计 */
export async function fetchStatsCounters(): Promise<StatsCounters> {
  type Cfg = Window & { __LOCAL_CONFIG__?: { serverUrl?: string; supabaseUrl?: string } };
  const base = (typeof window !== 'undefined'
    ? (window as Cfg).__LOCAL_CONFIG__?.serverUrl || (window as Cfg).__LOCAL_CONFIG__?.supabaseUrl
    : '') || '';
  const empty: CounterStat = { total: 0, active: 0, deleted: 0 };
  const fallback: StatsCounters = { fileSend: { ...empty }, homeworkAssign: { ...empty } };
  try {
    const resp = await fetch(`${base}/api/stats/counters`, { cache: 'no-store' });
    if (!resp.ok) return fallback;
    return await resp.json() as StatsCounters;
  } catch (_) {
    return fallback;
  }
}

/* ─── 读书声激励与数据看板（Q2）────────────────────────────────────────── */
/** 是否可配置读书声规则：仅年级级长，且必须已绑定所辖年级；管理员不配置规则 */
export function canManageReadingRules(user: User | null): boolean {
  if (!user || user.role !== 'grade_leader') return false;
  return !!String(user.managedGrade || '').trim();
}
/** 是否可看读书声看板：管理员 / 级长 / 班主任（head_teacher）或具备 view_reading_stats */
export function canViewReadingStats(user: User | null): boolean {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'grade_leader' || user.role === 'head_teacher') return true;
  return user.permissions.includes('view_reading_stats');
}
/** 单条规则是否可编辑：全校默认规则只读；年级级长只能编辑自己年级的规则 */
export function canEditReadingRule(user: User | null, rule: ReadingRule): boolean {
  if (!user || !rule || !canManageReadingRules(user)) return false;
  if (rule.scope === 'school') return false;
  return rule.grade === String(user.managedGrade || '').trim();
}
/** 规则作用域：仅级长看本年级规则 + 全校只读兜底；管理员/其他教师不提供规则配置视图 */
export function visibleReadingRules(user: User | null): ReadingRule[] {
  if (!user || !canManageReadingRules(user)) return [];
  const grade = String(user.managedGrade || '').trim();
  return cache.readingRules.filter(r => r.scope === 'school' || r.grade === grade);
}
/** 看板可见教室 ID 集合（复用统一可见范围，避免权限口径分叉）*/
export function readingVisibleClassIds(user: User | null): Set<string> | null {
  if (!user) return new Set();
  if (user.role === 'admin') return null; // 全校
  return new Set(getVisibleClassrooms(user).map(c => c.id));
}
/** 按角色过滤达标事件（前端兜底；服务端 scope-filter 为权威收口）*/
export function visibleReadingEvents(user: User | null): ReadingEvent[] {
  const ids = readingVisibleClassIds(user);
  if (ids === null) return cache.readingEvents.slice();
  return cache.readingEvents.filter(e => ids.has(e.classroomId));
}
/** 按角色过滤日聚合 */
export function visibleReadingDaily(user: User | null): ReadingDaily[] {
  const ids = readingVisibleClassIds(user);
  if (ids === null) return cache.readingDaily.slice();
  return cache.readingDaily.filter(d => ids.has(d.classroomId));
}

function localServerBase(): string {
  const runtime = (window as Window & { __LOCAL_CONFIG__?: { serverUrl?: string } }).__LOCAL_CONFIG__;
  return String(runtime?.serverUrl || '').replace(/\/+$/, '');
}
function readingHeaders(user: User | null): Record<string, string> {
  const runtime = (window as Window & { __LOCAL_CONFIG__?: { supabaseAnonKey?: string } }).__LOCAL_CONFIG__;
  return {
    'Content-Type': 'application/json',
    'apikey': String(runtime?.supabaseAnonKey || 'teacher-shout-local-anon-key'),
    'Prefer': 'return=representation',
    'x-reading-role': encodeURIComponent(String(user?.role || '')),
    'x-reading-user': encodeURIComponent(String(user?.id || '')),
    'x-reading-grade': encodeURIComponent(String(user?.managedGrade || '')),
    'x-reading-school': encodeURIComponent(String(user?.schoolId || '')),
  };
}

export const readingRuleStore = {
  getAll: () => cache.readingRules.slice(),
  /** 带操作者身份保存：服务端按 role/managed_grade 做权威作用域校验 */
  saveAs: async (user: User, rule: ReadingRule) => {
    if (!canEditReadingRule(user, rule)) throw new Error('无权编辑该范围规则');
    const exists = cache.readingRules.some(x => x.id === rule.id);
    const row = readingRuleToRow({ ...rule, schoolId: rule.schoolId || user.schoolId || '' });
    const res = await fetch(`${localServerBase()}/rest/v1/reading_rules${exists ? '?id=eq.' + encodeURIComponent(rule.id) : ''}`, {
      method: exists ? 'PATCH' : 'POST',
      headers: readingHeaders(user),
      body: JSON.stringify(row),
    });
    if (!res.ok) {
      const err = await res.json().catch(() => null);
      throw new Error(String(err?.message || '规则保存失败（' + res.status + '）'));
    }
    cache.readingRules = [...cache.readingRules.filter(x => x.id !== rule.id), rule];
  },
  removeAs: async (user: User, id: string) => {
    const rule = cache.readingRules.find(x => x.id === id);
    if (!rule || !canEditReadingRule(user, rule)) throw new Error('无权删除该规则');
    const res = await fetch(`${localServerBase()}/rest/v1/reading_rules?id=eq.${encodeURIComponent(id)}`, {
      method: 'DELETE', headers: readingHeaders(user),
    });
    if (!res.ok) throw new Error('规则删除失败（' + res.status + '）');
    cache.readingRules = cache.readingRules.filter(x => x.id !== id);
  },
  refresh: async () => {
    const { data } = await supabase.from('reading_rules').select('*');
    cache.readingRules = ((data as unknown as Record<string, unknown>[]) || []).map(r => readingRowToRule(r));
  },
};

/** 隐私状态（角标/告示用；老服务端缺接口时返回安全默认） */
export async function fetchReadingPrivacyStatus(): Promise<{ minimizeEnabled: boolean; noticePending: boolean; noticeText: string; retentionDays: number }> {
  const fallback = { minimizeEnabled: true, noticePending: true, noticeText: '', retentionDays: 365 };
  try {
    const base = String((window as Window & { __LOCAL_CONFIG__?: { serverUrl?: string } }).__LOCAL_CONFIG__?.serverUrl || '').replace(/\/+$/, '');
    const resp = await fetch(`${base}/api/reading/privacy-status`, { cache: 'no-store' });
    if (!resp.ok) return fallback;
    const j = await resp.json();
    return {
      minimizeEnabled: !!j.minimize_enabled,
      noticePending: !!j.notice_pending,
      noticeText: String(j.notice_text || ''),
      retentionDays: Number(j.retention_days) || 365,
    };
  } catch (_) { return fallback; }
}

/** 当前读书时段状态（客户端/后台通用；老服务端缺接口时安全降级） */
export async function fetchReadingSchedule(grade: string, schoolId = ''): Promise<ReadingScheduleState | null> {
  try {
    const res = await fetch(`${localServerBase()}/api/reading/effective?grade=${encodeURIComponent(grade)}&schoolId=${encodeURIComponent(schoolId)}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.json() as ReadingScheduleState;
  } catch (_) { return null; }
}

/** 本年级各班排行（聚合指标；老服务端缺接口时返回空数组） */
export async function fetchReadingRankings(grade: string, grain: 'day' | 'week' | 'month'): Promise<ReadingRanking | null> {
  try {
    const res = await fetch(`${localServerBase()}/api/reading/rankings?grade=${encodeURIComponent(grade)}&grain=${grain}`, {
      cache: 'no-store',
    });
    if (!res.ok) return null;
    return await res.json() as ReadingRanking;
  } catch (_) { return null; }
}

