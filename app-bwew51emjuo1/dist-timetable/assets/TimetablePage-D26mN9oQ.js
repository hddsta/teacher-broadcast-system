import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{J as t,O as n,V as r,ct as i,nt as a,rt as o,z as s}from"./index-C7qBBV2-.js";import{t as c}from"./TeacherLayout-CUEAM4le.js";var l=e(i(),1),u=a(),d=[{key:1,label:`周一`,glyph:`一`},{key:2,label:`周二`,glyph:`二`},{key:3,label:`周三`,glyph:`三`},{key:4,label:`周四`,glyph:`四`},{key:5,label:`周五`,glyph:`五`},{key:6,label:`周六`,glyph:`六`},{key:7,label:`周日`,glyph:`日`}],f=[[`08:00`,`08:45`],[`08:55`,`09:40`],[`10:00`,`10:45`],[`10:55`,`11:40`],[`14:00`,`14:45`],[`14:55`,`15:40`],[`16:00`,`16:45`],[`19:00`,`19:45`],[`19:55`,`20:40`],[`20:50`,`21:35`],[`21:45`,`22:30`],[`22:40`,`23:25`]];function p(e){let t={};for(let n of d)t[n.key]=Array.from({length:e},(e,t)=>({name:``,start:f[t][0],end:f[t][1]}));return t}function m(){let e=new Date().getDay();return e===0?7:e}function h(){let{user:e}=n(),i=(0,l.useRef)(t.getAll()),a=(0,l.useRef)(new Map),[h,g]=(0,l.useState)(()=>Math.max(8,t.getPeriodCount())),[_,v]=(0,l.useState)(()=>{let e=t.getAll(),n=Math.max(8,t.getPeriodCount()),r=p(n);for(let t of e)t.dayOfWeek<1||t.dayOfWeek>7||t.period<1||t.period>n||(r[t.dayOfWeek][t.period-1]={name:t.name,start:t.startTime,end:t.endTime},a.current.set(`${t.dayOfWeek}-${t.period}`,t.id));return r}),[y,b]=(0,l.useState)(m),[x,S]=(0,l.useState)(!1),[C,w]=(0,l.useState)(!1);(0,l.useEffect)(()=>{i.current=t.getAll()},[]);let T=(0,l.useMemo)(m,[]);function E(e,t,n,r){v(i=>{let a={...i};return a[e]=i[e].map((e,i)=>i===t-1?{...e,[n]:r}:e),a}),S(!0)}function D(e){let t=Math.min(12,Math.max(1,h+e));t!==h&&(v(e=>{let n={};for(let r of d){let i=e[r.key].slice(0,t);for(;i.length<t;){let e=i.length;i.push({name:``,start:f[e][0],end:f[e][1]})}n[r.key]=i}return n}),g(t),S(!0))}function O(){v(e=>{let t={};for(let n of d)t[n.key]=e[n.key].map((e,t)=>({...e,start:f[t][0],end:f[t][1]}));return t}),S(!0),o.info(`已填入默认节次时间，记得保存`)}function k(e,t){let n=_[e][t-1];v(e=>{let r={...e};for(let i of d)r[i.key]=e[i.key].map((e,r)=>r===t-1?{...e,start:n.start,end:n.end}:e);return r}),S(!0),o.success(`第 ${t} 节时间已同步到周一至周日`)}async function A(){w(!0);let n=new Date().toISOString(),c=[];for(let t of d)for(let r=1;r<=h;r++){let i=_[t.key][r-1],o=`${t.key}-${r}`;c.push({id:a.current.get(o)||s(),dayOfWeek:t.key,period:r,name:(i.name||``).trim(),startTime:i.start,endTime:i.end,updatedAt:n,updatedBy:e?.id||`system`})}let l=await t.saveAll(c);if(w(!1),!l)o.error(`保存失败，请检查服务端连接`);else{for(let e of c)a.current.set(`${e.dayOfWeek}-${e.period}`,e.id);i.current=c,r.add({userId:e.id,username:e.displayName,action:`保存课表`,detail:`保存一周课表（${h} 节次）`}),S(!1),o.success(`课表已保存，客户端悬浮栏将自动更新`)}}function j(e,t){let n=_[e][t-1];return(0,u.jsxs)(`div`,{className:`tt-cell`,children:[(0,u.jsxs)(`div`,{className:`tt-cell-head`,children:[(0,u.jsx)(`span`,{className:`tt-period`,children:String(t).padStart(2,`0`)}),(0,u.jsx)(`button`,{type:`button`,className:`tt-sync`,title:`将该节时间同步到全周`,"aria-label":`将第 ${t} 节时间同步到全周`,onClick:()=>k(e,t),children:`同步`})]}),(0,u.jsx)(`input`,{className:`tt-name`,"aria-label":`周${d[e-1].glyph}第${t}节课程名称`,placeholder:`课程`,maxLength:8,value:n.name,onChange:n=>E(e,t,`name`,n.target.value)}),(0,u.jsxs)(`div`,{className:`tt-times`,children:[(0,u.jsx)(`input`,{className:`tt-time`,type:`time`,"aria-label":`周${d[e-1].glyph}第${t}节开始时间`,value:n.start,onChange:n=>E(e,t,`start`,n.target.value)}),(0,u.jsx)(`span`,{className:`tt-dash`,"aria-hidden":`true`}),(0,u.jsx)(`input`,{className:`tt-time`,type:`time`,"aria-label":`周${d[e-1].glyph}第${t}节结束时间`,value:n.end,onChange:n=>E(e,t,`end`,n.target.value)})]})]},`${e}-${t}`)}return(0,u.jsx)(c,{children:(0,u.jsxs)(`div`,{className:`tt-app`,children:[(0,u.jsx)(`style`,{children:`
          .tt-app {
            --tt-bg: #12141a;
            --tt-surface: #1a1d25;
            --tt-surface-2: #20242e;
            --tt-text: #f3efe8;
            --tt-muted: #9aa1ae;
            --tt-line: rgba(243,239,232,.12);
            --tt-accent: #ff6b2c;
            --tt-accent-soft: rgba(255,107,44,.14);
            --tt-ok: #4ade80;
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
          .tt-sub { color: var(--tt-muted); font-size: 13px; margin-top: 12px; line-height: 1.7; letter-spacing: .02em; }
          .tt-status { display: inline-flex; align-items: center; gap: 8px; font-family: var(--tt-font-mono); font-size: 12px; letter-spacing: .12em; padding: 9px 14px; border: 1px solid var(--tt-line); background: rgba(0,0,0,.18); }
          .tt-status i { width: 7px; height: 7px; border-radius: 50%; background: var(--tt-muted); }
          .tt-status.dirty { border-color: var(--tt-accent); color: var(--tt-accent); }
          .tt-status.dirty i { background: var(--tt-accent); box-shadow: 0 0 10px var(--tt-accent); animation: ttPulse 1.4s ease-in-out infinite; }
          .tt-toolbar { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin: 26px 0 18px; }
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
          .tt-daytabs { display: none; gap: 6px; margin-bottom: 14px; overflow-x: auto; }
          .tt-daytab { min-width: 52px; min-height: 44px; flex: none; background: var(--tt-surface); border: 1px solid var(--tt-line); color: var(--tt-muted); font-size: 13px; cursor: pointer; }
          .tt-daytab.active { border-color: var(--tt-accent); color: var(--tt-accent); background: var(--tt-accent-soft); }
          .tt-grid, .tt-daypanel { border: 1px solid var(--tt-line); background: rgba(18,20,26,.72); backdrop-filter: blur(8px); }
          .tt-grid { display: grid; grid-template-columns: 68px repeat(7, minmax(150px, 1fr)); }
          .tt-grid > div { min-width: 0; }
          .tt-colhead { padding: 14px 12px; border-bottom: 1px solid var(--tt-line); border-right: 1px solid var(--tt-line); font-family: var(--tt-font-display); font-size: 15px; letter-spacing: .12em; color: var(--tt-muted); display: flex; align-items: center; justify-content: space-between; }
          .tt-colhead.today { color: var(--tt-accent); background: var(--tt-accent-soft); }
          .tt-colhead small { font-family: var(--tt-font-mono); font-size: 10px; letter-spacing: 0; opacity: .7; }
          .tt-rowhead { display: flex; align-items: center; justify-content: center; border-bottom: 1px solid var(--tt-line); border-right: 1px solid var(--tt-line); font-family: var(--tt-font-mono); font-size: 14px; color: var(--tt-muted); background: rgba(255,255,255,.02); }
          .tt-cell { position: relative; padding: 10px 10px 12px; border-bottom: 1px solid var(--tt-line); border-right: 1px solid var(--tt-line); transition: background 180ms var(--tt-ease); }
          .tt-cell:hover { background: rgba(255,107,44,.05); }
          .tt-today-cell .tt-cell { background: rgba(255,107,44,.05); }
          .tt-today-cell .tt-cell:hover { background: rgba(255,107,44,.09); }
          .tt-cell-head { display: flex; align-items: center; justify-content: space-between; margin-bottom: 6px; }
          .tt-period { font-family: var(--tt-font-mono); font-size: 11px; color: var(--tt-muted); letter-spacing: .08em; }
          .tt-sync { border: 0; background: transparent; color: var(--tt-muted); font-size: 10px; padding: 4px; cursor: pointer; opacity: .55; transition: opacity 160ms ease, color 160ms ease; }
          .tt-cell:hover .tt-sync, .tt-sync:focus-visible { opacity: 1; color: var(--tt-accent); }
          .tt-name, .tt-time { width: 100%; background: transparent; border: 0; border-bottom: 1px solid transparent; color: var(--tt-text); color: var(--tt-text); outline: 0; font-family: var(--tt-font-body); }
          .tt-name { font-size: 16px; font-weight: 700; letter-spacing: .04em; padding: 6px 0 7px; }
          .tt-name::placeholder { color: #6b7280; }
          .tt-name:focus, .tt-time:focus { border-bottom-color: var(--tt-accent); }
          .tt-times { display: flex; align-items: center; gap: 3px; margin-top: 6px; }
          .tt-time { font-family: var(--tt-font-mono); font-size: 11px; color: var(--tt-muted); padding: 4px 0; color-scheme: dark; }
          .tt-dash { width: 8px; height: 1px; background: var(--tt-line); flex: none; }
          .tt-daypanel { display: none; }
          .tt-daypanel .tt-colhead { display: none; }
          .tt-daypanel .tt-cell { border-right: 0; display: grid; grid-template-columns: 68px 1fr auto; gap: 12px; align-items: center; padding: 12px 14px; }
          input:focus-visible, button:focus-visible { outline: 2px solid var(--tt-accent); outline-offset: 2px; }
          @keyframes ttPulse { 0%,100% { opacity: 1; } 50% { opacity: .35; } }
          .tt-reveal { opacity: 0; transform: translateY(14px); animation: ttIn 520ms var(--tt-ease) forwards; }
          .tt-reveal:nth-child(2) { animation-delay: 80ms; }
          .tt-reveal:nth-child(3) { animation-delay: 160ms; }
          .tt-reveal:nth-child(4) { transition-delay: 240ms; }
          @keyframes ttIn { to { opacity: 1; transform: none; } }
          @media (max-width: 1180px) {
            .tt-grid { display: none; }
            .tt-daytabs { display: flex; }
            .tt-daypanel { display: block; }
            .tt-daypanel .tt-cell { display: grid; grid-template-columns: 68px 1fr auto; align-items: center; gap: 12px; padding: 12px 14px; border-bottom: 1px solid var(--tt-line); }
            .tt-daypanel .tt-cell-head { flex-direction: row; }
            .tt-hint { width: 100%; margin-left: 0; }
          }
          @media (prefers-reduced-motion: reduce) {
            .tt-app *, .tt-app *::before, .tt-app *::after { animation: none !important; transition: none !important; }
          }
        `}),(0,u.jsxs)(`div`,{className:`tt-inner`,children:[(0,u.jsxs)(`header`,{className:`tt-head`,children:[(0,u.jsxs)(`div`,{children:[(0,u.jsx)(`div`,{className:`tt-kicker`,children:`Timetable / Weekly Schedule`}),(0,u.jsx)(`h1`,{className:`tt-title`,children:`课 表 设 置`}),(0,u.jsx)(`p`,{className:`tt-sub`,children:`按周一至周日逐节配置课程名称与起止时间。保存后，教室一体机桌面右侧的课表悬浮栏会实时同步，并自动高亮当前正在进行的节次。`})]}),(0,u.jsxs)(`div`,{className:`tt-status ${x?`dirty`:``}`,children:[(0,u.jsx)(`i`,{"aria-hidden":`true`}),x?`UNSAVED CHANGES`:C?`SAVING…`:`ALL CHANGES SAVED`]})]}),(0,u.jsxs)(`div`,{className:`tt-toolbar`,children:[(0,u.jsxs)(`div`,{className:`tt-stepper`,"aria-label":`每日节次数`,children:[(0,u.jsx)(`button`,{type:`button`,onClick:()=>D(-1),"aria-label":`减少一节`,children:`−`}),(0,u.jsxs)(`span`,{children:[`每日 `,h,` 节`]}),(0,u.jsx)(`button`,{type:`button`,onClick:()=>D(1),"aria-label":`增加一节`,children:`+`})]}),(0,u.jsx)(`button`,{type:`button`,className:`tt-ghost`,onClick:O,children:`恢复默认时间`}),(0,u.jsx)(`button`,{type:`button`,className:`tt-save`,onClick:A,disabled:C||!x,children:C?`正在保存…`:`保存课表`}),(0,u.jsx)(`span`,{className:`tt-hint`,children:`保存后客户端约 5 秒内刷新 · 悬浮栏默认鼠标穿透`})]}),(0,u.jsx)(`div`,{className:`tt-daytabs`,role:`tablist`,"aria-label":`选择星期`,children:d.map(e=>(0,u.jsx)(`button`,{type:`button`,role:`tab`,"aria-selected":y===e.key,className:`tt-daytab ${y===e.key?`active`:``}`,onClick:()=>b(e.key),children:e.label},e.key))}),(0,u.jsxs)(`div`,{className:`tt-grid`,"aria-label":`一周课表`,children:[(0,u.jsxs)(`div`,{className:`tt-colhead`,children:[`节次`,(0,u.jsx)(`small`,{children:`PERIOD`})]}),d.map(e=>(0,u.jsxs)(`div`,{className:`tt-colhead ${e.key===T?`today`:``}`,children:[e.label,e.key===T&&(0,u.jsx)(`small`,{children:`今天`})]},e.key)),Array.from({length:h},(e,t)=>t+1).map(e=>(0,u.jsxs)(l.Fragment,{children:[(0,u.jsx)(`div`,{className:`tt-colhead`,style:{justifyContent:`center`},children:String(e).padStart(2,`0`)}),d.map(t=>(0,u.jsx)(`div`,{className:t.key===T?`tt-today-cell`:``,children:j(t.key,e)},`${t.key}-${e}`))]},e))]}),(0,u.jsxs)(`div`,{className:`tt-daypanel`,"aria-label":`${d[y-1].label}课表`,children:[(0,u.jsxs)(`div`,{className:`tt-colhead`,style:{gridColumn:`1 / -1`},children:[d[y-1].label,` · `,y===T?`今天`:`课表明细`]}),Array.from({length:h},(e,t)=>t+1).map(e=>(0,u.jsx)(`div`,{children:j(y,e)},e))]})]})]})})}export{h as default};