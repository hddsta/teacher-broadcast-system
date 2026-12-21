import React, { useState, useEffect } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import { messageStore, deleteAuditStore, logStore } from '@/services/store';
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ShieldAlert } from 'lucide-react';
import { toast } from 'sonner';

interface HardDeleteDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ids: string[];
  // 删除范围描述（写入审计日志）
  scope?: string;
  onSuccess?: () => void;
}

// 安全验证口令：必须手动输入「删除」才能执行物理删除
const CONFIRM_WORD = '删除';

/**
 * 彻底删除（物理删除）确认对话框
 * 仅系统管理员使用：二次确认 + 安全验证（输入口令）+ 物理删除 + 写入删除审计日志
 */
export default function HardDeleteDialog({ open, onOpenChange, ids, scope = '', onSuccess }: HardDeleteDialogProps) {
  const { user } = useAuth();
  const [confirmText, setConfirmText] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!open) { setConfirmText(''); setLoading(false); }
  }, [open]);

  const verified = confirmText.trim() === CONFIRM_WORD;
  const canConfirm = verified && !loading;

  const handleConfirm = async () => {
    if (!verified || loading) return;
    setLoading(true);
    // 物理删除：等待服务端确认
    const ok = await messageStore.deleteBulk(ids);
    if (!ok) {
      toast.error('彻底删除失败，请检查网络后重试');
      setLoading(false);
      return;
    }
    // 写入删除审计日志（操作人、操作时间、删除范围、删除方式）
    await deleteAuditStore.add({
      operatorId: user?.id || '',
      operatorName: user?.displayName || '',
      deletedCount: ids.length,
      messageIds: ids,
      scope: scope || `彻底删除 ${ids.length} 条消息记录`,
    });
    logStore.add({
      userId: user?.id || '',
      username: user?.displayName || '',
      action: '彻底删除消息',
      detail: `物理删除 ${ids.length} 条消息记录${scope ? `（${scope}）` : ''}`,
    });
    toast.success(`已彻底删除 ${ids.length} 条消息记录`);
    setLoading(false);
    onOpenChange(false);
    onSuccess?.();
  };

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-[calc(100%-2rem)] md:max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2 text-destructive">
            <ShieldAlert className="w-5 h-5 shrink-0" />彻底删除（物理删除）
          </AlertDialogTitle>
          <AlertDialogDescription asChild>
            <div className="space-y-2 text-sm">
              <p className="text-pretty">
                即将永久删除 <strong>{ids.length}</strong> 条消息记录。该操作为物理删除，数据将从数据库彻底移除且
                <strong className="text-destructive">不可恢复</strong>，系统将自动生成删除审计日志。
              </p>
              {scope && <p className="text-muted-foreground">删除范围：{scope}</p>}
              <p className="text-muted-foreground">请在下方输入「<strong className="text-foreground">{CONFIRM_WORD}</strong>」以确认并授权本次操作。</p>
            </div>
          </AlertDialogDescription>
        </AlertDialogHeader>
        <div className="py-1">
          <Input
            value={confirmText}
            onChange={e => setConfirmText(e.target.value)}
            placeholder={`输入「${CONFIRM_WORD}」确认`}
            autoFocus
            className="px-3"
          />
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={loading}>取消</AlertDialogCancel>
          <Button
            onClick={handleConfirm}
            disabled={!canConfirm}
            className="bg-destructive hover:bg-destructive/90 text-destructive-foreground"
          >
            {loading ? '删除中...' : '确认彻底删除'}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
