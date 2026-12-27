#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
local_admin.py —— 本地站点预览 + 头像/横幅/背景上传服务

只在自己电脑上运行，仅监听 127.0.0.1，不对外网开放。
部署到 GitHub Pages 后本脚本不存在，因此线上任何人都无法上传文件。

用法（在项目根目录执行）：
    python local_admin.py
然后浏览器打开：
    http://127.0.0.1:8000/

上传规则：
    avatar -> assets/avatar.<ext>
    cover  -> assets/cover.<ext>
    bg     -> assets/bg.<ext>
    文件名固定，扩展名按图片真实格式自动判定（jpg/png/webp/gif），
    同时自动重写 assets/site-config.js。
"""
import json
import os
import re
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE = Path(__file__).resolve().parent
ASSETS = BASE / "assets"
CONFIG = ASSETS / "site-config.js"
SLOTS = ("avatar", "cover", "bg")
MAX_BYTES = 10 * 1024 * 1024  # 10MB
PORT = int(sys.argv[1]) if len(sys.argv) > 1 else 8000


def detect_image_ext(data: bytes):
    """按文件头魔数判断真实图片格式，避免仅凭扩展名或 MIME 传错文件"""
    if data[:6] in (b"GIF87a", b"GIF89a"):
        return "gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "webp"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "png"
    if data[:3] == b"\xff\xd8\xff":
        return "jpg"
    return None


def read_config():
    """读取 site-config.js 中的 window.SITE_ASSETS 对象"""
    cfg = {slot: "" for slot in SLOTS}
    if CONFIG.exists():
        text = CONFIG.read_text(encoding="utf-8")
        m = re.search(r"window\.SITE_ASSETS\s*=\s*(\{[\s\S]*?\})\s*;", text)
        if m:
            try:
                data = json.loads(m.group(1))
                for slot in SLOTS:
                    cfg[slot] = data.get(slot, "") or ""
            except ValueError:
                pass
    return cfg


def write_config(cfg):
    ASSETS.mkdir(exist_ok=True)
    content = (
        "/* 站点素材配置（由本地上传服务自动生成，请勿手动改文件名）\n"
        "   avatar / cover / bg 分别对应：头像、头像后面的横幅背景、主页整页背景；留空使用默认样式。 */\n"
        "window.SITE_ASSETS = " + json.dumps(cfg, ensure_ascii=False, indent=2) + ";\n"
    )
    CONFIG.write_text(content, encoding="utf-8")


class LocalAdminHandler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(BASE), **kwargs)

    def _json(self, obj, status=200):
        body = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def _local_only(self):
        host = self.headers.get("Host", "")
        return host.startswith("127.0.0.1") or host.startswith("localhost")

    def do_GET(self):
        path = urlparse(self.path).path
        if path == "/api/ping":
            if not self._local_only():
                return self._json({"ok": False, "error": "仅本机可管理"}, 403)
            return self._json({"ok": True, "local": True, "assets": "assets"})
        if path == "/api/config":
            if not self._local_only():
                return self._json({"ok": False, "error": "仅本机可管理"}, 403)
            return self._json({"ok": True, "config": read_config()})
        return super().do_GET()

    def end_headers(self):
        # 本地开发统一禁用缓存，确保上传后刷新立即生效
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        path = urlparse(self.path).path
        if not self._local_only():
            return self._json({"ok": False, "error": "仅本机可上传"}, 403)
        if path not in ("/api/upload", "/api/reset"):
            return self._json({"ok": False, "error": "未知接口"}, 404)

        length = int(self.headers.get("Content-Length") or 0)
        if length <= 0 or length > MAX_BYTES + 4096:
            return self._json({"ok": False, "error": "文件过大（上限 10MB）"}, 413)
        raw = self.rfile.read(length)

        # 解析 multipart/form-data，取出 slot 与 file
        ctype = self.headers.get("Content-Type", "")
        m = re.search(r"boundary=(?:\"?)([^\";]+)", ctype)
        if not m:
            return self._json({"ok": False, "error": "请求格式错误"}, 400)
        boundary = ("--" + m.group(1)).encode("ascii")
        fields = {}
        for part in raw.split(boundary):
            if not part or part in (b"--\r\n", b"--"):
                continue
            head, sep, body = part.partition(b"\r\n\r\n")
            if not sep:
                continue
            name = re.search(rb'name="([^"]+)"', head)
            if not name:
                continue
            if body.endswith(b"\r\n"):
                body = body[:-2]
            fields[name.group(1).decode("ascii")] = body

        slot = fields.get("slot", b"").decode("ascii", "ignore")
        if slot not in SLOTS:
            return self._json({"ok": False, "error": "素材类型只能是 avatar / cover / bg"}, 400)

        cfg = read_config()
        if path == "/api/reset":
            for f in ASSETS.glob(slot + ".*"):
                if f.suffix.lower() in (".jpg", ".png", ".webp", ".gif"):
                    f.unlink()
            cfg[slot] = ""
            write_config(cfg)
            return self._json({"ok": True, "slot": slot, "path": "", "config": cfg})

        data = fields.get("file", b"")
        if not data:
            return self._json({"ok": False, "error": "没有收到图片"}, 400)
        if len(data) > MAX_BYTES:
            return self._json({"ok": False, "error": "图片超过 10MB，请压缩后再传"}, 413)
        ext = detect_image_ext(data)
        if not ext:
            return self._json({"ok": False, "error": "仅支持 JPG / PNG / WebP / GIF 图片"}, 400)

        ASSETS.mkdir(exist_ok=True)
        # 固定文件名：avatar.<ext> / cover.<ext> / bg.<ext>；清理同槽位旧扩展名
        for f in ASSETS.glob(slot + ".*"):
            if f.suffix.lower() in (".jpg", ".jpeg", ".png", ".webp", ".gif") and f.name != f"{slot}.{ext}":
                f.unlink()
        target = ASSETS / f"{slot}.{ext}"
        target.write_bytes(data)
        cfg[slot] = f"assets/{slot}.{ext}"
        write_config(cfg)
        return self._json({"ok": True, "slot": slot, "path": cfg[slot], "config": cfg})


def main():
    ASSETS.mkdir(exist_ok=True)
    if not CONFIG.exists():
        write_config({slot: "" for slot in SLOTS})
    server = ThreadingHTTPServer(("127.0.0.1", PORT), LocalAdminHandler)
    print(f"本地管理与上传服务已启动：http://127.0.0.1:{PORT}/")
    print(f"上传的图片将固定写入：{ASSETS}")
    print("按 Ctrl+C 停止服务")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\n服务已停止")
        server.server_close()


if __name__ == "__main__":
    main()
