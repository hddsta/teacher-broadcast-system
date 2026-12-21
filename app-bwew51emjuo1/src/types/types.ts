// 用户角色类型
export type UserRole = 'teacher' | 'head_teacher' | 'grade_leader' | 'admin';

// 权限类型
export type Permission =
  | 'send_message'
  | 'manage_classroom'
  | 'view_own_messages'
  | 'bulk_message'
  | 'search_message'
  | 'view_stats'
  | 'remote_control'
  | 'manage_users'
  | 'audit_message'
  | 'view_logs'
  | 'publish_announcement'
  | 'export_data'
  | 'manage_all_classrooms'
  | 'view_all_messages'
  | 'system_config'
  | 'manage_permissions'
  | 'delete_message'
  | 'hard_delete_message'
  | 'view_delete_audit'
  | 'view_licenses'
  // 读书声：manage_reading_rules 已废弃保留数据兼容，实际仅 grade_leader 角色可配置规则
  | 'manage_reading_rules'
  | 'view_reading_stats';

// 用户审核状态
export type UserStatus = 'active' | 'pending' | 'disabled';

// 用户
export interface User {
  id: string;
  username: string;
  password?: string;
  role: UserRole;
  customRoleId?: string;
  // 年级级长所管辖的年级（如"高一"），配合 school 字段限定范围
  managedGrade?: string;
  displayName: string;
  // 学校名称（冗余展示）与关联 ID（精确匹配同校）
  school: string;
  schoolId?: string;
  // 年级名称（冗余展示）与关联 ID（精确匹配同年级）
  grade?: string;
  gradeId?: string;
  // 任教科目（科目库中的名称；班主任同样具备科任教师属性）
  subject?: string;
  notes: string;
  status: UserStatus;
  disableReason?: string;
  createdAt: string;
  lastLoginAt?: string;
  permissions: Permission[];
}

// 自定义角色
export interface CustomRole {
  id: string;
  name: string;
  permissions: Permission[];
  createdAt: string;
}

// 教室分组
export interface ClassroomGroup {
  id: string;
  name: string;
  description: string;
  classroomIds: string[];
  createdBy: string;
  createdAt: string;
}

// 教室审核状态
export type ClassroomStatus = 'active' | 'pending' | 'disabled';

// 教室
export interface Classroom {
  id: string;
  name: string;
  school: string;
  // 所属年级（如"高一"），用于年级级长按年级管辖教室
  grade?: string;
  deviceToken: string;
  isOnline: boolean;
  lastHeartbeat: string;
  clientVersion: string;
  createdBy: string;
  groupIds: string[];
  status: ClassroomStatus;
  createdAt: string;
}

// 消息类型
export type MessageType = 'text' | 'image' | 'video';

// 消息优先级
export type MessagePriority = 'normal' | 'urgent' | 'critical';

// 消息状态
export type MessageStatus = 'pending' | 'pending_audit' | 'sent' | 'failed' | 'recalled' | 'rejected';

// 消息分组
export interface MessageGroup {
  id: string;
  name: string;
  description: string;
  createdBy: string;
  createdAt: string;
}

// 消息
export interface Message {
  id: string;
  senderId: string;
  senderName: string;
  classroomIds: string[];
  classroomNames: string[];
  content: string;
  type: MessageType;
  mediaUrl?: string;
  priority: MessagePriority;
  status: MessageStatus;
  scheduledAt?: string;
  sentAt?: string;
  readBy: string[];
  readAt?: Record<string, string>;
  recalledAt?: string;
  rejectedReason?: string;
  groupId?: string;
  createdAt: string;
  encrypted: boolean;
  // 软删除：非空表示已移入回收站（数据在后台保留）
  deletedAt?: string;
  deletedBy?: string;
}

// 文件传输记录（独立于消息表，避免影响喊话链路）
export interface FileTransfer {
  id: string;
  fileName: string;
  fileSize: number;
  mimeType: string;
  extension: string;
  storagePath: string;
  publicUrl: string;
  senderId: string;
  senderName: string;
  classroomIds: string[];
  classroomNames: string[];
  status: 'sent' | 'failed';
  receivedBy: string[];
  createdAt: string;
}

// 消息模板
export interface MessageTemplate {
  id: string;
  name: string;
  content: string;
  createdBy: string;
  createdAt: string;
}

// 操作日志
export interface OperationLog {
  id: string;
  userId: string;
  username: string;
  action: string;
  detail: string;
  createdAt: string;
}

// 系统公告
export interface Announcement {
  id: string;
  title: string;
  content: string;
  status: 'draft' | 'published' | 'recalled';
  scheduledAt?: string;
  publishedAt?: string;
  createdBy: string;
  createdAt: string;
}

// 科目库：提前维护，排课表时直接选择
export interface Subject {
  id: string;
  name: string;
  sortOrder: number;
  createdAt: string;
}

// 全局节次时间：每天同一节次共用，无需逐天重复设置
export interface PeriodTime {
  id: string;
  period: number;
  startTime: string;
  endTime: string;
  updatedAt: string;
}

// 课表条目：dayOfWeek 1=周一 … 7=周日
export interface TimetableEntry {
  id: string;
  dayOfWeek: number;
  period: number;
  name: string;
  startTime: string;
  endTime: string;
  updatedAt: string;
  updatedBy: string;
}

// 系统配置
export interface SystemConfig {
  encryptionEnabled: boolean;
  messageRetentionDays: number;
  heartbeatIntervalSeconds: number;
  auditModeEnabled: boolean;
  rateLimitPerMinute: number;
  autoCleanEnabled: boolean;
  donationQrcodeUrl: string;
  donationDescription: string;
  donationVisible: boolean;
}

// 客户端下载配置
export interface ClientDownloadConfig {
  downloadUrl: string;
  fileName: string;
  description: string;
  version: string;
  updatedAt?: string;
}

// 远程控制命令
export interface RemoteCommand {
  id: string;
  classroomId: string;
  classroomName: string;
  command: 'restart' | 'update';
  version?: string;
  status: 'pending' | 'success' | 'failed';
  createdBy?: string;
  createdAt: string;
}

// 认证状态
export interface AuthState {
  user: User | null;
  isAuthenticated: boolean;
}

// 站内消息
export interface InboxMessage {
  id: string;
  senderId: string;
  senderName: string;
  receiverId: string;
  receiverName: string;
  title: string;
  content: string;
  isRead: boolean;
  parentId?: string;
  createdAt: string;
}

// 用户使用声明
export interface UserTerms {
  id: number;
  content: string;
  updatedAt: string;
  updatedBy: string;
}

// 删除审计日志（系统管理员硬删除/物理删除记录，不可修改或删除）
export interface DeleteAuditLog {
  id: string;
  operatorId: string;
  operatorName: string;
  deletedCount: number;
  messageIds: string[];
  scope: string;
  createdAt: string;
}

// 授权信息：集中登记/查看各授权项的签发状态与基础信息
// 与「授权中心」的一校一码许可证配套，由管理员在后台维护台账。
export interface LicenseGrant {
  id: string;
  // 授权项名称（如「XX中学-教师喊话系统标准授权」）
  name: string;
  // 授权对象（学校/单位名称）
  target: string;
  // 是否已授权
  authorized: boolean;
  // 授权码 / 许可证编号（可选，脱敏展示用）
  licenseKey?: string;
  // 绑定机器码（可选）
  machineCode?: string;
  // 授权时间 ISO；未授权可为空
  authorizedAt?: string;
  // 到期时间 ISO；永久授权为空
  expiresAt?: string;
  // 更新时间 ISO
  updatedAt: string;
  // 操作人
  operatorId: string;
  operatorName: string;
  // 备注
  notes: string;
  createdAt: string;
}

// 本机授权状态（只读）：由服务端读取并验签 server/data/license.json 后返回
// state: valid 有效 / expiring 即将到期 / expired 已过期 / machine_mismatch 机器不符 / invalid 无效 / missing 未找到
export type LicenseState = 'valid' | 'expiring' | 'expired' | 'machine_mismatch' | 'invalid' | 'missing';
/** 单项累计统计：total 只增不减，active 为当前存量，deleted 为已物理删除数 */
export interface CounterStat {
  total: number;
  active: number;
  deleted: number;
}

/** 文件发送量 / 作业布置量累计统计（服务端只读） */
export interface StatsCounters {
  fileSend: CounterStat;
  homeworkAssign: CounterStat;
}

/* ── 读书声激励与数据看板（Q2 隐私合规：仅指标，无音频）────────────── */
/** 读书时段：由年级级长制定，1=周一 … 7=周日；allowCrossDay 允许跨零点 */
export interface ReadingTimeWindow {
  id: string;
  days: number[];            // 1–7，周一=1
  start: string;             // HH:mm
  end: string;               // HH:mm
  autoStage: boolean;        // 时段内自动打开全屏激励台
  enabled: boolean;
}

/** 读书声规则：scope=school 全校默认（只读兜底）/ grade 年级规则（级长制定） */
export interface ReadingRule {
  id: string;
  scope: 'school' | 'grade';
  grade: string;
  schoolId: string;
  thresholdDb: number;       // 分贝阈值（占位 60，Q1 定标后调整）
  holdSeconds: number;       // 持续达标秒数
  windowSeconds: number;     // 判定窗口
  frameRatio: number;        // 窗口内达标帧占比
  cooldownSeconds: number;   // 奖励冷却
  maxRewardsPerSession: number;
  activeWindows: string;     // 旧版奖励时段（兼容保留），空=不限
  timeWindows: ReadingTimeWindow[]; // 新版读书时段（自动开窗依据）
  enabled: boolean;
  updatedBy: string;
  updatedAt: string;
  createdAt: string;
}

/** 服务端下发的当前读书时段状态（一体机客户端轮询用） */
export interface ReadingScheduleState {
  grade: string;
  serverTime: string;
  inWindow: boolean;
  currentWindow: ReadingTimeWindow | null;
  nextWindow: ReadingTimeWindow | null;
  minutesLeft: number;
  rule: ReadingRule;
}

/** 激励台排行条目：仅聚合指标，不含任何音频或个人数据 */
export interface ReadingRankItem {
  rank: number;
  classroomId: string;
  classroomName: string;
  times: number;
  holdMinutes: number;
  peakDb: number;
}

/** 激励台排行响应 */
export interface ReadingRanking {
  grade: string;
  grain: 'day' | 'week' | 'month';
  generatedAt: string;
  label: string;
  totalClasses: number;
  items: ReadingRankItem[];
}

/** 读书声达标明细（服务端脱敏后的 9 字段） */
export interface ReadingEvent {
  classroomId: string;
  grade: string;
  schoolId: string;
  triggeredAt: string;
  peakDb: number;
  avgDb: number;
  holdSeconds: number;
  sessionKey: string;
  clientVersion: string;
  id?: string;
  createdAt?: string;
}

/** 日聚合指标 */
export interface ReadingDaily {
  id: string;
  classroomId: string;
  grade: string;
  schoolId: string;
  date: string;
  times: number;
  holdMinutes: number;
  peakDb: number;
  avgDbWeighted: number;
  updatedAt?: string;
}

/** 看板指标卡（可复算，来自 events/daily 聚合） */
export interface ReadingMetric {
  key: string;
  label: string;
  value: number;
  unit: string;
  delta?: number;  // 环比，百分比
}

export interface LicenseStatus {
  state: LicenseState;
  schoolName: string;
  schoolCode: string;
  licenseId: string;
  machineId: string;
  localMachineId: string;
  issuedAt: string;
  expiresAt: string;
  daysLeft: number | null;
  scope: string;
  version: number;
  machineMatch: boolean;
  reason: string;
}

// 用户分组
export interface UserGroup {
  id: string;
  name: string;
  description: string;
  createdAt: string;
  createdBy: string;
  memberIds?: string[];
}

// 学校：管理员在后台自定义维护
export interface School {
  id: string;
  name: string;
  createdAt: string;
}

// 年级：隶属于学校，名称由管理员自定义
export interface Grade {
  id: string;
  schoolId: string;
  name: string;
  sortOrder: number;
  createdAt: string;
}

// 班级—科任教师绑定：班主任为本班绑定科任教师
// 同一教师可被多个班级绑定；同一班级可绑定多名教师
export interface ClassroomTeacher {
  id: string;
  classroomId: string;
  teacherId: string;
  // 冗余保存绑定时的学科，便于列表展示与筛选
  subject: string;
  createdBy: string;
  createdAt: string;
}

// 作业发送状态：待发送(定时未到点) / 已发送 / 已取消
// 历史作业无此字段，读取时按 'sent' 处理，保证向后兼容
export type HomeworkStatus = 'sent' | 'pending' | 'cancelled';

// 作业：教师发布，客户端仅展示 receiveDate 为当天且状态为已发送的作业
// receiveDate 使用本地日期 YYYY-MM-DD，跨天后自然不再匹配，实现"自动清空昨日作业"
export interface Homework {
  id: string;
  subject: string;
  teacherId: string;
  teacherName: string;
  content: string;
  classroomIds: string[];
  classroomNames: string[];
  // 接收日期 YYYY-MM-DD（本地时区），客户端按此过滤当天
  receiveDate: string;
  // 发送状态：缺省视为 sent（兼容历史数据）
  status: HomeworkStatus;
  // 定时发送时间 ISO 字符串；仅 status==='pending' 时有效
  scheduledAt?: string;
  // 实际发送时间 ISO 字符串：立即发送为创建时刻，定时发送为到点升级时刻
  sentAt?: string;
  createdAt: string;
}
