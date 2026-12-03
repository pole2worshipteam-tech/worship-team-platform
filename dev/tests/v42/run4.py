# 4.2.4 시험 — 악보 보기 새로 불러오기 · 바뀌면 알림 · 내 쪽 추가 빈 쪽 (v31 시험 틀 · 가짜 sb)
#   python3 dev/tests/v42/run4.py   (pdf 라이브러리는 /home/claude/libs — run3.py 참고)
#   1) ⋯ 메뉴에 '새로 불러오기' · '내 쪽 추가'는 '사진 · PDF · 빈 쪽'
#   2) 바뀐 게 없으면 / BPM만 바뀌면 알림 없음 · 곡 · 악보가 바뀌면 '악보가 바뀌었어요' 줄 → 새로 불러오기 → 새 곡이 보이고 보던 곡 그대로 · 줄 사라짐
#   3) ⋯ › 새로 불러오기 (바뀐 게 없어도) · 큐시트가 새로 올라와도 알림
#   4) 내 쪽 추가 › 빈 쪽 2장: 흰 그림 한 장을 올리고 my_pages.images = 같은 그림 2번 · 악보 보기에 2쪽으로 끼워짐
#   5) 악보 보기를 닫으면 확인을 멈춤
import asyncio, json, os, subprocess, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../v31"))
import run as R
from playwright.async_api import async_playwright
FIX = """(() => {
FIX.user = { id: 'u-lead' };
FIX.tables.my_pages = []; FIX.tables.viewer_orders = []; FIX.tables.members = [{ id: 'u-lead', name: '김리더', role: 'admin', status: 'active', is_active: true, main_position: 'leader' }];
FIX.setlist = { status: 'published', version: 1, items: [
  { ord: 1, title: '은혜', song_id: 1, key: 'G', bpm: 72, sheet_path: 'sheets/s12.pdf', sheet_pages: 2, sheet_id: 12 },
  { ord: 2, title: '주님의 마음', song_id: 2, key: 'A', sheet_path: 'sheets/s13.pdf', sheet_pages: 1, sheet_id: 13 }] };
return 0; })();"""
VW = "document.querySelector('.cv-viewer')._viewer"
async def open_v(pg):
    await pg.evaluate("CONTI.loadOne('s1').then((s) => CONTI.openViewer(s))"); await pg.wait_for_timeout(2500)
async def menu(pg):
    await pg.click("[data-cvv=menu]"); await pg.wait_for_timeout(250)
    return await pg.locator(".cvv-menu").inner_text()
async def titles(pg): return await pg.evaluate(f"{VW}.items.map((x) => x.title)")
async def sync_check(pg):
    await pg.evaluate(f"{VW}.syncCheck()"); await pg.wait_for_timeout(500)
    return await pg.locator(".cvv-sync").count()
async def t_sync(p):
    print("== 새로 불러오기 · 바뀌면 알림")
    b, pg = await R.page(p, ua="Mozilla/5.0 (iPad; CPU OS 17_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148", w=820)
    await pg.goto(R.BASE + "/dev/tests/v31/harness.html"); await pg.wait_for_timeout(400)
    await pg.evaluate(FIX); await open_v(pg)
    m = await menu(pg)
    R.check("새로 불러오기" in m and "최신 콘티 · 악보" in m, "⋯ 메뉴에 '새로 불러오기'")
    R.check("사진 · PDF · 빈 쪽" in m, "'내 쪽 추가' 설명에 빈 쪽")
    await pg.keyboard.press("Escape"); await pg.click("[data-cvv=menu]"); await pg.wait_for_timeout(200)
    if await pg.locator(".cvv-menu").count(): await pg.mouse.click(400, 600); await pg.wait_for_timeout(200)
    R.check(await sync_check(pg) == 0, "바뀐 게 없으면 알림 없음")
    await pg.evaluate("FIX.setlist.items[0].bpm = 80")
    R.check(await sync_check(pg) == 0, "BPM만 바뀌면 알림 없음")
    await pg.evaluate(f"{VW}.go(2)"); await pg.wait_for_timeout(300)   # '주님의 마음'을 보는 중
    cur0 = await pg.evaluate(f"{VW}.items[{VW}.pages[{VW}.cur].i].title")
    await pg.evaluate("FIX.setlist = { ...FIX.setlist, version: 2, items: [...FIX.setlist.items, { ord: 3, title: '예수 피를 힘입어', song_id: 3, key: 'D', sheet_path: 'sheets/s14.pdf', sheet_pages: 1, sheet_id: 14 }] }")
    R.check(await sync_check(pg) == 1 and "악보가 바뀌었어요" in await pg.locator(".cvv-sync").inner_text(), "곡이 더해지면 '악보가 바뀌었어요 · 새로 불러오기'")
    R.check("예수 피를 힘입어" not in await titles(pg), "누르기 전엔 그대로")
    await pg.screenshot(path="/tmp/v424_sync.png")
    await pg.click(".cvv-sync [data-cvv=refresh]"); await pg.wait_for_timeout(2500)
    R.check(await pg.locator(".cvv-sync").count() == 0 and "예수 피를 힘입어" in await titles(pg), "새로 불러오기 → 새 곡이 보이고 줄은 사라짐")
    cur1 = await pg.evaluate(f"{VW}.items[{VW}.pages[{VW}.cur].i].title")
    R.check(cur0 == cur1 == "주님의 마음", f"보던 곡 그대로 {cur0} → {cur1}")
    R.check(await sync_check(pg) == 0, "불러온 뒤엔 다시 알림 없음")
    # 악보 교체
    await pg.evaluate("FIX.setlist = { ...FIX.setlist, version: 3, items: FIX.setlist.items.map((x) => x.ord === 2 ? { ...x, sheet_path: 'sheets/s15.pdf', sheet_id: 15 } : x) }")
    R.check(await sync_check(pg) == 1, "곡 악보만 바뀌어도 알림")
    await pg.click("[data-cvv=menu]"); await pg.wait_for_timeout(200); await pg.click("[data-cvv=m-refresh]"); await pg.wait_for_timeout(2500)
    R.check(await pg.locator(".cvv-sync").count() == 0 and await pg.evaluate(f"{VW}.pages.some((p) => p.path === 'sheets/s15.pdf')"), "⋯ › 새로 불러오기 → 새 악보 쪽 · 줄 사라짐")
    # 큐시트
    await pg.evaluate("const f = FIX.rpc.conti_one; FIX.rpc.conti_one = (a) => ({ ...f(a), cue: { id: 7, path: 'cue/s1/q.pdf', pages: 1 } })")
    R.check(await sync_check(pg) == 1, "큐시트가 올라와도 알림")
    await pg.click(".cvv-sync [data-cvv=refresh]"); await pg.wait_for_timeout(2500)
    R.check(await pg.evaluate(f"{VW}.items[0].kind") == "cue", "새로 불러오면 큐시트가 맨 앞")
    # 닫으면 멈춤
    await pg.evaluate("window.CALLS.length = 0; CONTI.closeLayer()"); await pg.wait_for_timeout(300)
    await pg.evaluate("document.dispatchEvent(new Event('visibilitychange'))"); await pg.wait_for_timeout(600)
    R.check(not [c for c in await pg.evaluate("window.CALLS") if c.get("name") == "conti_one"], "닫으면 확인 안 함")
    R.check(not [e for e in pg.errs if "pdf" not in e.lower()], f"오류 없음 {pg.errs}")
    await b.close()
async def t_blank(p):
    print("== 내 쪽 추가 › 빈 쪽")
    b, pg = await R.page(p, mobile=True)
    await pg.goto(R.BASE + "/dev/tests/v31/harness.html"); await pg.wait_for_timeout(400)
    await pg.evaluate(FIX); await open_v(pg)
    n0 = await pg.evaluate(f"{VW}.pages.length")
    await pg.click("[data-cvv=menu]"); await pg.wait_for_timeout(200); await pg.click("[data-cvv=m-mine]"); await pg.wait_for_timeout(800)
    R.check(await pg.locator("[data-mp-blank]").count() == 1, "'빈 쪽' 단추")
    await pg.click("[data-mp-blank]"); await pg.wait_for_timeout(200)
    R.check(await pg.input_value("#mpName") == "빈 쪽" and "빈 흰 쪽 1장" in await pg.locator("#mpGot").inner_text(), "고르면 이름 '빈 쪽' · '빈 흰 쪽 1장'")
    await pg.select_option("#mpBlankN", "2"); await pg.wait_for_timeout(100)
    R.check("빈 흰 쪽 2장" in await pg.locator("#mpGot").inner_text(), "쪽 수를 바꾸면 안내도 '2장'")
    await pg.screenshot(path="/tmp/v424_blank.png")
    await pg.evaluate("window.CALLS.length = 0")
    await pg.click("[data-mp-add]"); await pg.wait_for_timeout(2500)
    calls = await pg.evaluate("window.CALLS")
    ups = [c for c in calls if c.get("kind") == "upload"]
    ins = [c for c in calls if c.get("table") == "my_pages" and c["op"] == "insert"]
    R.check(len(ups) == 1 and ups[0]["path"].startswith("mine/u-lead/"), f"흰 그림 한 장 올림 {[u['path'] for u in ups]}")
    row = (ins[0]["payload"] if ins else {}) if not isinstance(ins[0]["payload"] if ins else {}, list) else ins[0]["payload"][0]
    R.check(row.get("name") == "빈 쪽" and len(row.get("images") or []) == 2 and len(set(row["images"])) == 1 and row.get("path") is None, f"my_pages: 같은 그림 2장 {row.get('images')}")
    # 가짜 sb는 insert를 표에 넣지 않아요 → 넣은 줄을 표에 두고 다시 불러오기
    await pg.evaluate("(r) => { FIX.tables.my_pages.push({ id: 91, created_at: '2026-11-22T00:00:00Z', ...r }); }", row)
    await pg.click("[data-cvv=menu]"); await pg.wait_for_timeout(200); await pg.click("[data-cvv=m-refresh]"); await pg.wait_for_timeout(2500)
    mine = await pg.evaluate(f"{VW}.items.filter((x) => x.kind === 'mine').map((x) => [x.title, x.src.length])")
    R.check(mine == [["빈 쪽", 2]] and await pg.evaluate(f"{VW}.pages.length") == n0 + 2, f"악보 보기에 빈 쪽 2쪽 {mine}")
    # 빈 쪽 → 사진으로 바꾸면 빈 쪽 해제
    R.check(not [e for e in pg.errs if "pdf" not in e.lower()], f"오류 없음 {pg.errs}")
    await b.close()
async def main():
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(R.PORT), "-d", R.ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        async with async_playwright() as p:
            for t in [t_sync, t_blank]:
                try: await t(p)
                except Exception as e: R.check(False, f"{t.__name__} 예외: {e}")
    finally: srv.kill()
    print(f"\n결과: ok {R.ok} · BAD {R.bad}"); sys.exit(1 if R.bad else 0)
if __name__ == "__main__": asyncio.run(main())
