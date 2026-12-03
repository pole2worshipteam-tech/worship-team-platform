# v38.2: 화면 색 토큰화 — 보라 계열 색을 --c-xxxxxx("R G B") 토큰으로 바꿔요.
#   python3 dev/v38/tokenize.py          (저장소 루트에서. 여러 번 돌려도 같은 결과)
#   · assets/ui.css: 보라 계열 #hex · rgba(r,g,b,a) → rgb(var(--c-xxxxxx)) · rgb(var(--c-xxxxxx) / a)
#   · HTML 안 style="" 의 보라 계열 색도 같이
#   · 맨 위 :root에 토큰 값(지금 ○○ 색 그대로)을 적고, 같은 목록을 assets/brand.js의 TOKENS에 넣어요
#     → 다른 브랜드 색이면 brand.js가 이 목록을 새 색으로 계산해서 덮어써요
import re, colorsys, json

def is_brandish(h):
    r, g, b = [int(h[i:i + 2], 16) / 255 for i in (1, 3, 5)]
    H, L, S = colorsys.rgb_to_hls(r, g, b)
    return S > 0.08 and 0.68 < H < 0.85          # 보라 쪽 색상 + 회색보다 진한 것 (보라 기운 도는 회색 포함)

HEX = re.compile(r"#([0-9A-Fa-f]{6})\b")
RGBA = re.compile(r"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*(?:,\s*([0-9.]+%?)\s*)?\)")
tokens = set()

def tok(h): h = h.lower(); tokens.add(h); return f"--c-{h}"

def convert(css):
    def rgba(m):
        h = "%02x%02x%02x" % tuple(int(x) for x in m.groups()[:3])
        if not is_brandish("#" + h): return m.group(0)
        a = m.group(4)
        return f"rgb(var({tok(h)}) / {a})" if a is not None else f"rgb(var({tok(h)}))"
    css = RGBA.sub(rgba, css)
    css = HEX.sub(lambda m: f"rgb(var({tok(m.group(1))}))" if is_brandish("#" + m.group(1)) else m.group(0), css)
    return css

# ---------- ui.css ----------
P = "assets/ui.css"
s = open(P, encoding="utf-8").read()
BEGIN, END = "/* ---------- v38.2 브랜드 색 토큰", "/* ---------- 토큰 끝 ---------- */\n"
if BEGIN in s:                                   # 다시 돌릴 때: 예전 블록 지우고 다시
    a = s.index(BEGIN); b = s.index(END) + len(END); s = s[:a] + s[b:]
head, sep, rest = s.partition("*/\n")            # 맨 위 설명 주석 다음에 넣어요
s = head + sep + convert(rest)

# ---------- HTML style="" ----------
for f in ["admin.html", "me.html", "index.html", "login.html", "apply.html", "share.html"]:
    h = open(f, encoding="utf-8").read()
    h2 = re.sub(r'style="([^"]*)"', lambda m: 'style="' + convert(m.group(1)) + '"', h)
    if h2 != h: open(f, "w", encoding="utf-8").write(h2)

# 이미 바꿔 둔 토큰도 모아요 (다시 돌릴 때) · 브랜드 색 자체는 꼭 있어야 해요 (brand.js가 기준으로 씀)
import glob
for txt in [s] + [open(f, encoding="utf-8").read() for f in ["admin.html", "me.html", "index.html", "login.html", "apply.html", "share.html"] + glob.glob("assets/*.js")]:
    tokens.update(re.findall(r"var\(--c-([0-9a-f]{6})", txt))
tokens.add("410a85")
lst = sorted(tokens)
block = (BEGIN + " (dev/v38/tokenize.py가 만들어요 · 직접 고치지 마세요) ----------\n"
         "   값은 ○○ 색 그대로. 다른 브랜드 색이면 assets/brand.js가 같은 이름으로 다시 계산해 덮어써요. */\n:root {\n"
         + "".join(f"  --c-{h}: {int(h[0:2], 16)} {int(h[2:4], 16)} {int(h[4:6], 16)};\n" for h in lst) + "}\n" + END)
head, sep, rest = s.partition("*/\n")
s = head + sep + block + rest
open(P, "w", encoding="utf-8").write(s)

# ---------- brand.js TOKENS ----------
B = "assets/brand.js"
j = open(B, encoding="utf-8").read()
j = re.sub(r"const TOKENS = \[[^\]]*\];", "const TOKENS = " + json.dumps(lst) + ";", j)
open(B, "w", encoding="utf-8").write(j)
print("토큰", len(lst))
