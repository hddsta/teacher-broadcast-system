import { createRoot } from "react-dom/client";
import "./index.css";
import App from "./App.tsx";
import { AppWrapper } from "./components/common/PageMeta.tsx";

// 全局错误兜底：局域网部署下若某表/接口异常导致渲染崩溃，显示可读错误而非整页白屏
function showFatal(title: string, detail: string) {
  const root = document.getElementById("root");
  if (!root) return;
  root.innerHTML = "";
  const box = document.createElement("div");
  box.style.cssText = "max-width:760px;margin:12vh auto;padding:28px 32px;font-family:Microsoft YaHei,PingFang SC,sans-serif;color:#f5f1ea;background:#171614;border:1px solid rgba(245,241,234,.15);border-radius:10px;line-height:1.7";
  const h = document.createElement("h2");
  h.style.cssText = "margin:0 0 12px;font-size:20px;color:#ff6b2c";
  h.textContent = title;
  const p = document.createElement("pre");
  p.style.cssText = "white-space:pre-wrap;word-break:break-all;font-size:13px;color:#cdd3de;margin:0";
  p.textContent = detail;
  const tip = document.createElement("p");
  tip.style.cssText = "font-size:13px;color:#a09a90;margin:16px 0 0";
  tip.textContent = "请把上面的错误信息截图发给管理员。可按 F5 刷新重试。";
  box.appendChild(h); box.appendChild(p); box.appendChild(tip);
  root.appendChild(box);
}
window.addEventListener("error", (e) => {
  showFatal("页面加载出错", (e.error && (e.error.stack || e.error.message)) || e.message || String(e.filename || "未知错误"));
});
window.addEventListener("unhandledrejection", (e) => {
  const r = e.reason;
  showFatal("数据处理出错", (r && (r.stack || r.message)) || String(r || "未知错误"));
});

createRoot(document.getElementById("root")!).render(
  <AppWrapper>
    <App />
  </AppWrapper>
);
