import React from 'react';

/**
 * 工业实用风格外壳 —— 与「作业布置 / 课表设置 / 发送文件」同源。
 *
 * 设计定调（Direction Lock）
 * - 受众：教师后台的使用者；目的：让所有后台页呈现一致的仪表盘质感。
 * - 调性：Industrial / utilitarian，暖黑底、发丝边框、等宽数字、单一琥珀强调色 #ff6b2c。
 * - 记忆点：顶部超大展示标题 + 等宽大字距 kicker + 左侧琥珀竖条 + 双径向渐变氛围层。
 * - 约束：仅改视觉外壳，页面功能逻辑由 children 原样承载；自动套用 dark 令牌。
 *
 * 页面用法：
 *   <IndustrialShell kicker="Message / Send Console" title="消 息 发 送" sub="说明文字" right={<...>}>
 *     ...页面内容（用 ix-panel / ix-btn 等类名）...
 *   </IndustrialShell>
 */
interface IndustrialShellProps {
  kicker: string;
  title: string;
  sub?: string;
  right?: React.ReactNode;
  children: React.ReactNode;
  maxWidth?: number;
}

const CSS = `
.ip-app {
  --ip-bg:#12141a; --ip-surface:#1a1d25; --ip-surface-2:#20242e;
  --ip-text:#f3efe8; --ip-muted:#9aa1ae; --ip-line:rgba(243,239,232,.12);
  --ip-accent:#ff6b2c; --ip-accent-soft:rgba(255,107,44,.14);
  --ip-ok:#86d3a2; --ip-bad:#ff7862; --ip-violet:#5e5ce6;
  --ip-display:"Bahnschrift SemiCondensed","DIN Alternate","Microsoft YaHei",sans-serif;
  --ip-body:"Microsoft YaHei","PingFang SC",sans-serif;
  --ip-mono:Consolas,"SFMono-Regular","Courier New",monospace;
  --ip-ease:cubic-bezier(.16,1,.3,1);
  position:relative; min-height:100%; padding:28px 30px 40px; overflow:hidden;
  background:
    radial-gradient(60rem 36rem at 8% -12%, rgba(255,107,44,.16), transparent 62%),
    radial-gradient(46rem 34rem at 108% 4%, rgba(94,92,230,.12), transparent 58%),
    var(--ip-bg);
  color:var(--ip-text); font-family:var(--ip-body);
}
.ip-app::before {
  content:""; position:absolute; inset:0; pointer-events:none; opacity:.045;
  background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}
.ip-app::after {
  content:""; position:absolute; top:0; left:0; width:4px; height:100%;
  background:linear-gradient(180deg,var(--ip-accent),transparent 42%);
}
.ip-inner { position:relative; z-index:1; margin:0 auto; }
.ip-head { display:flex; align-items:flex-end; justify-content:space-between; gap:24px; flex-wrap:wrap; border-bottom:1px solid var(--ip-line); padding-bottom:22px; }
.ip-kicker { font-family:var(--ip-mono); font-size:11px; letter-spacing:.28em; color:var(--ip-accent); text-transform:uppercase; margin-bottom:6px; }
.ip-title { font-family:var(--ip-display); font-size:clamp(34px,4vw,60px); line-height:.98; letter-spacing:-.035em; font-weight:700; margin:0; }
.ip-sub { color:var(--ip-muted); font-size:13px; margin-top:12px; line-height:1.7; letter-spacing:.02em; max-width:900px; }
.ip-right { display:inline-flex; align-items:center; gap:9px; font-family:var(--ip-mono); font-size:12px; letter-spacing:.1em; padding:9px 14px; border:1px solid var(--ip-line); background:rgba(0,0,0,.18); white-space:nowrap; }
.ip-right b { color:var(--ip-accent); font-size:15px; }
.ip-right i { width:7px; height:7px; border-radius:50%; background:var(--ip-ok); display:inline-block; }

.ip-grid { display:grid; gap:18px; margin-top:26px; }
.ip-grid.cols-2 { grid-template-columns:repeat(2,minmax(0,1fr)); }
.ip-grid.cols-3 { grid-template-columns:repeat(3,minmax(0,1fr)); }
.ip-grid.cols-4 { grid-template-columns:repeat(4,minmax(0,1fr)); }
.ip-grid.main-side { grid-template-columns:minmax(0,1.05fr) minmax(0,.95fr); }
.ip-grid.cards { grid-template-columns:repeat(auto-fill,minmax(240px,1fr)); }
@media (max-width:1080px){ .ip-grid.cols-4{grid-template-columns:repeat(2,minmax(0,1fr));} .ip-grid.main-side,.ip-grid.cols-3{grid-template-columns:1fr;} }
@media (max-width:640px){ .ip-grid.cols-2,.ip-grid.cols-4{grid-template-columns:1fr;} }

.ip-panel { border:1px solid var(--ip-line); background:rgba(18,20,26,.72); backdrop-filter:blur(8px); }
.ip-panel + .ip-panel { margin-top:18px; }
.ip-panel-head { display:flex; align-items:center; gap:14px; padding:15px 18px; border-bottom:1px solid var(--ip-line); flex-wrap:wrap; }
.ip-index { font-family:var(--ip-mono); font-size:11px; letter-spacing:.14em; color:var(--ip-accent); border:1px solid var(--ip-accent); padding:4px 8px; }
.ip-panel-title { font-family:var(--ip-display); font-size:19px; font-weight:700; letter-spacing:.04em; }
.ip-panel-note { font-size:12px; color:var(--ip-muted); margin-left:auto; }
.ip-panel-body { padding:18px; }

.ip-btn { min-height:42px; padding:0 20px; background:transparent; color:var(--ip-muted); border:1px solid var(--ip-line); font-size:13px; font-family:var(--ip-body); cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:7px; transition:color 160ms ease,border-color 160ms ease,background 160ms ease; }
.ip-btn:hover:not(:disabled) { color:var(--ip-text); border-color:var(--ip-muted); background:rgba(255,255,255,.04); }
.ip-icon { width:32px; height:32px; min-height:0; padding:0; background:transparent; color:var(--ip-muted); border:1px solid var(--ip-line); cursor:pointer; display:inline-flex; align-items:center; justify-content:center; transition:color 160ms ease,border-color 160ms ease,background 160ms ease; }
.ip-icon:hover { color:var(--ip-accent); border-color:var(--ip-accent); background:rgba(255,107,44,.08); }
.ip-icon.danger:hover { color:var(--ip-bad); border-color:var(--ip-bad); background:rgba(255,120,98,.08); }
.ip-icon svg { width:14px; height:14px; }
.ip-primary { min-height:44px; padding:0 26px; background:var(--ip-accent); border:1px solid var(--ip-accent); color:#1a1208; font-weight:800; font-size:13px; letter-spacing:.06em; font-family:var(--ip-body); cursor:pointer; display:inline-flex; align-items:center; justify-content:center; gap:8px; transition:filter 160ms ease,transform 160ms ease; }
.ip-primary:hover:not(:disabled) { filter:brightness(1.12); transform:translateY(-1px); }
.ip-primary:disabled { opacity:.5; cursor:not-allowed; }
.ip-toolbar { display:flex; align-items:center; gap:10px; flex-wrap:wrap; margin:22px 0; }
.ip-hint { margin-left:auto; font-family:var(--ip-mono); font-size:11px; color:var(--ip-muted); letter-spacing:.04em; }

.ip-field { margin-bottom:16px; }
.ip-label { display:flex; align-items:center; gap:7px; font-size:12px; color:var(--ip-muted); margin-bottom:7px; letter-spacing:.04em; }
.ip-label svg { width:14px; height:14px; color:var(--ip-accent); }
.ip-input,.ip-select,.ip-textarea { width:100%; background:var(--ip-surface); border:1px solid var(--ip-line); color:var(--ip-text); outline:0; font-family:var(--ip-body); font-size:13px; padding:10px 12px; border-radius:0; color-scheme:dark; transition:border-color 160ms ease; }
.ip-input:focus,.ip-select:focus,.ip-textarea:focus { border-color:var(--ip-accent); }
.ip-input::placeholder,.ip-textarea::placeholder { color:var(--ip-muted); }
.ip-textarea { min-height:100px; resize:vertical; line-height:1.7; }

.ip-table { width:100%; border-collapse:collapse; font-size:12px; }
.ip-table th { text-align:left; font-weight:500; color:var(--ip-muted); font-size:10px; letter-spacing:.14em; padding:10px 12px; border-bottom:1px solid var(--ip-line); text-transform:uppercase; }
.ip-table td { padding:11px 12px; border-bottom:1px solid rgba(243,239,232,.05); }
.ip-table tr:last-child td { border-bottom:0; }
.ip-table tbody tr { transition:background 160ms ease; }
.ip-table tbody tr:hover { background:rgba(255,255,255,.03); }
.ip-num { font-family:var(--ip-mono); font-variant-numeric:tabular-nums; }

.ip-tag { display:inline-flex; align-items:center; gap:6px; font-family:var(--ip-mono); font-size:10px; letter-spacing:.08em; padding:4px 9px; border:1px solid var(--ip-line); color:var(--ip-muted); }
.ip-tag.ok { color:var(--ip-ok); border-color:rgba(134,211,162,.4); background:rgba(134,211,162,.08); }
.ip-tag.bad { color:var(--ip-bad); border-color:rgba(255,120,98,.4); background:rgba(255,120,98,.08); }
.ip-tag.amber { color:var(--ip-accent); border-color:rgba(255,107,44,.4); background:rgba(255,107,44,.08); }
.ip-tag i { width:6px; height:6px; border-radius:50%; background:currentColor; }

.ip-stat { border:1px solid var(--ip-line); background:rgba(18,20,26,.72); padding:16px 18px; }
.ip-stat .ip-stat-label { font-size:11px; letter-spacing:.14em; color:var(--ip-muted); text-transform:uppercase; }
.ip-stat .ip-stat-value { font-family:var(--ip-mono); font-variant-numeric:tabular-nums; font-size:30px; font-weight:700; margin-top:6px; letter-spacing:-.02em; }
.ip-stat .ip-stat-value.amber { color:var(--ip-accent); }
.ip-stat .ip-stat-value.ok { color:var(--ip-ok); }

.ip-row { display:flex; align-items:center; gap:10px; padding:11px 12px; border:1px solid var(--ip-line); background:var(--ip-surface); font-size:13px; transition:border-color 160ms ease,background 160ms ease; }
.ip-row + .ip-row { margin-top:8px; }
.ip-row:hover { border-color:var(--ip-muted); }
.ip-row.on { border-color:var(--ip-accent); background:var(--ip-accent-soft); }
.ip-bubble { border:1px solid var(--ip-line); background:rgba(243,239,232,.03); padding:12px 14px; }
.ip-bubble.in { border-color:rgba(255,107,44,.3); background:rgba(255,107,44,.06); }
.ip-bubble.reply { margin-left:24px; border-left:2px solid var(--ip-muted); }
.ip-bubble.reply.mine { border-left-color:var(--ip-accent); }
.ip-bubble .ip-meta { display:flex; align-items:center; justify-content:space-between; gap:8px; flex-wrap:wrap; font-size:11px; color:var(--ip-muted); }
.ip-bubble .ip-body { font-size:13px; line-height:1.7; margin-top:6px; }
.ip-empty { text-align:center; padding:48px 18px; color:var(--ip-muted); }
.ip-empty svg { width:40px; height:40px; margin:0 auto 12px; opacity:.5; }
.ip-warn { border-left:2px solid var(--ip-bad); background:rgba(255,120,98,.08); padding:9px 12px; border-radius:0 5px 5px 0; font-size:12px; color:#ffb3a6; display:flex; align-items:center; gap:8px; }
.ip-warn svg { width:15px; height:15px; flex:none; }

.ip-reveal { opacity:0; transform:translateY(14px); animation:ipIn 480ms var(--ip-ease) forwards; }
.ip-reveal:nth-child(2){animation-delay:70ms;} .ip-reveal:nth-child(3){animation-delay:130ms;}
.ip-reveal:nth-child(4){animation-delay:190ms;} .ip-reveal:nth-child(5){animation-delay:250ms;}
@keyframes ipIn { to{opacity:1;transform:none;} }

/* 让内部 shadcn 控件在深色底上保持可读 */
.ip-app .ip-select option { background:#1a1d25; color:#f3efe8; }
@media (prefers-reduced-motion:reduce){
  .ip-app .ip-reveal{opacity:1;transform:none;animation:none;}
  .ip-app .ip-btn,.ip-app .ip-primary,.ip-app .ip-row,.ip-app .ip-input{transition:none;}
}
`;

export default function IndustrialShell({
  kicker, title, sub, right, children, maxWidth = 1560,
}: IndustrialShellProps) {
  return (
    <div className="ip-app dark">
      <style>{CSS}</style>
      <div className="ip-inner" style={{ maxWidth }}>
        <header className="ip-head">
          <div>
            <div className="ip-kicker">{kicker}</div>
            <h1 className="ip-title">{title}</h1>
            {sub && <p className="ip-sub">{sub}</p>}
          </div>
          {right && <div className="ip-right">{right}</div>}
        </header>
        {children}
      </div>
    </div>
  );
}
