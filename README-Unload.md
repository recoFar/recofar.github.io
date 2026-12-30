# JinTong 个人博客

一个纯 HTML/CSS/JS 构建的静态个人博客，包含首页、笔记、项目、关于四个页面，支持笔记标签筛选、Markdown 渲染与代码高亮、深浅色模式切换，部署到 GitHub Pages 免费访问。

- 博客作者：JinTong
- GitHub 主页：https://github.com/recoFar
- **导航：https://recofar.github.io**

## 项目结构

```
JinTong-Blog/
├── index.html          # 页面结构（首页 / 笔记 / 项目 / 关于）
├── css/style.css       # 全部样式（设计变量集中在顶部 :root）
├── js/app.js           # 前端逻辑：路由、渲染、数据加载、主题切换
├── assets/             # ★ 站点静态素材（头像 / 侧栏横幅 / 整页背景）
│   ├── site-config.js  # 素材路径配置，所有访客都会读取
│   ├── avatar.jpg      # 头像（约 320×320，圆形裁剪显示，也可是 .gif 动图）
│   ├── cover.jpg       # 侧栏横幅（约 708×264，也可是 .gif / .webp 动图）
│   ├── bg.jpg          # 整页背景（约 1600×900，也可是 .gif / .webp 动图）
│   └── notes/          # 由 build_notes.py 自动复制的笔记图片
├── notes/              # ★ 笔记目录：你的 Markdown 笔记都放在这里
│   ├── rag-principles.md
│   ├── ai-agent-intro.md
│   ├── images/         # 放笔记正文图片与 cover 标识图（可选）
│   └── ...             # 每个 .md 文件 = 一篇笔记
├── notes-data.json     # ★ 由 build_notes.py 自动生成，网页读取它展示笔记
├── projects.json       # 项目数据（想改项目列表，直接编辑这个文件）
├── build_notes.py      # ★ 笔记编译脚本：扫描 notes/ 生成 notes-data.json
├── local_admin.py      # ★ 本地预览与素材上传服务（仅监听 127.0.0.1，线上不执行）
├── .nojekyll           # 告诉 GitHub Pages 不要用 Jekyll 处理
├── README.md           # 简要说明
└── README-Unload.md    # 本文档（含部署与常见问题完整说明）
```

---

## 零、更换头像 / 头像后的横幅背景 / 主页整页背景（只能本地上传，文件名固定）

这是你的个人页面：**线上 `https://recofar.github.io/` 对任何访问者（手机、电脑、带任何参数）都是纯展示，不存在上传功能**。头像、横幅、背景存放在 `assets/` 目录里随站点一起部署，由你在本机上传后推送生效。

### 上传前：打开本地管理入口（两种方式，任选其一）

**方式 A：直接打开本地页面 `#admin`（推荐，不用命令行）**

在浏览器地址栏输入：

```
file:///F:/JinTong-Blog/index.html#admin
```

进入后侧栏即出现上传相机、「上传主页背景」和恢复按钮。**先点侧栏底部「选择 assets 文件夹」按钮**，选中项目里的 `assets` 文件夹（`F://JinTong-Blog//assets`）授权一次；之后上传图片会自动写入该目录，无需再选目录，切到笔记/项目页也不会丢失管理入口。点侧栏「退出管理模式」可回到访客视图。

> 浏览器要求文件夹授权必须由点击直接触发，所以请先点「选择 assets 文件夹」再上传；若跳过授权直接上传，会提示 `Must be handling a user gesture`（Chrome 对 File System Access API 的手势限制），按提示点授权按钮即可。

> 若浏览器不支持直接写目录（部分 Firefox / Safari），上传时会自动改为下载固定文件名 `avatar.*` / `cover.*` / `bg.*` 与 `site-config.js`，把它们放进项目 `assets/` 覆盖即可。
> 注：`file://` 直开时浏览器出于安全会阻止读取 `notes-data.json`，文章列表可能加载失败，但不影响头像/背景的上传与预览。

**方式 B：启动本地上传服务（自动写盘，无需选目录）**

在项目根目录（`F://JinTong-Blog`）打开终端，执行：

```bash
python local_admin.py
```

该脚本**只监听 `127.0.0.1`（本机）**，同时提供本地预览和上传接口，不对外网开放（端口可用 `python local_admin.py 8001` 自定义）。然后浏览器打开 `http://127.0.0.1:8000/` 即可上传，图片直接写进 `assets/`。按 `Ctrl+C` 停止服务。

> **为什么线上不能上传**：`#admin` 只在 `file://` 本地打开时生效；本机服务方式则依赖 `/api/ping` 探测。线上 GitHub Pages 只托管静态文件、不运行任何脚本，因此**任何访问者（手机、电脑，加 `#admin`、`?admin=1` 等任何参数）都看不到上传入口，也无法改动线上站点**。

### 上传步骤：共 3 项素材，其中「背景」有 2 个

1. 用上面任一方式进入本地管理模式（三个上传入口都会常显）。
2. 点击对应入口上传图片，**两个背景互不影响、各自独立保存**：

| 上传内容 | 页面入口（相机 / 按钮位置） | 在页面上的显示位置 | 固定文件名 |
| --- | --- | --- | --- |
| **头像** | 侧栏圆形头像右下角的相机图标 | 圆形头像区域 | `assets/avatar.<ext>` |
| **背景①：头像后面的横幅背景** | 头像上方那条横幅右上角的相机图标 | 仅头像后面的侧栏横幅 | `assets/cover.<ext>` |
| **背景②：主页 / 整页背景** | 侧栏底部「上传主页背景」按钮 | 整个网页底图，同时作用于顶部导航与波浪 Banner | `assets/bg.<ext>` |

> 简单记：**横幅右上角相机 = 头像背后的背景**；**侧栏底部按钮 = 主页整页背景**。两张背景图可以完全不同，也可以分别上传 GIF 动图。

3. **文件名由程序固定设定，无需你起名**：无论选的文件原本叫什么，都会按图片真实格式自动保存为 `avatar.jpg` / `avatar.png` / `avatar.webp` / `avatar.gif`（横幅背景、主页背景同理，分别为 `cover.<ext>`、`bg.<ext>`），并自动删除同位置的旧格式文件、重写 `assets/site-config.js`。上传成功后页面立即显示新素材。
4. 点「恢复站点头像 / 恢复头像横幅背景 / 恢复主页背景」按钮，可直接删除对应文件并清空配置，恢复默认样式。
5. 上传的文件已经直接写进项目 `assets/` 文件夹，**不需要再导出**。提交并推送即可让线上访客看到：

```bash
git add assets
git commit -m "update: 站点素材"
git push
```

约 1 分钟后 `https://recofar.github.io/` 生效。

> **动图支持**：头像、头像后面的横幅背景、主页整页背景三项均支持 JPG / PNG / WebP / GIF；GIF 与 WebP 动图会原样保存、保留动画，静态图显示时自动居中裁剪。单张图片上限 10MB。

> **手动配置**：也可以直接把 `avatar.*`（头像）/ `cover.*`（头像后的横幅背景）/ `bg.*`（主页整页背景）放进 `assets/`，并在 `assets/site-config.js` 里填写对应路径；某项留空字符串 `""` 则使用默认样式。

---

## 一、文章撰写与上传规范（重点：写 Markdown → 跑脚本 → 推送）

**核心流程只有三步：写笔记 → 跑脚本 → 推送。完全不用手写 HTML。**

### 1. 文件放哪里、怎么命名

- 所有文章都是 `notes/` 目录下的 `.md` 文件，**一个 `.md` 文件 = 一篇文章**。
- 文件名建议用英文/拼音短横线，例如 `ai-agent-intro.md`、`rag-principles.md`，避免使用空格和特殊符号；文件名会作为文章 ID 用于链接（`#note/文件ID`），所以**发布后尽量不要改名**，否则旧链接会失效。
- 正文图片**不用提前手动复制到 `notes/images/`**：图片可以放在 `.md` 旁边、任意子目录，甚至直接写电脑上的绝对路径；运行 `python build_notes.py` 时会自动把图片收进 `notes/images/`（目录不存在会自动新建）并发布。当然，直接放 `notes/images/` 也仍然支持。

### 2. 文件头 Frontmatter 规则

文件开头必须用 `---` 包住一段配置，下方才是正文：

```markdown
---
title: AI Agent 开发入门：工具调用与工作流编排
date: 2026-09-15
minutes: 15
tags: [AI, Agent]
excerpt: Agent 的本质是什么？从 ReAct 循环到工具调用，理解一个最小可用 Agent 的组成。
cover: images/ai-agent.png
---

正文从这里开始，支持标准 Markdown 语法……
```

字段规则（**全部可省略**，但建议至少写 `title`、`date`、`tags`）：

| 字段 | 作用 | 格式要求 | 缺省值 |
| --- | --- | --- | --- |
| `title` | 文章标题，显示在卡片、列表和详情页 | 文本 | 文件名 |
| `date` | 发布日期，用于「最新文章」排序 | `YYYY-MM-DD`，如 `2026-09-15` | 文件修改日期 |
| `minutes` | 阅读时长（分钟），显示在卡片上 | 整数 | 按正文字数估算 |
| `tags` | 标签列表，用于文章页「标签 / 分类」筛选与统计 | `[AI, RAG, C#]`，英文逗号分隔；新标签无需注册，自动生效 | 空 |
| `excerpt` | 卡片摘要 | 一句话文本 | 正文第一行 |
| `cover` | 文章**标识图**，只用于侧栏「最新文章」缩略图，不表示正文内容 | 见下方图片规则 | 渐变色 + 表情图标 |

> 注意：字段值里**不要写行内注释**（例如 `cover: images/a.png # 注释` 会把 `# 注释` 当成路径的一部分）；说明请写在文件头之外。

### 3. 正文 Markdown 规则

正文支持常用 Markdown，网页会按格式渲染（即使断网、CDN 加载失败也能正常显示）：

- 标题：`#` ～ `######`
- 加粗 `**文字**`、斜体 `*文字*`、删除线 `~~文字~~`、行内代码 `` `code` ``
- 无序列表 `- 项目`、有序列表 `1. 项目`、任务列表 `- [x] 已完成`
- 引用 `> 引用内容`、分割线 `---`
- 围栏代码块（带语言会自动高亮，如 ```` ```python ````）
- 表格、链接 `[文字](https://...)`、图片 `![说明](images/xxx.png)`
- **文章目录 `[TOC]`**：在正文任意位置独占一行写 `[TOC]`，网页会在该处生成目录卡片，自动汇总全文的 `#` ～ `######` 标题，点击目录项平滑滚动到对应标题。目录层级按标题级别自动缩进，深浅色主题均适配；不写 `[TOC]` 就不会出现目录。标题建议写成 `# 标题`（`#` 后留空格），`####标题` 这种漏空格的写法也能识别。

> `[TOC]` 是 Typora、飞书文档、markdown-it-toc 等工具约定的占位符，**不是标准 Markdown/GFM 语法**；本站已在 `js/app.js` 中单独实现（marked 与断网时的本地渲染器两条路径都支持），无需安装插件。目录跳转只滚动页面、不会改变网址里的 `#`，因此不会和站点自身的页面路由冲突。

### 4. 图片规则（正文图与标识图）

- **正文图片（自动导入，无需先复制）**：写文章时直接按图片实际所在位置写路径即可，执行 `python build_notes.py` 时脚本会自动查找图片 → 复制到 `notes/images/` → 再复制到 `assets/notes/images/` → 改写为网页路径 `assets/notes/images/xxx`，文章详情页即可正常显示。支持：
  - 相对当前 `.md` 的路径：`![说明](截图.png)`、`![说明](./截图.png)`、`![说明](子目录/截图.png)`
  - 相对 `notes/` 或项目根目录的路径：`images/截图.png`、`notes/images/截图.png`
  - Windows 绝对路径：`![说明](C:/Users/xxx/Pictures/截图.png)`（反斜杠也可以）
  - 只写文件名时（如 `截图.png`），还会在「图片 / 桌面 / 下载 / 文档」目录按同名查找
  - 同名但内容不同的图片会自动加 `-文章ID` / `-2` 后缀，不会互相覆盖；`<img src="...">` 写法同样支持
  - **网络图片自动下载**：`http(s)://` 外链（包括飞书这类带签名的临时图片地址）和 `data:image/...` 会在执行 `build_notes.py` 时自动下载到 `notes/images/` 并随站点发布，避免链接过期后访客看到裂图；已下载过的链接会复用本地副本，即使原链接过期，之后重新构建也不会丢图。断网或下载失败时保留原链接并在控制台提示
  - `assets/...` 站点路径原样保留；代码块（```` ``` ````）里的 `![...]` 示例不会被误处理
- **文章标识图 `cover`**：只作为侧栏「最新文章」里的小封面，不代表正文内容。同样支持自动导入：
  - 任意本地路径（相对 `.md`、相对 `notes/`、Windows 绝对路径或仅文件名，规则同上）
  - 站点路径：`assets/xxx.png`
  - 完整网址：`https://example.com/cover.jpg`（同样会在构建时自动下载到本地，避免外链失效）
  - 建议接近正方形或 4:3，页面会自动居中裁剪显示；未填写时沿用渐变色 + 表情图标。
- 正文图片与 `cover` 都可以是 GIF 动图。

### 5. 标签规则

- 文章页左侧「标签 / 分类」面板的方块标签**完全由所有文章的 `tags` 自动汇总生成**，不需要手动维护；侧栏「标签」统计、文章页「站点概览」的标签数字也取自同一份数据。
- 新增带 `C#`、`.NET` 等新标签的文章后，执行 `python build_notes.py`，「标签 / 分类」面板会自动多出对应方块（带按名称哈希分配的图标与底色），点击即可按新标签筛选；侧栏统计与概览数字同步 +1。
- **没有文章或没有标签时，不显示任何标签**，只会保留「全部」。

### 6. 展示规则（首页 / 侧栏「最新文章」）

- 侧栏「最新文章」按 `date` **倒序**排列，最新发布的排最上面（不依赖文件在 JSON 中的顺序）。
- 默认露出 **5 篇**，列表可向下滚动查看更多，最多显示 **10 篇**；文章超过 10 篇时，末尾出现「…」，点击跳转到文章页查看全部。
- 首页卡片、文章列表、统计数字（文章/标签/项目）均从 `notes-data.json` 自动同步。
- **文章页**为左侧「标签 / 分类」面板（每行固定 3 个标签）+ 右侧文章区：标签由所有文章 `tags` 自动汇总成带图标的方块；进入文章主页默认用 **大图标**（文章 `cover` 标识图 + 标题，每行 3 篇），点击某个标签自动切到 **详细信息（表格）**（标题 + 正文部分内容 + 日期），点「全部」回到大图标。右上角工具条可切换 **详细信息 / 大图标 / 平铺** 三种查看方式，各视图带分页：详细信息每页 6 篇、大图标每页 6 个、平铺每页 9 个，超过则在底部出现「上一页 / 页码 / 下一页」，切换标签或视图自动回到第 1 页；首页与文章详情页的显示方式不变。

### 7. 发布 / 修改 / 删除

在项目根目录（`F:\JinTong-Blog`）执行：

```bash
python build_notes.py
```

脚本会扫描 `notes/` 下所有 `.md` 文件，自动生成 `notes-data.json`，并复制笔记图片，同时打印笔记清单供确认（无需任何第三方库，用 `python` 或 `python3` 运行即可）。

确认无误后推送：

```bash
git add .
git commit -m "add: 新笔记"
git push
```

GitHub Pages 收到推送后自动重新部署，约 1 分钟后刷新网页即可看到新笔记、新标签和新的「最新文章」排序。

> **改了样式 / 前端逻辑后，必须给资源加版本号**：`index.html` 里引用的是 `css/style.css?v=11`、`js/app.js?v=11`、`assets/site-config.js?v=11`。浏览器和 GitHub Pages CDN 会缓存这些文件，只覆盖文件内容却不改 `?v=` 时，刷新后仍会加载旧版 JS/CSS（典型现象：文章数据已是新的，但 `[TOC]`、样式等旧功能没变）。每次改完 `css/`、`js/` 或 `assets/site-config.js`，把这三个 `?v=` 的数字统一 +1（如 `v=10`）再推送，即可让所有访客自动加载新版，无需手动清缓存或按 Ctrl+F5。

- **修改文章**：直接改对应 `.md` → `python build_notes.py` → 推送。
- **删除文章**：删除对应 `.md` → `python build_notes.py` → 推送（无用图片也一并删掉更干净）。

### 8. 常见问题

| 现象 | 原因与处理 |
| --- | --- |
| 本地双击 `index.html` 后文章加载失败 | 浏览器禁止 `file://` 读取 JSON；用 `python -m http.server 8000` 后访问 `http://127.0.0.1:8000/` |
| 看不到头像/背景上传按钮 | 线上不提供上传功能；本机打开 `file:///F:/JinTong-Blog/index.html#admin`，或运行 `python local_admin.py` 后访问 `http://127.0.0.1:8000/` |
| 上传后别人看不到 | 上传已直接写入 `assets/`，还需 `git add assets && git commit && git push` 才会在线上生效 |
| 文章里出现 `##`、`**` 等原始符号 | 已内置本地 Markdown 渲染器兜底；若仍出现，检查 `js/app.js` 是否为最新版并强制刷新页面 |
| `[TOC]` 原样显示成文字、没有目录 | `[TOC]` 不是标准 GFM 语法，标准 marked 不认识；本站已单独实现（CDN 与断网兜底两条路径都支持），且 `[TOC]` 必须独占一行、大小写不限。若线上仍是旧效果，多半是浏览器/CDN 缓存了旧 `js/app.js`：临时按 Ctrl+F5 强制刷新，长期按上面「给资源加版本号」处理 |
| 改了 JS/CSS 但线上功能还是旧的 | 浏览器与 GitHub Pages CDN 缓存了静态资源；把 `index.html` 里 `css/style.css`、`js/app.js`、`assets/site-config.js` 的 `?v=` 数字统一 +1 后推送 |

---

## 二、部署到 GitHub Pages

### 1. 新建仓库

登录 GitHub → 右上角 **+** → **New repository** → 仓库名建议 **JinTong-Blog** → 可见性选 **Public** → 创建。

### 2. 上传整个项目

文件较多且有目录结构，推荐用 Git 命令行（网页上传也行，但要保留 `css/`、`js/`、`notes/`、`assets/` 这些文件夹结构）：

```bash
# 在 F:\JinTong-Blog 目录下打开终端
git init
git add .
git commit -m "init: JinTong personal blog"

git branch -M main
git remote add origin https://github.com/recoFar/JinTong-Blog.git
git push -u origin main
```

### 3. 开启 Pages

仓库 → **Settings** → 左侧 **Pages** → **Build and deployment**：
- Source 选 **Deploy from a branch**
- Branch 选 **main**，文件夹选 **/ (root)**
- 点 **Save**

### 4. 访问

等 1～2 分钟，打开：

```
https://recoFar.github.io/JinTong-Blog/
```

（若已把仓库改名为 `recoFar.github.io`，则访问 `https://recofar.github.io/`，本项目全部使用相对路径，无需改代码。）

---

## 三、本地预览

**不要直接双击打开 `index.html` 查看文章**——浏览器出于安全会阻止页面读取本地数据文件，笔记区将显示加载失败提示。请用本地服务器预览：

```bash
# 在 F:\JinTong-Blog 目录下打开终端
python -m http.server 8000
```

然后浏览器访问：`http://localhost:8000`（若需上传头像/背景，直接打开 `file:///F:/JinTong-Blog/index.html#admin`，或运行 `python local_admin.py` 后访问 `http://127.0.0.1:8000/`）。

（部署到 GitHub Pages 后没有这个问题，线上直接访问即可。）

---

## 四、常见问题

**Q1：部署后笔记区空白或提示加载失败？**
- 检查 `notes-data.json` 是否已由 `build_notes.py` 生成并随仓库推送（确认没被手动删除）。
- 检查仓库根目录是否有 `notes-data.json`（与 `index.html` 同级，不在子文件夹）。
- 强制刷新：`Ctrl + F5`。

**Q2：网页上笔记更新了，但本地看到的还是旧的？**
- 本地重新运行 `python build_notes.py`；线上推送后等 1 分钟再访问，必要时强制刷新。

**Q3：换了 GitHub 账号？**
- 全局搜索替换 `recoFar` 为你的新用户名（页面、`README.md`、`README-Unload.md`、`projects.json` 里的链接）。

**Q4：代码高亮 / Markdown 渲染依赖 CDN（marked、highlight.js），断网时会怎样？**
- 已内置本地 Markdown 渲染器：`marked` / `highlight.js` 加载失败时，正文依然会按 Markdown 格式渲染（标题、加粗、列表、代码块、表格、图片等均正常），仅代码块失去语法着色，页面其余功能不受影响。

**Q5：想用短地址 https://recoFar.github.io（不带 /JinTong-Blog）？**

![image-20261204193200326](C:\Users\29865\AppData\Roaming\Typora\typora-user-images\image-20261204193200326.png)

- 把仓库名改成 `recoFar.github.io`（你的用户名 + .github.io），重新推送即可，无需改任何文件（本项目全部使用相对路径）。

**Q6：修改外观？**
- 配色、字体、间距改 `css/style.css` 顶部的 `:root` 设计变量；首页简介、关于页文字改 `index.html` 对应位置；头像/横幅/整页背景按「零、更换头像 / 横幅 / 整页背景」在本地服务上传并推送。

**Q7：为什么线上打不开上传按钮？**
- 这是刻意设计：线上是纯展示页面，任何人（含带 `#admin`、`?admin=1` 参数）都不能上传。请在本机打开 `file:///F:/JinTong-Blog/index.html#admin`（首次上传选中项目 `assets` 文件夹），或运行 `python local_admin.py` 后访问 `http://127.0.0.1:8000/`；图片固定写入 `assets/avatar.*` / `cover.*` / `bg.*`，推送后线上生效。

© 2026 JinTong · 纯静态构建 · 部署于 GitHub Pages
