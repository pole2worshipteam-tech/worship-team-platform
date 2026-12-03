# 4.2.3 시험 — 곡 상세에서 악보 받기 (v31 시험 틀 · 가짜 sb)
#   python3 dev/tests/v42/run3.py   (pdf-lib · pdfjs는 /home/claude/libs/node_modules — npm i pdf-lib@1.17.1 pdfjs-dist@3.11.174)
#   1) 곡 상세: 원본 · 저장된 · 파트 악보마다 '받기', 부른 기록 중 플랫폼 콘티가 있는 날만 '콘티 받기'
#   2) 받기 → 악보 받기 창(그 악보 하나) → PDF 만들기 · 저장 / 콘티 받기 → 그 예배 콘티(conti_one) 전체가 골라진 창
#   3) 팀원(리더십 아님)도 똑같이 (올리기 · 지우기 단추는 없음)
import asyncio, json, os, subprocess, sys, time
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../v31"))
import run as R
from playwright.async_api import async_playwright
FIX = """(() => {
FIX.rpc.history_bundle = { songs: [{ id: 1, title: '은혜', main_key: 'G' }, { id: 2, title: '주님의 마음', main_key: 'A' }],
  setlists: [{ d: '2026-11-15', leaders: ['김리더'], note: '', sid: 's1', items: [[1, 1, 'G', false, [], null], [2, 2, 'A', false, [], null]] },
             { d: '2025-03-02', leaders: ['이영희'], note: '', items: [[1, 1, 'A', false, [], null]] }], lineup: [], applied: [] };
FIX.rpc.video_bundle = { videos: [], songs: [] };
FIX.tables.songs = [{ id: 1, title: '은혜', main_key: 'G', team_sec: null }, { id: 2, title: '주님의 마음', main_key: 'A' }];
FIX.rpc.song_sheets = [
  { id: 11, song_id: 1, kind: 'original', name: '은혜 G 원본', key: 'G', pages: 1, path: 'sheets/orig.pdf', thumb: null, by: '김리더' },
  { id: 12, song_id: 1, kind: 'sheet', name: '11/15 김리더', key: 'G', pages: 2, path: 'sheets/s12.pdf', thumb: null, from_date: '2026-11-15', used: 1, ink: 0, base_id: null }];
FIX.setlist = { status: 'published', version: 1, items: [{ ord: 1, title: '은혜', song_id: 1, key: 'G', sheet_path: 'sheets/s12.pdf', sheet_pages: 2, sheet_id: 12 }, { ord: 2, title: '주님의 마음', song_id: 2, key: 'A', sheet_path: 'sheets/s13.pdf', sheet_pages: 1, sheet_id: 13 }] };
return 0; })();"""
async def detail(p, member):
    print(f"== 곡 상세 받기 ({'팀원' if member else '리더십'})")
    b, pg = await R.page(p, mobile=True)
    await pg.goto(R.BASE + "/dev/tests/v31/harness.html"); await pg.wait_for_timeout(400)
    await pg.evaluate(FIX)
    if member: await pg.evaluate("FIX.rpc.can_upload_sheet = false; FIX.rpc.is_admin = false;")
    await pg.evaluate("CONTI.songDetail(1)"); await pg.wait_for_timeout(1000)
    await pg.screenshot(path=f"/tmp/v423_detail_{'m' if member else 'a'}.png", full_page=True)
    dl = pg.locator("[data-sd-dl]")
    R.check(await dl.count() == 2, f"원본 · 저장된 악보에 '받기' {await dl.count()}")
    cdl = pg.locator("[data-sd-cdl]")
    R.check(await cdl.count() == 1 and await cdl.get_attribute("data-sd-cdl") == "s1", "부른 기록: 플랫폼 콘티가 있는 11/15만 '콘티 받기'")
    if member: R.check(await pg.locator("[data-sheet-del], #sdOrig").count() == 0, "팀원: 올리기 · 지우기 없음")
    await pg.click("[data-sd-dl='12']"); await pg.wait_for_timeout(500)
    sh = pg.locator(".xp-sheet")
    R.check(await sh.count() == 1 and "은혜 · 11/15 김리더" in await sh.inner_text(), "받기 → 악보 받기 창 (그 악보 이름)")
    R.check(await sh.locator(".xp-it").count() == 1 and "2쪽" in await sh.locator(".xp-it").inner_text(), "곡 하나 · 2쪽")
    await sh.locator("#xpGo").click(); await pg.wait_for_timeout(3000)
    go = await sh.locator("#xpGo").inner_text()
    R.check("저장하기 · PDF" in go, f"PDF 만들기 → 저장하기 {go!r}")
    async with pg.expect_download(timeout=5000) as d:
        await sh.locator("#xpGo").click()
    f = await d.value
    R.check(f.suggested_filename.endswith(".pdf"), f"받은 파일 {f.suggested_filename}")
    await pg.keyboard.press("Escape"); await pg.wait_for_timeout(300)
    if await pg.locator(".xp-sheet").count(): await pg.evaluate("document.querySelector('.xp-sheet')?.closest('.u-sheet-back, .u-sb, [class*=sheet]')?.remove()")
    await pg.evaluate("window.CALLS.length = 0")
    await pg.click("[data-sd-cdl]"); await pg.wait_for_timeout(2500)
    calls = await pg.evaluate("window.CALLS")
    R.check(any(c.get("kind") == "rpc" and c["name"] == "conti_one" and c["args"].get("p_service") == "s1" for c in calls), "콘티 받기 → 그 예배 콘티를 불러옴")
    sh = pg.locator(".xp-sheet").last
    R.check(await sh.count() == 1 and "콘티" in await sh.inner_text() and await sh.locator(".xp-it input:checked").count() == 2, "그 예배 콘티 악보 받기 창 (곡 2개 모두 골라짐)")
    await pg.screenshot(path=f"/tmp/v423_{'m' if member else 'a'}.png", full_page=True)
    R.check(not [e for e in pg.errs if "pdf" not in e.lower()], f"오류 없음 {pg.errs}")
    await b.close()
async def main():
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(R.PORT), "-d", R.ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        async with async_playwright() as p:
            for m in [False, True]:
                try: await detail(p, m)
                except Exception as e: R.check(False, f"예외: {e}")
    finally: srv.kill()
    print(f"\n결과: ok {R.ok} · BAD {R.bad}"); sys.exit(1 if R.bad else 0)
if __name__ == "__main__": asyncio.run(main())
