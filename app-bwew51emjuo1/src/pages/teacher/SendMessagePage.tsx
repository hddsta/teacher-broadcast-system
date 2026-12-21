import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import IndustrialShell from '@/components/layouts/IndustrialShell';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Label } from '@/components/ui/label';
import { Checkbox } from '@/components/ui/checkbox';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import {
  classroomGroupStore, messageGroupStore, templateStore,
  messageStore, configStore, logStore, genId, getSendableClassrooms, isGradeLeaderClassroom
} from '@/services/store';
import type { Classroom, ClassroomGroup, Message, MessageGroup, MessageTemplate } from '@/types/types';
import { Send, Clock, Wifi, WifiOff, CheckCircle, ChevronDown, ChevronUp, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function SendMessagePage() {
  const { user } = useAuth();
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [cgroups, setCGroups] = useState<ClassroomGroup[]>([]);
  const [mgroups, setMGroups] = useState<MessageGroup[]>([]);
  const [templates, setTemplates] = useState<MessageTemplate[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [content, setContent] = useState('');
  const [priority, setPriority] = useState<'urgent' | 'critical'>('urgent');
  const [msgGroupId, setMsgGroupId] = useState<string>('');
  const [isScheduled, setIsScheduled] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');
  const [sending, setSending] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [lastSentId, setLastSentId] = useState<string | null>(null);
  const rateLimitRef = useRef<number[]>([]);

  useEffect(() => {
    refresh();
    // 科任教师绑定实时变更时，立即刷新可选教室，无需手动刷新页面
    const onChange = () => refresh();
    window.addEventListener('classroom-bindings-changed', onChange);
    return () => window.removeEventListener('classroom-bindings-changed', onChange);
  }, []);

  // 年级级长：统一判断本校 + 本年级教室（兼容教室年级/学校为空的旧数据）
  const isMyGradeClassroom = (c: Classroom) => isGradeLeaderClassroom(user, c);

  function refresh() {
    // 统一权限：自己创建的 + 被绑定为科任教师的班级（班主任同样适用）；管理员全部、级长含本年级
    const mine: Classroom[] = getSendableClassrooms(user);
    setClassrooms(mine);
    // 教室分组：只展示包含本人教室的分组
    const myIds = new Set(mine.map(c => c.id));
    const myCGroups = classroomGroupStore.getAll().filter(g => g.classroomIds.some(id => myIds.has(id)));
    setCGroups(myCGroups);
    setMGroups(messageGroupStore.getAll().filter(g => g.createdBy === user?.id));
    setTemplates(templateStore.getAll().filter(t => t.createdBy === user?.id));
  }

  const toggleClassroom = (id: string) => {
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const selectGroup = (groupId: string) => {
    const group = cgroups.find(g => g.id === groupId);
    if (!group) return;
    setSelectedIds(prev => {
      const next = new Set(prev);
      // 只加入当前用户名下的教室（classrooms 已按权限过滤）
      group.classroomIds.forEach(id => {
        if (classrooms.some(c => c.id === id)) next.add(id);
      });
      return next;
    });
  };

  const selectAll = () => setSelectedIds(new Set(classrooms.map(c => c.id)));
  const clearAll = () => setSelectedIds(new Set());
  // 年级级长：一键全选本校本年级教室
  const selectMyGrade = () => {
    if (user?.role !== 'grade_leader') return;
    setSelectedIds(new Set(classrooms.filter(isMyGradeClassroom).map(c => c.id)));
  };

  const handleSend = async () => {
    if (selectedIds.size === 0) { toast.error('请至少选择一个教室'); return; }
    if (!content.trim()) { toast.error('消息内容不能为空'); return; }
    if (isScheduled && !scheduledAt) { toast.error('请选择定时发送时间'); return; }
    if (isScheduled && new Date(scheduledAt) <= new Date()) { toast.error('定时发送时间不能早于当前时间'); return; }

    // 频率限制
    const config = configStore.get();
    const now = Date.now();
    rateLimitRef.current = rateLimitRef.current.filter(t => now - t < 60000);
    if (user?.role !== 'admin' && rateLimitRef.current.length >= config.rateLimitPerMinute) {
      toast.error('发送频率过快，请稍后再试');
      return;
    }

    setSending(true);
    const ids = Array.from(selectedIds);
    const names = ids.map(id => classrooms.find(c => c.id === id)?.name || id);
    const auditEnabled = config.auditModeEnabled;
    const status = auditEnabled ? 'pending_audit' : (isScheduled ? 'pending' : 'sent');

    const msg: Message = {
      id: genId(),
      senderId: user!.id,
      senderName: user!.displayName,
      classroomIds: ids,
      classroomNames: names,
      content: content.trim(),
      type: 'text',
      priority,
      status,
      scheduledAt: isScheduled ? new Date(scheduledAt).toISOString() : undefined,
      sentAt: (!isScheduled && !auditEnabled) ? new Date().toISOString() : undefined,
      readBy: [],
      groupId: msgGroupId || undefined,
      createdAt: new Date().toISOString(),
      encrypted: config.encryptionEnabled,
    };

    messageStore.save(msg);
    rateLimitRef.current.push(now);
    logStore.add({
      userId: user!.id,
      username: user!.displayName,
      action: '发送消息',
      detail: `向 ${names.join('、')} 发送${priority === 'critical' ? '特急' : priority === 'urgent' ? '紧急' : ''}消息`,
    });

    setLastSentId(msg.id);
    setSending(false);
    setContent('');
    setSelectedIds(new Set());
    setIsScheduled(false);
    setScheduledAt('');
    setPriority('urgent');
    setMsgGroupId('');

    if (auditEnabled) {
      toast.info('消息已提交审核，等待管理员审批');
    } else if (isScheduled) {
      toast.success('定时消息已设置');
    } else {
      toast.success('消息发送成功');
    }
  };

  const priorityTone = { urgent: 'amber', critical: 'bad' };

  return (
    <TeacherLayout>
      <IndustrialShell
        kicker="Send Message / Broadcast Console"
        title="消 息 发 送"
        sub="选择接收教室并编写消息，支持紧急/特急优先级与定时发送。消息将实时推送到教室一体机客户端。"
        right={<><Send size={15} />已选 <b>{selectedIds.size}</b> 个教室</>}
      >
        <div className="ip-grid main-side">
          {/* 左侧：教室选择 */}
          <section className="ip-panel ip-reveal">
            <div className="ip-panel-head">
              <span className="ip-index">01</span>
              <span className="ip-panel-title">接收教室</span>
              <div className="flex gap-1.5 ml-auto">
                {user?.role === 'grade_leader' && <button className="ip-btn" onClick={selectMyGrade} style={{ minHeight: 30, padding: '0 10px' }}>全选本年级</button>}
                <button className="ip-btn" onClick={selectAll} style={{ minHeight: 30, padding: '0 10px' }}>全选</button>
                <button className="ip-btn" onClick={clearAll} style={{ minHeight: 30, padding: '0 10px' }}>清空</button>
              </div>
            </div>
            <div className="ip-panel-body">
              {cgroups.length > 0 && (
                <div className="flex flex-wrap gap-1.5 mb-3">
                  {cgroups.map(g => <button key={g.id} className="ip-tag amber" onClick={() => selectGroup(g.id)} style={{ cursor: 'pointer' }}>{g.name}</button>)}
                </div>
              )}
              <div className="space-y-1 max-h-80 overflow-y-auto">
                {classrooms.length === 0 ? (
                  <p className="text-sm text-center py-6" style={{ color: 'var(--ip-muted)' }}>暂无教室，请先添加</p>
                ) : classrooms.map(c => (
                  <label key={c.id} className={cn('ip-row', selectedIds.has(c.id) && 'on')} style={{ cursor: 'pointer' }}>
                    <Checkbox checked={selectedIds.has(c.id)} onCheckedChange={() => toggleClassroom(c.id)} />
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">{c.name}</div>
                      <div className="ip-num text-xs" style={{ color: 'var(--ip-muted)' }}>v{c.clientVersion}</div>
                    </div>
                    {c.isOnline
                      ? <Wifi className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ip-ok)' }} />
                      : <WifiOff className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--ip-muted)' }} />}
                  </label>
                ))}
              </div>
              <div className="mt-3 pt-3 border-t text-xs" style={{ color: 'var(--ip-muted)', borderColor: 'var(--ip-line)' }}>
                已选 <span className="ip-num font-semibold" style={{ color: 'var(--ip-accent)' }}>{selectedIds.size}</span> 个教室
              </div>
            </div>
          </section>

          {/* 右侧：消息编辑 */}
          <section className="ip-panel ip-reveal">
            <div className="ip-panel-head">
              <span className="ip-index">02</span>
              <span className="ip-panel-title">编写消息</span>
              <span className="ip-panel-note">{content.length} 字</span>
            </div>
            <div className="ip-panel-body space-y-4">
              {/* 模板选择 */}
              {templates.length > 0 && (
                <div>
                  <button className="ip-btn" onClick={() => setShowTemplates(!showTemplates)}>
                    <FileText className="w-3.5 h-3.5" />使用模板
                    {showTemplates ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                  </button>
                  {showTemplates && (
                    <div className="mt-2 grid grid-cols-1 md:grid-cols-2 gap-1.5 p-3" style={{ border: '1px solid var(--ip-line)', background: 'var(--ip-surface)' }}>
                      {templates.map(t => (
                        <button key={t.id} onClick={() => { setContent(t.content); setShowTemplates(false); }}
                          className="text-left p-2 text-xs transition-colors ip-row">
                          <div className="font-medium truncate">{t.name}</div>
                          <div className="line-clamp-1 mt-0.5" style={{ color: 'var(--ip-muted)' }}>{t.content}</div>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {/* 消息内容 */}
              <div className="ip-field">
                <div className="ip-label">消息内容</div>
                <textarea className="ip-textarea" placeholder="请输入要发送给教室的消息内容..." value={content} onChange={e => setContent(e.target.value)} rows={5} />
              </div>

              {/* 设置行 */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="ip-field">
                  <div className="ip-label">优先级</div>
                  <Select value={priority} onValueChange={val => setPriority(val as typeof priority)}>
                    <SelectTrigger className="ip-select"><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="urgent">紧急</SelectItem><SelectItem value="critical">特急</SelectItem></SelectContent>
                  </Select>
                </div>
                <div className="ip-field">
                  <div className="ip-label">消息分组（可选）</div>
                  <Select value={msgGroupId || 'none'} onValueChange={val => setMsgGroupId(val === 'none' ? '' : val)}>
                    <SelectTrigger className="ip-select"><SelectValue placeholder="不分组" /></SelectTrigger>
                    <SelectContent><SelectItem value="none">不分组</SelectItem>{mgroups.map(g => <SelectItem key={g.id} value={g.id}>{g.name}</SelectItem>)}</SelectContent>
                  </Select>
                </div>
              </div>

              {/* 定时发送 */}
              <div className="flex items-start gap-3 p-3" style={{ border: '1px solid var(--ip-line)', background: 'var(--ip-surface)' }}>
                <Checkbox id="scheduled" checked={isScheduled} onCheckedChange={v => setIsScheduled(!!v)} className="mt-0.5" />
                <div className="flex-1 min-w-0">
                  <label htmlFor="scheduled" className="text-sm font-medium cursor-pointer flex items-center gap-1.5"><Clock className="w-3.5 h-3.5" />定时发送</label>
                  {isScheduled && (
                    <input type="datetime-local" className="ip-input mt-2" style={{ width: 240 }} value={scheduledAt} onChange={e => setScheduledAt(e.target.value)} min={new Date(Date.now() + 60000).toISOString().slice(0, 16)} />
                  )}
                </div>
              </div>

              {/* 预览 & 发送 */}
              <div className={cn('ip-tag', priorityTone[priority])} style={{ display: 'flex', padding: '10px 12px' }}>
                <span className="font-medium">{priority === 'critical' ? '特急消息' : '紧急消息'}：</span>
                一体机将{priority === 'critical' ? '全屏闪烁' : '全屏'}展示此消息
              </div>

              <div className="flex items-center justify-between pt-1">
                <div className="text-xs" style={{ color: 'var(--ip-muted)' }}>
                  {selectedIds.size > 0 ? `将发送至 ${selectedIds.size} 个教室` : '请先选择教室'}
                </div>
                <button className="ip-primary" onClick={handleSend} disabled={sending || selectedIds.size === 0 || !content.trim()}>
                  {sending ? <><span className="w-3.5 h-3.5 rounded-full border-2 border-black/30 border-t-black animate-spin inline-block" />发送中</> : <><Send className="w-4 h-4" />发送消息</>}
                </button>
              </div>

              {lastSentId && (
                <div className="flex items-center gap-2 text-sm" style={{ color: 'var(--ip-ok)' }}>
                  <CheckCircle className="w-4 h-4" /><span>上条消息发送成功</span>
                </div>
              )}
            </div>
          </section>
        </div>
      </IndustrialShell>
    </TeacherLayout>
  );
}
