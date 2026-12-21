import React, { Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from '@/components/ui/sonner';
import { AuthProvider } from '@/contexts/AuthContext';
import { supabase } from '@/db/supabase';
import {
  initStore, processScheduledMessages, processScheduledHomework, applyClassroomTeacherPatch, classroomTeacherStore,
  applyHomeworkPatch, homeworkStore, applyLicenseGrantPatch, licenseGrantStore,
} from '@/services/store';
import { routes } from './routes';

const SCHEDULED_INTERVAL_MS = 30_000;

const App: React.FC = () => {
  const [ready, setReady] = React.useState(false);

  React.useEffect(() => {
    initStore().then(async () => {
      setReady(true);
      // 启动时立即处理一次到期的定时消息与定时作业
      await processScheduledMessages();
      await processScheduledHomework();
    });
    // 每 30s 定时检查并派发到期消息与定时作业（服务端另有常驻定时器兜底）
    const timer = setInterval(() => {
      processScheduledMessages();
      processScheduledHomework();
    }, SCHEDULED_INTERVAL_MS);
    return () => clearInterval(timer);
  }, []);

  // 教室绑定实时同步：班主任保存/修改科任教师绑定后，已打开的科任教师页面
  // 无需刷新即可拿到最新绑定。DELETE 回执可能无 id，统一重新拉取整表保证准确。
  React.useEffect(() => {
    const channel = supabase
      .channel('teacher-web-bindings')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'classroom_teachers' }, payload => {
        if (payload.eventType === 'DELETE') {
          classroomTeacherStore.refresh();
        } else {
          const row = (payload.new || {}) as Record<string, unknown>;
          if (row && Object.keys(row).length > 0) {
            applyClassroomTeacherPatch(row, payload.eventType as 'INSERT' | 'UPDATE');
          } else {
            classroomTeacherStore.refresh();
          }
        }
        // 通知当前页面重新计算可见教室
        window.dispatchEvent(new CustomEvent('classroom-bindings-changed'));
      })
      .subscribe();
    // 浏览器标签重新聚焦时兜底刷新一次，覆盖 ws 断线期间遗漏的变更
    const onFocus = () => classroomTeacherStore.refresh().then(() =>
      window.dispatchEvent(new CustomEvent('classroom-bindings-changed')));
    window.addEventListener('focus', onFocus);
    return () => {
      supabase.removeChannel(channel);
      window.removeEventListener('focus', onFocus);
    };
  }, []);

  // 作业实时同步：任意教师发布/删除作业后，已打开页面无需刷新即可看到最新作业
  React.useEffect(() => {
    const channel = supabase
      .channel('teacher-web-homework')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'homework' }, payload => {
        if (payload.eventType === 'DELETE') {
          homeworkStore.refresh();
        } else {
          const row = (payload.new || {}) as Record<string, unknown>;
          if (row && Object.keys(row).length > 0) {
            applyHomeworkPatch(row, payload.eventType as 'INSERT' | 'UPDATE');
          } else {
            homeworkStore.refresh();
          }
        }
        window.dispatchEvent(new CustomEvent('homework-changed'));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  // 授权信息台账实时同步：管理员新增/编辑授权项后，其他后台页面无需刷新即可看到最新台账
  React.useEffect(() => {
    const channel = supabase
      .channel('admin-web-license-grants')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'license_grants' }, payload => {
        if (payload.eventType === 'DELETE') {
          licenseGrantStore.refresh();
        } else {
          const row = (payload.new || {}) as Record<string, unknown>;
          if (row && Object.keys(row).length > 0) {
            applyLicenseGrantPatch(row, payload.eventType as 'INSERT' | 'UPDATE');
          } else {
            licenseGrantStore.refresh();
          }
        }
        window.dispatchEvent(new CustomEvent('license-grants-changed'));
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);

  return (
    <AuthProvider>
      <Router>
        {!ready ? (
          <div className="min-h-screen bg-background flex items-center justify-center">
            <div className="flex flex-col items-center gap-3">
              <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
              <p className="text-sm text-muted-foreground">正在连接数据库...</p>
            </div>
          </div>
        ) : (
          <Suspense fallback={
            <div className="min-h-screen bg-background flex items-center justify-center">
              <div className="w-8 h-8 border-2 border-primary border-t-transparent rounded-full animate-spin" />
            </div>
          }>
            <Routes>
              {routes.map((route) => (
                <Route key={route.path} path={route.path} element={<route.component />} />
              ))}
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        )}
        <Toaster richColors position="top-right" />
      </Router>
    </AuthProvider>
  );
};

export default App;
