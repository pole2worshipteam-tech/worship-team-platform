# 4.5.1 데모 모드 눈으로 보기 — 화면 몇 개를 데모로 열고 글자 · 오류 · 화면 사진을 남겨요
#   python3 dev/tests/v45/look.py <출력 폴더> "admin.html?demo=1#dashboard" "me.html?demo=1&as=member" …
#   PGlite는 dev/demo/node_modules(npm i)에서 읽어요 — 시험 중 바깥 주소는 부르지 않아요(다른 시험과 같게)
import asyncio, re, os, sys
sys.path.insert(0, os.path.dirname(__file__))
from demo_env import serve, open_ctx, CHROME
from playwright.async_api import async_playwright
OUT = sys.argv[1]; PATHS = sys.argv[2:]
async def main():
    os.makedirs(OUT, exist_ok=True)
    port = serve()
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        ctx, errs = await open_ctx(b, 1280)
        pg = await ctx.new_page()
        pg.on("pageerror", lambda e: errs.append("PAGE " + str(e)[:300]))
        pg.on("console", lambda m: m.type == "error" and errs.append("console " + m.text[:300]))
        for path in PATHS:
            await pg.goto(f"http://127.0.0.1:{port}/{path}"); await pg.wait_for_timeout(int(os.environ.get("WAIT", "9000")) if "demo=" in path else 3000)
            name = re.sub(r"[^a-z0-9]+", "_", path)[:50]
            await pg.screenshot(path=f"{OUT}/{name}.png")
            print("==", path, "→", pg.url)
            print((await pg.evaluate("document.body.innerText"))[:700].replace("\n", " | "))
        print("\n".join(errs[:40]) or "(오류 없음)")
        await b.close()
asyncio.run(main())
