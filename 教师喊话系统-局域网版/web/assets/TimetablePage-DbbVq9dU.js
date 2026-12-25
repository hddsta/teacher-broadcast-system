import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{Ct as t,J as n,O as r,at as i,dt as a,kt as o,nt as s,pt as c,wt as l}from"./index-Ce0y3H2N.js";import{t as u}from"./TeacherLayout-CBON4ukT.js";var d=e(o(),1),f=t(),p=[{key:1,label:`周一`,glyph:`一`},{key:2,label:`周二`,glyph:`二`},{key:3,label:`周三`,glyph:`三`},{key:4,label:`周四`,glyph:`四`},{key:5,label:`周五`,glyph:`五`},{key:6,label:`周六`,glyph:`六`},{key:7,label:`周日`,glyph:`日`}],m=[`语文`,`数学`,`英语`,`物理`,`化学`,`生物`,`历史`,`地理`,`政治`,`体育`,`音乐`,`美术`,`信息技术`,`自习`,`班会`],h=[[`08:00`,`08:45`],[`08:55`,`09:40`],[`10:00`,`10:45`],[`10:55`,`11:40`],[`14:00`,`14:45`],[`14:55`,`15:40`],[`16:00`,`16:45`],[`19:00`,`19:45`],[`19:55`,`20:40`],[`20:50`,`21:35`],[`21:45`,`22:30`],[`22:40`,`23:25`]];function g(){let e=new Date().getDay();return e===0?7:e}function _(e,t){return t||{id:`period_`+(e+1),period:e+1,startTime:h[e][0],endTime:h[e][1],updatedAt:``}}function v(){let e=a.getAll(),t=i.getAll(),r=c.getAll(),o=Math.max(8,i.getPeriodCount(),c.getPeriodCount()),s=e.length?e.slice():m.map((e,t)=>({id:`sub_`+String(t+1).padStart(3,`0`),name:e,sortOrder:t+1,createdAt:``})),l=new Map(s.map(e=>[e.name,e.id])),u=new Map,d={};for(let e of p)d[e.key]=Array.from({length:o},()=>``);for(let e of r){if(e.dayOfWeek<1||e.dayOfWeek>7||e.period<1||e.period>o||!e.name)continue;u.set(`${e.dayOfWeek}-${e.period}`,e.id);let t=l.get(e.name);t||(t=n(),s.push({id:t,name:e.name,sortOrder:s.length+1,createdAt:``}),l.set(e.name,t)),d[e.dayOfWeek][e.period-1]=t}return{count:o,subjects:s,grid:d,ids:u,periods:Array.from({length:o},(e,n)=>_(n,t[n]))}}function y(){let{user:e}=r(),[t]=(0,d.useState)(v),o=(0,d.useRef)(t.ids),[m,y]=(0,d.useState)(t.count),[b,x]=(0,d.useState)(t.periods),[S,C]=(0,d.useState)(t.subjects),[w,T]=(0,d.useState)(t.grid),[E,D]=(0,d.useState)(``),[O,k]=(0,d.useState)(g),[A,j]=(0,d.useState)(!1),[M,N]=(0,d.useState)(!1),P=(0,d.useMemo)(g,[]),F=(0,d.useMemo)(()=>new Map(S.map(e=>[e.id,e.name])),[S]);function I(e,t,n){T(r=>{let i={...r};return i[e]=r[e].map((e,r)=>r===t-1?n:e),i}),j(!0)}function L(e,t,n){x(r=>r.map((r,i)=>i===e?{...r,[t]:n}:r)),j(!0)}function R(e){let t=Math.min(12,Math.max(1,m+e));t!==m&&(x(e=>Array.from({length:t},(t,n)=>_(n,e[n]))),T(e=>{let n={};for(let r of p){let i=e[r.key].slice(0,t);for(;i.length<t;)i.push(``);n[r.key]=i}return n}),y(t),j(!0))}function z(){x(e=>e.map((e,t)=>({...e,startTime:h[t][0],endTime:h[t][1]}))),j(!0),l.info(`已恢复默认节次时间，记得保存`)}function B(){let e=E.trim().replace(/\s+/g,` `).slice(0,12);e&&(S.some(t=>t.name===e)?l.error(`科目「`+e+`」已存在`):(C(t=>[...t,{id:n(),name:e,sortOrder:t.length+1,createdAt:new Date().toISOString()}]),D(``),j(!0)))}function V(e){let t=F.get(e)||`该科目`;C(t=>t.filter(t=>t.id!==e)),T(t=>{let n={};for(let r of p)n[r.key]=t[r.key].map(t=>t===e?``:t);return n}),j(!0),l.info(`已移除科目「`+t+`」及其课表中的对应格子`)}async function H(){N(!0);let t=new Date().toISOString(),r=await i.saveAll(b),u=await a.saveAll(S),d=[];for(let r of p)for(let i=1;i<=m;i++){let a=w[r.key][i-1],s=F.get(a);if(!s)continue;let c=b[i-1];d.push({id:o.current.get(`${r.key}-${i}`)||n(),dayOfWeek:r.key,period:i,name:s,startTime:c.startTime,endTime:c.endTime,updatedAt:t,updatedBy:e?.id||`system`})}let f=await c.saveAll(d);if(N(!1),!r||!u||!f)l.error(`保存失败，请检查服务端连接`);else{for(let e of d)o.current.set(`${e.dayOfWeek}-${e.period}`,e.id);s.add({userId:e.id,username:e.displayName,action:`保存课表`,detail:`保存课表（${m} 节次，${S.length} 个科目，${d.length} 节课）`}),j(!1),l.success(`已保存，客户端悬浮栏将自动更新`)}}function U(e,t){let n=b[t-1];return(0,f.jsxs)(`div`,{className:`tt-cell`,children:[(0,f.jsxs)(`select`,{className:`tt-select`,"aria-label":`周${p[e-1].glyph}第${t}节科目`,value:w[e][t-1],onChange:n=>I(e,t,n.target.value),children:[(0,f.jsx)(`option`,{value:``,children:`— 空闲 —`}),S.map(e=>(0,f.jsx)(`option`,{value:e.id,children:e.name},e.id))]}),(0,f.jsxs)(`div`,{className:`tt-cell-time`,children:[n.startTime,` — `,n.endTime]})]},`${e}-${t}`)}return e?.role!==`head_teacher`&&e?.role!==`admin`?(0,f.jsx)(u,{children:(0,f.jsxs)(`div`,{className:`max-w-lg mx-auto mt-16 text-center space-y-3`,children:[(0,f.jsx)(`h2`,{className:`text-lg font-semibold`,children:`无权访问课表设置`}),(0,f.jsx)(`p`,{className:`text-sm text-muted-foreground`,children:`课表设置仅班主任和管理员可用。科任教师可正常发送消息与文件，但不能添加或修改课表。`})]})}):(0,f.jsx)(u,{children:(0,f.jsxs)(`div`,{className:`tt-app`,children:[(0,f.jsx)(`style`,{children:`
          .tt-app {
            --tt-bg: #12141a;
            --tt-surface: #1a1d25;
            --tt-surface-2: #20242e;
            --tt-text: #f3efe8;
            --tt-muted: #9aa1ae;
            --tt-line: rgba(243,239,232,.12);
            --tt-accent: #ff6b2c;
            --tt-accent-soft: rgba(255,107,44,.14);
            --tt-font-display: "Bahnschrift SemiCondensed", "DIN Alternate", "Microsoft YaHei", sans-serif;
            --tt-font-body: "Microsoft YaHei", "PingFang SC", sans-serif;
            --tt-font-mono: "Consolas", "SFMono-Regular", monospace;
            --tt-ease: cubic-bezier(.16,1,.3,1);
            position: relative;
            min-height: 100%;
            padding: 28px 30px 40px;
            overflow: hidden;
            background:
              radial-gradient(60rem 36rem at 8% -12%, rgba(255,107,44,.16), transparent 62%),
              radial-gradient(46rem 34rem at 108% 4%, rgba(94,92,230,.12), transparent 58%),
              var(--tt-bg);
            color: var(--tt-text);
            font-family: var(--tt-font-body);
          }
          .tt-app::before {
            content: ""; position: absolute; inset: 0; pointer-events: none; opacity: .045;
            background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
          }
          .tt-app::after {
            content: ""; position: absolute; top: 0; left: 0; width: 4px; height: 100%;
            background: linear-gradient(180deg, var(--tt-accent), transparent 42%);
          }
          .tt-inner { position: relative; z-index: 1; max-width: 1560px; margin: 0 auto; }
          .tt-head { display: flex; align-items: flex-end; justify-content: space-between; gap: 24px; flex-wrap: wrap; border-bottom: 1px solid var(--tt-line); padding-bottom: 22px; }
          .tt-kicker { font-family: var(--tt-font-mono); font-size: 11px; letter-spacing: .28em; color: var(--tt-accent); text-transform: uppercase; margin-bottom: 6px; }
          .tt-title { font-family: var(--tt-font-display); font-size: clamp(38px, 4.4vw, 64px); line-height: .98; letter-spacing: -.035em; font-weight: 700; margin: 0; }
          .tt-sub { color: var(--tt-muted); font-size: 13px; margin-top: 12px; line-height: 1.7; letter-spacing: .02em; max-width: 860px; }
          .tt-status { display: inline-flex; align-items: center; gap: 8px; font-family: var(--tt-font-mono); font-size: 12px; letter-spacing: .12em; padding: 9px 14px; border: 1px solid var(--tt-line); background: rgba(0,0,0,.18); white-space: nowrap; }
          .tt-status i { width: 7px; height: 7px; border-radius: 50%; background: var(--tt-muted); }
          .tt-status.dirty { border-color: var(--tt-accent); color: var(--tt-accent); }
          .tt-status.dirty i { background: var(--tt-accent); box-shadow: 0 0 10px var(--tt-accent); animation: ttPulse 1.4s ease-in-out infinite; }
          .tt-toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 26px 0 20px; }
          .tt-stepper { display: inline-flex; align-items: stretch; border: 1px solid var(--tt-line); background: var(--tt-surface); }
          .tt-stepper button { width: 42px; min-height: 44px; background: transparent; border: 0; color: var(--tt-text); font-size: 20px; cursor: pointer; transition: background 160ms ease, color 160ms ease; }
          .tt-stepper button:hover { background: var(--tt-accent-soft); color: var(--tt-accent); }
          .tt-stepper span { min-width: 92px; display: flex; align-items: center; justify-content: center; font-family: var(--tt-font-mono); font-size: 13px; color: var(--tt-muted); border-inline: 1px solid var(--tt-line); }
          .tt-ghost { min-height: 44px; padding: 0 18px; background: transparent; color: var(--tt-muted); border: 1px solid var(--tt-line); font-size: 13px; cursor: pointer; transition: color 160ms ease, border-color 160ms ease, background 160ms ease; }
          .tt-ghost:hover { color: var(--tt-text); border-color: var(--tt-muted); background: rgba(255,255,255,.04); }
          .tt-save { min-height: 44px; padding: 0 26px; background: var(--tt-accent); border: 1px solid var(--tt-accent); color: #1a1208; font-weight: 800; font-size: 13px; letter-spacing: .06em; cursor: pointer; transition: filter 160ms ease, transform 160ms ease; }
          .tt-save:hover:not(:disabled) { filter: brightness(1.12); transform: translateY(-1px); }
          .tt-save:disabled { opacity: .55; cursor: not-allowed; }
          .tt-hint { margin-left: auto; font-family: var(--tt-font-mono); font-size: 11px; color: var(--tt-muted); letter-spacing: .04em; }

          .tt-panel { border: 1px solid var(--tt-line); background: rgba(18,20,26,.72); backdrop-filter: blur(8px); margin-bottom: 18px; }
          .tt-panel-head { display: flex; align-items: center; gap: 14px; padding: 15px 18px; border-bottom: 1px solid var(--tt-line); flex-wrap: wrap; }
          .tt-index { font-family: var(--tt-font-mono); font-size: 11px; letter-spacing: .14em; color: var(--tt-accent); border: 1px solid var(--tt-accent); padding: 4px 8px; }
          .tt-panel-title { font-family: var(--tt-font-display); font-size: 19px; font-weight: 700; letter-spacing: .04em; }
          .tt-panel-note { font-size: 12px; color: var(--tt-muted); margin-left: auto; }
          .tt-panel-body { padding: 16px 18px; }

          .tt-times-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(158px, 1fr)); gap: 10px; }
          .tt-time-row { display: grid; grid-template-columns: 34px 1fr 1fr; align-items: center; gap: 8px; padding: 9px 10px; border: 1px solid var(--tt-line); background: var(--tt-surface); }
          .tt-time-row label { font-family: var(--tt-font-mono); font-size: 12px; color: var(--tt-accent); }
          .tt-time { width: 100%; min-width: 0; background: transparent; border: 0; border-bottom: 1px solid transparent; color: var(--tt-text); outline: 0; font-family: var(--tt-font-mono); font-size: 13px; padding: 3px 0; color-scheme: dark; }
          .tt-time:focus { border-bottom-color: var(--tt-accent); }

          .tt-subject-list { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; min-height: 34px; }
          .tt-chip { display: inline-flex; align-items: center; gap: 8px; padding: 7px 8px 7px 13px; border: 1px solid var(--tt-line); background: var(--tt-surface); font-size: 13px; letter-spacing: .03em; }
          .tt-chip button { width: 20px; height: 20px; line-height: 1; padding: 0; border: 0; background: transparent; color: var(--tt-muted); cursor: pointer; font-size: 15px; transition: color 160ms ease; }
          .tt-chip button:hover { color: var(--tt-accent); }
          .tt-add { display: flex; gap: 8px; flex-wrap: wrap; }
          .tt-add input { flex: 1 1 240px; min-height: 42px; padding: 0 12px; background: var(--tt-surface); border: 1px solid var(--tt-line); color: var(--tt-text); font-size: 13px; outline: 0; }
          .tt-add input:focus { border-color: var(--tt-accent); }
          .tt-add input::placeholder { color: #6b7280; }
          .tt-add button { min-height: 42px; padding: 0 18px; background: var(--tt-surface); border: 1px solid var(--tt-line); color: var(--tt-text); font-size: 13px; cursor: pointer; transition: border-color 160ms ease, color 160ms ease; }
          .tt-add button:hover { border-color: var(--tt-accent); color: var(--tt-accent); }

          .tt-daytabs { display: none; gap: 6px; margin-bottom: 14px; overflow-x: auto; }
          .tt-daytab { min-width: 52px; min-height: 44px; flex: none; background: var(--tt-surface); border: 1px solid var(--tt-line); color: var(--tt-muted); font-size: 13px; cursor: pointer; }
          .tt-daytab.active { border-color: var(--tt-accent); color: var(--tt-accent); background: var(--tt-accent-soft); }
          .tt-grid { display: grid; grid-template-columns: 64px repeat(7, minmax(130px, 1fr)); }
          .tt-grid > div { min-width: 0; }
          .tt-colhead { padding: 13px 10px; border-bottom: 1px solid var(--tt-line); border-right: 1px solid var(--tt-line); font-family: var(--tt-font-display); font-size: 14px; letter-spacing: .12em; color: var(--tt-muted); display: flex; align-items: center; justify-content: space-between; }
          .tt-colhead.today { color: var(--tt-accent); background: var(--tt-accent-soft); }
          .tt-colhead small { font-family: var(--tt-font-mono); font-size: 10px; letter-spacing: 0; opacity: .7; }
          .tt-rowhead { display: flex; align-items: center; justify-content: center; border-bottom: 1px solid var(--tt-line); border-right: 1px solid var(--tt-line); font-family: var(--tt-font-mono); font-size: 13px; color: var(--tt-muted); background: rgba(255,255,255,.02); }
          .tt-cell { padding: 9px 8px; border-bottom: 1px solid var(--tt-line); border-right: 1px solid var(--tt-line); transition: background 180ms var(--tt-ease); }
          .tt-cell:hover { background: rgba(255,107,44,.05); }
          .tt-today-cell .tt-cell { background: rgba(255,107,44,.045); }
          .tt-select { width: 100%; min-height: 34px; padding: 0 6px; background: var(--tt-surface); border: 1px solid var(--tt-line); color: var(--tt-text); font-family: var(--tt-font-body); font-size: 13px; outline: 0; cursor: pointer; color-scheme: dark; }
          .tt-select:focus { border-color: var(--tt-accent); }
          .tt-cell-time { font-family: var(--tt-font-mono); font-size: 10px; color: var(--tt-muted); margin-top: 6px; letter-spacing: -.02em; white-space: nowrap; }
          .tt-daypanel { display: none; }
          .tt-daypanel .tt-colhead { display: none; }
          .tt-daypanel .tt-cell { border-right: 0; display: grid; grid-template-columns: 1fr auto; gap: 12px; align-items: center; padding: 10px 14px; }
          .tt-daypanel .tt-cell-time { margin-top: 0; }
          input:focus-visible, button:focus-visible, select:focus-visible { outline: 2px solid var(--tt-accent); outline-offset: 2px; }
          @keyframes ttPulse { 0%,100% { opacity: 1; } 50% { opacity: .35; } }
          .tt-reveal { opacity: 0; transform: translateY(14px); animation: ttIn 520ms var(--tt-ease) forwards; }
          .tt-reveal:nth-child(2) { animation-delay: 80ms; }
          .tt-reveal:nth-child(3) { animation-delay: 160ms; }
          @keyframes ttIn { to { opacity: 1; transform: none; } }
          @media (max-width: 1180px) {
            .tt-grid { display: none; }
            .tt-daytabs { display: flex; }
            .tt-daypanel { display: block; }
            .tt-hint, .tt-panel-note { width: 100%; margin-left: 0; }
          }
          @media (prefers-reduced-motion: reduce) {
            .tt-app *, .tt-app *::before, .tt-app *::after { animation: none !important; transition: none !important; }
          }
        `}),(0,f.jsxs)(`div`,{className:`tt-inner`,children:[(0,f.jsxs)(`header`,{className:`tt-head`,children:[(0,f.jsxs)(`div`,{children:[(0,f.jsx)(`div`,{className:`tt-kicker`,children:`Timetable / Weekly Schedule`}),(0,f.jsx)(`h1`,{className:`tt-title`,children:`课 表 设 置`}),(0,f.jsx)(`p`,{className:`tt-sub`,children:`先在「科目库」维护所有科目、在「节次时间」设置一次每天统一的上下课时间，然后在下方课表里直接选择科目即可，无需重复输入。`})]}),(0,f.jsxs)(`div`,{className:`tt-status ${A?`dirty`:``}`,children:[(0,f.jsx)(`i`,{"aria-hidden":`true`}),A?`UNSAVED CHANGES`:M?`SAVING…`:`ALL CHANGES SAVED`]})]}),(0,f.jsxs)(`div`,{className:`tt-toolbar`,children:[(0,f.jsxs)(`div`,{className:`tt-stepper`,"aria-label":`每日节次数`,children:[(0,f.jsx)(`button`,{type:`button`,onClick:()=>R(-1),"aria-label":`减少一节`,children:`−`}),(0,f.jsxs)(`span`,{children:[`每日 `,m,` 节`]}),(0,f.jsx)(`button`,{type:`button`,onClick:()=>R(1),"aria-label":`增加一节`,children:`+`})]}),(0,f.jsx)(`button`,{type:`button`,className:`tt-ghost`,onClick:z,children:`恢复默认时间`}),(0,f.jsx)(`button`,{type:`button`,className:`tt-save`,onClick:H,disabled:M||!A,children:M?`正在保存…`:`保存全部`}),(0,f.jsx)(`span`,{className:`tt-hint`,children:`节次时间全周共用 · 保存后客户端约 5 秒内刷新`})]}),(0,f.jsxs)(`section`,{className:`tt-panel tt-reveal`,children:[(0,f.jsxs)(`div`,{className:`tt-panel-head`,children:[(0,f.jsx)(`span`,{className:`tt-index`,children:`01`}),(0,f.jsx)(`span`,{className:`tt-panel-title`,children:`节次时间`}),(0,f.jsx)(`span`,{className:`tt-panel-note`,children:`每天同一节次共用这一组时间，只需设置一次`})]}),(0,f.jsx)(`div`,{className:`tt-panel-body`,children:(0,f.jsx)(`div`,{className:`tt-times-grid`,children:b.map((e,t)=>(0,f.jsxs)(`div`,{className:`tt-time-row`,children:[(0,f.jsx)(`label`,{htmlFor:`start-${t}`,children:String(t+1).padStart(2,`0`)}),(0,f.jsx)(`input`,{id:`start-${t}`,className:`tt-time`,type:`time`,"aria-label":`第 ${t+1} 节开始时间`,value:e.startTime,onChange:e=>L(t,`startTime`,e.target.value)}),(0,f.jsx)(`input`,{className:`tt-time`,type:`time`,"aria-label":`第 ${t+1} 节结束时间`,value:e.endTime,onChange:e=>L(t,`endTime`,e.target.value)})]},e.id))})})]}),(0,f.jsxs)(`section`,{className:`tt-panel tt-reveal`,children:[(0,f.jsxs)(`div`,{className:`tt-panel-head`,children:[(0,f.jsx)(`span`,{className:`tt-index`,children:`02`}),(0,f.jsx)(`span`,{className:`tt-panel-title`,children:`科目库`}),(0,f.jsx)(`span`,{className:`tt-panel-note`,children:`提前添加全部科目，排课时直接选择，不用逐格输入`})]}),(0,f.jsxs)(`div`,{className:`tt-panel-body`,children:[(0,f.jsxs)(`div`,{className:`tt-subject-list`,children:[S.map(e=>(0,f.jsxs)(`span`,{className:`tt-chip`,children:[e.name,(0,f.jsx)(`button`,{type:`button`,onClick:()=>V(e.id),"aria-label":`删除科目 ${e.name}`,title:`删除科目`,children:`×`})]},e.id)),S.length===0&&(0,f.jsx)(`span`,{className:`tt-panel-note`,children:`科目库为空，请先在下方添加`})]}),(0,f.jsxs)(`div`,{className:`tt-add`,children:[(0,f.jsx)(`input`,{value:E,onChange:e=>D(e.target.value),onKeyDown:e=>{e.key===`Enter`&&(e.preventDefault(),B())},placeholder:`输入科目名称，例如：日语、实验、阅读`,maxLength:12,"aria-label":`新科目名称`}),(0,f.jsx)(`button`,{type:`button`,onClick:B,children:`+ 添加科目`})]})]})]}),(0,f.jsxs)(`section`,{className:`tt-panel tt-reveal`,children:[(0,f.jsxs)(`div`,{className:`tt-panel-head`,children:[(0,f.jsx)(`span`,{className:`tt-index`,children:`03`}),(0,f.jsx)(`span`,{className:`tt-panel-title`,children:`一周课表`}),(0,f.jsx)(`span`,{className:`tt-panel-note`,children:`每格选择科目；留空表示无课`})]}),(0,f.jsxs)(`div`,{className:`tt-panel-body`,children:[(0,f.jsx)(`div`,{className:`tt-daytabs`,role:`tablist`,"aria-label":`选择星期`,children:p.map(e=>(0,f.jsx)(`button`,{type:`button`,role:`tab`,"aria-selected":O===e.key,className:`tt-daytab ${O===e.key?`active`:``}`,onClick:()=>k(e.key),children:e.label},e.key))}),(0,f.jsxs)(`div`,{className:`tt-grid`,"aria-label":`一周课表`,children:[(0,f.jsx)(`div`,{className:`tt-colhead`,children:`节次`}),p.map(e=>(0,f.jsxs)(`div`,{className:`tt-colhead ${e.key===P?`today`:``}`,children:[e.label,e.key===P&&(0,f.jsx)(`small`,{children:`今天`})]},e.key)),Array.from({length:m},(e,t)=>t+1).map(e=>(0,f.jsxs)(d.Fragment,{children:[(0,f.jsx)(`div`,{className:`tt-rowhead`,"aria-label":`第 ${e} 节`,children:String(e).padStart(2,`0`)}),p.map(t=>(0,f.jsx)(`div`,{className:t.key===P?`tt-today-cell`:``,children:U(t.key,e)},`${t.key}-${e}`))]},e))]}),(0,f.jsxs)(`div`,{className:`tt-daypanel`,"aria-label":`${p[O-1].label}课表`,children:[(0,f.jsxs)(`div`,{className:`tt-colhead`,style:{gridColumn:`1 / -1`},children:[p[O-1].label,` · `,O===P?`今天`:`课表明细`]}),Array.from({length:m},(e,t)=>t+1).map(e=>(0,f.jsx)(`div`,{children:U(O,e)},e))]})]})]})]})]})})}export{y as default};