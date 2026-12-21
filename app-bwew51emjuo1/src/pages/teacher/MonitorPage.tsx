import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import IndustrialShell from '@/components/layouts/IndustrialShell';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { classroomStore, getVisibleClassrooms } from '@/services/store';
import type { Classroom } from '@/types/types';
import { Wifi, WifiOff, Search, RefreshCw, Monitor } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export default function MonitorPage() {
  const { user } = useAuth();
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [search, setSearch] = useState('');
  const [lastRefresh, setLastRefresh] = useState(new Date());

  useEffect(() => {
    poll();
    // 每 30s 从数据库拉取最新心跳；每 10s 按本地心跳即时重算在线状态（离线可及时反映，无需等待后端回收）
    const refreshTimer = setInterval(poll, 30000);
    const tickTimer = setInterval(load, 10000);
    // 科任教师绑定变化后即时刷新可见教室
    const onChange = () => load();
    window.addEventListener('classroom-bindings-changed', onChange);
    return () => {
      clearInterval(refreshTimer); clearInterval(tickTimer);
      window.removeEventListener('classroom-bindings-changed', onChange);
    };
  }, []);

  async function poll() {
    await classroomStore.refresh();
    load();
    setLastRefresh(new Date());
  }

  function load() {
    // 统一可见范围：管理员全部；其他教师含被绑定的科任教室、级长管辖教室
    const mine = getVisibleClassrooms(user);
    setClassrooms(mine.sort((a, b) => (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0) || a.name.localeCompare(b.name, 'zh')));
  }

  const filtered = classrooms.filter(c => !search || c.name.includes(search));
  const onlineCount = filtered.filter(c => c.isOnline).length;

  function formatTime(iso: string) {
    if (!iso) return '从未';
    const diff = Date.now() - new Date(iso).getTime();
    if (diff < 60000) return '刚刚';
    if (diff < 3600000) return `${Math.floor(diff / 60000)} 分钟前`;
    if (diff < 86400000) return `${Math.floor(diff / 3600000)} 小时前`;
    return new Date(iso).toLocaleString('zh');
  }

  return (
    <TeacherLayout>
      <IndustrialShell
        kicker="Monitor / Device Status"
        title="一 体 机 监 控"
        sub="实时查看各教室一体机客户端的在线状态与最近心跳，每 30 秒自动从数据库同步一次。"
        right={<><i />在线 <b>{onlineCount}</b> / {filtered.length}</>}
      >
        <div className="ip-grid cols-4">
          {[
            { label: '全部教室', value: filtered.length, cls: '' },
            { label: '在线', value: onlineCount, cls: 'ok' },
            { label: '离线', value: filtered.length - onlineCount, cls: '' },
            { label: '在线率', value: filtered.length ? `${Math.round(onlineCount / filtered.length * 100)}%` : '0%', cls: 'amber' },
          ].map(s => (
            <div key={s.label} className="ip-stat ip-reveal">
              <div className="ip-stat-label">{s.label}</div>
              <div className={cn('ip-stat-value', s.cls)}>{s.value}</div>
            </div>
          ))}
        </div>

        <div className="ip-toolbar">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-4 h-4 pointer-events-none" style={{ color: 'var(--ip-muted)' }} />
            <input className="ip-input pl-9" placeholder="搜索教室..." value={search} onChange={e => setSearch(e.target.value)} />
          </div>
          <button className="ip-btn" onClick={poll}><RefreshCw className="w-3.5 h-3.5" />刷新</button>
          <span className="ip-hint">最后更新 {lastRefresh.toLocaleTimeString('zh')}</span>
        </div>

        <div className="ip-grid cards">
          {filtered.map(c => (
            <section key={c.id} className="ip-panel ip-reveal" style={{ borderLeft: `2px solid ${c.isOnline ? 'var(--ip-ok)' : 'var(--ip-muted)'}` }}>
              <div className="ip-panel-body">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex-1 min-w-0">
                    <div className="font-medium text-sm truncate">{c.name}</div>
                    <div className="flex items-center gap-2 mt-2">
                      <span className={cn('ip-tag', c.isOnline ? 'ok' : '')}><i />{c.isOnline ? '在线' : '离线'}</span>
                      <span className="ip-num text-xs" style={{ color: 'var(--ip-muted)' }}>v{c.clientVersion}</span>
                    </div>
                  </div>
                  {c.isOnline ? <Wifi className="w-5 h-5 shrink-0" style={{ color: 'var(--ip-ok)' }} /> : <WifiOff className="w-5 h-5 shrink-0" style={{ color: 'var(--ip-muted)' }} />}
                </div>
                <div className="mt-3 text-xs space-y-0.5" style={{ color: 'var(--ip-muted)' }}>
                  <div>最后心跳：{formatTime(c.lastHeartbeat)}</div>
                  {c.lastHeartbeat && <div className="ip-num opacity-70">{new Date(c.lastHeartbeat).toLocaleString('zh')}</div>}
                </div>
              </div>
            </section>
          ))}
          {filtered.length === 0 && (
            <div className="ip-panel ip-empty ip-reveal" style={{ gridColumn: '1 / -1' }}>
              <Monitor />
              <p>暂无教室</p>
            </div>
          )}
        </div>
      </IndustrialShell>
    </TeacherLayout>
  );
}
