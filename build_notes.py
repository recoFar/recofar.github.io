#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build_notes.py —— 把 notes/ 目录下的 Markdown 笔记编译成 notes-data.json

用法（在项目根目录执行）：
    python build_notes.py

原理：
    扫描 notes/ 下的所有 .md 文件，解析文件头部的 YAML front matter（--- 之间的
    title / date / tags / minutes / excerpt / cover 字段），正文作为 Markdown 原文保留，
    统一输出到 notes-data.json，供网页运行时读取渲染；同时自动把正文和 cover 中
    引用的本地图片收进 notes/images/ 并发布到 assets/notes/images/。

笔记文件格式（示例见 notes/ 目录）：
    ---
    title: 笔记标题
    date: 2026-09-28
    minutes: 12
    tags: [AI, RAG]
    excerpt: 一句话摘要（可省略，缺省时取正文第一行）
    cover: images/ai-agent.png
    ---
    正文（Markdown 语法）……

注意：字段值后不要写行内注释（如 cover: a.png # 注释），否则注释会被当成值的一部分；
cover 为可选的文章标识图，只用于「最新文章」列表中的缩略图。

图片支持（无需再手动先把图片复制到 notes/images/）：
    正文里直接写图片路径即可，运行 build_notes.py 时会自动查找并复制：
      1. 相对当前 .md 文件的路径：![说明](截图.png)、![说明](./截图.png)、![说明](images/截图.png)
      2. 相对 notes/ 或项目根目录的路径：![说明](assets/pic.png) 会被当作站点路径保留
      3. Windows 绝对路径：![说明](C:/Users/xxx/Pictures/截图.png) 或反斜杠写法
      4. 只写文件名时，还会在「图片 / 桌面 / 下载 / 文档」目录按同名查找
    找到后复制到 notes/images/，再复制到 assets/notes/images/ 并把 Markdown 路径改为
    assets/notes/images/xxx（网页可正常显示）。同名但内容不同的图片会自动加后缀避免覆盖。
    5. 网络图片与内嵌图片：http(s):// 外链（含飞书等临时签名下载链接）和 data:image/...
       会尝试自动下载到 notes/images/ 并随站点发布，避免链接过期后图片失效；
       断网或下载失败时保留原链接并在控制台提示。
    站点根路径 /... 与 assets/... 均原样保留。
    cover 字段同样享受自动导入；代码块（``` / ~~~）里的图片示例不会被误处理。

字段均可省略：title 缺省用文件名；date 缺省用文件修改日期；minutes 缺省按正文字数估算；
tags 缺省为空；excerpt 缺省取正文第一行；cover 缺省时侧栏使用渐变色 + 表情图标。
"""
import ast
import base64
import hashlib
import json
import mimetypes
import re
import shutil
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

BASE = Path(__file__).resolve().parent
NOTES_DIR = BASE / "notes"
IMAGES_DIR = NOTES_DIR / "images"
OUT = BASE / "notes-data.json"

FRONT_MATTER_RE = re.compile(r"^---\s*\n(.*?)\n---\s*\n", re.DOTALL)
IMG_URL_RE = re.compile(r"!\[([^\]]*)\]\(\s*<?([^)\n>]+)>?(?:\s+[\"'][^\"']*[\"'])?\s*\)")
HTML_IMG_RE = re.compile(r"(<img\b[^>]*\bsrc\s*=\s*[\"'])([^\"']+)([\"'])", re.IGNORECASE)
FENCE_RE = re.compile(r"^\s*(```|~~~)")
DRIVE_RE = re.compile(r"^[A-Za-z]:[\\/]")
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp", ".svg", ".avif", ".ico"}
MIME_EXTS = {
    "image/png": ".png", "image/jpeg": ".jpg", "image/gif": ".gif",
    "image/webp": ".webp", "image/bmp": ".bmp", "image/svg+xml": ".svg",
    "image/avif": ".avif", "image/x-icon": ".ico",
}
USER_IMAGE_DIRS = ("Pictures", "Desktop", "Downloads", "Documents")
REMOTE_CACHE = {}
HTTP_TIMEOUT = 12


def parse_value(raw):
    """解析 front matter 字段值：支持字符串、数字、[a, b, c] 列表等"""
    raw = raw.strip()
    if raw.startswith("[") and raw.endswith("]"):
        inner = raw[1:-1].strip()
        if not inner:
            return []
        return [parse_value(item) for item in inner.split(",")]
    try:
        return ast.literal_eval(raw)
    except (ValueError, SyntaxError):
        return raw.strip("'\"").strip()


def parse_front_matter(text):
    """返回 (meta_dict, body_text)。无 front matter 时返回 ({}, 全文)"""
    m = FRONT_MATTER_RE.match(text)
    if not m:
        return {}, text
    meta = {}
    for line in m.group(1).splitlines():
        line = line.strip()
        if not line or ":" not in line:
            continue
        key, _, value = line.partition(":")
        meta[key.strip()] = parse_value(value)
    body = text[m.end():].lstrip("\n")
    return meta, body


def first_line_as_excerpt(body, limit=80):
    line = next((ln.strip() for ln in body.splitlines() if ln.strip()), "")
    line = re.sub(r"[#*`>\[\]()!-]", "", line).strip()
    return line[:limit] + ("…" if len(line) > limit else "")


def is_external_url(raw):
    """外链、data:、站点根路径与站点 assets/ 路径都原样保留"""
    s = str(raw or "").strip().lower()
    return (not s or s.startswith(("http://", "https://", "data:", "file:", "//", "/", "assets/")))


def clean_local_path(raw):
    """把 Markdown 图片地址还原成可查找的本地路径"""
    s = str(raw or "").strip().strip("'\"")
    s = urllib.parse.unquote(s)
    s = s.split("?", 1)[0].split("#", 1)[0]
    return s.replace("\\", "/").strip()


def same_content(a, b):
    """按大小 + SHA-256 判断两个文件是否完全相同"""
    if a.stat().st_size != b.stat().st_size:
        return False
    ha, hb = hashlib.sha256(), hashlib.sha256()
    for path, h in ((a, ha), (b, hb)):
        with path.open("rb") as f:
            for chunk in iter(lambda: f.read(65536), b""):
                h.update(chunk)
    return ha.digest() == hb.digest()


def find_image_source(raw, note_path):
    """按「相对 .md 文件 → 相对 notes/ → 相对项目根 → 常用目录同名」顺序查找图片"""
    clean = clean_local_path(raw)
    if not clean or Path(clean).suffix.lower() not in IMAGE_EXTS:
        return None
    p = Path(clean)
    if DRIVE_RE.match(clean) or clean.startswith("~/"):
        target = p.expanduser()
        return target if target.is_file() else None
    candidates = [note_path.parent / p, NOTES_DIR / p, BASE / p]
    if len(p.parts) == 1:
        home = Path.home()
        candidates += [home / folder / p for folder in USER_IMAGE_DIRS]
    for cand in candidates:
        try:
            resolved = cand.resolve()
        except OSError:
            continue
        if resolved.is_file():
            return resolved
    return None


def choose_dest(src, note_id):
    """在 notes/images/ 中选一个不覆盖已有不同图片的文件名"""
    dest = IMAGES_DIR / src.name
    if not dest.exists() or same_content(dest, src):
        return dest
    stem, suffix = Path(src.name).stem, Path(src.name).suffix
    names = [f"{stem}-{note_id}{suffix}"] + [f"{stem}-{i}{suffix}" for i in range(2, 100)]
    for name in names:
        d = IMAGES_DIR / name
        if not d.exists() or same_content(d, src):
            return d
    return dest


def import_local_image(raw_url, note_path, note_id):
    """自动把任意本地图片收进 notes/images/，返回相对 notes/ 的图片地址"""
    raw = str(raw_url or "").strip()
    if is_external_url(raw):
        return raw
    src = find_image_source(raw, note_path)
    if src is None:
        print(f"  提示：图片未找到，已保留原路径 {raw}")
        return raw
    try:
        rel_in_images = src.resolve().relative_to(IMAGES_DIR.resolve())
    except ValueError:
        IMAGES_DIR.mkdir(parents=True, exist_ok=True)
        dest = choose_dest(src, note_id)
        if not dest.exists() or not same_content(dest, src):
            shutil.copy2(src, dest)
        print(f"  自动导入图片：{raw} → notes/images/{dest.name}")
        return "images/" + dest.name.replace(" ", "%20")
    return "images/" + rel_in_images.as_posix().replace(" ", "%20")


def resolve_local_asset(raw_url, note_path, note_id):
    """把相对 notes/ 的图片复制到 assets/notes/，返回站点可访问路径"""
    raw_url = str(raw_url or "").strip()
    if not raw_url or raw_url.startswith(("http://", "https://", "data:", "//", "/")):
        return raw_url
    clean = urllib.parse.unquote(raw_url.split("?", 1)[0].split("#", 1)[0])
    rel = Path(clean)
    if rel.is_absolute() or ".." in rel.parts:
        return raw_url
    src = (note_path.parent / rel).resolve()
    if not src.is_file():
        return raw_url
    try:
        sub = src.relative_to(NOTES_DIR.resolve())
    except ValueError:
        sub = Path(note_id) / src.name
    dest = BASE / "assets" / "notes" / sub
    dest.parent.mkdir(parents=True, exist_ok=True)
    if (not dest.exists()
            or dest.stat().st_mtime < src.stat().st_mtime
            or dest.stat().st_size != src.stat().st_size):
        shutil.copy2(src, dest)
    return "assets/notes/" + sub.as_posix().replace(" ", "%20")


def download_remote_image(url):
    """把 http(s) 或 data:image 图片下载到 notes/images/，返回 images/xxx；失败返回 None"""
    clean = str(url or "").strip()
    if clean in REMOTE_CACHE:
        return REMOTE_CACHE[clean]
    data, mime, prefix = None, "", "remote"
    digest = hashlib.sha1(clean.encode("utf-8")).hexdigest()[:12]
    # 已下载过的外链直接复用本地副本：即使原临时链接过期，重建也不会丢图
    if clean.lower().startswith(("http://", "https://")) and IMAGES_DIR.is_dir():
        cached = next(IMAGES_DIR.glob(f"remote-{digest}.*"), None)
        if cached and cached.is_file() and cached.stat().st_size:
            result = "images/" + cached.name
            REMOTE_CACHE[clean] = result
            return result
    if clean.lower().startswith("data:image/"):
        try:
            header, _, payload = clean.partition(",")
            mime = header[5:].split(";", 1)[0].lower()
            data = base64.b64decode(payload)
        except ValueError:
            return None
        prefix = "inline"
    elif clean.lower().startswith(("http://", "https://")):
        try:
            req = urllib.request.Request(clean, headers={"User-Agent": "Mozilla/5.0 (compatible; JinTong-Blog builder)"})
            with urllib.request.urlopen(req, timeout=HTTP_TIMEOUT) as resp:
                ctype = resp.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
                if ctype and not ctype.startswith("image/"):
                    print(f"  提示：远程地址不是图片（{ctype}），已保留原链接 {clean[:80]}")
                    return None
                mime = ctype
                data = resp.read()
        except (urllib.error.URLError, OSError, ValueError) as e:
            print(f"  提示：远程图片下载失败（{e}），已保留原链接 {clean[:80]}")
            return None
    else:
        return None
    if not data:
        return None
    ext = MIME_EXTS.get(mime) or mimetypes.guess_extension(mime) or ".png"
    if ext not in IMAGE_EXTS:
        ext = ".png"
    name = f"{prefix}-{digest}{ext}"
    IMAGES_DIR.mkdir(parents=True, exist_ok=True)
    dest = IMAGES_DIR / name
    if not dest.exists() or dest.stat().st_size != len(data):
        dest.write_bytes(data)
    short = clean if len(clean) <= 80 else clean[:80] + "…"
    print(f"  自动下载图片：{short} → notes/images/{name}")
    result = "images/" + name
    REMOTE_CACHE[clean] = result
    return result


def asset_url(raw_url, note_path, note_id):
    """自动导入本地/网络图片 → 发布到 assets/notes/ → 返回网页路径"""
    raw = str(raw_url or "").strip()
    if raw.lower().startswith(("http://", "https://", "data:image/")):
        downloaded = download_remote_image(raw)
        return resolve_local_asset(downloaded, note_path, note_id) if downloaded else raw
    return resolve_local_asset(import_local_image(raw, note_path, note_id), note_path, note_id)


def rewrite_body_images(body, note_path, note_id):
    """将正文 Markdown / HTML 图片的相对路径自动导入并改写（跳过代码块）"""
    out = []
    in_fence = False
    for line in body.splitlines():
        if FENCE_RE.match(line):
            in_fence = not in_fence
            out.append(line)
            continue
        if in_fence:
            out.append(line)
            continue
        line = IMG_URL_RE.sub(
            lambda m: "![" + m.group(1) + "](" + asset_url(m.group(2), note_path, note_id) + ")",
            line
        )
        line = HTML_IMG_RE.sub(
            lambda m: m.group(1) + asset_url(m.group(2), note_path, note_id) + m.group(3),
            line
        )
        out.append(line)
    return "\n".join(out)


def build_note(path):
    meta, body = parse_front_matter(path.read_text(encoding="utf-8"))
    text_len = len(re.sub(r"\s", "", body))
    cover_raw = meta.get("cover") or meta.get("image") or meta.get("icon") or ""
    cover = asset_url(cover_raw, path, path.stem) if str(cover_raw).strip() else ""
    return {
        "id": path.stem,
        "title": str(meta.get("title", path.stem)),
        "date": str(meta.get("date", "") or time.strftime("%Y-%m-%d", time.localtime(path.stat().st_mtime))),
        "minutes": int(meta.get("minutes", 0) or max(1, text_len // 400)),
        "tags": meta.get("tags", []),
        "excerpt": str(meta.get("excerpt", "") or first_line_as_excerpt(body)),
        "cover": cover,
        "body": rewrite_body_images(body, path, path.stem),
    }


def main():
    if not NOTES_DIR.is_dir():
        print("错误：找不到 notes/ 目录（当前目录：" + str(BASE) + "）")
        sys.exit(1)
    files = sorted(NOTES_DIR.glob("*.md"))
    if not files:
        print("提示：notes/ 目录下还没有 .md 笔记，生成空列表。")
    notes = [build_note(f) for f in files]
    notes.sort(key=lambda n: n["date"], reverse=True)
    OUT.write_text(json.dumps(notes, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"完成：共 {len(notes)} 篇笔记 → {OUT.relative_to(BASE)}")
    for n in notes:
        extra = " · 标识图 " + n["cover"] if n["cover"] else ""
        print(f"  - [{n['date']}] {n['title']}（{n['minutes']} 分钟）{extra}")


if __name__ == "__main__":
    main()
