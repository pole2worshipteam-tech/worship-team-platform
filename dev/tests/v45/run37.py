# 4.5.4 설정 기본 · 고급 시험 — 데모(새 설치 = 접힘) · 이미 쓰는 사이트(settings.simple 없음 = 펼침) · 기기 기억 · 바로가기(+) · 공고 탭 · 크기
#   python3 dev/tests/v45/run37.py [출력 폴더]      (먼저 cd dev/demo && npm i)
import asyncio, os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from demo_env import serve, open_ctx, CHROME
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/v454"
BAD = []; OK = [0]
def check(c, m):
    if c: OK[0] += 1; print("ok  ", m)
    else: BAD.append(m); print("BAD ", m)
READY = "(document.getElementById('demoBadge')||{}).textContent && !/준비/.test(document.getElementById('demoBadge').textContent)"
# 분류마다 기본 · 고급 카드 (켜진 제품 · 스위치가 다 켜졌을 때)
CATS = {
    "member": (["posCard"], ["listCard"]),
    "worship": (["bkOnCard", "apOnCard"], ["codeOnCard", "bkTopicCard", "procCard", "contiSetBox", "vidOnCard", "ytCard"]),
    "ops": (["servCard", "minCard", "actCard"], ["recCard"]),
    "people": (["fcBody"], ["giftOnCard", "ngOnCard"]),
    "data": (["checkCard", "safeCard"], ["fileCard", "demoCard", "resetCard"]),   # 4.5.3.1 설치 점검
}
async def sizes(pg, sel):
    return await pg.evaluate(f"""[...document.querySelectorAll({json.dumps(sel)})].filter((e) => e.offsetParent).map((e) => {{ const c = getComputedStyle(e); return [Math.round(e.getBoundingClientRect().height), c.fontSize, c.fontWeight]; }})""")
async def go(pg, U, h):
    await pg.goto(f"{U}/admin.html#{h}"); await pg.wait_for_function(READY, timeout=120000)
    await pg.wait_for_function("() => !document.querySelector('#content .skel, #content .skeleton')", timeout=30000)
    await pg.wait_for_timeout(1200)
async def ids(pg):
    return await pg.evaluate("[...document.querySelectorAll('#content section.card[id], #content [id$=Card], #contiSetBox, #fcBody')].map((e) => e.id).filter((v, i, a) => a.indexOf(v) === i)")
async def adv_btn(pg):
    return await pg.evaluate("(() => { const b = document.querySelector('#content .set-adv button'); return b ? [b.textContent.trim(), b.getAttribute('aria-expanded')] : null; })()")

async def main():
    os.makedirs(OUT, exist_ok=True)
    port = serve(); U = f"http://127.0.0.1:{port}"
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        perr = []
        ctx, _ = await open_ctx(b, 1280, 900); ctx.set_default_timeout(60000)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: perr.append(str(e)[:200]))
        await pg.goto(f"{U}/admin.html?demo=reset#dashboard"); await pg.wait_for_function(READY, timeout=120000); await pg.wait_for_timeout(2500)
        # 테스트 데이터에서 꺼져 있을 수 있는 스위치를 켜 둠 (카드가 다 보이게)
        await pg.evaluate("""(async () => { const f = (await sb.from('team_settings').select('features').single()).data.features;
          await sb.from('team_settings').update({ features: { 'settings.simple': f['settings.simple'] } }).eq('id', 1); })()""")
        f = await pg.evaluate("(async () => (await sb.from('team_settings').select('features').single()).data.features)()")
        check(f == {"settings.simple": True}, f"새 설치(install.sql) 처음 값 settings.simple = true {f}")

        print("1) 새 설치 — 고급은 접힘")
        for cat, (basic, adv) in CATS.items():
            await go(pg, U, f"settings/{cat}")
            got = await ids(pg); btn = await adv_btn(pg)
            check(all(x in got for x in basic) and not any(x in got for x in adv) and btn == [f"고급 설정 {len(adv)}개", "false"], f"{cat}: 기본 {basic}만 · '고급 설정 {len(adv)}개' {got} {btn}")
        for cat in ["team", "comm", "notify"]:
            await go(pg, U, f"settings/{cat}")
            check(await adv_btn(pg) is None, f"{cat}: 고급 없음(접기 줄 없음)")
        await pg.screenshot(path=f"{OUT}/data-folded.png", full_page=True)

        print("2) 펼치기 · 기억 · 접기")
        await go(pg, U, "settings/worship")
        await pg.click("#content .set-adv button"); await pg.wait_for_timeout(1500)
        got = await ids(pg); btn = await adv_btn(pg)
        check(all(x in got for x in CATS["worship"][1]) and btn == ["고급 설정 접기", "true"], f"누르면 펼침 {got} {btn}")
        order = await pg.evaluate("(() => { const a = [...document.querySelectorAll('#content > *')]; const i = a.findIndex((e) => e.classList.contains('set-adv')); return [a.slice(0, i).map((e) => e.id || e.className).join(','), a.slice(i + 1).map((e) => e.id || e.firstElementChild?.id || e.className).join(',')]; })()")
        check("bkOnCard" in order[0] and "apOnCard" in order[0] and "procCard" in order[1], f"기본 카드 다음 접기 줄, 그 아래 고급 {order}")
        await pg.reload(); await pg.wait_for_function(READY, timeout=120000); await pg.wait_for_timeout(2500)
        check((await adv_btn(pg)) == ["고급 설정 접기", "true"] and "procCard" in await ids(pg), "다시 열어도 펼친 채(기기 기억)")
        await go(pg, U, "settings/data")
        check((await adv_btn(pg))[1] == "false", "다른 분류는 따로 기억(데이터는 접힌 채)")
        await go(pg, U, "settings/worship")
        await pg.click("#content .set-adv button"); await pg.wait_for_timeout(1200)
        check((await adv_btn(pg))[1] == "false" and "procCard" not in await ids(pg), "다시 누르면 접힘")
        mem = await pg.evaluate("localStorage.getItem('wt-adv')")
        check(json.loads(mem) == {"worship": False}, f"기억 = localStorage wt-adv {mem}")

        print("3) 바로가기 #settings/<분류>+ · 콘티 '설정에서 바꾸기'")
        await go(pg, U, "settings/data+")
        check((await adv_btn(pg))[1] == "true" and "fileCard" in await ids(pg), "#settings/data+ → 데이터 고급 펼쳐서 열림")
        href = await pg.evaluate("(async () => { const r = await fetch('assets/products/worship/conti.js'); return (await r.text()).includes('href=\"#settings/worship+\">설정에서 바꾸기'); })()")
        check(href, "콘티 기본값 '설정에서 바꾸기' → #settings/worship+")
        r = await pg.evaluate("(async () => { const r = await fetch('assets/base/admin-data.js'); return (await r.text()).includes('\"#settings/data+\"'); })()")
        check(r, "대시보드 '설정 파일 가져오기' → #settings/data+")

        print("4) 공고 화면 — 전형 · 신청서 탭은 고급")
        pid = await pg.evaluate("(async () => (await sb.from('postings').select('id').order('id').limit(1).single()).data.id)()")
        await go(pg, U, f"posting/{pid}")
        r = await pg.evaluate("[document.querySelectorAll('#content .tabs [data-tab]').length, !!document.getElementById('pbTitle')]")
        btn = await adv_btn(pg)
        check(r == [0, True] and btn == ["고급 설정 2개", "false"], f"접힘: 탭 없이 기본만 · '고급 설정 2개' {r} {btn}")
        await pg.click("#content .set-adv button"); await pg.wait_for_timeout(1200)
        tabs = await pg.evaluate("[...document.querySelectorAll('#content .tabs [data-tab]')].map((b) => b.textContent)")
        check(tabs == ["기본", "전형", "신청서"] and (await adv_btn(pg)) == ["고급 설정 접기", "true"], f"펼침: 탭 3개 {tabs}")
        await pg.click("#content .tabs [data-tab=stages]"); await pg.wait_for_timeout(800)
        check(await pg.evaluate("document.body.innerText.includes('위에서 아래로 진행돼요')"), "전형 탭 열림")
        await pg.click("#content .set-adv button"); await pg.wait_for_timeout(800)
        r = await pg.evaluate("[document.querySelectorAll('#content .tabs').length, !!document.getElementById('pbTitle')]")
        check(r == [0, True], f"전형 탭에서 접으면 기본으로 {r}")

        print("5) 크기 (줄 안 단추 32 · 12 · 500)")
        for w in [390, 1280]:
            await pg.set_viewport_size({"width": w, "height": 900}); await go(pg, U, "settings/member")
            m = await sizes(pg, "#content .set-adv button")
            check(m == [[32, "12px", "500"]], f"@{w} 접기 단추 {m}")
            if w == 390: await pg.screenshot(path=f"{OUT}/member-390.png", full_page=True)

        print("6) 이미 쓰는 사이트(settings.simple 없음) — 처음부터 펼침")
        await pg.evaluate("(async () => { await sb.from('team_settings').update({ features: {} }).eq('id', 1); localStorage.removeItem('wt-adv'); })()")
        await pg.reload(); await pg.wait_for_function(READY, timeout=120000); await pg.wait_for_timeout(2000)
        for cat, (basic, adv) in CATS.items():
            await go(pg, U, f"settings/{cat}")
            got = await ids(pg); btn = await adv_btn(pg)
            check(all(x in got for x in basic + adv) and btn == ["고급 설정 접기", "true"], f"{cat}: 처음부터 다 보임 {btn}")
        await go(pg, U, f"posting/{pid}")
        check(await pg.evaluate("document.querySelectorAll('#content .tabs [data-tab]').length") == 3, "공고 탭 3개 그대로")
        await go(pg, U, "settings")
        rows = await pg.evaluate("[...document.querySelectorAll('.set-cat small')].map((e) => e.textContent)")
        check(any("고르기 목록" in x for x in rows) and any("초기화" in x for x in rows), f"분류 목록 설명은 고급 카드 이름도 그대로 {rows[:2]}")
        check(not perr, f"페이지 오류 없음 {perr[:3]}")
        await ctx.close(); await b.close()
    print(f"\n통과 {OK[0]} · BAD {len(BAD)}")
    sys.exit(1 if BAD else 0)

asyncio.run(main())
