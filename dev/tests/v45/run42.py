# 4.5.3.1 설치 점검 시험 — 설정 › 데이터 '설치 점검' 카드 · 대시보드 할 일 · 크기
#   python3 dev/tests/v45/run42.py [출력 폴더]      (먼저 cd dev/demo && npm i)
#   데모에는 서버가 없어서 /api/health 대신 window.__CK_TEST(시험용 health)를 넣고, 기록(notify_sent · backup_log)은 데모 service로 넣어요
#   서버 쪽(cron 기록 · 구글 확인)은 node dev/tests/v45/api42.mjs
import asyncio, os, sys, json
sys.path.insert(0, os.path.dirname(__file__))
from demo_env import serve, open_ctx, CHROME
from playwright.async_api import async_playwright
OUT = sys.argv[1] if len(sys.argv) > 1 else "/tmp/v4531"
BAD = []; OK = [0]
def check(c, m):
    if c: OK[0] += 1; print("ok  ", m)
    else: BAD.append(m); print("BAD ", m)
READY = "(document.getElementById('demoBadge')||{}).textContent && !/준비/.test(document.getElementById('demoBadge').textContent)"
GOOD = {"app": "worship-team-platform", "ok": True, "db": "ok", "admin": True,
        "config": {"app_config": True, "app_config_error": None, "app_config_secret": False, "supabase_url": True, "anon_key": True},
        "server": {"service_key": True, "vapid": True, "vapid_subject": True, "cron_secret": True},
        "optional": {"youtube_api": False, "playlist": True, "nurture": False}}
async def sizes(pg, sel):
    return await pg.evaluate(f"""[...document.querySelectorAll({json.dumps(sel)})].filter((e) => e.offsetParent).map((e) => {{ const c = getComputedStyle(e); return [Math.round(e.getBoundingClientRect().height), c.fontSize, c.fontWeight]; }})""")
async def go(pg, U, h):
    await pg.evaluate(f"location.hash = {json.dumps('#' + h)}")
    await pg.wait_for_timeout(300)
    await pg.wait_for_function("() => !document.querySelector('#content .skel, #content .skeleton')", timeout=30000)
    await pg.wait_for_timeout(900)
async def rows(pg):
    return await pg.evaluate("[...document.querySelectorAll('#checkCard [data-ck]')].map((e) => [e.dataset.ck, e.querySelector('.chip').className.replace('chip ', ''), e.querySelector('.chip').textContent.trim()])")
async def todos(pg):
    return await pg.evaluate("[...document.querySelectorAll('.todo2 a')].map((a) => a.textContent.replace(/\\s+/g, ' ').trim()).filter((t) => t.startsWith('설치 점검'))")
async def mark(pg, key, hours_ago, done=True):
    r = await pg.evaluate(f"""(async () => {{ const at = new Date(Date.now() - {hours_ago} * 36e5).toISOString();
      const r = await __DEMO.service.from('notify_sent').upsert({{ key: {json.dumps(key)}, sent_at: at, done: {json.dumps(done)} }}); return r.error && r.error.message; }})()""")
    return r
async def again(pg, health):
    await pg.evaluate(f"window.__CK_TEST = {json.dumps(health)}")
    await pg.click("#ckAgain"); await pg.wait_for_timeout(1200)

async def main():
    os.makedirs(OUT, exist_ok=True)
    port = serve(); U = f"http://127.0.0.1:{port}"
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        perr = []
        ctx, _ = await open_ctx(b, 1280, 900); ctx.set_default_timeout(60000)
        pg = await ctx.new_page(); pg.on("pageerror", lambda e: perr.append(str(e)[:200]))
        toasts = []
        await pg.expose_function("__seenToast", lambda t: toasts.append(t))
        await pg.goto(f"{U}/admin.html?demo=reset#dashboard"); await pg.wait_for_function(READY, timeout=120000); await pg.wait_for_timeout(3000)
        await pg.evaluate("new MutationObserver(() => { const t = document.querySelector('.toast'); if (t && t.textContent) __seenToast(t.textContent); }).observe(document.body, { childList: true, subtree: true, characterData: true })")

        print("1) 데모 — 서버가 없어요")
        await go(pg, U, "settings/data")
        ids = await pg.evaluate("[...document.querySelectorAll('#content section.card[id]')].map((e) => e.id)")
        check(ids[:2] == ["checkCard", "safeCard"], f"설정 › 데이터 맨 위 = 설치 점검(기본 카드) {ids}")
        t = await pg.text_content("#checkCard")
        check("데모에서는 점검하지 않아요" in t and not await pg.query_selector("#checkCard [data-ck]"), "데모 안내만 · 줄 없음")
        await go(pg, U, "dashboard")
        check(await todos(pg) == [], "대시보드 할 일에 설치 점검 없음")
        check(not any("보내지 않아요" in x for x in toasts), f"/api를 부르지 않음('데모에서는 보내지 않아요' 알림 없음) {toasts}")

        print("2) 모두 정상")
        await mark(pg, "health:cron", 0.2)
        r = await pg.evaluate("""(async () => (await __DEMO.service.from('backup_log').insert({ kind: 'backup', ok: true, at: new Date(Date.now() - 2 * 864e5).toISOString(), size_bytes: 1234567 })).error)()""")
        check(r is None, f"시험 백업 기록 넣기 {r}")
        await go(pg, U, "settings/data"); await again(pg, GOOD)
        R = await rows(pg)
        check([x[0] for x in R] == ["db", "push", "cron", "backup", "google"], f"줄 = 서버 · 알림 키 · 예약 알림 · 백업 · 구글 {R}")
        check(all(x[1] == "chip-ok" for x in R[:4]) and R[4][1:] == ["chip-gray", "확인 전"], f"모두 초록 · 구글은 확인 전(회색) {R}")
        check("모두 정상" in await pg.text_content("#checkCard .x-row"), "머리 '모두 정상'")
        await pg.screenshot(path=f"{OUT}/ok-1280.png", full_page=True)
        await go(pg, U, "dashboard")
        check(await todos(pg) == [], "모두 정상이면 대시보드에 아무것도 없음")

        print("3) 고칠 것")
        bad = json.loads(json.dumps(GOOD)); bad["server"]["vapid"] = False; bad["server"]["cron_secret"] = False
        await go(pg, U, "settings/data"); await again(pg, bad)
        R = dict((k, (c, t)) for k, c, t in await rows(pg))
        check(R["push"] == ("chip-bad", "없음") and R["cron"] == ("chip-bad", "CRON_SECRET 없음"), f"알림 키 없음 · CRON_SECRET 없음 = 빨강 {R}")
        check("확인할 것 2" in await pg.text_content("#checkCard .x-row"), "머리 '확인할 것 2'")
        fix = await pg.text_content("#checkCard [data-ck=push]")
        check("VAPID_PUBLIC_KEY" in fix and "Redeploy" in fix, "고치는 법이 줄에 있음")
        await pg.screenshot(path=f"{OUT}/bad-1280.png", full_page=True)
        await go(pg, U, "dashboard")
        T = await todos(pg)
        check(len(T) == 2 and "휴대폰 알림 키" in T[0] and "예약 알림" in T[1], f"대시보드 할 일 2줄 {T}")
        href = await pg.evaluate("[...document.querySelectorAll('.todo2 a')].find((a) => a.textContent.includes('설치 점검')).getAttribute('href')")
        check(href == "#settings/data", f"누르면 설정 › 데이터 {href}")
        await pg.screenshot(path=f"{OUT}/dash-bad.png")

        print("4) 예약 알림 멈춤 · 아직 안 돎 · 백업 없음 · 구글 끊김 · 서버 키 없음")
        await mark(pg, "health:cron", 5); await mark(pg, "health:google", 10, False)
        await go(pg, U, "settings/data"); await again(pg, GOOD)
        R = dict((k, (c, t)) for k, c, t in await rows(pg))
        check(R["cron"][0] == "chip-bad" and R["cron"][1].startswith("멈춤"), f"5시간 전 = 멈춤 {R['cron']}")
        check(R["google"][0] == "chip-bad" and R["google"][1].startswith("끊김"), f"구글 확인 실패 = 끊김 {R['google']}")
        await pg.evaluate("(async () => { await __DEMO.service.from('notify_sent').delete().eq('key', 'health:cron'); await __DEMO.service.from('backup_log').delete().eq('kind', 'backup'); })()")
        nok = json.loads(json.dumps(GOOD)); nok["server"]["service_key"] = False; nok["db"] = "skip"; nok["optional"]["playlist"] = False
        await again(pg, nok)
        R = dict((k, (c, t)) for k, c, t in await rows(pg))
        check(R["cron"] == ("chip-warn", "아직 안 돌았음") and R["backup"] == ("chip-warn", "기록 없음"), f"안 켠 것 = 주황 {R}")
        check(R["db"] == ("chip-bad", "서버 키 없음") and "google" not in R, f"서버 키 없음 빨강 · 재생목록 안 쓰면 구글 줄 없음 {R}")
        check(await pg.query_selector("#checkCard [data-ck=backup] a[href='#backup']") is not None, "백업 줄에 '백업 · 복원' 바로가기")
        cf = json.loads(json.dumps(GOOD)); cf["config"]["app_config_secret"] = True
        await again(pg, cf)
        R = dict((k, (c, t)) for k, c, t in await rows(pg))
        check(R.get("cfg") == ("chip-bad", "비밀 키 섞임"), f"APP_CONFIG에 비밀 키 = 빨강 {R.get('cfg')}")
        await go(pg, U, "dashboard")
        T = await todos(pg)
        check(any("예약 알림" in x for x in T) and any("자동 백업" in x for x in T), f"주황도 대시보드에 {T}")
        tones = await pg.evaluate("[...document.querySelectorAll('.todo2 a')].filter((a) => a.textContent.includes('설치 점검')).map((a) => a.querySelector('.ic').className)")
        check("ic mid" in tones and "ic " in tones, f"빨강은 기본 · 주황은 mid {tones}")

        print("5) 크기")
        await go(pg, U, "settings/data")
        for w in (390, 1280):
            await pg.set_viewport_size({"width": w, "height": 900}); await pg.wait_for_timeout(400)
            m = await sizes(pg, "#ckAgain, #checkCard [data-ck] .btn")
            c = await sizes(pg, "#checkCard .chip")
            check(m and all(x == [32, "12px", "500"] for x in m), f"{w} 단추 = 줄 안 단추 32 · 12 · 500 {m}")
            check(c and all(x[1] == "12px" for x in c), f"{w} 칩 글자 12 {c[:3]}")
            ov = await pg.evaluate("document.documentElement.scrollWidth <= innerWidth")
            check(ov, f"{w} 가로 넘침 없음")
            await pg.screenshot(path=f"{OUT}/card-{w}.png", full_page=True)
        check(not perr, f"페이지 오류 없음 {perr[:3]}")
        await ctx.close(); await b.close()
    print(f"\n통과 {OK[0]} · BAD {len(BAD)}")
    for x in BAD: print("  -", x)
    sys.exit(1 if BAD else 0)
asyncio.run(main())
