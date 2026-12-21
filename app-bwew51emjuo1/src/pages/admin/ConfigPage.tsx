import React, { useState } from 'react';
import { useAuth } from '@/contexts/AuthContext';
import AdminLayout from '@/components/layouts/AdminLayout';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import { Separator } from '@/components/ui/separator';
import { configStore, logStore, autoCleanMessages } from '@/services/store';
import { Save, CloudCheck, Trash2 } from 'lucide-react';
import { toast } from 'sonner';

export default function ConfigPage() {
  const { user } = useAuth();
  const [config, setConfig] = useState(configStore.get());
  const [dirty, setDirty] = useState(false);
  const [cleaning, setCleaning] = useState(false);

  function update<K extends keyof typeof config>(key: K, value: typeof config[K]) {
    setConfig(prev => ({ ...prev, [key]: value }));
    setDirty(true);
  }

  function handleSave() {
    configStore.save(config);
    logStore.add({ userId: user!.id, username: user!.displayName, action: '修改配置', detail: '修改系统配置' });
    toast.success('配置已保存');
    setDirty(false);
  }

  async function handleManualClean() {
    if (config.messageRetentionDays <= 0) { toast.warning('请先设置有效的消息保留天数'); return; }
    setCleaning(true);
    try {
      // 先保存最新配置（含 autoCleanEnabled=true 临时用于执行）
      configStore.save({ ...config, autoCleanEnabled: true });
      const count = await autoCleanMessages();
      configStore.save(config); // 恢复原始 autoCleanEnabled 值
      if (count > 0) {
        logStore.add({ userId: user!.id, username: user!.displayName, action: '清理消息', detail: `手动清理 ${config.messageRetentionDays} 天前的消息，共删除 ${count} 条` });
        toast.success(`已清理 ${count} 条过期消息`);
      } else {
        toast.info('没有需要清理的过期消息');
      }
    } finally {
      setCleaning(false);
    }
  }

  const sections = [
    {
      title: '消息设置',
      icon: '💬',
      items: [
        {
          key: 'encryptionEnabled', label: '消息加密传输', desc: '开启后消息在传输过程中加密', type: 'switch' as const,
          value: config.encryptionEnabled, onChange: (v: boolean) => update('encryptionEnabled', v),
        },
        {
          key: 'auditModeEnabled', label: '消息审核模式', desc: '开启后所有消息需管理员审核通过才发送', type: 'switch' as const,
          value: config.auditModeEnabled, onChange: (v: boolean) => update('auditModeEnabled', v),
        },
        {
          key: 'rateLimitPerMinute', label: '每分钟发送频率上限', desc: '教师每分钟最多发送消息数（0为不限）', type: 'number' as const,
          value: config.rateLimitPerMinute, onChange: (v: number) => update('rateLimitPerMinute', v),
        },
        {
          key: 'messageRetentionDays', label: '消息保留天数', desc: '消息记录保留时长（天），超过天数的记录将被自动清理', type: 'number' as const,
          value: config.messageRetentionDays, onChange: (v: number) => update('messageRetentionDays', v),
        },
      ],
    },
    {
      title: '设备设置',
      icon: '🖥️',
      items: [
        {
          key: 'heartbeatIntervalSeconds', label: '心跳检测间隔（秒）', desc: '一体机心跳上报间隔', type: 'number' as const,
          value: config.heartbeatIntervalSeconds, onChange: (v: number) => update('heartbeatIntervalSeconds', v),
        },
      ],
    },
  ];

  return (
    <AdminLayout>
      <div className="max-w-2xl space-y-4">
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h2 className="text-base font-semibold">系统配置</h2>
            <p className="text-sm text-muted-foreground mt-0.5">调整系统全局设置</p>
          </div>
          <Button size="sm" onClick={handleSave} disabled={!dirty} className="gap-1.5">
            <Save className="w-4 h-4" />保存配置
          </Button>
        </div>

        {sections.map(section => (
          <Card key={section.title} className="shadow-card">
            <CardHeader className="pb-3">
              <CardTitle className="text-sm font-semibold flex items-center gap-2">
                <span>{section.icon}</span>{section.title}
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-0 space-y-4">
              {section.items.map((item, i) => (
                <React.Fragment key={item.key}>
                  {i > 0 && <Separator />}
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex-1 min-w-0">
                      <Label className="text-sm font-medium">{item.label}</Label>
                      <p className="text-xs text-muted-foreground mt-0.5">{item.desc}</p>
                    </div>
                    {item.type === 'switch' ? (
                      <Switch checked={item.value as boolean} onCheckedChange={item.onChange as (v: boolean) => void} />
                    ) : (
                      <Input
                        type="number" min={0}
                        value={item.value as number}
                        onChange={e => (item.onChange as (v: number) => void)(parseInt(e.target.value) || 0)}
                        className="w-24 text-right"
                      />
                    )}
                  </div>
                </React.Fragment>
              ))}
            </CardContent>
          </Card>
        ))}

        {/* 定时自动清理 */}
        <Card className="shadow-card">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <Trash2 className="w-4 h-4 text-destructive" />消息自动清理
            </CardTitle>
            <CardDescription className="text-xs mt-1 text-pretty">
              开启后，每次系统初始化时自动删除超过「消息保留天数」的历史记录，释放存储空间。
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0 space-y-4">
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                <Label className="text-sm font-medium">启用定时自动清理</Label>
                <p className="text-xs text-muted-foreground mt-0.5">
                  每次登录系统时，自动删除 {config.messageRetentionDays} 天前的消息
                </p>
              </div>
              <Switch
                checked={config.autoCleanEnabled}
                onCheckedChange={v => update('autoCleanEnabled', v)}
              />
            </div>
            <Separator />
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <p className="text-xs text-muted-foreground flex-1 min-w-0">
                立即手动清理：删除所有超过 <strong>{config.messageRetentionDays}</strong> 天的消息记录（不可恢复）
              </p>
              <Button
                variant="outline"
                size="sm"
                onClick={handleManualClean}
                disabled={cleaning}
                className="shrink-0 gap-1.5 text-destructive hover:text-destructive"
              >
                <Trash2 className="w-3.5 h-3.5" />
                {cleaning ? '清理中...' : '立即清理'}
              </Button>
            </div>
          </CardContent>
        </Card>

        {/* 云端数据说明 */}
        <Card className="shadow-card border-emerald-200 dark:border-emerald-900">
          <CardHeader className="pb-3">
            <CardTitle className="text-sm font-semibold flex items-center gap-2">
              <CloudCheck className="w-4 h-4 text-emerald-500" />云端数据存储
            </CardTitle>
            <CardDescription className="text-xs mt-1">
              所有数据（教室、用户、消息）已存储在云端数据库。教师端与一体机端无论在哪台电脑、哪个浏览器，打开同一网址即可实时同步，无需任何导出/导入操作。
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-0">
            <p className="text-xs text-emerald-600 dark:text-emerald-400 font-medium">
              ✅ 跨设备实时同步已启用 —— 教师发送消息后，一体机毫秒级收到
            </p>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
