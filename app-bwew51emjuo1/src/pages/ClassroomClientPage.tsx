import React, { useState, useEffect, useRef, useCallback } from 'react';
import { classroomStore, announcementStore, configStore, remoteCommandStore, applyAnnouncementPatch, applyRemoteCommandPatch, processScheduledMessages } from '@/services/store';
import { supabase } from '@/db/supabase';
import type { Message, Announcement } from '@/types/types';

// ── 本地存储 key（localStorage 持久化，浏览器重启/刷新后无需重新绑定）──────
const STORAGE_KEY = 'classroom_device_token';

// ── 工具：Web Speech API TTS ───────────────────────────────────────────────
function speak(text: string, priority: string = 'normal') {
  if (!('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utter = new SpeechSynthesisUtterance(text);
  utter.lang = 'zh-CN';
  utter.rate = priority === 'critical' ? 0.82 : 0.9;
  utter.pitch = priority === 'critical' ? 1.2 : 1.0;
  utter.volume = 1;
  window.speechSynthesis.speak(utter);
}

// ── 工具：系统桌面通知（Web Notifications API）────────────────────────────
async function requestNotifPermission(): Promise<boolean> {
  if (!('Notification' in window)) return false;
  if (Notification.permission === 'granted') return true;
  if (Notification.permission === 'denied') return false;
  const result = await Notification.requestPermission();
  return result === 'granted';
}

function sendDesktopNotif(item: NotifItem) {
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  const priorityPrefix: Record<string, string> = {
    normal: '📢 通知',
    urgent: '❗ 紧急消息',
    critical: '⚠️ 特急消息',
  };
  const title = priorityPrefix[item.priority] ?? '📢 通知';
  const body  = item.isAnnouncement
    ? `【${item.title}】${item.content}`
    : `${item.senderName}：${item.content}`;
  const notif = new Notification(title, {
    body,
    icon: '/favicon.ico',
    requireInteraction: item.priority === 'critical', // 特急消息不自动消失
    silent: true, // TTS 已处理音频，避免双重提示音
    tag: item.id, // 相同 id 的通知自动合并去重
  });
  // 点击通知时聚焦回浏览器窗口
  notif.onclick = () => { window.focus(); notif.close(); };
}

// ── 消息通知条目 ───────────────────────────────────────────────────────────
interface NotifItem {
  id: string;
  content: string;
  priority: string;
  senderName: string;
  type: string;
  mediaUrl?: string;
  sentAt?: string;
  isAnnouncement?: boolean;
  title?: string;
}

// ──────────────────────────────────────────────────────────────────────────
// 设备绑定界面
// ──────────────────────────────────────────────────────────────────────────
function BindScreen({ onBound }: { onBound: (token: string) => void }) {
  const [token, setToken] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleBind = async () => {
    const t = token.trim();
    if (!t) { setError('请输入设备令牌'); return; }
    setLoading(true);
    setError('');
    try {
      const { data } = await supabase
        .from('classrooms')
        .select('id, name, device_token')
        .eq('device_token', t)
        .maybeSingle();
      if (!data) {
        setError('设备令牌无效，请联系管理员核实');
        setLoading(false);
        return;
      }
      sessionStorage.setItem(STORAGE_KEY, t);
      localStorage.setItem(STORAGE_KEY, t);
      onBound(t);
    } catch {
      setError('网络连接异常，请检查网络后重试');
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0f1117] flex items-center justify-center p-6">
      <div className="w-full max-w-sm">
        {/* Logo */}
        <div className="flex flex-col items-center mb-10">
          <div className="w-16 h-16 rounded-2xl bg-[#1d3461] flex items-center justify-center mb-4 shadow-lg">
            <svg className="w-8 h-8 text-blue-400" fill="none" stroke="currentColor" strokeWidth={1.8} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
            </svg>
          </div>
          <h1 className="text-xl font-bold text-white">教师喊话系统</h1>
          <p className="text-sm text-slate-400 mt-1">一体机客户端</p>
        </div>

        {/* 绑定卡片 */}
        <div className="bg-[#1a1d27] border border-slate-700 rounded-xl p-6 shadow-xl">
          <h2 className="text-base font-semibold text-white mb-1">设备绑定</h2>
          <p className="text-xs text-slate-400 mb-5">请输入管理员提供的设备令牌完成绑定</p>

          <div className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1.5">设备令牌</label>
              <input
                type="text"
                value={token}
                onChange={e => { setToken(e.target.value); setError(''); }}
                onKeyDown={e => e.key === 'Enter' && handleBind()}
                placeholder="粘贴或输入设备令牌"
                className="w-full bg-[#0f1117] border border-slate-600 text-white text-sm rounded-lg px-3 py-2.5 placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                autoFocus
              />
              {error && <p className="text-red-400 text-xs mt-1.5">{error}</p>}
            </div>

            <button
              onClick={handleBind}
              disabled={loading}
              className="w-full bg-blue-600 hover:bg-blue-500 disabled:opacity-60 text-white text-sm font-medium rounded-lg py-2.5 transition-colors"
            >
              {loading ? '验证中...' : '绑定并进入'}
            </button>
          </div>
        </div>

        <p className="text-xs text-slate-600 mt-4 text-center">
          设备令牌可在管理后台 → 教室管理 → 对应教室中复制
        </p>
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// 普通消息 —— 底部全宽横幅弹窗（大字、清晰、适合大屏一体机）
// ──────────────────────────────────────────────────────────────────────────
function CornerNotif({ item, onClose }: { item: NotifItem; onClose: () => void }) {
  const DURATION = 12000;
  useEffect(() => {
    const t = setTimeout(onClose, DURATION);
    return () => clearTimeout(t);
  }, [onClose]);

  const isUrgent = item.priority === 'urgent';
  const accentColor = isUrgent ? 'bg-orange-500' : 'bg-blue-600';
  const borderTop  = isUrgent ? 'border-t-4 border-orange-500' : 'border-t-4 border-blue-500';
  const badgeText  = isUrgent ? '紧急' : (item.isAnnouncement ? '公告' : '通知');

  return (
    <div className={`pointer-events-auto w-full bg-[#12151f]/95 backdrop-blur-sm ${borderTop} shadow-2xl animate-slide-up`}>
      {/* 顶部信息行 */}
      <div className="flex items-center gap-3 px-8 pt-5 pb-2">
        <span className={`${accentColor} text-white text-sm font-bold px-3 py-1 rounded-full shrink-0`}>
          {badgeText}
        </span>
        <span className="text-slate-300 text-lg font-medium flex-1 min-w-0 truncate">
          {item.isAnnouncement ? item.title : `来自 ${item.senderName}`}
        </span>
        <button
          onClick={onClose}
          className="shrink-0 text-slate-400 hover:text-white text-3xl leading-none w-10 h-10 flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors"
        >
          ×
        </button>
      </div>

      {/* 消息正文——超大字体 */}
      <div className="px-8 pb-4">
        <p className="text-white text-3xl font-bold leading-snug tracking-wide">
          {item.content}
        </p>
        {item.mediaUrl && item.type === 'image' && (
          <img src={item.mediaUrl} alt="" className="mt-3 rounded-xl max-h-48 w-auto border border-slate-700" />
        )}
      </div>

      {/* 进度条 */}
      <div className="h-1 bg-slate-800 overflow-hidden">
        <div className="h-full bg-blue-500 animate-shrink-bar" />
      </div>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// 特急/紧急全屏弹窗（超大字体，一体机大屏清晰可见）
// ──────────────────────────────────────────────────────────────────────────
function FullscreenAlert({ item, onClose }: { item: NotifItem; onClose: () => void }) {
  const isCritical = item.priority === 'critical';

  useEffect(() => {
    const t = setTimeout(onClose, isCritical ? 30000 : 20000);
    return () => clearTimeout(t);
  }, [onClose, isCritical]);

  return (
    <div className={`fixed inset-0 z-50 flex flex-col items-center justify-center ${isCritical ? 'animate-critical-flash' : 'bg-[#1a0a00]'}`}>
      {/* 优先级标签 */}
      <div className={`inline-flex items-center gap-3 px-8 py-3 rounded-full text-2xl font-black mb-10 tracking-widest ${isCritical ? 'bg-red-600 text-white' : 'bg-orange-500 text-white'}`}>
        <span className="w-4 h-4 rounded-full bg-white animate-pulse inline-block" />
        {isCritical ? '⚠ 特急消息' : '❗ 紧急消息'}
      </div>

      {/* 消息正文——极大字体 */}
      <p className="text-white text-6xl font-black leading-tight tracking-wide text-center max-w-[90vw] px-8 text-balance">
        {item.content}
      </p>

      {/* 图片 */}
      {item.mediaUrl && item.type === 'image' && (
        <img src={item.mediaUrl} alt="" className="mt-10 rounded-2xl max-h-64 mx-auto shadow-2xl border border-white/20" />
      )}

      {/* 发送人 */}
      <p className="text-white/50 text-xl mt-10 tracking-wide">
        {item.isAnnouncement ? `系统公告：${item.title}` : `发自 ${item.senderName}`}
      </p>

      {/* 关闭按钮 */}
      <button
        onClick={onClose}
        className="mt-10 border-2 border-white/40 text-white/70 hover:text-white hover:border-white text-xl px-12 py-4 rounded-2xl transition-colors tracking-widest font-medium"
      >
        我已知晓
      </button>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// 主客户端界面
// ──────────────────────────────────────────────────────────────────────────
function ClientMain({ token, onReset }: { token: string; onReset: () => void }) {
  const [classroom, setClassroom] = useState<ReturnType<typeof classroomStore.getAll>[0] | null>(null);
  const [recentMessages, setRecentMessages] = useState<Message[]>([]);
  const [recentAnnouncements, setRecentAnnouncements] = useState<Announcement[]>([]);
  const [cornerNotifs, setCornerNotifs] = useState<NotifItem[]>([]);
  const [fullscreenAlert, setFullscreenAlert] = useState<NotifItem | null>(null);
  const [now, setNow] = useState(new Date());
  const [lastPollAt, setLastPollAt] = useState<Date | null>(null);
  const [todayCount, setTodayCount] = useState(0);
  const [ttsSupported] = useState(() => 'speechSynthesis' in window);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [desktopNotifGranted, setDesktopNotifGranted] = useState(
    () => 'Notification' in window && Notification.permission === 'granted'
  );
  // 解绑验证对话框
  const [unbindOpen, setUnbindOpen] = useState(false);
  const [unbindToken, setUnbindToken] = useState('');
  const [unbindError, setUnbindError] = useState('');

  // 解绑验证逻辑：输入本机令牌与绑定令牌一致才可解绑（大小写不敏感）
  const handleUnbind = () => {
    if (!unbindToken.trim()) { setUnbindError('请输入设备令牌'); return; }
    if (unbindToken.trim().toLowerCase() !== token.toLowerCase()) {
      setUnbindError('令牌不正确，请输入本机绑定时使用的设备令牌');
      return;
    }
    sessionStorage.removeItem(STORAGE_KEY);
    localStorage.removeItem(STORAGE_KEY);
    onReset();
  };

  // 启动时从数据库加载教室信息
  useEffect(() => {
    supabase.from('classrooms').select('*').eq('device_token', token).maybeSingle().then(({ data }) => {
      if (data) {
        setClassroom({
          id: data.id, name: data.name, school: data.school || '',
          deviceToken: data.device_token,
          isOnline: data.is_online, lastHeartbeat: data.last_heartbeat || '',
          clientVersion: data.client_version, createdBy: data.created_by,
          groupIds: data.group_ids || [], createdAt: data.created_at,
          status: data.status || 'active',
        });
      }
    });
  }, [token]);

  // 已展示过的消息id集合，避免重复播报
  const shownIds = useRef<Set<string>>(new Set());
  // 通知队列（依次播报）
  const notifQueue = useRef<NotifItem[]>([]);
  const processingQueue = useRef(false);

  // 时钟
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  // 初始化桌面通知权限（首次进入主界面时请求）
  useEffect(() => {
    requestNotifPermission().then(granted => setDesktopNotifGranted(granted));
  }, []);

  // 全屏变化监听
  useEffect(() => {
    const handler = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', handler);
    return () => document.removeEventListener('fullscreenchange', handler);
  }, []);

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen().catch(() => {});
    } else {
      document.exitFullscreen().catch(() => {});
    }
  };

  // 处理通知队列（依次展示/播报，避免并发）
  // ⚠️ 关键顺序：先更新 UI 状态（同步），再延迟 150ms 播音（等 React 渲染完成后）
  const processQueue = useCallback(() => {
    if (processingQueue.current || notifQueue.current.length === 0) return;
    processingQueue.current = true;
    const item = notifQueue.current.shift()!;

    if (item.priority === 'critical' || item.priority === 'urgent') {
      // 先显示全屏弹窗，150ms 后再播音，确保弹窗先于声音出现
      setFullscreenAlert(item);
      setTimeout(() => speak(item.content, item.priority), 150);
    } else {
      // 先显示角落通知，150ms 后再播音
      setCornerNotifs(prev => [...prev.slice(-2), item]);
      setTimeout(() => {
        speak(item.content, item.priority);
        // 播音开始后 3 秒继续处理下一条
        setTimeout(() => {
          processingQueue.current = false;
          processQueue();
        }, 3000);
      }, 150);
    }
  }, []);

  const pushNotif = useCallback((item: NotifItem) => {
    // 同时发送系统桌面通知（全局置顶，切换标签/最小化时也可见）
    sendDesktopNotif(item);
    notifQueue.current.push(item);
    processQueue();
  }, [processQueue]);

  const handleAlertClose = useCallback(() => {
    setFullscreenAlert(null);
    processingQueue.current = false;
    processQueue();
  }, [processQueue]);

  // ──────────────────────────────────────────────────────────────────────
  // 核心逻辑：直接从 Supabase 查询消息（绕过内存缓存，保证数据实时性）
  // ──────────────────────────────────────────────────────────────────────
  const fetchAndProcessMessages = useCallback(async (classroomId: string) => {
    try {
      // 直接查询该教室的所有已发送消息
      const { data, error } = await supabase
        .from('messages')
        .select('*')
        .contains('classroom_ids', [classroomId])
        .in('status', ['sent', 'recalled'])
        .is('deleted_at', null)
        .order('sent_at', { ascending: false, nullsFirst: false })
        .limit(50);

      if (error || !data) return;

      const msgs: Message[] = data.map(r => ({
        id: r.id as string,
        senderId: r.sender_id as string,
        senderName: r.sender_name as string,
        classroomIds: Array.isArray(r.classroom_ids) ? r.classroom_ids as string[] : [],
        classroomNames: Array.isArray(r.classroom_names) ? r.classroom_names as string[] : [],
        content: r.content as string,
        type: (r.type as Message['type']) || 'text',
        mediaUrl: r.media_url as string | undefined,
        priority: (r.priority as Message['priority']) || 'normal',
        status: (r.status as Message['status']) || 'sent',
        scheduledAt: r.scheduled_at as string | undefined,
        sentAt: r.sent_at as string | undefined,
        readBy: Array.isArray(r.read_by) ? r.read_by as string[] : [],
        groupId: r.group_id as string | undefined,
        createdAt: r.created_at as string,
        encrypted: (r.encrypted as boolean) || false,
      }));

      // 处理未读新消息（TTS + 通知）
      const unread = msgs
        .filter(m => m.status === 'sent' && !m.readBy.includes(classroomId))
        .sort((a, b) => new Date(a.sentAt || a.createdAt).getTime() - new Date(b.sentAt || b.createdAt).getTime());

      for (const msg of unread) {
        if (!shownIds.current.has(msg.id)) {
          shownIds.current.add(msg.id);
          // 标记为已读（直接写数据库）
          const newReadBy = [...msg.readBy, classroomId];
          supabase.from('messages').update({ read_by: newReadBy }).eq('id', msg.id).then();
          pushNotif({ id: msg.id, content: msg.content, priority: msg.priority, senderName: msg.senderName, type: msg.type, mediaUrl: msg.mediaUrl, sentAt: msg.sentAt });
        }
      }

      // 撤回检测
      msgs.filter(m => m.status === 'recalled').forEach(m => {
        if (shownIds.current.has(m.id) && !shownIds.current.has(m.id + '_recalled')) {
          shownIds.current.add(m.id + '_recalled');
          notifQueue.current = notifQueue.current.filter(n => n.id !== m.id);
          setCornerNotifs(prev => prev.filter(n => n.id !== m.id));
          setFullscreenAlert(prev => prev?.id === m.id ? null : prev);
          speak('消息已撤回', 'normal');
        }
      });

      // 更新消息列表 + 今日统计（只显示已发送的）
      const sent = msgs
        .filter(m => m.status === 'sent')
        .sort((a, b) => new Date(b.sentAt || b.createdAt).getTime() - new Date(a.sentAt || a.createdAt).getTime());
      const todayStr = new Date().toDateString();
      const todayTotal = sent.filter(m => m.sentAt && new Date(m.sentAt).toDateString() === todayStr).length;
      setRecentMessages(sent.slice(0, 10));
      setTodayCount(todayTotal);
      setLastPollAt(new Date());
    } catch {
      // 网络异常时静默处理，等待下次轮询
    }
  }, [pushNotif]);

  const processAnnouncements = useCallback(() => {
    const annos = announcementStore.getAll().filter(a => a.status === 'published');
    annos.forEach(a => {
      const aKey = 'anno_' + a.id;
      if (!shownIds.current.has(aKey)) {
        shownIds.current.add(aKey);
        pushNotif({ id: aKey, content: a.content, priority: 'normal', senderName: '系统', type: 'text', isAnnouncement: true, title: a.title });
      }
    });
    const allAnnos = [...annos]
      .sort((a, b) => new Date(b.publishedAt || b.createdAt).getTime() - new Date(a.publishedAt || a.createdAt).getTime())
      .slice(0, 3);
    setRecentAnnouncements(allAnnos);
  }, [pushNotif]);

  // 心跳 + Supabase Realtime 实时监听
  useEffect(() => {
    if (!classroom) return;
    const classroomId = classroom.id;

    // 立即初始化：先提升到期定时消息（串行 await），再拉取消息
    // 注意：async IIFE 保证 processScheduledMessages 完全完成后才 fetch
    (async () => {
      const promoted = await processScheduledMessages();
      // 若有消息刚被提升，给 DB 额外 400ms 确保写入完全可见
      if (promoted > 0) await new Promise(r => setTimeout(r, 400));
      fetchAndProcessMessages(classroomId);
    })();
    processAnnouncements();

    // 心跳定时器
    const heartbeat = () => {
      classroomStore.updateHeartbeat(classroomId);
      // 同时刷新教室状态到界面
      supabase.from('classrooms').select('*').eq('id', classroomId).maybeSingle().then(({ data }) => {
        if (data) setClassroom({
          id: data.id, name: data.name, school: data.school || '',
          deviceToken: data.device_token,
          isOnline: data.is_online, lastHeartbeat: data.last_heartbeat || '',
          clientVersion: data.client_version, createdBy: data.created_by,
          groupIds: data.group_ids || [], createdAt: data.created_at,
          status: data.status || 'active',
        });
      });
    };
    heartbeat();
    const cfg = configStore.get();
    const hbInterval = setInterval(heartbeat, (cfg.heartbeatIntervalSeconds || 30) * 1000);

    // 轮询定时器：每30秒重新查询一次消息，防止 Realtime 断连漏消息；
    // 先调 Edge Function 处理到期定时消息（服务端权限，可靠），等待400ms确保DB可见再拉取
    const pollInterval = setInterval(async () => {
      const promoted = await processScheduledMessages();
      if (promoted > 0) {
        // 给 DB 400ms 确保写入对后续读取完全可见
        await new Promise(r => setTimeout(r, 400));
      }
      fetchAndProcessMessages(classroomId);
    }, 30000);

    // Supabase Realtime 监听 messages / announcements / remote_commands
    const channel = supabase
      .channel(`classroom-${classroomId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'messages' }, () => {
        // 收到变更事件直接重新查询，不依赖 payload 格式
        fetchAndProcessMessages(classroomId);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'announcements' }, payload => {
        const row = (payload.new && Object.keys(payload.new).length > 0 ? payload.new : payload.old) as Record<string, unknown>;
        applyAnnouncementPatch(row, payload.eventType as 'INSERT' | 'UPDATE' | 'DELETE');
        processAnnouncements();
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'remote_commands' }, payload => {
        const row = (payload.new && Object.keys(payload.new).length > 0 ? payload.new : payload.old) as Record<string, unknown>;
        applyRemoteCommandPatch(row, payload.eventType as 'INSERT' | 'UPDATE' | 'DELETE');
        // 检测 restart 指令
        const cmds = remoteCommandStore.getAll().filter(
          cmd => cmd.classroomId === classroomId && cmd.command === 'restart' && cmd.status === 'pending'
        );
        if (cmds.length > 0) {
          cmds.forEach(cmd => remoteCommandStore.save({ ...cmd, status: 'success' }));
          window.location.reload();
        }
      })
      .subscribe();

    return () => {
      clearInterval(hbInterval);
      clearInterval(pollInterval);
      supabase.removeChannel(channel);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroom?.id, token, fetchAndProcessMessages, processAnnouncements]);

  const timeStr = now.toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  const dateStr = now.toLocaleDateString('zh-CN', { year: 'numeric', month: 'long', day: 'numeric', weekday: 'long' });

  const priorityLabel: Record<string, string> = { normal: '普通', urgent: '紧急', critical: '特急' };
  const priorityColor: Record<string, string> = {
    normal: 'text-slate-400',
    urgent: 'text-orange-400',
    critical: 'text-red-400',
  };

  return (
    <div className="min-h-screen bg-[#0a0d14] text-white flex flex-col select-none">
      {/* 全屏弹窗 */}
      {fullscreenAlert && <FullscreenAlert item={fullscreenAlert} onClose={handleAlertClose} />}

      {/* 顶部通知横幅层（header 正下方） */}
      <div className="fixed top-[73px] left-0 right-0 z-40 flex flex-col pointer-events-none">
        {cornerNotifs.map(item => (
          <CornerNotif
            key={item.id}
            item={item}
            onClose={() => setCornerNotifs(prev => prev.filter(n => n.id !== item.id))}
          />
        ))}
      </div>

      {/* 顶部状态栏 */}
      <header className="flex items-center justify-between px-8 py-4 border-b border-slate-800 bg-[#0f1117]">
        <div className="flex items-center gap-4">
          <div className="w-10 h-10 rounded-xl bg-blue-600 flex items-center justify-center shrink-0">
            <svg className="w-6 h-6 text-white" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
              <path strokeLinecap="round" strokeLinejoin="round" d="M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z" />
            </svg>
          </div>
          <div>
            <div className="text-xl font-bold leading-tight">{classroom?.name || '未知教室'}</div>
            <div className="flex items-center gap-2 mt-0.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse inline-block" />
              <span className="text-sm text-emerald-400 font-medium">在线</span>
            </div>
          </div>
        </div>

        <div className="text-center hidden md:block">
          <div className="text-3xl font-mono font-bold tracking-widest text-white">{timeStr}</div>
          <div className="text-sm text-slate-400 mt-1">{dateStr}</div>
        </div>

        <div className="flex items-center gap-3">
          {!ttsSupported && (
            <span className="text-sm text-yellow-500 border border-yellow-700 px-3 py-1 rounded-lg">语音不支持</span>
          )}
          {/* 桌面通知权限状态 */}
          {desktopNotifGranted ? (
            <span className="hidden md:flex items-center gap-1.5 text-sm text-emerald-400 border border-emerald-800 px-3 py-1 rounded-lg">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 inline-block" />
              桌面通知已开启
            </span>
          ) : (
            <button
              onClick={() => requestNotifPermission().then(g => setDesktopNotifGranted(g))}
              className="text-sm text-yellow-400 border border-yellow-700 hover:border-yellow-500 px-3 py-1 rounded-lg transition-colors"
            >
              开启桌面通知
            </button>
          )}
          <button
            onClick={toggleFullscreen}
            className="text-slate-300 hover:text-white border border-slate-600 hover:border-slate-400 text-base px-5 py-2 rounded-xl transition-colors font-medium"
          >
            {isFullscreen ? '退出全屏' : '进入全屏'}
          </button>
          <button
            onClick={() => { setUnbindOpen(true); setUnbindToken(''); setUnbindError(''); }}
            className="text-slate-500 hover:text-slate-300 text-base px-3 py-2 rounded-xl transition-colors"
          >
            解绑
          </button>
        </div>
      </header>

      {/* 主内容区 */}
      <main className="flex-1 flex flex-col md:flex-row gap-4 p-4 md:p-6 min-h-0">
        {/* 左：时钟 + 状态（移动端不显示，大屏显示） */}
        <aside className="hidden md:flex flex-col gap-4 w-72 shrink-0">
          {/* 当前时间大卡 */}
          <div className="bg-[#1a1d27] border border-slate-800 rounded-2xl p-4 text-center overflow-hidden">
            <div className="text-4xl font-mono font-bold tracking-wider text-blue-400 truncate">{timeStr}</div>
            <div className="text-sm text-slate-400 mt-2 truncate">{dateStr}</div>
          </div>

          {/* 设备信息 */}
          <div className="bg-[#1a1d27] border border-slate-800 rounded-2xl p-5 space-y-4">
            <div className="text-sm font-semibold text-slate-400 uppercase tracking-wider">设备信息</div>
            <InfoRow label="教室名称" value={classroom?.name || '-'} />
            <InfoRow label="客户端版本" value="Web v1.0" />
            <InfoRow label="在线状态" value="正常" valueClass="text-emerald-400" />
            <InfoRow label="最后心跳" value={classroom?.lastHeartbeat ? new Date(classroom.lastHeartbeat).toLocaleTimeString('zh-CN') : '-'} />
            <InfoRow
              label="上次同步"
              value={lastPollAt ? lastPollAt.toLocaleTimeString('zh-CN') : '等待中...'}
              valueClass={lastPollAt ? 'text-emerald-400' : 'text-yellow-400'}
            />
            {/* 设备令牌：管理员可在此查看用于解绑或核实 */}
            <div className="pt-3 mt-1 border-t border-slate-700/60">
              <div className="flex items-center justify-between gap-2 mb-1">
                <span className="text-xs text-slate-500">设备令牌（解绑凭证）</span>
              </div>
              <code className="block text-xs font-mono text-amber-400 bg-amber-950/40 border border-amber-900/40 rounded-lg px-3 py-2 break-all select-all leading-relaxed">
                {token}
              </code>
            </div>
          </div>          {/* 系统公告 */}
          {recentAnnouncements.length > 0 && (
            <div className="bg-[#1a1d27] border border-blue-900 rounded-2xl p-5 flex-1">
              <div className="text-sm font-semibold text-blue-400 uppercase tracking-wider mb-4">系统公告</div>
              <div className="space-y-3">
                {recentAnnouncements.map(a => (
                  <div key={a.id} className="border-l-2 border-blue-600 pl-3">
                    <p className="text-base font-medium text-white">{a.title}</p>
                    <p className="text-sm text-slate-400 mt-1 line-clamp-2">{a.content}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </aside>

        {/* 右：消息列表 */}
        <section className="flex-1 min-w-0 flex flex-col bg-[#1a1d27] border border-slate-800 rounded-2xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-800 flex items-center justify-between">
            <span className="text-lg font-bold text-white">最近消息</span>
            <div className="flex items-center gap-3">
              <span className="text-sm text-slate-500">今日 <span className="text-slate-300 font-semibold">{todayCount}</span> 条</span>
              <span className="text-sm text-slate-600">|</span>
              <span className="text-sm text-slate-500">共 {recentMessages.length} 条</span>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto">
            {recentMessages.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-48 text-slate-600">
                <svg className="w-14 h-14 mb-4 opacity-30" fill="none" stroke="currentColor" strokeWidth={1.2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z" />
                </svg>
                <span className="text-lg">暂无消息</span>
              </div>
            ) : (
              <div className="divide-y divide-slate-800">
                {recentMessages.map((msg, i) => (
                  <div key={msg.id} className={`px-6 py-5 ${i === 0 ? 'bg-[#1e2235]' : ''}`}>
                    <div className="flex items-start justify-between gap-4">
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-3 mb-2 flex-wrap">
                          <span className={`text-sm font-bold ${priorityColor[msg.priority]}`}>
                            [{priorityLabel[msg.priority]}]
                          </span>
                          <span className="text-base text-slate-300 font-medium">{msg.senderName}</span>
                          <span className="text-sm text-slate-500">
                            {msg.sentAt ? new Date(msg.sentAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }) : ''}
                          </span>
                        </div>
                        <p className="text-xl text-white leading-relaxed font-medium">{msg.content}</p>
                        {msg.mediaUrl && msg.type === 'image' && (
                          <img src={msg.mediaUrl} alt="" className="mt-3 rounded-xl max-h-40 w-auto border border-slate-700" />
                        )}
                      </div>
                      <div className="shrink-0">
                        <span className="text-sm text-emerald-500 bg-emerald-950 border border-emerald-900 px-2.5 py-1 rounded-lg">已读</span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </main>

      {/* 底部提示（预留横幅空间） */}
      <footer className="text-center py-2 text-xs text-slate-700 border-t border-slate-900 shrink-0">
        教师喊话系统 · 一体机网页客户端 · 每5秒自动刷新
      </footer>

      {/* 解绑验证对话框 */}
      {unbindOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm bg-[#1a1d27] border border-slate-700 rounded-2xl shadow-2xl p-6">
            <div className="flex items-center gap-3 mb-5">
              <div className="w-10 h-10 rounded-xl bg-red-900/40 flex items-center justify-center shrink-0">
                <svg className="w-5 h-5 text-red-400" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" d="M12 15v2m-6 4h12a2 2 0 002-2v-6a2 2 0 00-2-2H6a2 2 0 00-2 2v6a2 2 0 002 2zm10-10V7a4 4 0 00-8 0v4h8z" />
                </svg>
              </div>
              <div>
                <h3 className="text-base font-bold text-white">解绑验证</h3>
                <p className="text-xs text-slate-400 mt-0.5">解绑 <span className="text-slate-200">{classroom?.name || '一体机'}</span> 需要验证设备令牌</p>
              </div>
            </div>

            {/* 当前令牌提示 */}
            <div className="mb-4 p-3 bg-[#0f1117] border border-slate-700 rounded-xl">
              <p className="text-xs text-slate-500 mb-1">本机设备令牌（需输入此值确认）</p>
              <code className="text-xs font-mono text-amber-400 break-all select-all leading-relaxed">{token}</code>
            </div>

            <div className="space-y-3">
              <div>
                <label className="block text-xs text-slate-400 mb-1.5">输入设备令牌确认</label>
                <input
                  type="text"
                  value={unbindToken}
                  onChange={e => { setUnbindToken(e.target.value); setUnbindError(''); }}
                  onKeyDown={e => e.key === 'Enter' && handleUnbind()}
                  placeholder="粘贴或输入上方令牌"
                  className="w-full bg-[#0f1117] border border-slate-600 text-white text-sm rounded-lg px-3 py-2.5 placeholder-slate-500 focus:outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500"
                  autoFocus
                />
              </div>
              {unbindError && (
                <p className="text-red-400 text-xs flex items-center gap-1.5">
                  <svg className="w-3.5 h-3.5 shrink-0" fill="currentColor" viewBox="0 0 20 20">
                    <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                  </svg>
                  {unbindError}
                </p>
              )}
            </div>

            <div className="flex gap-3 mt-5">
              <button
                onClick={() => setUnbindOpen(false)}
                className="flex-1 bg-slate-700 hover:bg-slate-600 text-slate-200 text-sm font-medium rounded-xl py-2.5 transition-colors"
              >
                取消
              </button>
              <button
                onClick={handleUnbind}
                className="flex-1 bg-red-700 hover:bg-red-600 text-white text-sm font-medium rounded-xl py-2.5 transition-colors"
              >
                确认解绑
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// 设备信息行组件
function InfoRow({ label, value, valueClass = 'text-slate-300' }: { label: string; value: string; valueClass?: string }) {
  return (
    <div className="flex justify-between items-center text-base">
      <span className="text-slate-500">{label}</span>
      <span className={`font-medium ${valueClass}`}>{value}</span>
    </div>
  );
}

// ──────────────────────────────────────────────────────────────────────────
// 根组件
// ──────────────────────────────────────────────────────────────────────────
export default function ClassroomClientPage() {
  // 优先读 localStorage（持久化），兼容旧 sessionStorage
  const [token, setToken] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY)
  );

  const handleReset = () => {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(STORAGE_KEY);
    setToken(null);
  };

  if (!token) {
    return <BindScreen onBound={t => setToken(t)} />;
  }

  return <ClientMain token={token} onReset={handleReset} />;
}
