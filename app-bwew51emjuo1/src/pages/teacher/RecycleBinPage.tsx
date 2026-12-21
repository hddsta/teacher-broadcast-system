import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import IndustrialShell from '@/components/layouts/IndustrialShell';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { messageStore } from '@/services/store';
import type { Message } from '@/types/types';
import { RotateCcw, Trash2, AlertTriangle, Inbox } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';
import HardDeleteDialog from '@/components/HardDeleteDialog';

export default function RecycleBinPage() {
  const { user } = useAuth();
  const [messages, setMessages] = useState<Message[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [hardDeleteOpen, setHardDeleteOpen] = useState(false);

  const canViewAll = user?.permissions.includes('view_all_messages') ?? false;
  const canHardDelete = user?.permissions.includes('hard_delete_message') ?? false;

  function load() {
    setLoading(true);
    messageStore.getDeleted({ senderId: user?.id, canViewAll })
      .then(list => setMessages(list))
      .catch(() => toast.error('加载回收站失败'))
      .finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  const toggleSelect = (id: string) => setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => setSelected(selected.size === messages.length ? new Set() : new Set(messages.map(m => m.id)));

  async function restore(ids: string[]) {
    const ok = await messageStore.restoreBulk(ids);
    if (!ok) { toast.error('恢复失败，请重试'); return; }
    toast.success(`已恢复 ${ids.length} 条消息`);
    setSelected(new Set());
    load();
  }

  return (
    <TeacherLayout>
      <IndustrialShell
        kicker="Recycle Bin / Deleted Messages"
        title="回 收 站"
        sub="已删除的消息记录保留在此处，可批量或单条恢复。系统管理员可彻底删除。"
        right={<><Inbox size={15} />待恢复 <b>{messages.length}</b> 条</>}
      >
        {/* 批量操作栏 */}
        {messages.length > 0 && (
          <div className="ip-toolbar">
            <label className="flex items-center gap-2 cursor-pointer text-sm" style={{ color: 'var(--ip-muted)' }}>
              <Checkbox checked={selected.size === messages.length && messages.length > 0} onCheckedChange={toggleAll} />
              全选 ({messages.length})
            </label>
            {selected.size > 0 && (
              <>
                <span className="ip-num text-sm" style={{ color: 'var(--ip-accent)' }}>已选 {selected.size} 条</span>
                <button className="ip-btn" onClick={() => restore(Array.from(selected))}><RotateCcw className="w-3.5 h-3.5" />批量恢复</button>
                {canHardDelete && (
                  <button className="ip-icon danger" title="彻底删除" onClick={() => setHardDeleteOpen(true)}><Trash2 /></button>
                )}
              </>
            )}
            {canHardDelete && <span className="ip-tag bad"><AlertTriangle />管理员可彻底删除</span>}
            <span className="ip-hint">共 {messages.length} 条记录</span>
          </div>
        )}

        {/* 列表 */}
        <div>
          {loading ? (
            <div className="ip-panel ip-empty ip-reveal"><p>加载中...</p></div>
          ) : messages.length === 0 ? (
            <div className="ip-panel ip-empty ip-reveal"><Inbox /><p>回收站为空</p></div>
          ) : messages.map(m => {
            const isSelected = selected.has(m.id);
            return (
              <section key={m.id} className={cn('ip-panel ip-reveal ip-row', isSelected && 'on')}>
                <div className="flex items-start gap-3 w-full">
                  <Checkbox className="mt-0.5 shrink-0" checked={isSelected} onCheckedChange={() => toggleSelect(m.id)} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="ip-tag bad">已删除</span>
                        <span className="text-xs" style={{ color: 'var(--ip-muted)' }}>{m.senderName}</span>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button className="ip-icon" title="恢复" onClick={() => restore([m.id])}><RotateCcw /></button>
                        {canHardDelete && (
                          <button className="ip-icon danger" title="彻底删除" onClick={() => { setSelected(new Set([m.id])); setHardDeleteOpen(true); }}><Trash2 /></button>
                        )}
                      </div>
                    </div>
                    <p className="text-sm mt-2 text-pretty">{m.content}</p>
                    <div className="flex items-center gap-3 mt-2 text-xs flex-wrap ip-num" style={{ color: 'var(--ip-muted)' }}>
                      <span>发送于 {new Date(m.createdAt).toLocaleString('zh')}</span>
                      <span>发至：{m.classroomNames.join('、') || '-'}</span>
                      {m.deletedAt && <span>删除于 {new Date(m.deletedAt).toLocaleString('zh')}</span>}
                    </div>
                  </div>
                </div>
              </section>
            );
          })}
        </div>
      </IndustrialShell>

      <HardDeleteDialog
        open={hardDeleteOpen}
        onOpenChange={setHardDeleteOpen}
        ids={Array.from(selected)}
        scope={`回收站彻底删除 ${selected.size} 条消息记录`}
        onSuccess={() => { setSelected(new Set()); load(); }}
      />
    </TeacherLayout>
  );
}
