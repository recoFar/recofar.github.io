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
/* 本地 Markdown 渲染器：CDN 不可用时也能按 MD 格式显示，不依赖外部网络 */
function renderMarkdownFallback(md){
  const src = String(md || "").replace(/\r\n?/g, "\n");
  const blocks = [];
  function hold(html){ const i = blocks.length; blocks.push(html); return "\u0000B" + i + "\u0000"; }
  // 先抽出围栏代码块，避免内部语法被行内规则改写
  let text = src.replace(/```([\w+-]*)\n?([\s\S]*?)```/g, (_, lang, code) => {
    const cls = lang ? ' class="language-' + escapeHtml(lang) + ' hljs"' : ' class="hljs"';
    return hold("<pre><code" + cls + ">" + highlightCode(code.replace(/\n$/, ""), lang) + "</code></pre>");
  });
  function inline(s){
    const codes = [];
    let out = escapeHtml(s);
    out = out.replace(/`([^`]+)`/g, (_, c) => {
      const i = codes.length; codes.push("<code>" + c + "</code>");
      return "\u0000C" + i + "\u0000";
    });
    out = out.replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
      (_, alt, url) => '<img src="' + escapeHtml(url) + '" alt="' + alt + '" loading="lazy">');
    out = out.replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+"[^"]*")?\)/g,
      (_, label, url) => '<a href="' + escapeHtml(url) + '" target="_blank" rel="noopener">' + label + "</a>");
    out = out.replace(/\*\*\*([^*]+)\*\*\*/g, "<strong><em>$1</em></strong>");
    out = out.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    out = out.replace(/__([^_]+)__/g, "<strong>$1</strong>");
    out = out.replace(/(^|[^*])\*([^*\n]+)\*/g, "$1<em>$2</em>");
    out = out.replace(/(^|[^_])_([^_\n]+)_/g, "$1<em>$2</em>");
    out = out.replace(/~~([^~]+)~~/g, "<del>$1</del>");
    return out.replace(/\u0000C(\d+)\u0000/g, (_, i) => codes[+i]);
  }
  const lines = text.split("\n");
  const html = [];
  let i = 0;
  function isSpecial(line){
    return /^\s*$/.test(line) || /^#{1,6}\s/.test(line) || /^\s*>\s?/.test(line) ||
      /^\s*([-*+]|\d+[.)])\s+/.test(line) || /^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line) ||
      /^\|.*\|/.test(line);
  }
  while (i < lines.length){
    const line = lines[i];
    if (/^\s*$/.test(line)){ i++; continue; }
    const h = line.match(/^(#{1,6})\s+(.*)$/);
    if (h){ const lv = h[1].length; html.push("<h" + lv + ">" + inline(h[2].trim()) + "</h" + lv + ">"); i++; continue; }
    if (/^\s*(-{3,}|\*{3,}|_{3,})\s*$/.test(line)){ html.push("<hr>"); i++; continue; }
    if (/^\s*>\s?/.test(line)){
      const buf = [];
      while (i < lines.length && /^\s*>\s?/.test(lines[i])) buf.push(lines[i].replace(/^\s*>\s?/, ""));
      html.push("<blockquote><p>" + buf.map(inline).join("<br>") + "</p></blockquote>");
      continue;
    }
    // GFM 表格
    if (/^\|.*\|/.test(line) && i + 1 < lines.length && /^\s*\|?[\s:|-]+\|?\s*$/.test(lines[i+1]) && lines[i+1].includes("-")){
      const cells = s => s.trim().replace(/^\||\|$/g, "").split("|").map(c => c.trim());
      const head = cells(line); i += 2;
      const rows = [];
      while (i < lines.length && /^\|.*\|/.test(lines[i])){ rows.push(cells(lines[i])); i++; }
      html.push("<table><thead><tr>" + head.map(c => "<th>" + inline(c) + "</th>").join("") +
        "</tr></thead><tbody>" + rows.map(r => "<tr>" + r.map(c => "<td>" + inline(c) + "</td>").join("") + "</tr>").join("") +
        "</tbody></table>");
      continue;
    }
    // 列表（无序 / 有序，含任务列表）
    const ul = line.match(/^\s*[-*+]\s+(.*)$/), ol = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (ul || ol){
      const ordered = !!ol;
      const items = [];
      const pat = ordered ? /^\s*\d+[.)]\s+(.*)$/ : /^\s*[-*+]\s+(.*)$/;
      while (i < lines.length){
        const m = lines[i].match(pat);
        if (!m) break;
        let body = m[1];
        const task = !ordered && body.match(/^\[([ xX])\]\s+(.*)$/);
        if (task) body = '<input type="checkbox" disabled' + (task[1].toLowerCase() === "x" ? " checked" : "") + "> " + inline(task[2]);
        else body = inline(body);
        items.push("<li>" + body + "</li>");
        i++;
      }
      html.push("<" + (ordered ? "ol" : "ul") + ">" + items.join("") + "</" + (ordered ? "ol" : "ul") + ">");
      continue;
    }
    // 普通段落：合并连续行
    const buf = [line]; i++;
    while (i < lines.length && !isSpecial(lines[i])) buf.push(lines[i++]);
    html.push("<p>" + buf.map(inline).join("<br>") + "</p>");
  }
  return html.join("\n").replace(/\u0000B(\d+)\u0000/g, (_, k) => blocks[+k]);
}
/* ===== [TOC] 目录支持 =====
 * [TOC] 是 Typora / 飞书文档 / markdown-it-toc 等工具约定的「目录占位符」，
 * 并不是标准 GFM 语法：marked 与上面的本地兜底渲染器都不认识它，只会原样输出成文字。
 * 这里在渲染前统一处理：规范化标题写法 → 收集标题 → 生成目录 → 给标题注入锚点 id。
 * 目录项用 button + data-toc-target + scrollIntoView 跳转，避免改动 location.hash
 * 而触发本站的 hash 路由（hashchange → navigate）。
 */
const TOC_TOKEN = "\u0000JT_TOC\u0000";
const TOC_LINE = /^\s*\[TOC\]\s*$/i;

/* 兼容 "####标题" 这种 # 后漏空格的写法（飞书 / Typora 导出常见），跳过代码块 */
function normalizeHeadings(md){
  let inFence = false;
  return String(md || "").replace(/\r\n?/g, "\n").split("\n").map(line => {
    if (/^\s*(```|~~~)/.test(line)){ inFence = !inFence; return line; }
    if (inFence) return line;
    return line.replace(/^(\s{0,3})(#{1,6})([^\s#])/, "$1$2 $3");
  }).join("\n");
}
function collectHeadings(md){
  const list = [], seen = Object.create(null);
  let inFence = false;
  String(md || "").split("\n").forEach(line => {
    if (/^\s*(```|~~~)/.test(line)){ inFence = !inFence; return; }
    if (inFence) return;
    const m = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (!m) return;
    const text = m[2].replace(/[*_`~\[\]]/g, "").trim();
    const base = text.toLowerCase().replace(/\s+/g, "-").replace(/[^\w\u4e00-\u9fa5-]/g, "") || "section";
    let id = base, k = 1;
    while (seen[id]) id = base + "-" + (k++);
    seen[id] = 1;
    list.push({ level: m[1].length, text, id });
  });
  return list;
}
/* 按标题出现顺序把 slug 写进 <hN>，渲染器自带的 id 一律覆盖，保证目录与锚点严格一致 */
function injectHeadingIds(html, headings){
  let i = 0;
  return String(html).replace(/<h([1-6])(\s[^>]*)?>/gi, (all, lv, attrs) => {
    if (i >= headings.length) return all;
    const h = headings[i++];
    const clean = (attrs || "").replace(/\s+id=["'][^"']*["']/gi, "");
    return "<h" + lv + clean + ' id="' + escapeHtml(h.id) + '">';
  });
}
function buildTocHtml(headings){
  const min = headings.length ? Math.min.apply(null, headings.map(h => h.level)) : 1;
  const items = headings.map(h =>
    '<li class="note-toc-item toc-lv-' + Math.min(h.level - min + 1, 6) + '">' +
    '<button type="button" class="note-toc-link" data-toc-target="' + escapeHtml(h.id) + '">' +
    escapeHtml(h.text) + "</button></li>").join("");
  return '<nav class="note-toc" aria-label="文章目录">' +
    '<div class="note-toc-title">目录 <span class="note-toc-count">' + headings.length + " 节</span></div>" +
    (items ? '<ol class="note-toc-list">' + items + "</ol>" : '<p class="note-toc-empty">本文暂无标题</p>') +
    "</nav>";
}
function renderMarkdown(md){
  const src = normalizeHeadings(md);
  const clean = src.split("\n").map(l => TOC_LINE.test(l) ? TOC_TOKEN : l).join("\n");
  const hasToc = clean.indexOf(TOC_TOKEN) !== -1;
  const headings = hasToc ? collectHeadings(clean) : [];
  let html = MARKED_OK ? marked.parse(clean) : renderMarkdownFallback(clean);
  if (hasToc){
    html = injectHeadingIds(html, headings);
    const toc = buildTocHtml(headings);
    html = html.replace(/<p>\s*\u0000JT_TOC\u0000\s*<\/p>/g, toc).split(TOC_TOKEN).join(toc);
  }
  return html;
}

/* ===== 数据加载 ===== */
function showDataError(err){
  const banner = $("#dataBanner");
  banner.classList.add("show");
  banner.innerHTML =
    "文章/项目数据加载失败（" + escapeHtml(String(err && err.message || err)) +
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
/* ===== 文章页：标签图标与「资源管理器式」四种文章视图 ===== */
const NOTES_VIEWS = ["details","large","tile"];
const NOTES_PAGE_SIZE = { details:6, large:6, tile:9 };
let notesView = "large";   // 进入文章主页默认用「大图标」
let notesPage = 1;
const TAG_ICON_MAP = {
  "全部":"📚","AI":"🤖","Agent":"🧩","LLM":"🧠","RAG":"🔎","Docker":"🐳","DevOps":"🔧",
  "Python":"🐍","Linux":"🐧","数据库":"🗄","MySQL":"🗄","全栈":"🌐","系统架构":"🏗",
  "工业软件":"⚙","MES":"🏭","复盘":"🔍","容器":"📦","笔记":"📝","前端":"🎨","后端":"🛠","项目":"📁"
};
const TAG_FALLBACK_ICONS = ["🔖","📘","🧭","🧪","🗂","💡","🧱","🎯","📌","🧬"];
const TAG_BG_PALETTE = [
  "rgba(70,135,215,.18)","rgba(56,168,105,.18)","rgba(158,88,196,.16)","rgba(224,86,146,.16)",
  "rgba(232,138,42,.18)","rgba(118,170,58,.18)","rgba(80,186,180,.18)","rgba(198,78,82,.16)"
];
function tagStyle(t){
  const s = String(t || "");
  let h = 0; for (let i=0;i<s.length;i++) h = (h*31 + s.charCodeAt(i)) >>> 0;
  return { ico: TAG_ICON_MAP[s] || TAG_FALLBACK_ICONS[h % TAG_FALLBACK_ICONS.length],
           bg: TAG_BG_PALETTE[h % TAG_BG_PALETTE.length] };
}
function noteIconHtml(n){
  const st = tagStyle(asArray(n.tags)[0] || n.title);
  const cover = String(n.cover || "").trim();
  return '<span class="ne-ico" style="--ico-bg:' + st.bg + '">'
    + (cover ? '<img src="' + escapeHtml(cover) + '" alt="" loading="lazy">' : st.ico)
    + "</span>";
}
/* 从正文提取一段纯文本作为「详细信息」里的内容预览 */
function notePreview(n, max){
  const limit = max || 130;
  const text = String(n.body || "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/^\s*\[TOC\]\s*$/gim, " ")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/[*_`>~|]/g, "")
    .replace(/\s+/g, " ")
    .trim();
  const src = text || String(n.excerpt || "");
  return src.length > limit ? src.slice(0, limit) + "…" : src;
}
function noteCoverHtml(n){
  const st = tagStyle(asArray(n.tags)[0] || n.title);
  const cover = String(n.cover || "").trim();
  return '<span class="nl-cover-inner" style="--ico-bg:' + st.bg + '">'
    + (cover ? '<img src="' + escapeHtml(cover) + '" alt="" loading="lazy">' : '<span class="nl-fallback">' + st.ico + "</span>")
    + "</span>";
}
function noteEntryHtml(n, view){
  const href = "#note/" + encodeURIComponent(n.id);
  const title = escapeHtml(n.title), date = escapeHtml(n.date || "");
  const excerpt = escapeHtml(n.excerpt || ""), tags = chipsHtml(n.tags);
  /* 大图标：文章标识图（cover）+ 标题，每行 3 篇、每页 6 篇 */
  if (view === "large")
    return '<a class="notes-entry notes-large-card" href="' + href + '">'
      + '<div class="nl-cover">' + noteCoverHtml(n) + "</div>"
      + '<div class="nl-title">' + title + "</div></a>";
  if (view === "tile")
    return '<a class="notes-entry" href="' + href + '">' + noteIconHtml(n)
      + '<div class="ne-body"><div class="ne-head"><span class="ne-title">' + title + '</span></div>'
      + '<p class="ne-excerpt">' + excerpt + '</p><div class="ne-tags">' + tags + "</div>"
      + '<span class="ne-date">' + date + "</span></div></a>";
  /* 详细信息：独立卡片，标题 + 正文部分内容 + 日期与标签 */
  return '<a class="notes-entry" href="' + href + '">'
    + '<div class="ne-body"><span class="ne-title">' + title + '</span>'
    + '<p class="ne-excerpt">' + escapeHtml(notePreview(n)) + "</p>"
    + '<div class="ne-foot"><span class="ne-date">' + date + "</span>"
    + (asArray(n.tags).length ? '<div class="ne-tags">' + tags + "</div>" : "")
    + "</div></div></a>";
}
function applyNotesView(v){
  notesView = NOTES_VIEWS.indexOf(v) >= 0 ? v : "large";
  notesPage = 1;
  document.querySelectorAll(".notes-view-btn[data-notes-view]").forEach(btn =>
    btn.classList.toggle("active", btn.dataset.notesView === notesView));
  const layout = document.querySelector("#view-notes .wrap.notes-layout");
  if (layout) layout.dataset.notesView = notesView;
  renderNotesGrid();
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
  $("#noteTags").innerHTML = tags.map(t => {
    const st = tagStyle(t);
    return '<button type="button" class="chip' + (t===currentTag ? " active" : "") + '" data-tag="' + escapeHtml(t) + '">'
      + '<span class="tag-ico" style="--ico-bg:' + st.bg + '">' + st.ico + "</span>"
      + '<span class="tag-label">' + escapeHtml(t) + "</span></button>";
  }).join("");
  $("#notesCount").textContent = NOTES.length;
  const ov = (id, val) => { const el = document.getElementById(id); if (el) el.textContent = val; };
  const sorted = sortedNotes();
  ov("ovNotes", NOTES.length);
  ov("ovTags", uniqueTags().length);
  ov("ovProjects", PROJECTS.length);
  ov("ovUpdated", (sorted[0] && sorted[0].date) || "—");
}
function renderNotesPager(total, totalPages){
  const box = $("#notesPager");
  if (!box) return;
  if (totalPages <= 1){ box.innerHTML = ""; box.hidden = true; return; }
  box.hidden = false;
  let html = '<span class="np-info">共 ' + total + ' 篇 · 第 ' + notesPage + ' / ' + totalPages + ' 页</span>'
    + '<div class="np-btns">'
    + '<button type="button" class="np-btn" data-page="' + (notesPage - 1) + '"' + (notesPage === 1 ? " disabled" : "") + '>上一页</button>';
  for (let p = 1; p <= totalPages; p++)
    html += '<button type="button" class="np-btn' + (p === notesPage ? " active" : "") + '" data-page="' + p + '"' + (p === notesPage ? ' aria-current="page"' : "") + '>' + p + "</button>";
  html += '<button type="button" class="np-btn" data-page="' + (notesPage + 1) + '"' + (notesPage === totalPages ? " disabled" : "") + '>下一页</button></div>';
  box.innerHTML = html;
}
function renderNotesGrid(){
  if (!NOTES.length) return;   // 数据尚未加载时保留占位，避免闪现「没有匹配」提示
  const list = currentTag === "全部"
    ? sortedNotes()
    : sortedNotes().filter(n => asArray(n.tags).includes(currentTag));
  const pageSize = NOTES_PAGE_SIZE[notesView] || 9;
  const totalPages = Math.max(1, Math.ceil(list.length / pageSize));
  if (notesPage > totalPages) notesPage = totalPages;
  if (notesPage < 1) notesPage = 1;
  const pageList = list.slice((notesPage - 1) * pageSize, notesPage * pageSize);
  const grid = $("#notesGrid");
  grid.dataset.notesView = notesView;
  grid.innerHTML = pageList.map(n => noteEntryHtml(n, notesView)).join("");
  $("#notesEmpty").style.display = list.length ? "none" : "block";
  renderNotesPager(list.length, totalPages);
}
function renderProjects(){
  $("#projectsGrid").innerHTML = PROJECTS.map(projectCardHtml).join("");
}
function renderNote(id){
  const n = NOTES.find(x => x.id === id);
  const box = $("#noteReader");
  if (!n){
    box.innerHTML = '<a class="back-link" href="#notes">返回文章列表</a><h1>没有找到这篇文章</h1><p class="tagline">它可能已被删除或地址有误。</p>';
    return;
  }
  box.innerHTML =
    '<a class="back-link" href="#notes"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 19l-7-7 7-7"/></svg>返回文章列表</a>'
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
  if (typeof window.renderSideExtras === "function") window.renderSideExtras();
}

/* ===== 路由 ===== */
const VIEW_TITLES = { home:"首页", notes:"文章", projects:"项目", about:"关于" };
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

  if (viewName === "note"){ renderNote(noteId); document.title = "文章 · JinTong"; }
  else {
    document.title = VIEW_TITLES[viewName] + " · JinTong";
    /* 回到文章主页：显示全部分类，默认大图标 */
    if (viewName === "notes"){
      currentTag = "全部";
      renderTags();
      applyNotesView("large");
    }
  }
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
  /* 点具体标签默认切「详细信息（表格）」，点「全部」回到大图标 */
  applyNotesView(currentTag === "全部" ? "large" : "details");
});
/* 文章查看方式切换：详细信息 / 大图标 / 平铺 */
const notesViewbar = document.querySelector(".notes-viewbar");
if (notesViewbar){
  notesViewbar.addEventListener("click", (e) => {
    const btn = e.target.closest("[data-notes-view]");
    if (btn) applyNotesView(btn.dataset.notesView);
  });
}
/* 分页按钮 */
const notesPager = document.getElementById("notesPager");
if (notesPager){
  notesPager.addEventListener("click", (e) => {
    const btn = e.target.closest("button[data-page]");
    if (!btn || btn.disabled) return;
    notesPage = parseInt(btn.dataset.page, 10) || 1;
    renderNotesGrid();
    const grid = document.getElementById("notesGrid");
    if (grid) grid.scrollIntoView({ behavior:"smooth", block:"start" });
  });
}
applyNotesView(notesView);
window.addEventListener("hashchange", navigate);
/* 目录点击：只滚动到锚点，不改 hash，避免触发上面的 hash 路由 */
document.addEventListener("click", (e) => {
  const link = e.target.closest("[data-toc-target]");
  if (!link) return;
  e.preventDefault();
  const el = document.getElementById(link.dataset.tocTarget);
  if (!el) return;
  el.scrollIntoView({ behavior:"smooth", block:"start" });
  document.querySelectorAll(".note-toc-link.active").forEach(a => a.classList.remove("active"));
  link.classList.add("active");
});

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
  const toast = document.createElement("div");
  toast.className = "copy-toast";
  toast.setAttribute("role", "status");
  document.body.appendChild(toast);
  let toastTimer = null;
  function showToast(msg){
    toast.textContent = msg;
    toast.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toast.classList.remove("show"), 2600);
  }

  /* 站点素材与本地上传：
     线上（GitHub Pages）永远纯展示，任何参数都不开启上传；
     本机两种上传方式：
       A) file:// 打开 index.html#admin：用浏览器文件系统 API 直接写入 assets/ 固定文件名；
       B) 运行 python local_admin.py 后访问 http://127.0.0.1:8000/：POST 直接写入 assets/。 */
  const SITE_ASSETS = (window.SITE_ASSETS && typeof window.SITE_ASSETS === "object") ? window.SITE_ASSETS : {};
  const LOCAL_FILE = location.protocol === "file:";
  const LOCAL_HOST = (location.protocol === "http:" || location.protocol === "https:")
    && /^(127\.0\.0\.1|localhost)(?::\d+)?$/.test(location.host);
  const HASH_ADMIN = /^#admin(?:\/|$)/.test(location.hash);
  let MODE = null; // "file" | "server" | null
  let CAN_UPLOAD = false;
  let dirHandle = null;

  function loadImageOk(src){
    return new Promise(resolve => {
      if (!src){ resolve(false); return; }
      const im = new Image();
      im.onload = () => resolve(true);
      im.onerror = () => resolve(false);
      im.src = src;
    });
  }
  function withBust(src){ return src ? src + (src.indexOf("?") >= 0 ? "&" : "?") + "v=" + Date.now() : null; }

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
        img.src = src;
        img.hidden = false;
      } else {
        img.onload = null; img.onerror = null;
        img.removeAttribute("src"); img.hidden = true;
      }
    });
    document.querySelectorAll(".js-avatar-fallback").forEach(el => { el.hidden = !!src; });
  }
  function applyCover(src){
    const coverEl = document.getElementById("sideCover");
    if (!coverEl) return;
    if (src){ coverEl.style.backgroundImage = 'url("' + src + '")'; coverEl.classList.add("has-custom"); }
    else { coverEl.style.backgroundImage = ""; coverEl.classList.remove("has-custom"); }
  }
  function applyBg(src){
    // 整页背景只挂在 .page-bg 一层 fixed 图层上；顶栏与波浪透出同一张图，
    // 避免多处 background-attachment:fixed 与 sticky 叠加错位出现半透明白条。
    const bg = document.getElementById("pageBg");
    const wave = document.getElementById("waveBanner");
    if (bg) bg.style.backgroundImage = src ? 'url("' + src + '")' : "";
    if (wave) wave.classList.toggle("has-custom", !!src);
  }
  function syncResetButtons(){
    const set = (sel, slot) => document.querySelectorAll(sel).forEach(el => {
      el.hidden = !(CAN_UPLOAD && !!SITE_ASSETS[slot]);
    });
    set(".js-avatar-reset", "avatar");
    set(".js-cover-reset", "cover");
    set(".js-bg-reset", "bg");
  }
  function refreshAll(){
    syncResetButtons();
    loadImageOk(SITE_ASSETS.avatar).then(ok => applyAvatar(ok ? SITE_ASSETS.avatar : null));
    loadImageOk(SITE_ASSETS.cover).then(ok => applyCover(ok ? SITE_ASSETS.cover : null));
    loadImageOk(SITE_ASSETS.bg).then(ok => applyBg(ok ? SITE_ASSETS.bg : null));
  }
  function applyAsset(slot, path, preview){
    SITE_ASSETS[slot] = path || "";
    const src = preview || withBust(path);
    if (slot === "avatar") applyAvatar(src);
    else if (slot === "cover") applyCover(src);
    else if (slot === "bg") applyBg(src);
    syncResetButtons();
  }
  function configText(){
    return "/* 站点素材配置（由本地上传自动生成，请勿手动改文件名）\n"
      + "   avatar / cover / bg 分别对应：头像、头像后面的横幅背景、主页整页背景；留空使用默认样式。 */\n"
      + "window.SITE_ASSETS = " + JSON.stringify(SITE_ASSETS, null, 2) + ";\n";
  }
  function downloadBlob(blob, name){
    const a = document.createElement("a");
    const url = URL.createObjectURL(blob);
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { URL.revokeObjectURL(url); a.remove(); }, 1200);
  }
  function enableAdmin(mode){
    MODE = mode;
    CAN_UPLOAD = true;
    document.body.classList.add("admin-mode");
    syncResetButtons();
    const tip = document.querySelector(".asset-admin-tip");
    if (tip){
      tip.innerHTML = mode === "file"
        ? "本地文件模式：先点下方「选择 assets 文件夹」授权一次，之后上传直接写入该目录（固定文件名），推送到 GitHub 后 <a href=\"https://recofar.github.io/\" target=\"_blank\" rel=\"noopener\">线上访客</a> 才能看到。"
        : "本地服务模式：上传直接写入项目 <code>assets/</code>（固定文件名），推送到 GitHub 后 <a href=\"https://recofar.github.io/\" target=\"_blank\" rel=\"noopener\">线上访客</a> 才能看到。";
    }
    const pickBtn = document.querySelector(".js-pick-assets");
    if (pickBtn){
      pickBtn.hidden = mode !== "file";
      if (dirHandle) pickBtn.textContent = "已连接 assets 文件夹 ✓";
    }
  }

  /* --- 方式 A：file:// + #admin，浏览器文件系统 API 直接写 assets/ --- */
  async function dbOpen(){
    return new Promise((res, rej) => {
      const r = indexedDB.open("jt-assets", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("handles");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
  }
  async function restoreDirHandle(){
    if (dirHandle || !window.indexedDB) return;
    try {
      const db = await dbOpen();
      const h = await new Promise((res, rej) => {
        const tx = db.transaction("handles", "readonly");
        const req = tx.objectStore("handles").get("assets");
        req.onsuccess = () => res(req.result || null);
        req.onerror = () => rej(req.error);
      });
      if (h && h.name === "assets") dirHandle = h;
    } catch(e){}
  }
  async function pickAssetsDir(){
    if (dirHandle) return dirHandle;
    if (!window.showDirectoryPicker) throw new Error("NO_FS_API");
    const h = await window.showDirectoryPicker({ mode: "readwrite" });
    if (h.name !== "assets") throw new Error("请选中项目里的 assets 文件夹（当前选中的是 " + h.name + "）");
    dirHandle = h;
    try {
      const db = await dbOpen();
      await new Promise((res, rej) => {
        const tx = db.transaction("handles", "readwrite");
        tx.objectStore("handles").put(h, "assets");
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
    } catch(e){}
    return h;
  }
  async function detectExtFromFile(file){
    const head = new Uint8Array(await file.slice(0, 12).arrayBuffer());
    const s = n => String.fromCharCode.apply(null, head.slice(0, n));
    if (s(6) === "GIF87a" || s(6) === "GIF89a") return "gif";
    if (s(4) === "RIFF" && String.fromCharCode.apply(null, head.slice(8, 12)) === "WEBP") return "webp";
    if (head[0] === 0x89 && s(4) === "\x89PNG") return "png";
    if (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff) return "jpg";
    return null;
  }
  async function writeConfigTo(handle){
    const fh = await handle.getFileHandle("site-config.js", { create: true });
    const w = await fh.createWritable();
    await w.write(configText());
    await w.close();
  }
  function friendlyPickerError(err){
    const msg = String((err && err.message) || err || "");
    if (/user gesture|NotAllowedError|SecurityError|file picker/i.test(msg))
      return "请先点侧栏「选择 assets 文件夹」授权，再上传图片";
    return msg || "上传失败，请重试";
  }
  async function fileUpload(slot, file, handle){
    const ext = await detectExtFromFile(file);
    if (!ext) throw new Error("仅支持 JPG / PNG / WebP / GIF 图片");
    if (file.size > 10 * 1024 * 1024) throw new Error("图片超过 10MB，请压缩后再传");
    const name = slot + "." + ext;
    const path = "assets/" + name;
    if (handle){
      for (const old of [".jpg", ".jpeg", ".png", ".webp", ".gif"]){
        if (slot + old !== name){ try { await handle.removeEntry(slot + old); } catch(e){} }
      }
      const fh = await handle.getFileHandle(name, { create: true });
      const w = await fh.createWritable();
      await w.write(file);
      await w.close();
      await writeConfigTo(handle);
      showToast("已写入 " + path + "，推送后访客可见");
    } else {
      downloadBlob(file, name);
      downloadBlob(new Blob([configText()], { type: "text/javascript;charset=utf-8" }), "site-config.js");
      showToast("已下载 " + name + " 与 site-config.js，请放进项目 assets/ 覆盖");
    }
    return { path, preview: URL.createObjectURL(file) };
  }
  async function fileReset(slot){
    let handle = null;
    try { handle = await pickAssetsDir(); }
    catch(err){
      if (err && err.name === "AbortError") return;
      if (!err || err.message !== "NO_FS_API") throw err;
    }
    if (handle){
      for (const ext of [".jpg", ".jpeg", ".png", ".webp", ".gif"]){
        try { await handle.removeEntry(slot + ext); } catch(e){}
      }
      await writeConfigTo(handle);
      showToast("已删除 assets/" + slot + ".* 并恢复默认");
    } else {
      downloadBlob(new Blob([configText()], { type: "text/javascript;charset=utf-8" }), "site-config.js");
      showToast("已下载 site-config.js，并请手动删除 assets/" + slot + ".*");
    }
  }

  /* --- 方式 B：本机 local_admin.py 的 /api/upload --- */
  async function apiUpload(slot, file){
    const fd = new FormData();
    fd.append("slot", slot);
    fd.append("file", file);
    const res = await fetch("/api/upload", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || "上传失败，请重试");
    return data;
  }
  async function apiReset(slot){
    const fd = new FormData();
    fd.append("slot", slot);
    const res = await fetch("/api/reset", { method: "POST", body: fd });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || !data.ok) throw new Error(data.error || "恢复失败，请重试");
    return data;
  }
  function bindUpload(inputId, slot){
    const input = document.getElementById(inputId);
    if (!input) return;
    input.addEventListener("change", async (e) => {
      if (!CAN_UPLOAD){ input.value = ""; return; }
      const file = input.files && input.files[0];
      if (!file) return;
      // showDirectoryPicker 必须在用户手势内同步调用，不能放到任何 await 之后
      let dirPromise = null;
      if (MODE === "file" && !dirHandle) dirPromise = pickAssetsDir().then(h => ({h}), err => ({err}));
      try {
        if (MODE === "file"){
          const res = dirPromise ? await dirPromise : {h: dirHandle};
          if (res.err) throw res.err;
          const data = await fileUpload(slot, file, res.h || null);
          applyAsset(slot, data.path, data.preview);
        } else {
          const data = await apiUpload(slot, file);
          applyAsset(slot, data.path);
        }
      } catch(err) { showToast(friendlyPickerError(err)); }
      finally { input.value = ""; }
    });
  }
  bindUpload("avatarInput", "avatar");
  bindUpload("coverInput", "cover");
  bindUpload("pageBgInput", "bg");
  const pickAssetsBtn = document.querySelector(".js-pick-assets");
  if (pickAssetsBtn){
    pickAssetsBtn.addEventListener("click", async () => {
      try {
        const h = await pickAssetsDir();
        pickAssetsBtn.textContent = "已连接 assets 文件夹 ✓";
        showToast("已授权 " + h.name + " 文件夹，现在可直接上传");
      } catch(err) { showToast(friendlyPickerError(err)); }
    });
  }
  refreshAll();

  /* 仅本机开启上传：file:// + #admin，或本机 local_admin.py 的 /api/ping；线上任何地址都不开启 */
  if (LOCAL_FILE){
    let sticky = false;
    try { sticky = sessionStorage.getItem("jt-file-admin") === "1"; } catch(e){}
    if (HASH_ADMIN || sticky){
      try { sessionStorage.setItem("jt-file-admin", "1"); } catch(e){}
      restoreDirHandle().then(() => enableAdmin("file"));
    }
  } else if (LOCAL_HOST){
    fetch("/api/ping", { cache: "no-store" })
      .then(r => r.ok ? r.json() : null)
      .then(d => {
        if (d && d.ok && d.local) enableAdmin("server");
      })
      .catch(() => {});
  }

  window.__jtAssetOps = {
    friendlyErr: friendlyPickerError,
    doReset: async function(slot){
      if (!CAN_UPLOAD) return;
      if (MODE === "file"){
        await fileReset(slot);
        applyAsset(slot, "");
      } else {
        await apiReset(slot);
        applyAsset(slot, "");
      }
    },
    exitAdmin: function(){
      try { sessionStorage.removeItem("jt-file-admin"); } catch(e){}
      dirHandle = null;
      location.hash = "#home";
      location.reload();
    }
  };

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
        ...notes.map(n => ({ kind:"note", id:n.id, title:n.title, date:n.date||"", desc:n.excerpt||"", tags:n.tags||[], cover:n.cover||"", content:n.content||"" })),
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

  /* --- 侧栏：最新文章 + 文章页动态标签联动（数据取自 notes-data.json） --- */
  const recBox = document.getElementById("sideRecommend");
  const notesCloud = document.getElementById("notesCloud");
  const REC_STYLES = [
    ["linear-gradient(135deg,#8fc9a3,#4f9d78)","📘"],
    ["linear-gradient(135deg,#c3a6e8,#7e63b5)","🤖"],
    ["linear-gradient(135deg,#f0b27a,#d97b4f)","🚀"],
    ["linear-gradient(135deg,#8ecae6,#4a90b8)","🐳"],
    ["linear-gradient(135deg,#e6a8bd,#b86286)","🧭"],
    ["linear-gradient(135deg,#a8d8c9,#5f9f8e)","🧩"],
    ["linear-gradient(135deg,#f3c98b,#c9933f)","📚"],
    ["linear-gradient(135deg,#9ec5f0,#5a84c4)","🧠"],
    ["linear-gradient(135deg,#c5d98a,#87a14a)","🌱"],
    ["linear-gradient(135deg,#e8a8a8,#c46b6b)","🛠️"]
  ];
  /* 最新文章：默认露出 5 篇，列表可向下滚动查看，最多渲染 10 篇，超出以省略号收尾 */
  const REC_VISIBLE = 5, REC_MAX = 10;
  function syncRecScroll(){
    if (!recBox || !recBox.offsetParent) return;
    const items = recBox.querySelectorAll(".rec-item");
    if (!items.length) return;
    if (items.length <= REC_VISIBLE){
      if (recBox.style.maxHeight !== "none") recBox.style.maxHeight = "none";
      recBox.classList.remove("is-scrollable");
      return;
    }
    const first = items[0], fifth = items[REC_VISIBLE - 1];
    const h = Math.ceil(fifth.offsetTop - first.offsetTop + fifth.offsetHeight);
    if (h > 0){
      const target = h + "px";
      if (recBox.style.maxHeight !== target) recBox.style.maxHeight = target;
      recBox.classList.add("is-scrollable");
    }
  }
  if (recBox){
    if (window.ResizeObserver){
      let roRaf = 0;
      new ResizeObserver(() => {
        cancelAnimationFrame(roRaf);
        roRaf = requestAnimationFrame(syncRecScroll);
      }).observe(recBox.parentElement || recBox);
    }
    window.addEventListener("resize", syncRecScroll, { passive:true });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(syncRecScroll).catch(() => {});
  }
  const CLOUD_COLORS = ["rgba(70,135,215,.88)","rgba(56,168,105,.88)","rgba(158,88,196,.86)","rgba(224,86,146,.86)","rgba(232,138,42,.9)","rgba(226,198,48,.9)","rgba(118,170,58,.88)","rgba(80,186,180,.88)","rgba(198,78,82,.86)","rgba(102,108,198,.88)","rgba(214,112,56,.88)","rgba(128,152,72,.88)"];
  // 错落位置：x%、y px，覆盖较宽区域，形成密集重叠的标签云
  const CLOUD_POS = [[3,4],[40,26],[66,48],[6,70],[44,92],[68,114],[3,136],[38,158],[64,180],[10,202],[44,220],[70,232],[4,244],[36,250],[62,258],[12,268],[46,274],[68,282],[6,290],[40,296]];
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
  async function renderSideExtras(){
    let notes = [];
    if (typeof NOTES !== "undefined" && Array.isArray(NOTES) && NOTES.length){
      notes = NOTES.map(n => ({ id:n.id, title:n.title, date:n.date||"", tags:n.tags||[], cover:n.cover||"" }));
    } else {
      const idx = await ensureSearchIndex();
      notes = (idx || []).filter(it => it.kind === "note");
    }
    const cloudCard = notesCloud ? notesCloud.closest(".notes-cloud") : null;
    if (!notes.length){
      if (recBox){ recBox.innerHTML = ""; recBox.style.maxHeight = "none"; recBox.classList.remove("is-scrollable"); }
      if (notesCloud) notesCloud.innerHTML = "";
      if (cloudCard) cloudCard.hidden = true;
      return;
    }
    if (recBox){
      const allNotes = notes.slice().sort((a,b) => String(b.date || "").localeCompare(String(a.date || "")));
      const latest = allNotes.slice(0, REC_MAX);
      const html = latest.map((n,i) => {
        const style = REC_STYLES[i % REC_STYLES.length];
        const cover = String(n.cover || "").trim();
        const d = String(n.date || "").slice(0,10);
        const thumb = cover
          ? '<span class="rec-thumb has-img"><img class="rec-thumb-img" src="' + esc(cover) + '" alt=""></span>'
          : '<span class="rec-thumb" style="background:' + style[0] + '">' + style[1] + '</span>';
        return '<a class="rec-item" href="#note/' + encodeURIComponent(n.id) + '" title="' + esc(n.title) + '">'
          + thumb
          + '<span class="rec-info"><span class="rec-title">' + esc(n.title) + '</span>'
          + '<span class="rec-date"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="4" width="18" height="18" rx="2"/><path d="M16 2v4M8 2v4M3 10h18"/></svg>' + esc(d) + '</span></span></a>';
      }).join("")
        + (allNotes.length > REC_MAX ? '<a class="rec-more" href="#notes" title="查看全部 ' + allNotes.length + ' 篇文章">…</a>' : "");
      recBox.innerHTML = html;
      recBox.scrollTop = 0;
      requestAnimationFrame(syncRecScroll);
      setTimeout(syncRecScroll, 60);
    }
    const freq = new Map();
    notes.forEach(n => asArray(n.tags).forEach(t => freq.set(t, (freq.get(t) || 0) + 1)));
    // 标签云完全由实际文章的 tags 生成：没有文章/标签就不显示任何标签
    const tags = [...freq.entries()]
      .sort((a,b) => b[1] - a[1] || String(a[0]).localeCompare(String(b[0]), "zh"))
      .map(([name,count]) => ({ name, count }));
    if (notesCloud){
      if (tags.length){
        notesCloud.innerHTML = buildCloudHTML(tags);
        if (cloudCard) cloudCard.hidden = false;
      } else {
        notesCloud.innerHTML = "";
        if (cloudCard) cloudCard.hidden = true;
      }
    }
  }
  window.renderSideExtras = renderSideExtras;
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
      if (window.__jtAssetOps) window.__jtAssetOps.doReset("avatar").catch(err => showToast(window.__jtAssetOps.friendlyErr(err)));
      return;
    }
    const coverResetBtn = e.target.closest(".js-cover-reset");
    if (coverResetBtn){
      if (window.__jtAssetOps) window.__jtAssetOps.doReset("cover").catch(err => showToast(window.__jtAssetOps.friendlyErr(err)));
      return;
    }
    const bgResetBtn = e.target.closest(".js-bg-reset");
    if (bgResetBtn){
      if (window.__jtAssetOps) window.__jtAssetOps.doReset("bg").catch(err => showToast(window.__jtAssetOps.friendlyErr(err)));
      return;
    }
    if (e.target.closest(".js-exit-admin")){
      if (window.__jtAssetOps) window.__jtAssetOps.exitAdmin();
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
  } catch(e){}
  /* 每次打开页面默认只展示主内容，侧栏收起；点击菱形按钮才展开（不记忆上次展开状态） */
  setCollapsed(true);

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
