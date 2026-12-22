/* ============================================================
 *  JinTong 个人博客 · 前端逻辑
 *  - 笔记数据：运行时从 notes-data.json 加载（由 build_notes.py 生成）
 *  - 项目数据：运行时从 projects.json 加载
 *  - 笔记正文：Markdown 渲染（marked + highlight.js，CDN 加载）
 *  ============================================================ */

const $ = (s) => document.querySelector(s);
const GITHUB_ICON = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2c-3.3.7-4-1.6-4-1.6-.6-1.4-1.4-1.8-1.4-1.8-1.1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1.1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.8-1.6-2.7-.3-5.5-1.3-5.5-5.9 0-1.3.5-2.4 1.2-3.2 0-.3-.5-1.5.2-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.4 4.3 18.4 4.6 18.4 4.6c.7 1.7.2 2.9.1 3.2.8.8 1.2 1.9 1.2 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3Z"/></svg>';

let NOTES = [];
let PROJECTS = [];
let currentTag = "全部";
let MARKED_OK = false;

/* ===== Markdown 渲染与代码高亮 ===== */
function escapeHtml(s){
  return s.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
}
function highlightCode(code, lang){
  if (window.hljs && lang && hljs.getLanguage(lang)) {
    try { return hljs.highlight(code, { language: lang }).value; } catch (e) {}
  }
  return escapeHtml(code);
}
function setupMarked(){
  if (!window.marked) return false;
  marked.setOptions({ gfm: true, breaks: true });
  const renderer = new marked.Renderer();
  renderer.code = function(code, infostring){
    const lang = (infostring || "").trim().split(/\s+/)[0] || "";
    const cls = lang ? ' class="language-' + lang + ' hljs"' : ' class="hljs"';
    return "<pre><code" + cls + ">" + highlightCode(code, lang) + "</code></pre>";
  };
  marked.use({ renderer });
  return true;
}
function renderMarkdown(md){
  if (MARKED_OK) return marked.parse(md || "");
  return '<pre class="raw-note">' + escapeHtml(md || "") + "</pre>";
}

/* ===== 数据加载 ===== */
function showDataError(err){
  const banner = $("#dataBanner");
  banner.classList.add("show");
  banner.innerHTML =
    "笔记/项目数据加载失败（" + escapeHtml(String(err && err.message || err)) +
    "）。本地直接双击打开 HTML 时，浏览器会阻止页面读取数据文件。" +
    "请用本地服务器预览（<code>python -m http.server 8000</code> 后访问 localhost:8000），" +
    "或直接部署到 GitHub Pages 后访问。";
}
async function loadData(){
  const hint = $("#homeNotes");
  try {
    const [nRes, pRes] = await Promise.all([
      fetch("notes-data.json", { cache: "no-store" }),
      fetch("projects.json", { cache: "no-store" })
    ]);
    if (!nRes.ok) throw new Error("notes-data.json 返回 " + nRes.status);
    if (!pRes.ok) throw new Error("projects.json 返回 " + pRes.status);
    NOTES = await nRes.json();
    PROJECTS = await pRes.json();
  } catch (err) {
    showDataError(err);
  }
  renderAll();
}

/* ===== 渲染 ===== */
function sortedNotes(){ return [...NOTES].sort((a,b)=> (b.date||"").localeCompare(a.date||"")); }
function asArray(v){ return Array.isArray(v) ? v : (v == null || v === "" ? [] : [v]); }
function chipsHtml(tags){
  return asArray(tags).map(t => '<span class="chip">' + escapeHtml(t) + "</span>").join("");
}
function noteCardHtml(n){
  return '<a class="card" href="#note/' + encodeURIComponent(n.id) + '">'
    + '<div class="card-meta"><time>' + escapeHtml(n.date||"") + '</time></div>'
    + "<h3>" + escapeHtml(n.title) + "</h3>"
    + "<p>" + escapeHtml(n.excerpt||"") + "</p>"
    + '<div class="card-foot tags">' + chipsHtml(n.tags) + "</div>"
    + "</a>";
}
function projectCardHtml(p){
  return '<article class="card">'
    + "<h3>" + escapeHtml(p.name) + "</h3>"
    + "<p>" + escapeHtml(p.desc||"") + "</p>"
    + '<div class="card-foot tags">' + chipsHtml(p.tags) + "</div>"
    + '<a class="btn ghost btn-sm" href="' + escapeHtml(p.url||"#") + '" target="_blank" rel="noopener">' + GITHUB_ICON + "查看仓库</a>"
    + "</article>";
}

function renderHome(){
  const notes = sortedNotes().slice(0,3);
  const projects = PROJECTS.slice(0,3);
  $("#homeNotes").innerHTML = notes.map(noteCardHtml).join("");
  $("#homeProjects").innerHTML = projects.map(projectCardHtml).join("");
  $("#statNotes").textContent = NOTES.length;
  $("#statProjects").textContent = PROJECTS.length;
}
function uniqueTags(){
  const set = new Set();
  NOTES.forEach(n => asArray(n.tags).forEach(t => set.add(t)));
  return [...set];
}
function renderTags(){
  const tags = ["全部"].concat(uniqueTags());
  $("#noteTags").innerHTML = tags.map(t =>
    '<button type="button" class="chip' + (t===currentTag ? " active" : "") + '" data-tag="' + escapeHtml(t) + '">' + escapeHtml(t) + "</button>"
  ).join("");
  $("#notesCount").textContent = NOTES.length;
}
function renderNotesGrid(){
  const list = currentTag === "全部"
    ? sortedNotes()
    : sortedNotes().filter(n => asArray(n.tags).includes(currentTag));
  $("#notesGrid").innerHTML = list.map(noteCardHtml).join("");
  $("#notesEmpty").style.display = list.length ? "none" : "block";
}
function renderProjects(){
  $("#projectsGrid").innerHTML = PROJECTS.map(projectCardHtml).join("");
}
function renderNote(id){
  const n = NOTES.find(x => x.id === id);
  const box = $("#noteReader");
  if (!n){
    box.innerHTML = '<a class="back-link" href="#notes">返回笔记列表</a><h1>没有找到这篇笔记</h1><p class="tagline">它可能已被删除或地址有误。</p>';
    return;
  }
  box.innerHTML =
    '<a class="back-link" href="#notes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>返回笔记列表</a>'
    + "<h1>" + escapeHtml(n.title) + "</h1>"
    + '<div class="note-meta"><time>' + escapeHtml(n.date||"") + '</time><span class="dot">·</span>' + chipsHtml(n.tags) + "</div>"
    + '<div class="note-body">' + renderMarkdown(n.body) + "</div>";
}
function renderAll(){
  renderHome();
  renderTags();
  renderNotesGrid();
  renderProjects();
  if (location.hash && location.hash.indexOf("#note/") === 0) renderNote(location.hash.slice(6));
}

/* ===== 路由 ===== */
const VIEW_TITLES = { home:"首页", notes:"笔记", projects:"项目", about:"关于" };
function navigate(){
  const hash = location.hash || "#home";
  let viewName = "home", noteId = null;
  if (hash.indexOf("#note/") === 0){ viewName = "note"; noteId = decodeURIComponent(hash.slice(6)); }
  else if (hash.charAt(0) === "#"){ viewName = hash.slice(1); }
  if (!VIEW_TITLES[viewName] && viewName !== "note"){ viewName = "home"; }

  document.querySelectorAll(".view").forEach(v => v.classList.remove("active"));
  const target = $("#view-" + viewName);
  if (target){ target.classList.add("active"); window.scrollTo({ top:0, left:0 }); }

  document.querySelectorAll(".nav-links a").forEach(a => {
    a.classList.toggle("active", a.dataset.view === viewName || (viewName === "note" && a.dataset.view === "notes"));
  });

  if (viewName === "note"){ renderNote(noteId); document.title = "笔记 · JinTong"; }
  else { document.title = VIEW_TITLES[viewName] + " · JinTong"; }
}

/* ===== 深浅色模式 ===== */
function applyTheme(theme){
  document.documentElement.setAttribute("data-theme", theme);
  $("#iconSun").style.display = theme === "dark" ? "none" : "block";
  $("#iconMoon").style.display = theme === "dark" ? "block" : "none";
  try { localStorage.setItem("jt-theme", theme); } catch (e) {}
}
function initTheme(){
  let saved = null;
  try { saved = localStorage.getItem("jt-theme"); } catch (e) {}
  const theme = saved || (window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  applyTheme(theme);
}

/* ===== 事件绑定 ===== */
$("#themeToggle").addEventListener("click", () => {
  const cur = document.documentElement.getAttribute("data-theme");
  applyTheme(cur === "dark" ? "light" : "dark");
});
$("#noteTags").addEventListener("click", (e) => {
  const btn = e.target.closest(".chip[data-tag]");
  if (!btn) return;
  currentTag = btn.dataset.tag;
  renderTags();
  renderNotesGrid();
});
window.addEventListener("hashchange", navigate);

/* ===== 初始化 ===== */
MARKED_OK = setupMarked();
initTheme();
navigate();
loadData();

/* ============================================================
   首页增强交互：头像/横幅/背景上传 · 联系方式下拉 · 搜索
   · 推荐文章/标签云 · 侧栏收起与调宽 · 悬浮工具栏与天气效果
   ============================================================ */
/* ===== 首页增强交互：头像/背景上传 / 联系方式下拉 / 一键复制 / 侧栏统计 ===== */
(function(){
  const AVATAR_KEY = "jt-avatar";
  const COVER_KEY = "jt-cover";
  const BG_KEY = "jt-page-bg";
  const toast = document.createElement("div");
  toast.className = "copy-toast";
  toast.setAttribute("role", "status");
  document.body.appendChild(toast);
  let toastTimer = null;

  function showToast(msg){
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2000);
  }

  /* 管理模式：仅 ?admin=1 时显示上传入口；普通访客只读取站点 assets 素材 */
  const ADMIN = (function(){
    try { return new URLSearchParams(location.search).get("admin") === "1"; }
    catch(e){ return /[?&]admin=1(?:&|$)/.test(location.search); }
  })();
  if (ADMIN) document.body.classList.add("admin-mode");
  const SITE_ASSETS = (window.SITE_ASSETS && typeof window.SITE_ASSETS === "object") ? window.SITE_ASSETS : {};

  function readLocal(key){
    try { return localStorage.getItem(key); } catch(e){ return null; }
  }
  /* 预加载校验：站点素材文件不存在时静默回退到默认样式，避免破图 */
  function loadImageOk(src){
    return new Promise(resolve => {
      if (!src){ resolve(false); return; }
      const im = new Image();
      im.onload = () => resolve(true);
      im.onerror = () => resolve(false);
      im.src = src;
    });
  }
  /* 取图优先级：管理模式下的本机上传（预览） > 站点 assets 素材 > 空（默认样式） */
  function resolveSource(key, siteSrc){
    if (ADMIN){
      const local = readLocal(key);
      if (local) return Promise.resolve(local);
    }
    return loadImageOk(siteSrc).then(ok => ok ? siteSrc : null);
  }
  function syncResetButtons(){
    const set = (sel, key) => document.querySelectorAll(sel).forEach(el => {
      el.hidden = !(ADMIN && !!readLocal(key));
    });
    set(".js-avatar-reset", AVATAR_KEY);
    set(".js-cover-reset", COVER_KEY);
    set(".js-bg-reset", BG_KEY);
  }

  /* 通用：按目标宽高比居中裁剪并压缩为 JPEG dataURL */
  function cropImage(file, outW, outH){
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")){ reject(new Error("请选择图片文件（JPG / PNG / WebP / GIF）")); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("图片读取失败，请换一张试试"));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("图片读取失败，请换一张试试"));
        img.onload = () => {
          const srcRatio = img.width / img.height;
          const dstRatio = outW / outH;
          let sx = 0, sy = 0, sw = img.width, sh = img.height;
          if (srcRatio > dstRatio){ sw = img.height * dstRatio; sx = (img.width - sw) / 2; }
          else { sh = img.width / dstRatio; sy = (img.height - sh) / 2; }
          const canvas = document.createElement("canvas");
          canvas.width = outW; canvas.height = outH;
          canvas.getContext("2d").drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);
          resolve(canvas.toDataURL("image/jpeg", 0.85));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  /* 原样读取（不做 canvas 重编码，保留 GIF / 动态 WebP 动画） */
  function readRawImage(file){
    return new Promise((resolve, reject) => {
      if (!file || !file.type.startsWith("image/")){ reject(new Error("请选择图片文件（JPG / PNG / WebP / GIF）")); return; }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("图片读取失败，请换一张试试"));
      reader.onload = () => resolve(reader.result);
      reader.readAsDataURL(file);
    });
  }
  function isAnimatedImage(file){
    return file.type === "image/gif" || file.type === "image/webp" ||
           /\.(gif|webp)$/i.test(file.name || "");
  }
  /* 背景类图片：动图保留动画，静态图居中裁剪压缩 */
  function prepareBackground(file, outW, outH){
    return isAnimatedImage(file) ? readRawImage(file) : cropImage(file, outW, outH);
  }
  function storeImage(key, data){
    try { localStorage.setItem(key, data); }
    catch(e){ throw new Error("本地存储空间不足，请换一张更小的图片或动图（建议 3MB 以内）"); }
  }

  /* --- 圆形头像：优先站点素材，管理模式下可本机上传预览 --- */
  function applyAvatar(src){
    document.querySelectorAll(".js-avatar").forEach(img => {
      if (src){
        img.onload = () => {
          img.hidden = false;
          document.querySelectorAll(".js-avatar-fallback").forEach(el => { el.hidden = true; });
        };
        img.onerror = () => {
          img.hidden = true; img.removeAttribute("src");
          document.querySelectorAll(".js-avatar-fallback").forEach(el => { el.hidden = false; });
        };
        if (img.getAttribute("src") !== src) img.src = src;
        img.hidden = false;
      } else {
        img.onload = null; img.onerror = null;
        img.removeAttribute("src"); img.hidden = true;
      }
    });
    document.querySelectorAll(".js-avatar-fallback").forEach(el => { el.hidden = !!src; });
  }
  function refreshAvatar(){
    syncResetButtons();
    resolveSource(AVATAR_KEY, SITE_ASSETS.avatar).then(applyAvatar);
  }
  const avatarInput = document.getElementById("avatarInput");
  if (avatarInput){
    avatarInput.addEventListener("change", async (e) => {
      try {
        if (!ADMIN) return;
        const file = e.target.files && e.target.files[0];
        if (file && file.type === "image/gif"){ showToast("头像仅支持静态图片，请用 JPG / PNG / WebP"); return; }
        const data = await cropImage(file, 320, 320);
        storeImage(AVATAR_KEY, data);
        applyAvatar(data);
        syncResetButtons();
        showToast("头像已在本机预览，导出素材并推送后访客可见");
      } catch(err) { showToast(err.message); }
      finally { avatarInput.value = ""; }
    });
  }
  refreshAvatar();

  /* --- 头像后面的横幅背景图：优先站点素材，管理模式下可本机上传预览 --- */
  const coverEl = document.getElementById("sideCover");
  function applyCover(src){
    if (!coverEl) return;
    if (src){
      coverEl.style.backgroundImage = 'url("' + src + '")';
      coverEl.classList.add("has-custom");
    } else {
      coverEl.style.backgroundImage = "";
      coverEl.classList.remove("has-custom");
    }
  }
  function refreshCover(){
    syncResetButtons();
    resolveSource(COVER_KEY, SITE_ASSETS.cover).then(applyCover);
  }
  const coverInput = document.getElementById("coverInput");
  if (coverInput){
    coverInput.addEventListener("change", async (e) => {
      try {
        if (!ADMIN) return;
        const file = e.target.files && e.target.files[0];
        const data = await prepareBackground(file, 708, 264);
        storeImage(COVER_KEY, data);
        applyCover(data);
        syncResetButtons();
        showToast(isAnimatedImage(file) ? "动态横幅已在本机预览（GIF 动画保留），导出推送后访客可见" : "横幅已在本机预览，导出素材并推送后访客可见");
      } catch(err) { showToast(err.message); }
      finally { coverInput.value = ""; }
    });
  }
  refreshCover();

  /* --- 整页背景图：优先站点素材，管理模式下可本机上传预览（顶栏/波浪 Banner 共用） --- */
  const pageBgEl = document.getElementById("pageBg");
  const waveBannerEl = document.getElementById("waveBanner");
  function applyBg(src){
    const targets = [pageBgEl, waveBannerEl, document.querySelector(".site-nav")];
    targets.forEach(el => {
      if (!el) return;
      if (src){
        el.style.backgroundImage = 'url("' + src + '")';
        el.classList.add("has-custom");
      } else {
        el.style.backgroundImage = "";
        el.classList.remove("has-custom");
      }
    });
  }
  function refreshBg(){
    syncResetButtons();
    resolveSource(BG_KEY, SITE_ASSETS.bg).then(applyBg);
  }
  const pageBgInput = document.getElementById("pageBgInput");
  if (pageBgInput){
    pageBgInput.addEventListener("change", async (e) => {
      try {
        if (!ADMIN) return;
        const file = e.target.files && e.target.files[0];
        const data = await prepareBackground(file, 1600, 900);
        storeImage(BG_KEY, data);
        applyBg(data);
        syncResetButtons();
        showToast(isAnimatedImage(file) ? "动态页面背景已在本机预览（GIF 动画保留），导出推送后访客可见" : "页面背景已在本机预览，导出素材并推送后访客可见");
      } catch(err) { showToast(err.message); }
      finally { pageBgInput.value = ""; }
    });
  }
  refreshBg();

  /* --- 导出素材：把本机预览的上传图片写成 assets/ 下的文件并重写 site-config.js --- */
  function dataUrlToBlob(dataUrl){
    const parts = dataUrl.split(",");
    const mime = (parts[0].match(/data:([^;]+)/) || [])[1] || "image/jpeg";
    const bin = atob(parts[1] || "");
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return { blob: new Blob([bytes], { type: mime }), mime };
  }
  function mimeToExt(mime){
    if (/png/i.test(mime)) return "png";
    if (/webp/i.test(mime)) return "webp";
    if (/gif/i.test(mime)) return "gif";
    return "jpg";
  }
  function triggerDownload(blob, name){
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }
  function buildExportPayload(){
    const entries = [["avatar", AVATAR_KEY], ["cover", COVER_KEY], ["bg", BG_KEY]];
    const files = [];
    const config = { avatar: "", cover: "", bg: "" };
    entries.forEach(([name, key]) => {
      const local = readLocal(key);
      if (local && local.indexOf("data:") === 0){
        const parsed = dataUrlToBlob(local);
        const ext = mimeToExt(parsed.mime);
        config[name] = "assets/" + name + "." + ext;
        files.push({ name: name + "." + ext, blob: parsed.blob });
      } else if (SITE_ASSETS[name]){
        config[name] = SITE_ASSETS[name];
      }
    });
    const cfg =
      "/* 站点素材配置（由页面「导出素材到 assets/」自动生成）\n" +
      "   avatar / cover / bg 分别对应：头像、侧栏横幅、整页背景；留空使用默认样式。 */\n" +
      "window.SITE_ASSETS = " + JSON.stringify(config, null, 2) + ";\n";
    return { files, config, cfg };
  }
  const exportBtn = document.getElementById("exportAssetsBtn");
  if (exportBtn && ADMIN){
    exportBtn.addEventListener("click", async () => {
      const payload = buildExportPayload();
      if (!payload.files.length && !payload.config.avatar && !payload.config.cover && !payload.config.bg){
        showToast("还没有上传任何素材");
        return;
      }
      let saved = false;
      if (typeof window.showDirectoryPicker === "function"){
        try {
          const dir = await window.showDirectoryPicker({ mode: "readwrite", id: "jintong-assets" });
          if (dir.name.toLowerCase() !== "assets"){
            showToast("请选择项目里的 assets 文件夹");
            return;
          }
          for (const f of payload.files){
            const fh = await dir.getFileHandle(f.name, { create: true });
            const w = await fh.createWritable();
            await w.write(f.blob); await w.close();
          }
          const ch = await dir.getFileHandle("site-config.js", { create: true });
          const cw = await ch.createWritable();
          await cw.write(payload.cfg); await cw.close();
          saved = true;
          showToast("已写入 assets/，提交并推送后访客可见");
        } catch(err){
          if (err && err.name === "AbortError") return;
        }
      }
      if (!saved){
        payload.files.forEach(f => triggerDownload(f.blob, f.name));
        triggerDownload(new Blob([payload.cfg], { type: "text/javascript;charset=utf-8" }), "site-config.js");
        showToast("已下载素材文件，请放入项目 assets/ 目录并推送");
      }
      SITE_ASSETS.avatar = payload.config.avatar;
      SITE_ASSETS.cover = payload.config.cover;
      SITE_ASSETS.bg = payload.config.bg;
    });
  }

  /* --- 侧栏统计与首页统计同步 --- */
  function syncSideStats(){
    const set = (id, val) => { const el = document.getElementById(id); if (el && el.textContent !== val) el.textContent = val; };
    set("sideStatNotes", (document.getElementById("statNotes") || {}).textContent || "0");
    set("sideStatProjects", (document.getElementById("statProjects") || {}).textContent || "0");
    set("sideStatTags", String(Math.max(0, document.querySelectorAll("#noteTags .chip").length - 1)));
  }
  new MutationObserver(syncSideStats).observe(document.body, { childList:true, subtree:true, characterData:true });
  syncSideStats();

  /* --- 顶栏联系方式下拉：移入整个区域保持展开，移出后延迟收起 --- */
  const dd = document.getElementById("contactDropdown");
  let hoverCloseTimer = null;
  function setDropdownOpen(open){
    if (!dd) return;
    dd.classList.toggle("open", open);
    const btn = dd.querySelector(":scope > .icon-btn");
    if (btn) btn.setAttribute("aria-expanded", String(open));
  }
  if (dd){
    dd.addEventListener("mouseenter", () => { clearTimeout(hoverCloseTimer); dd.classList.add("is-hover"); });
    dd.addEventListener("mouseleave", () => {
      clearTimeout(hoverCloseTimer);
      hoverCloseTimer = setTimeout(() => dd.classList.remove("is-hover"), 220);
    });
  }
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape"){ setDropdownOpen(false); if (dd) dd.classList.remove("is-hover"); }
  });

  /* --- 顶栏随向下滚动逐渐隐藏，回到顶部时重新显示 --- */
  const navEl = document.querySelector(".site-nav");
  let navRaf = null;
  function updateNavOnScroll(){
    navRaf = null;
    if (!navEl) return;
    const y = window.scrollY || document.documentElement.scrollTop || 0;
    const p = Math.min(1, Math.max(0, y / 140));
    navEl.style.top = (-p * (navEl.offsetHeight || 60)) + "px";
    navEl.style.opacity = String(1 - p);
    navEl.classList.toggle("nav-fade", p > 0.55);
    const backTop = document.getElementById("dockBackTop");
    if (backTop) backTop.classList.toggle("show", y > 220);
    if (p > 0.55){
      setDropdownOpen(false);
      if (dd) dd.classList.remove("is-hover");
    }
  }
  window.addEventListener("scroll", () => {
    if (navRaf === null) navRaf = requestAnimationFrame(updateNavOnScroll);
  }, { passive:true });
  window.addEventListener("resize", updateNavOnScroll, { passive:true });
  updateNavOnScroll();

  /* --- 搜索：文章关键词 / 标签 / 项目，顶栏弹层与首页共用 --- */
  const searchPopover = document.querySelector(".js-search-popover");
  let searchIndex = null;
  async function ensureSearchIndex(){
    if (searchIndex) return searchIndex;
    try{
      const [nRes, pRes] = await Promise.all([
        fetch("notes-data.json", { cache:"no-store" }),
        fetch("projects.json", { cache:"no-store" })
      ]);
      const notes = nRes.ok ? await nRes.json() : [];
      const projects = pRes.ok ? await pRes.json() : [];
      searchIndex = [
        ...notes.map(n => ({ kind:"note", id:n.id, title:n.title, date:n.date||"", desc:n.excerpt||"", tags:n.tags||[], content:n.content||"" })),
        ...projects.map(p => ({ kind:"project", id:p.url||"#", title:p.name, desc:p.desc||"", tags:p.tags||[], content:"" }))
      ];
    }catch(e){ searchIndex = []; }
    return searchIndex;
  }
  function esc(s){ return typeof escapeHtml === "function" ? escapeHtml(String(s||"")) : String(s||""); }
  function renderSearchResults(box, q){
    if (!box) return;
    const kw = q.trim().toLowerCase();
    if (!kw){ box.innerHTML = ""; box.hidden = true; return; }
    const list = (searchIndex || []).filter(it =>
      [it.title, it.desc, (it.tags||[]).join(" "), it.content||""].join(" ").toLowerCase().includes(kw)
    );
    box.hidden = false;
    if (!list.length){ box.innerHTML = '<p class="search-empty">没有找到相关内容，换个关键词试试</p>'; return; }
    const notes = list.filter(i => i.kind === "note");
    const projects = list.filter(i => i.kind === "project");
    let html = "";
    if (notes.length){
      html += '<p class="search-group-title">文章 · NOTES</p>' + notes.map(i =>
        '<a class="search-result" href="#note/' + encodeURIComponent(i.id) + '">'
        + '<span class="search-result-title">' + esc(i.title) + '</span>'
        + '<span class="search-result-meta">' + esc((i.tags||[]).join(" · ")) + '</span></a>'
      ).join("");
    }
    if (projects.length){
      html += '<p class="search-group-title">项目 · PROJECTS</p>' + projects.map(i => {
        const isUrl = /^https?:\/\//i.test(i.id);
        return '<a class="search-result" href="' + (isUrl ? esc(i.id) : "#projects") + '"'
          + (isUrl ? ' target="_blank" rel="noopener"' : '') + '>'
          + '<span class="search-result-title">' + esc(i.title) + '</span>'
          + '<span class="search-result-meta">' + esc(i.desc || (i.tags||[]).join(" · ")) + '</span></a>';
      }).join("");
    }
    box.innerHTML = html;
  }
  document.querySelectorAll(".js-search-input").forEach(input => {
    input.addEventListener("input", async () => {
      await ensureSearchIndex();
      const boxWrap = input.closest(".search-home, .search-panel");
      if (!boxWrap) return;
      const clear = boxWrap.querySelector(".js-search-clear");
      if (clear) clear.hidden = !input.value;
      renderSearchResults(boxWrap.querySelector(".js-search-results"), input.value);
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter"){
        const first = input.closest(".search-home, .search-panel").querySelector(".search-result");
        if (first){ e.preventDefault(); first.click(); }
      }
    });
  });
  document.querySelectorAll(".js-search-clear").forEach(btn => {
    btn.addEventListener("click", () => {
      const boxWrap = btn.closest(".search-home, .search-panel");
      const input = boxWrap.querySelector(".js-search-input");
      input.value = ""; btn.hidden = true;
      const results = boxWrap.querySelector(".js-search-results");
      if (results){ results.hidden = true; results.innerHTML = ""; }
      input.focus();
    });
  });
  document.querySelectorAll(".js-search-open").forEach(btn => {
    btn.addEventListener("click", () => {
      if (!searchPopover) return;
      searchPopover.hidden = !searchPopover.hidden;
      if (!searchPopover.hidden) searchPopover.querySelector(".js-search-input").focus();
    });
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && searchPopover && !searchPopover.hidden) searchPopover.hidden = true;
  });
  ensureSearchIndex();

  /* --- 侧栏：推荐文章 + 笔记页动态标签云（数据取自 notes-data.json） --- */
  const recBox = document.getElementById("sideRecommend");
  const notesCloud = document.getElementById("notesCloud");
  const REC_STYLES = [
    ["linear-gradient(135deg,#8fc9a3,#4f9d78)","📘"],
    ["linear-gradient(135deg,#c3a6e8,#7e63b5)","🤖"],
    ["linear-gradient(135deg,#f0b27a,#d97b4f)","🚀"],
    ["linear-gradient(135deg,#8ecae6,#4a90b8)","🐳"],
    ["linear-gradient(135deg,#e6a8bd,#b86286)","🧭"],
    ["linear-gradient(135deg,#a8d8c9,#5f9f8e)","🧩"]
  ];
  const CLOUD_COLORS = ["rgba(70,135,215,.88)","rgba(56,168,105,.88)","rgba(158,88,196,.86)","rgba(224,86,146,.86)","rgba(232,138,42,.9)","rgba(226,198,48,.9)","rgba(118,170,58,.88)","rgba(80,186,180,.88)","rgba(198,78,82,.86)","rgba(102,108,198,.88)","rgba(214,112,56,.88)","rgba(128,152,72,.88)"];
  // 错落位置：x%、y px，覆盖较宽区域，形成密集重叠的标签云
  const CLOUD_POS = [[3,4],[40,26],[66,48],[6,70],[44,92],[68,114],[3,136],[38,158],[64,180],[10,202],[44,220],[70,232],[4,244],[36,250],[62,258],[12,268],[46,274],[68,282],[6,290],[40,296]];
  const FALLBACK_TAGS = ["AI","Agent","DevOps","Docker","LLM","MES","Python","RAG","全栈","复盘","数据库"];
  // 生成标签云的 HTML（全部标签，动态错落 + 飘叶）
  function buildCloudHTML(tags){
    const leaves = [0,1,2,3].map(i =>
      '<span class="notes-cloud-leaf" style="--lx:' + (12 + i*23) + '%;--lop:' + (0.45 + (i%2)*0.2).toFixed(2) + ';--lrot:' + (i*37) + 'deg;--ldur:' + (8 + i*1.6).toFixed(1) + 's;--ldelay:' + (-(i*2.3)).toFixed(1) + 's"></span>'
    ).join("");
    const pills = tags.map((t,i) => {
      const color = CLOUD_COLORS[i % CLOUD_COLORS.length];
      const pos = CLOUD_POS[i % CLOUD_POS.length];
      const c = (typeof t === "object" && t) ? t.count : 0;
      const name = (typeof t === "object" && t) ? t.name : t;
      const fs = (0.7 + Math.min(c,3) * 0.07).toFixed(2);
      const rot = (i * 7) % 13 - 6;
      const dx = (i % 5 - 2) * 4;
      const dy = -4 - (i % 4) * 2;
      const drot = (i % 3 - 1) * 2;
      const op = (0.62 + (i % 4) * 0.1).toFixed(2);
      const op2 = Math.min(1, Number(op) + 0.24).toFixed(2);
      const dur = (5.5 + (i % 5) * 0.9).toFixed(1) + "s";
      const delay = (-(i * 0.83) % 8).toFixed(2) + "s";
      return '<button type="button" class="notes-cloud-tag" data-cloud-tag="' + esc(name) + '" title="筛选标签：' + esc(name) + '" style="background:' + color + ';--x:' + pos[0] + '%;--y:' + pos[1] + 'px;--fs:' + fs + 'rem;--rot:' + rot + 'deg;--dx:' + dx + 'px;--dy:' + dy + 'px;--drot:' + drot + 'deg;--op:' + op + ';--op2:' + op2 + ';--dur:' + dur + ';--delay:' + delay + '">' + esc(name) + '</button>';
    }).join("");
    return leaves + pills;
  }
  function renderCloudFallback(){
    const html = buildCloudHTML(FALLBACK_TAGS);
    if (notesCloud && !notesCloud.children.length) notesCloud.innerHTML = html;
  }
  renderCloudFallback();
  async function renderSideExtras(){
    const idx = await ensureSearchIndex();
    const notes = (idx || []).filter(it => it.kind === "note");
    if (!notes.length) return;
    if (recBox){
      recBox.innerHTML = notes.slice(0,3).map((n,i) => {
        const style = REC_STYLES[i % REC_STYLES.length];
        const d = String(n.date || "").slice(0,10);
        return '<a class="rec-item" href="#note/' + encodeURIComponent(n.id) + '" title="' + esc(n.title) + '">'
          + '<span class="rec-thumb" style="background:' + style[0] + '">' + style[1] + '</span>'
          + '<span class="rec-info"><span class="rec-title">' + esc(n.title) + '</span>'
          + '<span class="rec-date"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>' + esc(d) + '</span></span></a>';
      }).join("");
    }
    const freq = new Map();
    notes.forEach(n => (n.tags || []).forEach(t => freq.set(t, (freq.get(t) || 0) + 1)));
    // 显示全部标签（不截断），按使用频次排序
    const tags = [...freq.entries()]
      .sort((a,b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "zh"))
      .map(([name,count]) => ({ name, count }));
    if (tags.length){
      const html = buildCloudHTML(tags);
      if (notesCloud) notesCloud.innerHTML = html;
    }
  }
  renderSideExtras();
  [notesCloud].forEach(box => {
    if (!box) return;
    box.addEventListener("click", (e) => {
      const btn = e.target.closest("[data-cloud-tag]");
      if (!btn) return;
      const tag = btn.dataset.cloudTag;
      location.hash = "#notes";
      setTimeout(() => {
        const chip = [...document.querySelectorAll("#noteTags .chip")].find(c => c.dataset.tag === tag);
        if (chip) chip.click();
      }, 120);
    });
  });

  /* --- 横幅徽章：打字机逐字显示，打完整句保留并停留，再循环（参考 GIF） --- */
  const typerEl = document.getElementById("waveTyperText");
  if (typerEl){
    const phrase = "流水，比的是滔滔不绝！";
    const reduceMotion = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const typeStep = 160, hold = 2600, eraseStep = 80, blank = 500;
    if (reduceMotion){
      typerEl.textContent = phrase;
    } else {
      let ci = 0, phase = "typing";
      function tick(){
        if (phase === "typing"){
          ci++;
          typerEl.textContent = phrase.slice(0, ci);
          if (ci >= phrase.length){ phase = "hold"; setTimeout(tick, hold); }
          else { setTimeout(tick, typeStep); }
        } else if (phase === "hold"){
          phase = "erasing";
          setTimeout(tick, 20);
        } else if (phase === "erasing"){
          ci--;
          typerEl.textContent = phrase.slice(0, ci);
          if (ci <= 0){ phase = "blank"; setTimeout(tick, blank); }
          else { setTimeout(tick, eraseStep); }
        } else {
          phase = "typing"; ci = 0;
          setTimeout(tick, 200);
        }
      }
      setTimeout(tick, 400);
    }
  }

  /* --- 一键复制账号/邮箱 --- */
  async function copyText(text, btn){
    try{
      if (navigator.clipboard && window.isSecureContext){
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement("textarea");
        ta.value = text;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      if (btn){
        const old = btn.textContent;
        btn.textContent = "已复制";
        btn.classList.add("done");
        setTimeout(() => { btn.textContent = old; btn.classList.remove("done"); }, 1600);
      }
      showToast("已复制：" + text);
    }catch(e){
      showToast("复制失败，请手动选中复制");
    }
  }

  document.addEventListener("click", (e) => {
    const resetBtn = e.target.closest(".js-avatar-reset");
    if (resetBtn){
      try { localStorage.removeItem(AVATAR_KEY); } catch(err) {}
      refreshAvatar();
      showToast("已恢复站点头像");
      return;
    }
    const coverResetBtn = e.target.closest(".js-cover-reset");
    if (coverResetBtn){
      try { localStorage.removeItem(COVER_KEY); } catch(err) {}
      refreshCover();
      showToast("已恢复站点横幅");
      return;
    }
    const bgResetBtn = e.target.closest(".js-bg-reset");
    if (bgResetBtn){
      try { localStorage.removeItem(BG_KEY); } catch(err) {}
      refreshBg();
      showToast("已恢复站点页面背景");
      return;
    }
    const copyBtn = e.target.closest(".copy-btn[data-copy]");
    if (copyBtn){
      e.preventDefault();
      copyText(copyBtn.dataset.copy, copyBtn);
      return;
    }
    if (dd && e.target.closest("#contactDropdown > .icon-btn")){
      setDropdownOpen(!dd.classList.contains("open"));
      return;
    }
    if (dd && !dd.contains(e.target)){ setDropdownOpen(false); dd.classList.remove("is-hover"); }
    if (searchPopover && !searchPopover.hidden && !searchPopover.contains(e.target) && !e.target.closest(".js-search-open")){
      searchPopover.hidden = true;
    }
    const scrollEl = e.target.closest("[data-scroll]");
    if (scrollEl){
      e.preventDefault();
      const target = document.getElementById(scrollEl.dataset.scroll);
      if (!target) return;
      const scrollToTarget = () => {
        const y = target.getBoundingClientRect().top + window.pageYOffset - 24;
        window.scrollTo({ top: Math.max(0, y), behavior: "smooth" });
      };
      const wantedView = scrollEl.dataset.scrollView;
      const activeView = document.querySelector(".view.active");
      if (wantedView && (!activeView || activeView.id !== "view-" + wantedView)){
        location.hash = "#" + wantedView;
        setTimeout(scrollToTarget, 120);
      } else if (!wantedView && (!activeView || activeView.id !== "view-home")){
        location.hash = "#home";
        setTimeout(scrollToTarget, 120);
      } else {
        scrollToTarget();
      }
    }
  });
})();

/* ===== 侧栏：菱形按钮收起/展开 + 拖拽竖线调宽，左右两侧宽度联动 ===== */
(function(){
  const divider = document.querySelector(".sidebar-divider");
  const sidebar = document.querySelector(".sidebar");
  if (!divider || !sidebar) return;
  const KEY = "jt-side-w", CKEY = "jt-side-collapsed", DEF = 236, MIN = 180, MAX = 420;
  const root = document.documentElement;
  const toggleBtn = divider.querySelector(".side-toggle");
  function currentWidth(){
    return parseFloat(getComputedStyle(root).getPropertyValue("--side-w")) || DEF;
  }
  function setWidth(px){
    const w = Math.max(MIN, Math.min(MAX, Math.round(px)));
    root.style.setProperty("--side-w", w + "px");
  }
  function isCollapsed(){ return document.body.classList.contains("side-collapsed"); }
  function setCollapsed(on){
    document.body.classList.toggle("side-collapsed", on);
    root.style.setProperty("--side-current", on ? "0px" : "var(--side-w)");
    if (toggleBtn){
      const label = on ? "展开侧栏" : "收起侧栏";
      toggleBtn.title = label;
      toggleBtn.setAttribute("aria-label", label);
    }
    try { localStorage.setItem(CKEY, on ? "1" : "0"); } catch(e){}
  }
  try {
    const saved = parseInt(localStorage.getItem(KEY), 10);
    if (saved >= MIN && saved <= MAX) setWidth(saved);
    if (localStorage.getItem(CKEY) === "1") setCollapsed(true);
  } catch(e){}

  /* 菱形按钮：点击切换收起/展开，阻止冒泡以免触发竖线拖拽 */
  if (toggleBtn){
    toggleBtn.addEventListener("pointerdown", (e) => e.stopPropagation());
    toggleBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      setCollapsed(!isCollapsed());
    });
  }

  let dragging = false, startX = 0, startW = 0;
  divider.addEventListener("pointerdown", (e) => {
    if (isCollapsed()) return;
    if (getComputedStyle(sidebar).position !== "fixed") return;
    dragging = true;
    startX = e.clientX;
    startW = currentWidth();
    divider.classList.add("dragging");
    document.body.classList.add("resizing");
    try { divider.setPointerCapture(e.pointerId); } catch(err){}
    e.preventDefault();
  });
  divider.addEventListener("pointermove", (e) => {
    if (dragging) setWidth(startW + (e.clientX - startX));
  });
  function stop(){
    if (!dragging) return;
    dragging = false;
    divider.classList.remove("dragging");
    document.body.classList.remove("resizing");
    try { localStorage.setItem(KEY, String(currentWidth())); } catch(e){}
  }
  divider.addEventListener("pointerup", stop);
  divider.addEventListener("pointercancel", stop);
  divider.addEventListener("dblclick", () => {
    if (isCollapsed()) return;
    setWidth(DEF);
    try { localStorage.removeItem(KEY); } catch(e){}
  });
})();

/* ===== 右侧悬浮工具栏与天气效果（回顶 / 首页 / 主题 / 雪 / 雨 / 太阳） ===== */
(function(){
  const dock = document.getElementById("floatDock");
  const settingsBtn = document.getElementById("dockSettings");
  const canvas = document.getElementById("weatherCanvas");
  const sunEl = document.getElementById("sunEffect");
  const ctx = canvas ? canvas.getContext("2d") : null;
  if (!dock || !ctx) return;

  let mode = "none", particles = [], raf = null;
  function sizeCanvas(){
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.floor(innerWidth * dpr);
    canvas.height = Math.floor(innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }
  sizeCanvas();
  window.addEventListener("resize", sizeCanvas, { passive:true });

  function spawn(randomY){
    if (mode === "snow"){
      return { x:Math.random()*innerWidth, y:randomY ? Math.random()*innerHeight : -12,
        r:1.4+Math.random()*3.2, vy:.55+Math.random()*1.35,
        sway:Math.random()*Math.PI*2, amp:.35+Math.random()*1.05,
        op:.35+Math.random()*.55 };
    }
    return { x:Math.random()*(innerWidth+160)-40, y:randomY ? Math.random()*innerHeight : -30,
      len:10+Math.random()*15, vy:9+Math.random()*7, vx:-2.2-Math.random()*1.4,
      op:.22+Math.random()*.35 };
  }
  function draw(){
    ctx.clearRect(0,0,innerWidth,innerHeight);
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    if (mode === "snow"){
      ctx.fillStyle = dark ? "#ffffff" : "#8fb6d8";
      particles.forEach(p => {
        p.y += p.vy; p.sway += .016; p.x += Math.sin(p.sway) * p.amp;
        if (p.y > innerHeight + 12 || p.x > innerWidth + 20) Object.assign(p, spawn(false));
        ctx.globalAlpha = p.op;
        ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI*2); ctx.fill();
      });
    } else if (mode === "rain"){
      ctx.strokeStyle = dark ? "#bcd7f0" : "#5d8fc0";
      ctx.lineWidth = 1.2;
      particles.forEach(p => {
        p.x += p.vx; p.y += p.vy;
        if (p.y > innerHeight + 24 || p.x < -60) Object.assign(p, spawn(false));
        ctx.globalAlpha = p.op;
        ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x - p.vx * 1.3, p.y - p.len); ctx.stroke();
      });
    }
    ctx.globalAlpha = 1;
    if (mode === "snow" || mode === "rain") raf = requestAnimationFrame(draw);
  }
  function setWeather(next){
    mode = (mode === next) ? "none" : next;
    if (sunEl) sunEl.classList.toggle("on", mode === "sun");
    document.querySelectorAll("[data-dock]").forEach(b => b.classList.toggle("active", b.dataset.dock === mode));
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    ctx.clearRect(0,0,innerWidth,innerHeight);
    if (mode === "snow" || mode === "rain"){
      const count = mode === "snow" ? Math.min(110, Math.round(innerWidth/11)) : Math.min(150, Math.round(innerWidth/9));
      particles = Array.from({length:count}, () => spawn(true));
      raf = requestAnimationFrame(draw);
    }
  }
  function syncThemeBtn(){
    const btn = document.querySelector('[data-dock="theme"]');
    if (btn) btn.classList.toggle("active", document.documentElement.getAttribute("data-theme") === "dark");
  }
  syncThemeBtn();
  new MutationObserver(syncThemeBtn).observe(document.documentElement, { attributes:true, attributeFilter:["data-theme"] });

  dock.addEventListener("mouseenter", () => settingsBtn.setAttribute("aria-expanded", "true"));
  dock.addEventListener("mouseleave", () => {
    if (!dock.classList.contains("panel-open")) settingsBtn.setAttribute("aria-expanded", "false");
  });
  dock.addEventListener("click", (e) => {
    const tool = e.target.closest("[data-dock]");
    if (tool){
      const kind = tool.dataset.dock;
      if (kind === "theme"){
        const cur = document.documentElement.getAttribute("data-theme");
        if (typeof applyTheme === "function") applyTheme(cur === "dark" ? "light" : "dark");
        else document.documentElement.setAttribute("data-theme", cur === "dark" ? "light" : "dark");
      } else {
        setWeather(kind);
      }
      return;
    }
    if (e.target.closest("#dockSettings")){
      if (window.matchMedia && window.matchMedia("(hover: none)").matches){
        const open = dock.classList.toggle("panel-open");
        settingsBtn.setAttribute("aria-expanded", String(open));
      }
      return;
    }
    if (e.target.closest("#dockBackTop")){
      window.scrollTo({ top:0, behavior:"smooth" });
      return;
    }
    if (e.target.closest("#dockHome")){
      location.hash = "#home";
      window.scrollTo({ top:0, behavior:"smooth" });
    }
  });
  document.addEventListener("click", (e) => {
    if (dock.classList.contains("panel-open") && !dock.contains(e.target)){
      dock.classList.remove("panel-open");
      settingsBtn.setAttribute("aria-expanded", "false");
    }
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && dock.classList.contains("panel-open")){
      dock.classList.remove("panel-open");
      settingsBtn.setAttribute("aria-expanded", "false");
    }
  });
})();
