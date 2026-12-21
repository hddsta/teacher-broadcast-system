import React, { useState, useEffect } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger
} from '@/components/ui/dropdown-menu';
import {
  Users, School, MessageSquare, BarChart2, Shield,
  CheckSquare, ClipboardList, Download, Settings,
  Menu, LogOut, ChevronRight, Bell, ArrowLeft, MonitorDown, UserCircle, Inbox, FileText, UsersRound, Trash2, ScrollText, GraduationCap, KeyRound, AudioLines
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { clientDownloadStore, userStore, classroomStore } from '@/services/store';
import type { ClientDownloadConfig } from '@/types/types';

const navItems = [
  { path: '/admin/stats', icon: BarChart2, label: '统计报表', exact: true },
  { path: '/teacher/reading-dashboard', icon: AudioLines, label: '读书声看板' },
  { path: '/admin/users', icon: Users, label: '用户管理' },
  { path: '/admin/schools', icon: GraduationCap, label: '本校与年级' },
  { path: '/admin/classrooms', icon: School, label: '教室管理' },
  { path: '/admin/messages', icon: MessageSquare, label: '消息记录' },
  { path: '/admin/file-transfers', icon: FileText, label: '发送文件记录' },
  { path: '/admin/announcements', icon: Bell, label: '系统公告' },
  { path: '/admin/audit', icon: CheckSquare, label: '消息审核' },
  { path: '/admin/inbox', icon: Inbox, label: '站内消息' },
  { path: '/admin/user-groups', icon: UsersRound, label: '用户分组' },
  { path: '/admin/terms', icon: FileText, label: '用户使用声明' },
  { path: '/admin/permissions', icon: Shield, label: '权限配置' },
  { path: '/admin/logs', icon: ClipboardList, label: '操作日志' },
  { path: '/admin/export', icon: Download, label: '数据导出' },
  { path: '/admin/download-client', icon: MonitorDown, label: '一体机部署' },
  { path: '/admin/config', icon: Settings, label: '系统配置' },
  { path: '/teacher/recycle-bin', icon: Trash2, label: '回收站' },
];

function NavLink({ item, badge, onClick }: { item: typeof navItems[0]; badge?: number; onClick?: () => void }) {
  const location = useLocation();
  const active = item.exact ? location.pathname === item.path : location.pathname === item.path;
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
      <span className="flex-1">{item.label}</span>
      {badge ? (
        <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 text-[10px] rounded-full bg-destructive text-destructive-foreground font-bold">{badge}</span>
      ) : active ? (
        <ChevronRight className="w-3 h-3 opacity-60" />
      ) : null}
    </Link>
  );
}

function SidebarContent({ onNavClick }: { onNavClick?: () => void }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [dlConfig, setDlConfig] = useState<ClientDownloadConfig | null>(null);
  const [pendingUsers, setPendingUsers] = useState(0);
  const [pendingClassrooms, setPendingClassrooms] = useState(0);

  useEffect(() => {
    clientDownloadStore.get().then(cfg => { if (cfg.downloadUrl) setDlConfig(cfg); });
    // 统计待审核数量
    setPendingUsers(userStore.getAll().filter(u => u.status === 'pending').length);
    setPendingClassrooms(classroomStore.getAll().filter(c => c.status === 'pending').length);
  }, []);

  return (
    <div className="flex flex-col h-full bg-sidebar">
      <div className="p-4 border-b border-sidebar-border">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded bg-primary flex items-center justify-center shrink-0">
            <Bell className="w-4 h-4 text-primary-foreground" />
          </div>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-sidebar-accent-foreground truncate">管理员后台</div>
            <div className="text-xs text-sidebar-foreground opacity-70">Admin Console</div>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
        {navItems.map(item => {
          const badge = item.path === '/admin/users' ? pendingUsers
            : item.path === '/admin/classrooms' ? pendingClassrooms
            : undefined;
          return <NavLink key={item.path} item={item} badge={badge} onClick={onNavClick} />;
        })}
        {user?.permissions.includes('view_delete_audit') && (
          <NavLink item={{ path: '/admin/delete-audit', icon: ScrollText, label: '删除审计日志' }} onClick={onNavClick} />
        )}
        {user?.permissions.includes('view_licenses') && (
          <NavLink item={{ path: '/admin/licenses', icon: KeyRound, label: '授权状态' }} onClick={onNavClick} />
        )}
        <div className="pt-3 pb-1 px-3">
          <span className="text-xs text-sidebar-foreground opacity-50 font-medium uppercase tracking-wider">返回</span>
        </div>
        <Link
          to="/teacher/send"
          onClick={onNavClick}
          className="flex items-center gap-3 px-3 py-2.5 rounded text-sm font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-all"
        >
          <ArrowLeft className="w-4 h-4 shrink-0" />
          <span>教师端</span>
        </Link>
      </nav>

      <div className="p-3 border-t border-sidebar-border">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button className="w-full flex items-center gap-3 px-2 py-2 rounded hover:bg-sidebar-accent transition-colors text-left">
              <Avatar className="w-8 h-8 shrink-0">
                <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                  {user?.displayName?.charAt(0) || 'A'}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium text-sidebar-accent-foreground truncate">{user?.displayName}</div>
                <div className="text-xs text-sidebar-foreground opacity-70">系统管理员</div>
              </div>
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="start" className="w-48">
            <DropdownMenuSeparator />
            <DropdownMenuItem asChild>
              <Link to="/profile" onClick={onNavClick} className="flex items-center gap-2">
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

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const currentNav = navItems.find(n => location.pathname === n.path);

  return (
    <div className="flex min-h-screen w-full bg-background">
      <aside className="hidden lg:flex flex-col w-60 shrink-0 border-r border-border h-screen sticky top-0 overflow-y-auto">
        <SidebarContent />
      </aside>

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-14 border-b border-border flex items-center px-4 gap-3 tbs-topbar shrink-0">
          <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
            <SheetTrigger asChild>
              <Button variant="ghost" size="icon" className="lg:hidden shrink-0 tbs-ghost">
                <Menu className="w-5 h-5" />
              </Button>
            </SheetTrigger>
            <SheetContent side="left" className="p-0 w-60 bg-sidebar">
              <SidebarContent onNavClick={() => setMobileOpen(false)} />
            </SheetContent>
          </Sheet>
          <h1 className="text-sm font-semibold text-foreground flex-1 min-w-0 truncate">
            {currentNav?.label || '管理员后台'}
          </h1>
        </header>

        <main className="flex-1 min-w-0 overflow-x-hidden p-4 md:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}

