import React, { useState } from 'react';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { messageStore, logStore, userStore } from '@/services/store';
import { Download, FileText, BarChart2, ClipboardList } from 'lucide-react';
import { toast } from 'sonner';

function downloadCSV(filename: string, rows: (string | number)[][], headers: string[]) {
  const BOM = '\uFEFF';
  const csv = BOM + [headers, ...rows].map(row =>
    row.map(cell => `"${String(cell).replace(/"/g, '""')}"`).join(',')
  ).join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export default function ExportPage() {
  const [msgFrom, setMsgFrom] = useState('');
  const [msgTo, setMsgTo] = useState('');
  const [logFrom, setLogFrom] = useState('');
  const [logTo, setLogTo] = useState('');
  const [exporting, setExporting] = useState<string | null>(null);

  function exportMessages() {
    setExporting('messages');
    let msgs = messageStore.getAll();
    if (msgFrom) msgs = msgs.filter(m => m.createdAt >= msgFrom);
    if (msgTo) msgs = msgs.filter(m => m.createdAt <= msgTo + 'T23:59:59');
    if (msgs.length === 0) { toast.warning('无匹配数据，无法导出'); setExporting(null); return; }
    const rows = msgs.map(m => [
      m.senderName,
      m.classroomNames.join('、'),
      m.content,
      m.type === 'text' ? '文本' : m.type === 'image' ? '图片' : '视频',
      m.priority === 'critical' ? '特急' : m.priority === 'urgent' ? '紧急' : '普通',
      m.status,
      `${m.readBy.length}/${m.classroomIds.length}`,
      new Date(m.createdAt).toLocaleString('zh'),
    ]);
    downloadCSV(`消息记录_${new Date().toISOString().slice(0,10)}.csv`, rows,
      ['发送人', '接收教室', '消息内容', '类型', '优先级', '状态', '已读/总计', '发送时间']);
    toast.success(`导出 ${msgs.length} 条消息记录`);
    setExporting(null);
  }

  function exportLogs() {
    setExporting('logs');
    let logs = logStore.getAll();
    if (logFrom) logs = logs.filter(l => l.createdAt >= logFrom);
    if (logTo) logs = logs.filter(l => l.createdAt <= logTo + 'T23:59:59');
    if (logs.length === 0) { toast.warning('无匹配数据，无法导出'); setExporting(null); return; }
    const rows = logs.map(l => [l.username, l.action, l.detail || '', new Date(l.createdAt).toLocaleString('zh')]);
    downloadCSV(`操作日志_${new Date().toISOString().slice(0,10)}.csv`, rows, ['操作用户', '操作类型', '操作详情', '时间']);
    toast.success(`导出 ${logs.length} 条日志`);
    setExporting(null);
  }

  function exportStats() {
    setExporting('stats');
    const msgs = messageStore.getAll();
    const users = userStore.getAll();
    const teacherCount: Record<string, number> = {};
    msgs.forEach(m => teacherCount[m.senderId] = (teacherCount[m.senderId] || 0) + 1);
    const rows = Object.entries(teacherCount)
      .map(([id, cnt]) => [users.find(u => u.id === id)?.displayName || id, cnt])
      .sort((a, b) => (b[1] as number) - (a[1] as number));
    if (rows.length === 0) { toast.warning('无数据可导出'); setExporting(null); return; }
    downloadCSV(`使用统计_${new Date().toISOString().slice(0,10)}.csv`, rows as (string | number)[][], ['教师', '发送消息数']);
    toast.success('统计报表已导出');
    setExporting(null);
  }

  return (
    <AdminLayout>
      <div className="max-w-3xl space-y-4">
        <div>
          <h2 className="text-base font-semibold">数据导出</h2>
          <p className="text-sm text-muted-foreground mt-0.5">将系统数据导出为 CSV 格式</p>
        </div>

        <div className="grid grid-cols-1 gap-4">
          {/* 消息记录导出 */}
          <Card className="shadow-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <FileText className="w-4 h-4 text-primary" />消息记录导出
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col md:flex-row gap-3">
                <div className="flex-1 space-y-1.5">
                  <Label className="text-sm font-normal">开始日期</Label>
                  <Input type="date" value={msgFrom} onChange={e => setMsgFrom(e.target.value)} />
                </div>
                <div className="flex-1 space-y-1.5">
                  <Label className="text-sm font-normal">结束日期</Label>
                  <Input type="date" value={msgTo} onChange={e => setMsgTo(e.target.value)} />
                </div>
              </div>
              <Button onClick={exportMessages} disabled={exporting === 'messages'} className="gap-2 w-full md:w-auto">
                <Download className="w-4 h-4" />
                {exporting === 'messages' ? '导出中...' : '导出 CSV'}
              </Button>
            </CardContent>
          </Card>

          {/* 统计报表导出 */}
          <Card className="shadow-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <BarChart2 className="w-4 h-4 text-primary" />统计报表导出
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground mb-3">导出教师使用频率统计数据</p>
              <Button onClick={exportStats} disabled={exporting === 'stats'} className="gap-2 w-full md:w-auto">
                <Download className="w-4 h-4" />
                {exporting === 'stats' ? '导出中...' : '导出 CSV'}
              </Button>
            </CardContent>
          </Card>

          {/* 操作日志导出 */}
          <Card className="shadow-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <ClipboardList className="w-4 h-4 text-primary" />操作日志导出
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex flex-col md:flex-row gap-3">
                <div className="flex-1 space-y-1.5">
                  <Label className="text-sm font-normal">开始日期</Label>
                  <Input type="date" value={logFrom} onChange={e => setLogFrom(e.target.value)} />
                </div>
                <div className="flex-1 space-y-1.5">
                  <Label className="text-sm font-normal">结束日期</Label>
                  <Input type="date" value={logTo} onChange={e => setLogTo(e.target.value)} />
                </div>
              </div>
              <Button onClick={exportLogs} disabled={exporting === 'logs'} className="gap-2 w-full md:w-auto">
                <Download className="w-4 h-4" />
                {exporting === 'logs' ? '导出中...' : '导出 CSV'}
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}
