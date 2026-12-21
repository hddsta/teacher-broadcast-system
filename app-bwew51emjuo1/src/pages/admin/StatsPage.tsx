import React, { useState, useEffect } from 'react';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';
import { messageStore, userStore, classroomStore, fetchStatsCounters } from '@/services/store';
import type { Message, StatsCounters } from '@/types/types';
import { MessageSquare, Users, School, Wifi, TrendingUp, FileUp, ClipboardList, History } from 'lucide-react';

function getDailyStats(messages: Message[], days: number) {
  const now = Date.now();
  const result: { date: string; count: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(now - i * 86400000);
    const key = d.toLocaleDateString('zh', { month: '2-digit', day: '2-digit' });
    const full = d.toISOString().slice(0, 10);
    const count = messages.filter(m => m.createdAt.startsWith(full)).length;
    result.push({ date: key, count });
  }
  return result;
}

const PIE_COLORS = ['hsl(var(--primary))', 'hsl(var(--warning))', 'hsl(var(--destructive))'];

export default function StatsPage() {
  const [days, setDays] = useState('30');
  const [stats, setStats] = useState({
    msgTotal: 0, userTotal: 0, classroomTotal: 0, onlineCount: 0,
    daily: [] as { date: string; count: number }[],
    typeData: [] as { name: string; value: number }[],
    priorityData: [] as { name: string; value: number }[],
    topClassrooms: [] as { name: string; count: number }[],
    topTeachers: [] as { name: string; count: number }[],
  });
  const [counters, setCounters] = useState<StatsCounters>({
    fileSend: { total: 0, active: 0, deleted: 0 },
    homeworkAssign: { total: 0, active: 0, deleted: 0 },
  });

  useEffect(() => {
    compute(parseInt(days));
    // 累计统计与天数筛选无关，独立读取；口径含已物理删除记录
    fetchStatsCounters().then(setCounters);
  }, [days]);

  function compute(d: number) {
    const messages = messageStore.getAll();
    const users = userStore.getAll();
    const classrooms = classroomStore.getAll();
    const cutoff = new Date(Date.now() - d * 86400000).toISOString();
    const recent = messages.filter(m => m.createdAt >= cutoff);

    const typeMap: Record<string, number> = {};
    const priorityMap: Record<string, number> = {};
    recent.forEach(m => {
      typeMap[m.type] = (typeMap[m.type] || 0) + 1;
      priorityMap[m.priority] = (priorityMap[m.priority] || 0) + 1;
    });

    const classroomCount: Record<string, number> = {};
    recent.forEach(m => m.classroomIds.forEach(cid => classroomCount[cid] = (classroomCount[cid] || 0) + 1));
    const topClassrooms = Object.entries(classroomCount)
      .map(([id, count]) => ({ name: classrooms.find(c => c.id === id)?.name || id, count }))
      .sort((a, b) => b.count - a.count).slice(0, 8);

    const teacherCount: Record<string, number> = {};
    recent.forEach(m => teacherCount[m.senderId] = (teacherCount[m.senderId] || 0) + 1);
    const topTeachers = Object.entries(teacherCount)
      .map(([id, count]) => ({ name: users.find(u => u.id === id)?.displayName || id, count }))
      .sort((a, b) => b.count - a.count).slice(0, 8);

    const typeLabels: Record<string, string> = { text: '文本', image: '图片', video: '视频' };
    const priorityLabels: Record<string, string> = { normal: '普通', urgent: '紧急', critical: '特急' };

    setStats({
      msgTotal: messages.length,
      userTotal: users.filter(u => u.role !== 'admin').length,
      classroomTotal: classrooms.length,
      onlineCount: classrooms.filter(c => c.isOnline).length,
      daily: getDailyStats(recent, Math.min(d, 30)),
      typeData: Object.entries(typeMap).map(([k, v]) => ({ name: typeLabels[k] || k, value: v })),
      priorityData: Object.entries(priorityMap).map(([k, v]) => ({ name: priorityLabels[k] || k, value: v })),
      topClassrooms,
      topTeachers,
    });
  }

  const summaryCards = [
    { label: '消息总数', value: stats.msgTotal, icon: MessageSquare, color: 'text-primary' },
    { label: '教师人数', value: stats.userTotal, icon: Users, color: 'text-purple-500' },
    { label: '教室数量', value: stats.classroomTotal, icon: School, color: 'text-amber-500' },
    { label: '当前在线', value: stats.onlineCount, icon: Wifi, color: 'text-[hsl(var(--success))]' },
  ];

  // 累计类统计：口径含已物理删除记录，主数字为只增不减的累计量
  const cumulativeCards = [
    { label: '文件发送量', value: counters.fileSend.total, icon: FileUp, color: 'text-sky-500', stat: counters.fileSend, unit: '次' },
    { label: '作业布置量', value: counters.homeworkAssign.total, icon: ClipboardList, color: 'text-violet-500', stat: counters.homeworkAssign, unit: '份' },
  ];

  return (
    <AdminLayout>
      <div className="max-w-6xl space-y-6">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">统计报表</h2>
            <p className="text-sm text-muted-foreground mt-0.5">查看系统使用情况和消息统计</p>
          </div>
          <Select value={days} onValueChange={setDays}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="7">近7天</SelectItem>
              <SelectItem value="30">近30天</SelectItem>
              <SelectItem value="90">近90天</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {/* 汇总卡片 */}
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
          {summaryCards.map(s => (
            <Card key={s.label} className="shadow-card h-full">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs text-muted-foreground">{s.label}</p>
                    <p className={`text-2xl font-bold mt-0.5 tabular-nums ${s.color}`}>{s.value}</p>
                  </div>
                  <s.icon className={`w-6 h-6 ${s.color}`} />
                </div>
              </CardContent>
            </Card>
          ))}
          {cumulativeCards.map(s => (
            <Card key={s.label} className="shadow-card h-full border-sky-200/70 dark:border-sky-900/50">
              <CardContent className="p-4">
                <div className="flex items-center justify-between">
                  <div className="min-w-0">
                    <p className="text-xs text-muted-foreground flex items-center gap-1">
                      {s.label}
                      <span className="inline-flex items-center gap-0.5 text-[10px] font-normal text-sky-700 dark:text-sky-300 bg-sky-100 dark:bg-sky-900/40 rounded px-1 py-0.5 whitespace-nowrap" title="计数含已被物理删除的记录，删除不减少累计">
                        <History className="w-2.5 h-2.5" />含已删除
                      </span>
                    </p>
                    <p className={`text-2xl font-bold mt-0.5 tabular-nums ${s.color}`}>
                      {s.value}<span className="text-xs font-normal text-muted-foreground ml-0.5">{s.unit}</span>
                    </p>
                  </div>
                  <s.icon className={`w-6 h-6 shrink-0 ${s.color}`} />
                </div>
                {/* 三段式口径：累计 / 现存 / 已删 */}
                <div className="mt-2 pt-2 border-t border-border/60 flex items-center gap-3 text-[11px] text-muted-foreground tabular-nums">
                  <span>累计 <b className="font-semibold text-foreground">{s.stat.total}</b></span>
                  <span>现存 <b className="font-semibold text-foreground">{s.stat.active}</b></span>
                  <span>已删 <b className="font-semibold text-foreground">{s.stat.deleted}</b></span>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>

        {/* 消息趋势 */}
        <Card className="shadow-card">
          <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold flex items-center gap-2"><TrendingUp className="w-4 h-4" />消息发送趋势</CardTitle></CardHeader>
          <CardContent>
            <div className="w-full min-w-0 overflow-hidden">
              <ResponsiveContainer width="100%" height={220}>
                <LineChart data={stats.daily}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                  <XAxis dataKey="date" tick={{ fontSize: 12 }} />
                  <YAxis tick={{ fontSize: 12 }} />
                  <Tooltip />
                  <Line type="monotone" dataKey="count" name="消息数" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} activeDot={{ r: 4 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {/* 消息类型 */}
          <Card className="shadow-card">
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold">消息类型分布</CardTitle></CardHeader>
            <CardContent>
              <div className="w-full min-w-0 overflow-hidden">
                <ResponsiveContainer width="100%" height={200}>
                  <PieChart>
                    <Pie data={stats.typeData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`} labelLine={false}>
                      {stats.typeData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                    </Pie>
                    <Tooltip />
                    <Legend layout="horizontal" wrapperStyle={{ paddingTop: 8, fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* 优先级分布 */}
          <Card className="shadow-card">
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold">消息优先级分布</CardTitle></CardHeader>
            <CardContent>
              <div className="w-full min-w-0 overflow-hidden">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={stats.priorityData}>
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis dataKey="name" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Bar dataKey="value" name="数量" fill="hsl(var(--primary))" radius={[3, 3, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* 教室活跃度 */}
          <Card className="shadow-card">
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold">教室接收消息排行</CardTitle></CardHeader>
            <CardContent>
              <div className="w-full min-w-0 overflow-hidden">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={stats.topClassrooms} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis type="number" tick={{ fontSize: 12 }} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={70} />
                    <Tooltip />
                    <Bar dataKey="count" name="消息数" fill="hsl(var(--primary))" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          {/* 教师排行 */}
          <Card className="shadow-card">
            <CardHeader className="pb-3"><CardTitle className="text-sm font-semibold">教师发送消息排行</CardTitle></CardHeader>
            <CardContent>
              <div className="w-full min-w-0 overflow-hidden">
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={stats.topTeachers} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" className="stroke-border" />
                    <XAxis type="number" tick={{ fontSize: 12 }} />
                    <YAxis type="category" dataKey="name" tick={{ fontSize: 12 }} width={70} />
                    <Tooltip />
                    <Bar dataKey="count" name="发送数" fill="hsl(var(--chart-2))" radius={[0, 3, 3, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}
