import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Checkbox } from '@/components/ui/checkbox';
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from '@/components/ui/alert-dialog';
import { classroomStore, remoteCommandStore, logStore, genId } from '@/services/store';
import type { Classroom } from '@/types/types';
import { RefreshCw, Download, Wifi, WifiOff, Monitor } from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

export default function RemoteControlPage() {
  const { user } = useAuth();
  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [confirmAction, setConfirmAction] = useState<'restart' | 'update' | null>(null);
  const [executing, setExecuting] = useState(false);

  useEffect(() => { load(); }, []);
  function load() {
    setClassrooms(classroomStore.getAll().sort((a, b) => (b.isOnline ? 1 : 0) - (a.isOnline ? 1 : 0) || a.name.localeCompare(b.name, 'zh')));
  }

  const toggle = (id: string) => setSelected(prev => { const n = new Set(prev); n.has(id) ? n.delete(id) : n.add(id); return n; });
  const toggleAll = () => setSelected(selected.size === classrooms.length ? new Set() : new Set(classrooms.map(c => c.id)));

  function executeCommand(action: 'restart' | 'update') {
    const ids = Array.from(selected);
    if (ids.length === 0) { toast.error('请选择教室'); return; }
    const offlineOnes = classrooms.filter(c => ids.includes(c.id) && !c.isOnline);
    if (offlineOnes.length === ids.length) { toast.error('所选教室全部离线，无法执行操作'); return; }
    setConfirmAction(action);
  }

  function handleConfirm() {
    if (!confirmAction) return;
    setExecuting(true);
    const ids = Array.from(selected);
    const onlineIds = ids.filter(id => classrooms.find(c => c.id === id)?.isOnline);
    onlineIds.forEach(cid => {
      remoteCommandStore.save({
        id: genId(), classroomId: cid, classroomName: classrooms.find(c => c.id === cid)?.name || cid, command: confirmAction,
        status: 'pending', createdBy: user!.id, createdAt: new Date().toISOString(),
      });
    });
    logStore.add({
      userId: user!.id, username: user!.displayName,
      action: confirmAction === 'restart' ? '远程重启' : '远程更新',
      detail: `对 ${onlineIds.length} 台教室执行${confirmAction === 'restart' ? '重启' : '更新'}命令`,
    });
    toast.success(`已向 ${onlineIds.length} 台在线教室发送${confirmAction === 'restart' ? '重启' : '更新'}命令`);
    if (offlineCount(ids) > 0) toast.warning(`${offlineCount(ids)} 台离线教室已跳过`);
    setExecuting(false);
    setConfirmAction(null);
    setSelected(new Set());
  }

  const offlineCount = (ids: string[]) => ids.filter(id => !classrooms.find(c => c.id === id)?.isOnline).length;

  return (
    <AdminLayout>
      <div className="max-w-4xl space-y-4">
        <div>
          <h2 className="text-base font-semibold">远程控制</h2>
          <p className="text-sm text-muted-foreground mt-0.5">远程重启或推送更新至教室一体机</p>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <label className="flex items-center gap-2 cursor-pointer">
            <Checkbox checked={selected.size === classrooms.length && classrooms.length > 0} onCheckedChange={toggleAll} />
            <span className="text-sm text-muted-foreground">全选 ({classrooms.length})</span>
          </label>
          {selected.size > 0 && (
            <>
              <span className="text-sm font-medium">已选 {selected.size} 台</span>
              <Button size="sm" variant="outline" onClick={() => executeCommand('restart')} className="gap-1.5 h-8" disabled={executing}>
                <RefreshCw className="w-3.5 h-3.5" />远程重启
              </Button>
              <Button size="sm" variant="outline" onClick={() => executeCommand('update')} className="gap-1.5 h-8" disabled={executing}>
                <Download className="w-3.5 h-3.5" />推送更新
              </Button>
            </>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {classrooms.map(c => (
            <Card key={c.id}
              className={cn('shadow-card cursor-pointer transition-all', selected.has(c.id) ? 'border-primary/30 bg-primary/2' : 'hover:border-border/80')}
              onClick={() => toggle(c.id)}>
              <CardContent className="p-3">
                <div className="flex items-start gap-3">
                  <Checkbox className="mt-0.5 shrink-0" checked={selected.has(c.id)} onCheckedChange={() => toggle(c.id)} onClick={e => e.stopPropagation()} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-medium truncate">{c.name}</span>
                      {c.isOnline ? <Wifi className="w-4 h-4 text-[hsl(var(--success))] shrink-0" /> : <WifiOff className="w-4 h-4 text-muted-foreground shrink-0" />}
                    </div>
                    <div className="flex items-center gap-2 mt-1">
                      <Badge variant="secondary" className={cn('text-xs h-5', c.isOnline ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-300' : '')}>
                        {c.isOnline ? '在线' : '离线'}
                      </Badge>
                      <span className="text-xs text-muted-foreground">v{c.clientVersion}</span>
                    </div>
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
          {classrooms.length === 0 && (
            <div className="col-span-full">
              <Card className="shadow-card">
                <CardContent className="py-12 text-center">
                  <Monitor className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
                  <p className="text-muted-foreground text-sm">暂无教室设备</p>
                </CardContent>
              </Card>
            </div>
          )}
        </div>
      </div>

      <AlertDialog open={!!confirmAction} onOpenChange={open => !open && setConfirmAction(null)}>
        <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
          <AlertDialogHeader>
            <AlertDialogTitle>确认{confirmAction === 'restart' ? '远程重启' : '推送更新'}</AlertDialogTitle>
            <AlertDialogDescription>
              将向已选中的在线教室（共 {Array.from(selected).filter(id => classrooms.find(c => c.id === id)?.isOnline).length} 台）
              发送{confirmAction === 'restart' ? '重启' : '更新'}命令。
              {offlineCount(Array.from(selected)) > 0 && ` ${offlineCount(Array.from(selected))} 台离线教室将跳过。`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>取消</AlertDialogCancel>
            <AlertDialogAction onClick={handleConfirm}>确认执行</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </AdminLayout>
  );
}
