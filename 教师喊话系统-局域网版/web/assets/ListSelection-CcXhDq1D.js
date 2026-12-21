import{r as e}from"./rolldown-runtime-BLXQ4ufn.js";import{Ct as t,kt as n,t as r}from"./index-DGFJqs_-.js";import{M as i,T as a,w as o}from"./dropdown-menu-DGWVZJDI.js";import{n as s,r as c,t as l}from"./chevrons-right-BHAKSjPD.js";import{a as u,c as d,i as f,n as p,o as m,r as h,s as g,t as _}from"./alert-dialog-BfM4yPGg.js";var v=e(n(),1),y=t(),b=`tbs-list-selection-style`,x=[10,20,50],S=`
:root{
  --tbs-sel-surface:#1a1d25;--tbs-sel-text:#f3efe8;--tbs-sel-muted:#9aa1ae;
  --tbs-sel-line:rgba(243,239,232,.12);--tbs-sel-accent:#ff6b2c;--tbs-sel-bad:#ff7862;
}
.tbs-sel-toolbar,.tbs-sel-pager{
  font-family:"Microsoft YaHei","PingFang SC",sans-serif;font-size:12px;color:var(--tbs-sel-muted);
}
.tbs-sel-toolbar{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:9px 12px;
  border:1px solid var(--tbs-sel-line);border-radius:6px;background:rgba(26,29,37,.72);
  transition:border-color 160ms ease,background 160ms ease;}
.tbs-sel-toolbar.on{border-color:rgba(255,107,44,.45);background:rgba(255,107,44,.06)}
.tbs-sel-check{display:inline-flex;align-items:center;gap:8px;cursor:pointer;color:var(--tbs-sel-text);white-space:nowrap}
.tbs-sel-check input,.tbs-sel-rowcheck{appearance:none;-webkit-appearance:none;width:16px;height:16px;flex:none;
  border:1px solid var(--tbs-sel-line);border-radius:3px;background:rgba(0,0,0,.2);cursor:pointer;
  position:relative;transition:border-color 160ms ease,background 160ms ease;margin:0}
.tbs-sel-check input:checked,.tbs-sel-check input:indeterminate,.tbs-sel-rowcheck:checked{
  background:var(--tbs-sel-accent);border-color:var(--tbs-sel-accent)}
.tbs-sel-check input:checked::after,.tbs-sel-rowcheck:checked::after{
  content:"";position:absolute;left:4px;top:1px;width:5px;height:9px;
  border:solid #1a1208;border-width:0 2px 2px 0;transform:rotate(45deg)}
.tbs-sel-check input:indeterminate::after{content:"";position:absolute;left:3px;top:6px;width:8px;height:2px;background:#1a1208}
.tbs-sel-count{font-family:Consolas,"Courier New",monospace;font-variant-numeric:tabular-nums;letter-spacing:.04em}
.tbs-sel-count b{color:var(--tbs-sel-accent);font-size:15px}
.tbs-sel-spacer{flex:1 1 auto}
.tbs-sel-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:32px;padding:0 12px;
  border:1px solid var(--tbs-sel-line);border-radius:5px;background:transparent;color:var(--tbs-sel-muted);
  font-size:12px;font-family:inherit;cursor:pointer;
  transition:color 160ms ease,border-color 160ms ease,background 160ms ease}
.tbs-sel-btn:hover:not(:disabled){color:var(--tbs-sel-text);border-color:var(--tbs-sel-muted);background:rgba(243,239,232,.05)}
.tbs-sel-btn:disabled{opacity:.38;cursor:not-allowed}
.tbs-sel-btn svg{width:14px;height:14px}
.tbs-sel-del{color:var(--tbs-sel-bad);border-color:rgba(255,120,98,.4);background:rgba(255,120,98,.07)}
.tbs-sel-del:hover:not(:disabled){color:#ffb3a6;border-color:var(--tbs-sel-bad);background:rgba(255,120,98,.14)}
.tbs-sel-pager{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding-top:12px}
.tbs-sel-pager-left,.tbs-sel-pager-right{display:flex;align-items:center;gap:8px;flex-wrap:wrap}
.tbs-sel-pager b{color:var(--tbs-sel-text);font-family:Consolas,monospace;font-variant-numeric:tabular-nums;font-weight:600}
.tbs-sel-size{display:inline-flex;align-items:center;gap:6px}
.tbs-sel-size select,.tbs-sel-jump input{height:30px;background:var(--tbs-sel-surface);
  border:1px solid var(--tbs-sel-line);border-radius:5px;color:var(--tbs-sel-text);
  font-family:inherit;font-size:12px;padding:0 8px;color-scheme:dark;outline:0}
.tbs-sel-page-btn{min-width:30px;height:30px;padding:0 6px;border:1px solid var(--tbs-sel-line);border-radius:5px;
  background:transparent;color:var(--tbs-sel-muted);font-family:Consolas,monospace;font-variant-numeric:tabular-nums;
  font-size:12px;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;
  transition:color 160ms ease,border-color 160ms ease,background 160ms ease}
.tbs-sel-page-btn:hover:not(:disabled){color:var(--tbs-sel-text);border-color:var(--tbs-sel-muted)}
.tbs-sel-page-btn:disabled{opacity:.3;cursor:not-allowed}
.tbs-sel-page-btn.on{background:var(--tbs-sel-accent);border-color:var(--tbs-sel-accent);color:#1a1208;font-weight:700}
.tbs-sel-gap{width:18px;text-align:center;color:var(--tbs-sel-muted)}
.tbs-sel-jump{display:inline-flex;align-items:center;gap:6px;margin-left:2px;padding-left:10px;
  border-left:1px solid var(--tbs-sel-line);font-family:Consolas,monospace}
.tbs-sel-jump input{width:44px;text-align:center;padding:0 4px}
/* 确认框由 Radix Portal 挂到 body，样式需全局生效 */
.tbs-sel-dialog{background:#1a1d25!important;color:#f3efe8!important;
  border:1px solid rgba(243,239,232,.16)!important;border-radius:8px!important;
  box-shadow:0 24px 64px rgba(0,0,0,.5)!important;font-family:"Microsoft YaHei",sans-serif}
.tbs-sel-dialog [data-radix-alert-dialog-title]{color:#f3efe8}
.tbs-sel-dialog [data-radix-alert-dialog-description]{color:#9aa1ae}
.tbs-sel-dialog button:focus-visible,.tbs-sel-toolbar button:focus-visible,.tbs-sel-pager button:focus-visible,
.tbs-sel-check input:focus-visible,.tbs-sel-rowcheck:focus-visible,
.tbs-sel-size select:focus-visible,.tbs-sel-jump input:focus-visible{
  outline:2px solid #ff6b2c;outline-offset:2px}
@media (max-width:640px){.tbs-sel-jump{display:none}.tbs-sel-pager{gap:8px}}
`;function C(){if(typeof document>`u`||document.getElementById(b))return;let e=document.createElement(`style`);e.id=b,e.textContent=S,document.head.appendChild(e)}function w(e,t){if(t<=7)return Array.from({length:t},(e,t)=>t+1);let n=[1],r=Math.max(2,e-1),i=Math.min(t-1,e+1);r>2&&n.push(`gap`);for(let e=r;e<=i;e++)n.push(e);return i<t-1&&n.push(`gap`),n.push(t),n}function T(e,t=10){let[n,r]=(0,v.useState)(1),[i,a]=(0,v.useState)(t),[o,s]=(0,v.useState)(new Set),c=e.length,l=Math.max(1,Math.ceil(c/i)),u=Math.min(Math.max(1,n),l);(0,v.useEffect)(()=>{n!==u&&r(u)},[n,u]);let d=(0,v.useMemo)(()=>e.slice((u-1)*i,u*i),[e,u,i]);(0,v.useEffect)(()=>{let t=new Set(e.map(e=>e.id));s(e=>{let n=new Set([...e].filter(e=>t.has(e)));return n.size===e.size?e:n})},[e]);let f=d.map(e=>e.id),p=f.length>0&&f.every(e=>o.has(e)),m=f.some(e=>o.has(e));function h(e){s(t=>{let n=new Set(t);return n.has(e)?n.delete(e):n.add(e),n})}function g(){s(e=>{let t=new Set(e),n=f.length>0&&f.every(e=>t.has(e));return f.forEach(e=>n?t.delete(e):t.add(e)),t})}function _(e){a(e),r(1),s(new Set)}return{page:u,pageSize:i,total:c,totalPages:l,pageItems:d,selected:o,selectedCount:o.size,allOnPage:p,someOnPage:m,setPage:r,setPageSize:_,toggleOne:h,toggleAllOnPage:g,clearSelection:()=>s(new Set)}}function E({checked:e,onChange:t,label:n=`选择该条`}){return C(),(0,y.jsx)(`input`,{type:`checkbox`,className:`tbs-sel-rowcheck`,checked:e,onChange:t,onClick:e=>e.stopPropagation(),"aria-label":n})}function D({selectedCount:e,allOnPage:t,someOnPage:n,pageCount:i,onToggleAll:s,onClear:c,onDelete:l,extra:u}){C();let d=(0,v.useRef)(null);(0,v.useEffect)(()=>{d.current&&(d.current.indeterminate=n&&!t)},[n,t]);let f=e>0;return(0,y.jsxs)(`div`,{className:r(`tbs-sel-toolbar`,f&&`on`),children:[(0,y.jsxs)(`label`,{className:`tbs-sel-check`,children:[(0,y.jsx)(`input`,{ref:d,type:`checkbox`,checked:t,onChange:s,"aria-label":`全选本页`}),(0,y.jsxs)(`span`,{children:[`全选本页 (`,i,`)`]})]}),(0,y.jsxs)(`span`,{className:`tbs-sel-count`,children:[`已选 `,(0,y.jsx)(`b`,{children:e}),` 条`]}),u,(0,y.jsx)(`span`,{className:`tbs-sel-spacer`}),f&&(0,y.jsxs)(`button`,{type:`button`,className:`tbs-sel-btn`,onClick:c,children:[(0,y.jsx)(o,{}),`取消选择`]}),(0,y.jsxs)(`button`,{type:`button`,className:`tbs-sel-btn tbs-sel-del`,disabled:!f,onClick:l,children:[(0,y.jsx)(a,{}),`批量删除`]})]})}function O({total:e,page:t,pageSize:n,totalPages:a,onPageChange:o,onPageSizeChange:u,unit:d=`条`}){C();let[f,p]=(0,v.useState)(``),m=e===0?0:(t-1)*n+1,h=Math.min(t*n,e),g=w(t,a);(0,v.useEffect)(()=>{p(``)},[t,a]);function _(e){let n=Math.min(Math.max(1,e),a);n!==t&&o(n)}function b(){let e=Number(f);f.trim()&&Number.isFinite(e)&&(_(Math.trunc(e)),p(``))}let S=`tbs-sel-page-btn`;return(0,y.jsxs)(`div`,{className:`tbs-sel-pager`,children:[(0,y.jsxs)(`div`,{className:`tbs-sel-pager-left`,children:[(0,y.jsxs)(`span`,{children:[`共 `,(0,y.jsx)(`b`,{children:e}),` `,d,e>0&&(0,y.jsxs)(y.Fragment,{children:[` · 显示 `,(0,y.jsxs)(`b`,{children:[m,`–`,h]})]})]}),(0,y.jsxs)(`label`,{className:`tbs-sel-size`,children:[`每页`,(0,y.jsx)(`select`,{value:n,onChange:e=>u(Number(e.target.value)),"aria-label":`每页显示条数`,children:x.map(e=>(0,y.jsx)(`option`,{value:e,children:e},e))}),d]})]}),(0,y.jsxs)(`div`,{className:`tbs-sel-pager-right`,children:[(0,y.jsx)(`button`,{className:S,title:`首页`,"aria-label":`首页`,disabled:t<=1,onClick:()=>_(1),children:(0,y.jsx)(s,{})}),(0,y.jsx)(`button`,{className:S,title:`上一页`,"aria-label":`上一页`,disabled:t<=1,onClick:()=>_(t-1),children:(0,y.jsx)(c,{})}),g.map((e,n)=>e===`gap`?(0,y.jsx)(`span`,{className:`tbs-sel-gap`,children:`…`},`gap-${n}`):(0,y.jsx)(`button`,{className:r(S,e===t&&`on`),"aria-label":`第 ${e} 页`,"aria-current":e===t?`page`:void 0,onClick:()=>_(e),children:e},e)),(0,y.jsx)(`button`,{className:S,title:`下一页`,"aria-label":`下一页`,disabled:t>=a,onClick:()=>_(t+1),children:(0,y.jsx)(i,{})}),(0,y.jsx)(`button`,{className:S,title:`末页`,"aria-label":`末页`,disabled:t>=a,onClick:()=>_(a),children:(0,y.jsx)(l,{})}),(0,y.jsxs)(`span`,{className:`tbs-sel-jump`,children:[`跳至`,(0,y.jsx)(`input`,{value:f,onChange:e=>p(e.target.value.replace(/[^0-9]/g,``)),onKeyDown:e=>{e.key===`Enter`&&b()},onBlur:b,inputMode:`numeric`,"aria-label":`跳转到指定页`,placeholder:String(t)}),`/ `,a,` 页`]})]})]})}function k({open:e,onOpenChange:t,count:n,onConfirm:r,description:i,title:a=`确认删除`,confirmText:o=`确认删除`}){return C(),(0,y.jsx)(_,{open:e,onOpenChange:t,children:(0,y.jsxs)(f,{className:`tbs-sel-dialog max-w-[calc(100%-2rem)] md:max-w-md`,children:[(0,y.jsxs)(g,{children:[(0,y.jsx)(d,{children:a}),(0,y.jsx)(u,{children:i??`确定删除选中的 ${n} 条记录吗？此操作不可恢复。`})]}),(0,y.jsxs)(m,{children:[(0,y.jsx)(h,{children:`取消`}),(0,y.jsx)(p,{onClick:r,className:`bg-destructive hover:bg-destructive/90 text-destructive-foreground`,children:o})]})]})})}export{T as a,E as i,O as n,D as r,k as t};