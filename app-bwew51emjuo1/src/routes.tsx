import { lazy } from 'react';
import type { ComponentType } from 'react';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const TermsPage = lazy(() => import('./pages/TermsPage'));
const SendMessagePage = lazy(() => import('./pages/teacher/SendMessagePage'));
const SendFilePage = lazy(() => import('./pages/teacher/SendFilePage'));
const HomeworkPage = lazy(() => import('./pages/teacher/HomeworkPage'));
const ClassroomManagePage = lazy(() => import('./pages/teacher/ClassroomManagePage'));
const TimetablePage = lazy(() => import('./pages/teacher/TimetablePage'));
const MessageHistoryPage = lazy(() => import('./pages/teacher/MessageHistoryPage'));
const TemplatePage = lazy(() => import('./pages/teacher/TemplatePage'));
const MonitorPage = lazy(() => import('./pages/teacher/MonitorPage'));
const MessageGroupPage = lazy(() => import('./pages/teacher/MessageGroupPage'));
const ClassroomGroupPage = lazy(() => import('./pages/teacher/ClassroomGroupPage'));
const UserInboxPage = lazy(() => import('./pages/teacher/UserInboxPage'));
const RecycleBinPage = lazy(() => import('./pages/teacher/RecycleBinPage'));
const ReadingRulesPage = lazy(() => import('./pages/teacher/ReadingRulesPage'));
const ReadingDashboardPage = lazy(() => import('./pages/teacher/ReadingDashboardPage'));
const DeleteAuditPage = lazy(() => import('./pages/admin/DeleteAuditPage'));
const StatsPage = lazy(() => import('./pages/admin/StatsPage'));
const UserManagePage = lazy(() => import('./pages/admin/UserManagePage'));
const PermissionsPage = lazy(() => import('./pages/admin/PermissionsPage'));
const AuditPage = lazy(() => import('./pages/admin/AuditPage'));
const LogsPage = lazy(() => import('./pages/admin/LogsPage'));
const AnnouncementPage = lazy(() => import('./pages/admin/AnnouncementPage'));
const ConfigPage = lazy(() => import('./pages/admin/ConfigPage'));
const AdminMessagesPage = lazy(() => import('./pages/admin/AdminMessagesPage'));
const AdminClassroomPage = lazy(() => import('./pages/admin/AdminClassroomPage'));
const ExportPage = lazy(() => import('./pages/admin/ExportPage'));
const DownloadClientPage = lazy(() => import('./pages/admin/DownloadClientPage'));
const AdminInboxPage = lazy(() => import('./pages/admin/AdminInboxPage'));
const AdminTermsPage = lazy(() => import('./pages/admin/AdminTermsPage'));
const AdminUserGroupsPage = lazy(() => import('./pages/admin/AdminUserGroupsPage'));
const SchoolGradePage = lazy(() => import('./pages/admin/SchoolGradePage'));
const AdminFileTransfersPage = lazy(() => import('./pages/admin/AdminFileTransfersPage'));
const LicenseGrantsPage = lazy(() => import('./pages/admin/LicenseGrantsPage'));
const ClassroomClientPage = lazy(() => import('./pages/ClassroomClientPage'));

export interface RouteConfig {
  name: string;
  path: string;
  component: ComponentType;
  visible?: boolean;
  public?: boolean;
}

export const routes: RouteConfig[] = [
  { name: '登录', path: '/', component: LoginPage, public: true },
  { name: '注册', path: '/register', component: RegisterPage, public: true },
  { name: '用户使用声明', path: '/terms', component: TermsPage, public: true },
  { name: '一体机客户端', path: '/classroom', component: ClassroomClientPage, public: true },
  { name: '个人中心', path: '/profile', component: ProfilePage },
  { name: '发送消息', path: '/teacher/send', component: SendMessagePage },
  { name: '发送文件', path: '/teacher/send-file', component: SendFilePage },
  { name: '作业布置', path: '/teacher/homework', component: HomeworkPage },
  { name: '教室管理', path: '/teacher/classrooms', component: ClassroomManagePage },
  { name: '课表设置', path: '/teacher/timetable', component: TimetablePage },
  { name: '消息历史', path: '/teacher/history', component: MessageHistoryPage },
  { name: '消息模板', path: '/teacher/templates', component: TemplatePage },
  { name: '一体机监控', path: '/teacher/monitor', component: MonitorPage },
  { name: '消息分组', path: '/teacher/message-groups', component: MessageGroupPage },
  { name: '教室分组', path: '/teacher/classroom-groups', component: ClassroomGroupPage },
  { name: '消息收件箱', path: '/teacher/inbox', component: UserInboxPage },
  { name: '回收站', path: '/teacher/recycle-bin', component: RecycleBinPage },
  { name: '读书声规则', path: '/teacher/reading-rules', component: ReadingRulesPage },
  { name: '读书声看板', path: '/teacher/reading-dashboard', component: ReadingDashboardPage },
  { name: '统计报表', path: '/admin/stats', component: StatsPage },
  { name: '用户管理', path: '/admin/users', component: UserManagePage },
  { name: '本校与年级', path: '/admin/schools', component: SchoolGradePage },
  { name: '教室管理', path: '/admin/classrooms', component: AdminClassroomPage },
  { name: '消息记录', path: '/admin/messages', component: AdminMessagesPage },
  { name: '发送文件记录', path: '/admin/file-transfers', component: AdminFileTransfersPage },
  { name: '权限配置', path: '/admin/permissions', component: PermissionsPage },
  { name: '授权状态', path: '/admin/licenses', component: LicenseGrantsPage },
  { name: '消息审核', path: '/admin/audit', component: AuditPage },
  { name: '操作日志', path: '/admin/logs', component: LogsPage },
  { name: '系统公告', path: '/admin/announcements', component: AnnouncementPage },
  { name: '站内消息', path: '/admin/inbox', component: AdminInboxPage },
  { name: '用户分组', path: '/admin/user-groups', component: AdminUserGroupsPage },
  { name: '用户使用声明', path: '/admin/terms', component: AdminTermsPage },
  { name: '系统配置', path: '/admin/config', component: ConfigPage },
  { name: '数据导出', path: '/admin/export', component: ExportPage },
  { name: '一体机部署', path: '/admin/download-client', component: DownloadClientPage },
  { name: '删除审计日志', path: '/admin/delete-audit', component: DeleteAuditPage },
];
