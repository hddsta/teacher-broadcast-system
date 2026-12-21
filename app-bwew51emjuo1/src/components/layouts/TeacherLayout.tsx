import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  Send, School, History, FileText, Monitor, FolderOpen,
  Layers, Menu, LogOut, Settings, ChevronRight, Bell, MonitorDown, UserCircle, Inbox, Trash2, CalendarRange, Paperclip, ClipboardPen, AudioLines, BarChart3
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { clientDownloadStore, inboxStore } from '@/services/store';
import type { ClientDownloadConfig } from '@/types/types';

const navItems = [
  { path: '/teacher/send', icon: Send, label: '发送消息' },
  { path: '/teacher/send-file', icon: Paperclip, label: '发送文件' },
  { path: '/teacher/homework', icon: ClipboardPen, label: '作业布置' },
  { path: '/teacher/classrooms', icon: School, label: '教室管理' },
  { path: '/teacher/timetable', icon: CalendarRange, label: '课表设置', headOnly: true },
  { path: '/teacher/history', icon: History, label: '消息历史' },
  { path: '/teacher/templates', icon: FileText, label: '消息模板' },
  { path: '/teacher/monitor', icon: Monitor, label: '一体机监控' },
  { path: '/teacher/message-groups', icon: FolderOpen, label: '消息分组' },
  { path: '/teacher/classroom-groups', icon: Layers, label: '教室分组' },
  { path: '/teacher/inbox', icon: Inbox, label: '消息收件箱' },
  { path: '/teacher/recycle-bin', icon: Trash2, label: '回收站' },
  { path: '/teacher/reading-rules', icon: AudioLines, label: '读书声规则', ruleOnly: true },
  { path: '/teacher/reading-dashboard', icon: BarChart3, label: '读书声看板', boardOnly: true },
];

// 手机端 App 式四入口：级长 / 班主任 / 科任教师共用，管理员与其他角色不启用。
// 仅改变展示层，路由与业务流程完全沿用既有页面。
const mobileTabs = [
  { path: '/teacher/send', label: '发消息', icon: Send },
  { path: '/teacher/send-file', label: '发文件', icon: Paperclip },
  { path: '/teacher/homework', label: '布置作业', icon: ClipboardPen },
  { path: '/profile', label: '个人中心', icon: UserCircle },
];

const MOBILE_APP_ROLES = ['grade_leader', 'head_teacher', 'teacher'];

// 样式随组件一同加载，避免部署产物入口手工注入块被覆盖后手机端样式回退。
// 全部规则限定 [data-mobile-app="1"] + max-width:767px，桌面端与其他角色零影响。
const MOBILE_APP_CSS = `
[data-mobile-app="1"] .tbs-mobile-tabbar { display: none; }
[data-mobile-app="1"] .tbs-mobile-title { display: none; }
@media (max-width: 767px) {
  [data-mobile-app="1"] { min-height: 100dvh; }
  [data-mobile-app="1"] .tbs-mobile-title { display: inline; }
  [data-mobile-app="1"] .tbs-desktop-title { display: none; }
  [data-mobile-app="1"] .tbs-mobile-top-hide { display: none !important; }
  [data-mobile-app="1"] header.tbs-topbar { height: 52px; padding: 0 14px; gap: 8px; }
  [data-mobile-app="1"] header.tbs-topbar h1 { font-size: 14px; font-weight: 700; letter-spacing: .01em; }
  [data-mobile-app="1"] main { padding: 12px 12px calc(78px + env(safe-area-inset-bottom, 0px)) !important; }
  [data-mobile-app="1"] .ip-app { padding: 16px 14px 24px !important; }
  [data-mobile-app="1"] .ip-title { font-size: 30px !important; line-height: 1.06 !important; }
  [data-mobile-app="1"] .ip-sub { font-size: 12px !important; line-height: 1.6 !important; }
  [data-mobile-app="1"] .ip-right { display: none !important; }
  [data-mobile-app="1"] .ip-grid.cols-2,
  [data-mobile-app="1"] .ip-grid.cols-3,
  [data-mobile-app="1"] .ip-grid.cols-4 { grid-template-columns: 1fr !important; }
  [data-mobile-app="1"] .tbs-mobile-tabbar {
    display: grid; grid-template-columns: repeat(4, 1fr);
    position: fixed; left: 0; right: 0; bottom: 0; z-index: 60;
    height: calc(62px + env(safe-area-inset-bottom, 0px));
    padding-bottom: env(safe-area-inset-bottom, 0px);
    background: rgba(16,18,23,.97); border-top: 1px solid rgba(243,239,232,.14);
    box-shadow: 0 -8px 24px rgba(0,0,0,.3); backdrop-filter: blur(10px);
  }
  [data-mobile-app="1"] .tbs-mobile-tab {
    position: relative; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: 4px;
    color: #9aa1ae; font-size: 11px; line-height: 1; text-decoration: none;
    -webkit-tap-highlight-color: transparent; transition: color 150ms ease;
  }
  [data-mobile-app="1"] .tbs-mobile-tab svg { width: 21px; height: 21px; stroke-width: 1.8; }
  [data-mobile-app="1"] .tbs-mobile-tab.is-active { color: #ff6b2c; font-weight: 700; }
  [data-mobile-app="1"] .tbs-mobile-tab.is-active::before {
    content: ""; position: absolute; top: 0; width: 28px; height: 2px;
    background: #ff6b2c; border-radius: 0 0 2px 2px;
  }
  [data-mobile-app="1"] .tbs-mobile-tab:active { opacity: .65; }
}
@media (max-width: 359px) {
  [data-mobile-app="1"] .ip-title { font-size: 26px !important; }
  [data-mobile-app="1"] .tbs-mobile-tab { font-size: 10px; gap: 3px; }
  [data-mobile-app="1"] .tbs-mobile-tab svg { width: 19px; height: 19px; }
  [data-mobile-app="1"] header.tbs-topbar h1 { font-size: 13px; }
}
@media (min-width: 430px) and (max-width: 767px) {
  [data-mobile-app="1"] .tbs-mobile-tabbar { height: calc(68px + env(safe-area-inset-bottom, 0px)); }
  [data-mobile-app="1"] .tbs-mobile-tab { font-size: 12px; }
  [data-mobile-app="1"] .tbs-mobile-tab svg { width: 23px; height: 23px; }
}
@media (max-width: 767px) and (orientation: landscape) {
  [data-mobile-app="1"] .tbs-mobile-tabbar { height: calc(50px + env(safe-area-inset-bottom, 0px)); }
  [data-mobile-app="1"] .tbs-mobile-tab svg { width: 18px; height: 18px; }
  [data-mobile-app="1"] main { padding-bottom: calc(64px + env(safe-area-inset-bottom, 0px)) !important; }
}
`;

function NavLink({ item, onClick }: { item: typeof navItems[0]; onClick?: () => void }) {
  const location = useLocation();
  const active = location.pathname === item.path;
  return (
    <Link
      to={item.path}
      onClick={onClick}
      className={cn(
        'flex items-center gap-3 px-3 py-2.5 rounded text-sm font-medium transition-all duration-150',
        active
          ? 'bg-sidebar-accent text-sidebar-accent-foreground'
          : 'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground'
      )}
    >
      <item.icon className="w-4 h-4 shrink-0" />
      <span>{item.label}</span>
      {active && <ChevronRight className="w-3 h-3 ml-auto opacity-60" />}
    </Link>
  );
}

function SidebarContent({ onNavClick }: { onNavClick?: () => void }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [dlConfig, setDlConfig] = useState<ClientDownloadConfig | null>(null);

  useEffect(() => {
    clientDownloadStore.get().then(cfg => {
      if (cfg.downloadUrl) setDlConfig(cfg);
    });
  }, []);

  return (
    <div className="flex flex-col h-full bg-sidebar">
      {/* Logo */}
      <div className="p-4 border-b border-sidebar-border">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4 text-primary-foreground" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-sidebar-accent-foreground truncate">教师喊话系统</div>
            <div className="text-xs text-sidebar-foreground opacity-70">Teacher Talk</div>
          </div>
        </div>
      </div>

      {/* 导航 */}
      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {navItems.map(item => {
          const role = user?.role || '';
          if (item.headOnly && !['head_teacher', 'admin'].includes(role)) return null;
          // 读书声规则：仅年级级长；看板：管理员/级长/班主任
          if ((item as typeof navItems[0] & { ruleOnly?: boolean }).ruleOnly && role !== 'grade_leader') return null;
          if ((item as typeof navItems[0] & { boardOnly?: boolean }).boardOnly && !['admin', 'grade_leader', 'head_teacher'].includes(role)) return null;
          return <NavLink key={item.path} item={item} onClick={onNavClick} />;
        })}
        {user?.role === 'admin' && (
          <>
            <div className="pt-3 pb-1 px-3">
              <span className="text-xs text-sidebar-foreground opacity-50 font-medium uppercase tracking-wider">管理后台</span>
            </div>
            <Link
              to="/admin/stats"
              onClick={onNavClick}
              className="flex items-center gap-3 px-3 py-2.5 rounded text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all"
            >
              <Settings className="w-4 h-4 shrink-0" />
              <span>进入后台</span>
            </Link>
          </>
        )}
      </nav>

      {/* 用户信息 */}
      <div className="p-3 border-t border-sidebar-border">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="w-full flex items-center gap-3 px-2 py-2 rounded hover:bg-sidebar-accent transition-colors text-left">
              <Avatar className="w-8 h-8 shrink-0">
                <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                  {user?.displayName?.charAt(0) || 'T'}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-sidebar-accent-foreground truncate">{user?.displayName}</div>
                <div className="text-xs text-sidebar-foreground opacity-70 truncate">
                  {user?.role === 'admin' ? '管理员' : user?.role === 'head_teacher' ? '班主任' : user?.role === 'grade_leader' ? (user.managedGrade ? `年级级长·${user.managedGrade}` : '年级级长') : '教师'}
                </div>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-48">
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/profile" className="flex items-center gap-2">
                <UserCircle className="w-4 h-4" />个人中心
              </Link>
            </DropdownMenuItem>
            {dlConfig?.downloadUrl && (
              <DropdownMenuItem asChild>
                <a href={dlConfig.downloadUrl} target="_blank" rel="noopener noreferrer" className="flex items-center gap-2">
                  <MonitorDown className="w-4 h-4" />下载一体机客户端
                </a>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onClick={() => { logout(); navigate('/'); }} className="text-destructive">
              <LogOut className="w-4 h-4 mr-2" />退出登录
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  );
}

export default function TeacherLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const { user } = useAuth();
  const location = useLocation();
  const currentNav = navItems.find(n => n.path === location.pathname);
  // 仅级长 / 班主任 / 科任教师启用手机端 App 壳；管理员与其他角色保持原样。
  const mobileApp = MOBILE_APP_ROLES.includes(user?.role || '');
  const mobileTitle = mobileTabs.find(t => t.path === location.pathname)?.label;

  useEffect(() => {
    if (!user) return;
    inboxStore.unreadCount(user.id).then(setUnreadCount);
  }, [user, location.pathname]);

  return (
    <div className="flex min-h-screen w-full bg-background" data-mobile-app={mobileApp ? '1' : undefined}>
      {/* 桌面侧边栏 */}
      <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-border h-screen sticky top-0 overflow-y-auto">
        <SidebarContent />
      </aside>

      {/* 主内容区 */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* 顶栏 */}
        <header className="h-14 border-b border-border flex items-center px-4 gap-3 tbs-topbar shrink-0">
          {/* 移动端菜单 */}
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden shrink-0 tbs-ghost tbs-mobile-top-hide">
                <Menu className="w-5 h-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-60 bg-sidebar">
              <SidebarContent onNavClick={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>

          <h1 className="text-sm font-semibold text-foreground flex-1 min-w-0 truncate">
            <span className="tbs-desktop-title">{currentNav?.label || '教师喊话系统'}</span>
            {mobileApp && mobileTitle && <span className="tbs-mobile-title">{mobileTitle}</span>}
          </h1>

          {/* 收件箱快捷入口 */}
          <Link to="/teacher/inbox" className="relative shrink-0 p-1.5 tbs-icon-btn tbs-mobile-top-hide">
            <Inbox className="w-4 h-4" />
            {unreadCount > 0 && (
              <span className="absolute -top-0.5 -right-0.5 min-w-[14px] h-[14px] px-0.5 text-[9px] font-bold rounded-full bg-destructive text-destructive-foreground flex items-center justify-center leading-none">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </Link>

          <Badge variant="secondary" className="shrink-0 text-xs tbs-status tbs-mobile-top-hide">
            <div className="w-1.5 h-1.5 rounded-full bg-[hsl(var(--success))] mr-1.5 inline-block" />
            在线
          </Badge>
        </header>

        {/* 页面内容 */}
        <main className="flex-1 min-w-0 overflow-x-hidden p-4 md:p-6">
          {children}
        </main>
      </div>

      {/* 手机端 App 式底部四入口：只在三个教师角色渲染，桌面端由 CSS 隐藏 */}
      {mobileApp && (
        <nav className="tbs-mobile-tabbar" aria-label="手机端快捷入口">
          {mobileTabs.map(tab => (
            <Link
              key={tab.path}
              to={tab.path}
              onClick={() => window.scrollTo(0, 0)}
              className={cn('tbs-mobile-tab', location.pathname === tab.path && 'is-active')}
            >
              <tab.icon />
              <span>{tab.label}</span>
            </Link>
          ))}
        </nav>
      )}
      {mobileApp && <style>{MOBILE_APP_CSS}</style>}
    </div>
  );
}
