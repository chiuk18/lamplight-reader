"""Builds a PWA-ready GitHub Pages bundle into docs/ with proper subpath baseUrl,
Apple Home Screen icons/meta tags, manifest.json, .nojekyll, and SPA 404.html.
"""
import json
import os
import shutil
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
BASE_URL = os.environ.get("EXPO_WEB_BASE_URL", "/lamplight-reader").rstrip("/")
DIST = os.path.join(ROOT, "dist")
DOCS = os.path.join(ROOT, "docs")

env = os.environ.copy()
env["EXPO_WEB_BASE_URL"] = BASE_URL
subprocess.run(["npx", "expo", "export", "--platform", "web"], cwd=ROOT, env=env, check=True)

if os.path.exists(DOCS):
    shutil.rmtree(DOCS)
shutil.copytree(DIST, DOCS)

# Critical for GitHub Pages so _expo/ is served instead of ignored by Jekyll
open(os.path.join(DOCS, ".nojekyll"), "w").close()

# Copy app icon for iOS/iPadOS Home Screen & PWA manifest
icon_src = os.path.join(ROOT, "assets", "images", "icon.png")
if os.path.exists(icon_src):
    shutil.copyfile(icon_src, os.path.join(DOCS, "apple-touch-icon.png"))
    shutil.copyfile(icon_src, os.path.join(DOCS, "icon-512.png"))

manifest = {
    "name": "Lamplight — AI Paper Reader",
    "short_name": "Lamplight",
    "description": "영어 논문 AI 튜터 · 4단계 백지복습 · 플래시카드",
    "start_url": f"{BASE_URL}/",
    "scope": f"{BASE_URL}/",
    "display": "standalone",
    "background_color": "#F5F5F7",
    "theme_color": "#F5F5F7",
    "icons": [
        {"src": f"{BASE_URL}/icon-512.png", "sizes": "512x512", "type": "image/png", "purpose": "any maskable"},
        {"src": f"{BASE_URL}/apple-touch-icon.png", "sizes": "180x180", "type": "image/png"},
    ],
}
with open(os.path.join(DOCS, "manifest.json"), "w", encoding="utf-8") as f:
    json.dump(manifest, f, ensure_ascii=False, indent=2)

index_path = os.path.join(DOCS, "index.html")
html = open(index_path, encoding="utf-8").read()

pwa_head = (
    f'<meta http-equiv="Cache-Control" content="no-cache, no-store, must-revalidate" />'
    f'<meta http-equiv="Pragma" content="no-cache" />'
    f'<meta http-equiv="Expires" content="0" />'
    f'<meta name="apple-mobile-web-app-capable" content="yes" />'
    f'<meta name="apple-mobile-web-app-status-bar-style" content="default" />'
    f'<meta name="apple-mobile-web-app-title" content="Lamplight" />'
    f'<meta name="theme-color" content="#F5F5F7" />'
    f'<link rel="apple-touch-icon" href="{BASE_URL}/apple-touch-icon.png" />'
    f'<link rel="manifest" href="{BASE_URL}/manifest.json" />'
    f'<style>'
    f'html,body,#root{{height:100%;height:100dvh;overscroll-behavior:none;-webkit-font-smoothing:antialiased;-moz-osx-font-smoothing:grayscale;}}'
    f'img{{-webkit-user-drag:none;-webkit-touch-callout:none;}}'
    f'</style>'
)

html = html.replace(
    'content="width=device-width, initial-scale=1, shrink-to-fit=no"',
    'content="width=device-width, initial-scale=1, maximum-scale=1, viewport-fit=cover"',
)
if "</title>" in html:
    html = html.replace("</title>", "</title>" + pwa_head, 1)
else:
    html = html.replace("</head>", pwa_head + "</head>", 1)

with open(index_path, "w", encoding="utf-8") as f:
    f.write(html)

# SPA fallback for GitHub Pages deep links
shutil.copyfile(index_path, os.path.join(DOCS, "404.html"))
print("Built GitHub Pages PWA bundle in", DOCS)
