#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build_notes.py —— 把 notes/ 目录下的 Markdown 笔记编译成 notes-data.json

用法（在项目根目录执行）：
    python build_notes.py

原理：
    扫描 notes/ 下的所有 .md 文件，解析文件头部的 YAML front matter（--- 之间的
    title / date / tags / minutes / excerpt / cover 字段），正文作为 Markdown 原文保留，
    统一输出到 notes-data.json，供网页运行时读取渲染。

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
cover 为可选的文章标识图，只用于侧栏「最新文章」缩略图。

图片支持：
    1. 正文图片：![说明](images/截图.png) —— 图片放在 notes/images/ 下即可，
       脚本会自动复制到 assets/notes/images/ 并改写路径，网页可正常显示；
       也支持直接写站点路径 assets/... 或完整 https:// 地址。
    2. 文章标识图 cover：同样支持相对 notes/ 的路径、assets/... 或 https:// 地址；
       它只作为「最新文章」列表中的图标，与正文内容无关。

字段均可省略：title 缺省用文件名；date 缺省用文件修改日期；minutes 缺省按正文字数估算；
tags 缺省为空；excerpt 缺省取正文第一行；cover 缺省时侧栏使用渐变色 + 表情图标。
"""
import ast
import json
import re
import shutil
import sys
import time
from pathlib import Path

BASE = Path(__file__).resolve().parent
NOTES_DIR = BASE / "notes"
OUT = BASE / "notes-data.json"

FRONT_MATTER_RE = re.compile(r"^---\s*\n(.*?)\n---\s*\n", re.DOTALL)
IMG_URL_RE = re.compile(r"!\[([^\]]*)\]\(([^)\s]+)(?:\s+\"[^\"]*\")?\)")
FENCE_RE = re.compile(r"^\s*(```|~~~)")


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


def resolve_local_asset(raw_url, note_path, note_id):
    """把相对 notes/ 的图片复制到 assets/notes/，返回站点可访问路径"""
    raw_url = str(raw_url or "").strip()
    if not raw_url or raw_url.startswith(("http://", "https://", "data:", "//", "/")):
        return raw_url
    clean = raw_url.split("?", 1)[0].split("#", 1)[0]
    rel = Path(clean)
    if rel.is_absolute() or ".." in rel.parts:
        return raw_url
    src = (note_path.parent / rel).resolve()
    if not src.is_file():
        print(f"  提示：图片未找到，已保留原路径 {raw_url}（期望位置：{src}）")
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
    return "assets/notes/" + sub.as_posix()


def rewrite_body_images(body, note_path, note_id):
    """将正文 Markdown 图片的相对路径改为站点路径（跳过代码块）"""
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
        out.append(IMG_URL_RE.sub(
            lambda m: "![" + m.group(1) + "](" + resolve_local_asset(m.group(2), note_path, note_id) + ")",
            line
        ))
    return "\n".join(out)


def build_note(path):
    meta, body = parse_front_matter(path.read_text(encoding="utf-8"))
    text_len = len(re.sub(r"\s", "", body))
    cover_raw = meta.get("cover") or meta.get("image") or meta.get("icon") or ""
    cover = resolve_local_asset(cover_raw, path, path.stem) if str(cover_raw).strip() else ""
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
