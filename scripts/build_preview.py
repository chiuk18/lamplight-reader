"""Builds one self-contained HTML file of the web version (demo mode), for a
quick look on any iPad/Mac/phone browser.
Usage: npm run export:web && python3 scripts/build_preview.py [out.html]
"""
import base64
import io
import mimetypes
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIST = os.path.join(ROOT, "dist")
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "preview", "lamplight-preview.html")

html = open(os.path.join(DIST, "index.html"), encoding="utf-8").read()
srcs = re.findall(r'<script src="(/_expo/static/js/web/[^"]+\.js)"[^>]*></script>', html)
assert srcs, "no scripts found"

CHARS = None
HAS_FONTTOOLS = False
try:
    from fontTools import subset  # type: ignore

    HAS_FONTTOOLS = True
except Exception:
    HAS_FONTTOOLS = False


def subset_font(full):
    opts = subset.Options()
    opts.layout_features = ["*"]
    font = subset.load_font(full, opts)
    sub = subset.Subsetter(opts)
    sub.populate(text=CHARS)
    sub.subset(font)
    out = io.BytesIO()
    subset.save_font(font, out, opts)
    return out.getvalue()


def data_uri(path):
    mime = mimetypes.guess_type(path)[0] or ("font/ttf" if path.endswith(".ttf") else "application/octet-stream")
    full = os.path.join(DIST, path.lstrip("/"))
    if path.endswith(".ttf") and "Pretendard" in path:
        if HAS_FONTTOOLS and CHARS:
            data = subset_font(full)
        else:
            # Skip inlining 2.7MB full Pretendard TTFs when fontTools is absent;
            # Pretendard CDN + Apple system fonts render cleanly and keep HTML compact.
            return ""
    elif path.endswith(".ttf") and "SourceSerif" in path and HAS_FONTTOOLS and CHARS:
        data = subset_font(full)
    else:
        with open(full, "rb") as f:
            data = f.read()
    return f"data:{mime};base64,{base64.b64encode(data).decode()}"


def inline_assets(js):
    return re.sub(r'"(/assets/[^"]+\.(?:jpg|png|ttf))"', lambda m: '"' + data_uri(m.group(1)) + '"', js)


raw = "".join(open(os.path.join(DIST, s.lstrip("/")), encoding="utf-8").read() for s in srcs)
decoded = re.sub(r"\\u([0-9a-fA-F]{4})", lambda m: chr(int(m.group(1), 16)), raw)
CHARS = "".join(
    sorted(
        {ch for ch in decoded if not 0xD800 <= ord(ch) <= 0xDFFF}
        | set(chr(i) for i in range(32, 127))
        | set("·…“”‘’–—•→")
    )
)

scripts = []
for s in srcs:
    js = open(os.path.join(DIST, s.lstrip("/")), encoding="utf-8").read()
    js = inline_assets(js).replace("</script", "<\\/script")
    scripts.append(f"<script>{js}</script>")
    html = html.replace(re.search(rf'<script src="{re.escape(s)}"[^>]*></script>', html).group(0), "")

font_fallback_css = (
    '<link rel="stylesheet" crossorigin href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard.min.css">'
    "<style>"
    "body{font-family:'Pretendard',-apple-system,BlinkMacSystemFont,'Apple SD Gothic Neo','Malgun Gothic',sans-serif;}"
    "</style>"
)
head_extra = (
    font_fallback_css
    + "<script>try{history.replaceState(null,'','/')}catch(e){}</script>"
)
html = html.replace("</title>", "</title>" + head_extra, 1)
html = re.sub(r'<link rel="icon"[^>]*>', "", html)
html = html.replace("</body>", "".join(scripts) + "</body>")
os.makedirs(os.path.dirname(OUT), exist_ok=True)
open(OUT, "w", encoding="utf-8").write(html)
print(OUT, round(len(html) / 1024 / 1024, 2), "MB")
