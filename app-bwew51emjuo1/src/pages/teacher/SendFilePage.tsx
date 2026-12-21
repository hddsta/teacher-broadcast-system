import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import TeacherLayout from '@/components/layouts/TeacherLayout';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { fileTransferStore, logStore, genId, getSendableClassrooms } from '@/services/store';
import { useListSelection, ListToolbar, ListPagination, RowCheckbox, DeleteConfirmDialog } from '@/components/common/ListSelection';
import type { Classroom, FileTransfer } from '@/types/types';
import {
  buildStorageKey, formatBytes, getFileRules, validateFile,
  type FileValidationError,
} from '@/lib/file-rules';
import {
  UploadCloud, File as FileIcon, X, AlertTriangle, CheckCircle2,
  RotateCcw, Trash2, Wifi, WifiOff, Send,
} from 'lucide-react';
import { toast } from 'sonner';
import { cn } from '@/lib/utils';

type Phase = 'idle' | 'uploading' | 'success' | 'error';

/**
 * 设计定调：工业实用（与课表设置同源）。暖黑底、发丝边框、等宽字节数，
 * 唯一强调色琥珀 #ff6b2c。记忆点是「传输记录台」——分段进度轨像仪表刻度，
 * 状态用刻度端点与颜色双重表达，不依赖单一色彩传达信息。
 */
export default function SendFilePage() {
  const { user } = useAuth();
  const rules = getFileRules();
  const fileInput = useRef<HTMLInputElement>(null);
  const xhrRef = useRef<XMLHttpRequest | null>(null);

  const [classrooms, setClassrooms] = useState<Classroom[]>([]);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [validation, setValidation] = useState<FileValidationError | null>(null);
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [history, setHistory] = useState<FileTransfer[]>([]);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<string[]>([]);
  const sel = useListSelection(history);

  useEffect(() => {
    // 与发送消息一致：自己创建的 + 被绑定为科任教师的班级（班主任同样适用）
    const reloadClassrooms = () => setClassrooms(getSendableClassrooms(user));
    reloadClassrooms();
    setHistory(fileTransferStore.getMine(user?.id || ''));
    // 科任教师绑定实时变更时，立即刷新可选教室
    window.addEventListener('classroom-bindings-changed', reloadClassrooms);
    return () => window.removeEventListener('classroom-bindings-changed', reloadClassrooms);
  }, [user?.id]);

  useEffect(() => () => xhrRef.current?.abort(), []);

  function pickFile(candidate?: File | null) {
    if (!candidate) return;
    const problem = validateFile(candidate);
    setFile(candidate);
    setValidation(problem);
    setPhase('idle');
    setProgress(0);
    setErrorMsg('');
  }

  function clearFile() {
    setFile(null);
    setValidation(null);
    setPhase('idle');
    setProgress(0);
    setErrorMsg('');
    if (fileInput.current) fileInput.current.value = '';
  }

  async function handleSend() {
    if (selectedIds.size === 0) { toast.error('请至少选择一个教室'); return; }
    if (!file) { toast.error('请先选择要发送的文件'); return; }
    const problem = validateFile(file);
    if (problem) { setValidation(problem); setPhase('error'); setErrorMsg(problem.message); return; }

    setPhase('uploading');
    setProgress(0);
    setErrorMsg('');

    const ids = Array.from(selectedIds);
    const names = ids.map(id => classrooms.find(c => c.id === id)?.name || id);
    const key = buildStorageKey(file.name);
    const objectPath = `/storage/v1/object/files/${encodeURIComponent(key)}`;
    const anonKey = (window as Window & { __LOCAL_CONFIG__?: { supabaseAnonKey?: string } })
      .__LOCAL_CONFIG__?.supabaseAnonKey || 'teacher-shout-local-anon-key';

    try {
      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhrRef.current = xhr;
        xhr.open('PUT', objectPath, true);
        xhr.setRequestHeader('apikey', anonKey);
        xhr.setRequestHeader('Authorization', 'Bearer ' + anonKey);
        xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
        xhr.upload.onprogress = e => {
          if (e.lengthComputable) setProgress(Math.min(99, Math.round(e.loaded / e.total * 100)));
        };
        xhr.onload = () => {
          xhrRef.current = null;
          if (xhr.status >= 200 && xhr.status < 300) { setProgress(100); resolve(); return; }
          let message = `上传失败（HTTP ${xhr.status}）`;
          try {
            const body = JSON.parse(xhr.responseText);
            if (body && body.message) message = body.message;
          } catch (_) { /* 保留默认错误 */ }
          reject(new Error(message));
        };
        xhr.onerror = () => { xhrRef.current = null; reject(new Error('网络连接失败，请检查服务端是否在运行')); };
        xhr.onabort = () => { xhrRef.current = null; reject(new Error('上传已取消')); };
        xhr.send(file);
      });

      const transfer: FileTransfer = {
        id: genId(),
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'application/octet-stream',
        extension: file.name.slice(file.name.lastIndexOf('.') + 1).toLowerCase(),
        storagePath: `files/${key}`,
        publicUrl: `${window.location.origin}/storage/v1/object/public/files/${encodeURIComponent(key)}`,
        senderId: user!.id,
        senderName: user!.displayName,
        classroomIds: ids,
        classroomNames: names,
        status: 'sent',
        receivedBy: [],
        createdAt: new Date().toISOString(),
      };
      await fileTransferStore.save(transfer);
      logStore.add({
        userId: user!.id,
        username: user!.displayName,
        action: '发送文件',
        detail: `向 ${names.join('、')} 发送文件 ${file.name}（${formatBytes(file.size)}）`,
      });
      setHistory(fileTransferStore.getMine(user!.id));
      setPhase('success');
      toast.success(`已发送至 ${ids.length} 个教室`, { description: file.name });
    } catch (e) {
      setPhase('error');
      setErrorMsg((e as Error).message || '上传失败，请稍后重试');
      toast.error('文件发送失败', { description: (e as Error).message });
    }
  }

  const canSend = selectedIds.size > 0 && !!file && !validation && phase !== 'uploading';
  const extLabel = file?.name.includes('.')
    ? file.name.slice(file.name.lastIndexOf('.') + 1).toUpperCase() : 'FILE';

  /** 单条与批量删除共用同一确认提示 */
  function requestDelete(ids: string[]) {
    if (ids.length === 0) return;
    setPendingDelete(ids);
    setConfirmOpen(true);
  }

  async function doDelete() {
    const ids = pendingDelete;
    setConfirmOpen(false);
    setPendingDelete([]);
    if (ids.length === 0) return;
    try {
      await fileTransferStore.removeBulk(ids);
      logStore.add({
        userId: user!.id, username: user!.displayName,
        action: '删除文件记录', detail: `删除 ${ids.length} 条发送记录`,
      });
      setHistory(fileTransferStore.getMine(user?.id || ''));
      sel.clearSelection();
      toast.success(`已删除 ${ids.length} 条记录`);
    } catch (e) { toast.error('删除失败：' + (e as Error).message); }
  }

  return (
    <TeacherLayout>
      <style>{`
        .fb-root { --fb-bg:#151412; --fb-surface:#1b1917; --fb-line:rgba(243,239,232,.11);
          --fb-text:#efeae1; --fb-muted:#948d84; --fb-amber:#ff6b2c; --fb-ok:#86d3a2; --fb-bad:#ff7862;
          --fb-font:"Bahnschrift SemiCondensed","DIN Alternate","Microsoft YaHei",sans-serif;
          color:var(--fb-text); font-family:var(--fb-font); }
        .fb-root .fb-panel { background:var(--fb-bg); border:1px solid var(--fb-line); border-radius:10px;
          box-shadow:0 2px 8px rgba(0,0,0,.24),0 18px 44px rgba(0,0,0,.20); }
        .fb-root .fb-title { font-size:14px; font-weight:600; letter-spacing:.06em; }
        .fb-root .fb-label { font-size:11px; letter-spacing:.16em; color:var(--fb-muted); text-transform:uppercase; }
        .fb-root .fb-drop { border:1px dashed rgba(255,107,44,.42); background:rgba(255,107,44,.03);
          border-radius:8px; min-height:132px; display:flex; flex-direction:column; align-items:center;
          justify-content:center; gap:8px; cursor:pointer; transition:background 180ms ease,border-color 180ms ease,transform 180ms ease; }
        .fb-root .fb-drop:hover,.fb-root .fb-drop.over { background:rgba(255,107,44,.10);
          border-color:var(--fb-amber); transform:translateY(-1px); }
        .fb-root .fb-drop:focus-visible { outline:2px solid var(--fb-amber); outline-offset:3px; }
        .fb-root .fb-manifest { display:grid; grid-template-columns:44px 1fr auto auto; gap:12px; align-items:center;
          border:1px solid var(--fb-line); border-radius:8px; background:var(--fb-surface); padding:12px; }
        .fb-root .fb-ext { width:44px; height:44px; display:flex; align-items:center; justify-content:center;
          border:1px solid rgba(255,107,44,.34); border-radius:6px; color:var(--fb-amber);
          font-family:Consolas,monospace; font-size:11px; font-weight:700; letter-spacing:.04em; }
        .fb-root .fb-track { position:relative; height:10px; border-radius:2px; overflow:hidden;
          background:rgba(243,239,232,.07); border:1px solid var(--fb-line); }
        .fb-root .fb-fill { height:100%; background:var(--fb-amber); transition:width 220ms cubic-bezier(.16,1,.3,1); }
        .fb-root .fb-track::after { content:""; position:absolute; inset:0; pointer-events:none;
          background:repeating-linear-gradient(90deg,transparent 0,transparent calc(6.25% - 1px),rgba(21,20,18,.85) calc(6.25% - 1px),rgba(21,20,18,.85) 6.25%); }
        .fb-root .fb-note { border-left:2px solid var(--fb-bad); background:rgba(255,120,98,.08);
          padding:9px 12px; border-radius:0 5px 5px 0; font-size:12px; color:#ffb3a6; }
        .fb-root .fb-ok { border-left:2px solid var(--fb-ok); background:rgba(134,211,162,.08);
          padding:9px 12px; border-radius:0 5px 5px 0; font-size:12px; color:#a6e2bd; }
        .fb-root .fb-room { display:flex; align-items:center; gap:10px; padding:8px 10px; border-radius:6px;
          border:1px solid transparent; cursor:pointer; transition:border-color 160ms ease,background 160ms ease; }
        .fb-root .fb-room:hover { background:rgba(243,239,232,.04); }
        .fb-root .fb-room.on { border-color:rgba(255,107,44,.34); background:rgba(255,107,44,.07); }
        .fb-root .fb-history { width:100%; border-collapse:collapse; font-size:12px; }
        .fb-root .fb-history th { text-align:left; font-weight:500; color:var(--fb-muted); font-size:10px;
          letter-spacing:.14em; padding:8px 10px; border-bottom:1px solid var(--fb-line); }
        .fb-root .fb-history td { padding:9px 10px; border-bottom:1px solid rgba(243,239,232,.05); }
        .fb-root .fb-history tr:last-child td { border-bottom:0; }
        .fb-root .fb-history th:first-child,.fb-root .fb-history td:first-child { width:34px; padding-right:0; }
        .fb-root .fb-history tr.fb-row-on { background:rgba(255,107,44,.07); }
        .fb-root .fb-num { font-family:Consolas,"Courier New",monospace; font-variant-numeric:tabular-nums; }
        .fb-root .fb-reveal { opacity:0; transform:translateY(12px); animation:fbIn 460ms cubic-bezier(.16,1,.3,1) forwards; }
        .fb-root .fb-reveal:nth-child(2) { animation-delay:70ms; }
        .fb-root .fb-reveal:nth-child(3) { animation-delay:140ms; }
        @keyframes fbIn { to { opacity:1; transform:none; } }
        @media (prefers-reduced-motion:reduce) {
          .fb-root .fb-reveal { opacity:1; transform:none; animation:none; }
          .fb-root .fb-drop,.fb-root .fb-fill,.fb-root .fb-room { transition:none; }
        }
        @media (max-width:900px) { .fb-root .fb-manifest { grid-template-columns:40px 1fr auto; }
          .fb-root .fb-history { display:block; overflow-x:auto; } }
      `}</style>

      <div className="fb-root grid grid-cols-1 lg:grid-cols-3 gap-5 max-w-6xl">
        {/* 教室选择 */}
        <div className="fb-reveal fb-panel p-4 lg:col-span-1">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <div className="fb-title">接收教室</div>
              <div className="fb-label mt-1">Recipients</div>
            </div>
            <div className="flex gap-1">
              <Button variant="ghost" size="sm" className="h-7 text-xs px-2"
                onClick={() => setSelectedIds(new Set(classrooms.map(c => c.id)))}>全选</Button>
              <Button variant="ghost" size="sm" className="h-7 text-xs px-2"
                onClick={() => setSelectedIds(new Set())}>清空</Button>
            </div>
          </div>
          <div className="mt-4 space-y-1 max-h-[420px] overflow-y-auto">
            {classrooms.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">暂无教室，请先添加</p>
            ) : classrooms.map(c => (
              <label key={c.id}
                className={cn('fb-room', selectedIds.has(c.id) && 'on')}>
                <Checkbox checked={selectedIds.has(c.id)}
                  onCheckedChange={() => setSelectedIds(prev => {
                    const next = new Set(prev);
                    next.has(c.id) ? next.delete(c.id) : next.add(c.id);
                    return next;
                  })} />
                <span className="flex-1 min-w-0">
                  <span className="block text-sm truncate">{c.name}</span>
                  <span className="fb-num block text-[10px] text-muted-foreground">v{c.clientVersion || '1.0.0'}</span>
                </span>
                {c.isOnline
                  ? <Wifi className="w-3.5 h-3.5 text-[hsl(var(--success))] shrink-0" />
                  : <WifiOff className="w-3.5 h-3.5 text-muted-foreground shrink-0" />}
              </label>
            ))}
          </div>
          <div className="mt-3 pt-3 border-t border-[var(--fb-line)] text-xs text-muted-foreground">
            已选 <span className="fb-num font-semibold text-[var(--fb-amber)]">{selectedIds.size}</span> 个教室
          </div>
        </div>

        {/* 传输台 */}
        <div className="fb-reveal space-y-4 lg:col-span-2">
          <div className="fb-panel p-4">
            <div className="flex items-center justify-between flex-wrap gap-2">
              <div>
                <div className="fb-title">文件传输台</div>
                <div className="fb-label mt-1">Transfer console</div>
              </div>
              <span className="fb-num text-[10px] px-2 py-1 rounded border border-[var(--fb-line)] text-muted-foreground">
                MAX {Math.round(rules.maxBytes / 1024 / 1024)} MB · 单文件
              </span>
            </div>

            <input
              ref={fileInput}
              type="file"
              className="hidden"
              onChange={e => pickFile(e.target.files?.[0] || null)}
            />

            <div className="mt-4"
              onDragOver={e => { e.preventDefault(); setDragging(true); }}
              onDragLeave={() => setDragging(false)}
              onDrop={e => {
                e.preventDefault(); setDragging(false);
                if (e.dataTransfer.files.length > rules.maxFilesPerSend) {
                  setValidation({ code: 'TOO_MANY', message: `每次只能发送 ${rules.maxFilesPerSend} 个文件` });
                  return;
                }
                pickFile(e.dataTransfer.files[0]);
              }}>
              <button type="button" className={cn('fb-drop w-full', dragging && 'over')}
                onClick={() => fileInput.current?.click()}
                aria-label="选择要发送的文件">
                <UploadCloud className="w-7 h-7 text-[var(--fb-amber)]" strokeWidth={1.4} />
                <span className="text-sm">拖入文件，或点击选择</span>
                <span className="fb-num text-[10px] text-muted-foreground">
                  {rules.allowedExtensions.map(e => '.' + e).join(' · ')}
                </span>
              </button>
            </div>

            {file && (
              <div className="fb-manifest mt-3">
                <div className="fb-ext">{extLabel}</div>
                <div className="min-w-0">
                  <div className="text-sm truncate" title={file.name}>{file.name}</div>
                  <div className="fb-num text-[10px] text-muted-foreground mt-0.5">{formatBytes(file.size)}</div>
                </div>
                <span className={cn('fb-num text-[10px] px-2 py-1 rounded border',
                  validation ? 'border-[var(--fb-bad)] text-[var(--fb-bad)]'
                    : 'border-[var(--fb-ok)] text-[var(--fb-ok)]')}>
                  {validation ? '校验未通过' : '校验通过'}
                </span>
                <button type="button" onClick={clearFile}
                  className="w-8 h-8 flex items-center justify-center rounded hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-[var(--fb-amber)]"
                  aria-label="移除文件">
                  <X className="w-4 h-4 text-muted-foreground" />
                </button>
              </div>
            )}

            {validation && (
              <div className="fb-note mt-3 flex items-start gap-2" role="alert">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{validation.message}</span>
              </div>
            )}

            {phase === 'uploading' && (
              <div className="mt-3">
                <div className="flex justify-between text-[11px] mb-1.5">
                  <span className="text-muted-foreground">正在上传</span>
                  <span className="fb-num text-[var(--fb-amber)]">{progress}%</span>
                </div>
                <div className="fb-track"><div className="fb-fill" style={{ width: `${progress}%` }} /></div>
              </div>
            )}
            {phase === 'success' && (
              <div className="fb-ok mt-3 flex items-center gap-2" role="status">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>发送成功，教室端将自动下载到接收目录</span>
              </div>
            )}
            {phase === 'error' && errorMsg && (
              <div className="fb-note mt-3 flex items-start gap-2" role="alert">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                <span>{errorMsg}</span>
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-[var(--fb-line)] flex items-center justify-between gap-3 flex-wrap">
              <span className="text-xs text-muted-foreground">
                {selectedIds.size === 0 ? '请先选择接收教室' : `将发送至 ${selectedIds.size} 个教室`}
              </span>
              <div className="flex gap-2">
                {phase === 'error' && file && (
                  <Button variant="outline" onClick={handleSend} className="gap-1.5">
                    <RotateCcw className="w-4 h-4" />重试
                  </Button>
                )}
                <Button onClick={handleSend} disabled={!canSend} className="gap-2 min-w-28">
                  {phase === 'uploading'
                    ? <><span className="w-3.5 h-3.5 rounded-full border-2 border-primary-foreground/30 border-t-primary-foreground animate-spin inline-block" />上传中</>
                    : <><Send className="w-4 h-4" />发送文件</>}
                </Button>
              </div>
            </div>
          </div>

          {/* 发送记录 */}
          <div className="fb-panel p-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="fb-title">发送记录</div>
                <div className="fb-label mt-1">Recent transfers</div>
              </div>
              {history.length > 0 && (
                <span className="fb-num text-[10px] text-muted-foreground">{history.length} 条</span>
              )}
            </div>
            {history.length > 0 && (
              <div className="mt-3">
                <ListToolbar
                  selectedCount={sel.selectedCount} allOnPage={sel.allOnPage} someOnPage={sel.someOnPage}
                  pageCount={sel.pageItems.length} onToggleAll={sel.toggleAllOnPage}
                  onClear={sel.clearSelection} onDelete={() => requestDelete(Array.from(sel.selected))}
                />
              </div>
            )}
            {history.length === 0 ? (
              <p className="text-sm text-muted-foreground text-center py-8">暂无发送记录</p>
            ) : (
              <div className="mt-3 overflow-x-auto">
                <table className="fb-history">
                  <thead><tr>
                    <th>
                      <RowCheckbox checked={sel.allOnPage} onChange={sel.toggleAllOnPage} label="全选本页" />
                    </th>
                    <th>文件</th><th>大小</th><th>教室</th><th>接收</th><th>时间</th><th />
                  </tr></thead>
                  <tbody>
                    {sel.pageItems.map(f => (
                      <tr key={f.id} className={sel.selected.has(f.id) ? 'fb-row-on' : ''}>
                        <td>
                          <RowCheckbox checked={sel.selected.has(f.id)} onChange={() => sel.toggleOne(f.id)} label={`选择 ${f.fileName}`} />
                        </td>
                        <td className="max-w-[220px] truncate" title={f.fileName}>
                          <span className="inline-flex items-center gap-1.5">
                            <FileIcon className="w-3.5 h-3.5 text-muted-foreground shrink-0" />
                            {f.fileName}
                          </span>
                        </td>
                        <td className="fb-num text-muted-foreground">{formatBytes(f.fileSize)}</td>
                        <td className="fb-num">{f.classroomIds.length}</td>
                        <td className="fb-num text-muted-foreground">{f.receivedBy.length}/{f.classroomIds.length}</td>
                        <td className="fb-num text-muted-foreground">
                          {new Date(f.createdAt).toLocaleString('zh-CN', { month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })}
                        </td>
                        <td>
                          <button type="button" onClick={() => requestDelete([f.id])}
                            className="w-7 h-7 flex items-center justify-center rounded hover:bg-white/5" aria-label="删除记录">
                            <Trash2 className="w-3.5 h-3.5 text-muted-foreground" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            <ListPagination
              total={sel.total} page={sel.page} pageSize={sel.pageSize} totalPages={sel.totalPages}
              onPageChange={sel.setPage} onPageSizeChange={sel.setPageSize}
            />
          </div>
        </div>
      </div>

      <DeleteConfirmDialog
        open={confirmOpen} onOpenChange={setConfirmOpen} count={pendingDelete.length}
        onConfirm={doDelete}
        description={`确定删除选中的 ${pendingDelete.length} 条发送记录吗？删除后不可恢复，教室端已下载的文件不受影响。`}
      />
    </TeacherLayout>
  );
}
