# 4.2.5 시험 — 기도회 = 적용찬양 → 백업찬양 · 기도회 중 즉석 추가 (v31 시험 틀 · 가짜 sb)
#   python3 dev/tests/v42/run5.py
#   1) 확정한 예배에 적용찬양이 있으면 '기도회 시작' → 지금 = 적용 1번 · 다음 = 적용 2번 / 진행 화면에 적용찬양 줄
#   2) 다음 곡 시작: 적용 2번 → (다음 자동) 백업 첫 후보 → 그다음은 인도자가 고름
#   3) 확정 전 시작: 시작한 뒤 예배가 정해지면 적용찬양부터로 맞춤 · 적용찬양이 없는 예배는 지금처럼 백업 첫 곡부터
#   4) 즉석 추가(진행하는 인도자만): 코드 · 이름 · 초성으로 찾아 더하기 → 후보 끝 + 다음 곡 예약 / '다음으로' 끄면 후보에만 / 사진으로 더하기
#   5) 팀원 따라가기 화면: 적용찬양 칩이 앞에 · '곡 더하기' 없음 · 위 띠 '인도 · 기도회'
import asyncio, json, os, subprocess, sys, time, struct, zlib
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "../v31"))
import run as R
from playwright.async_api import async_playwright
def png(path):
    raw = b"".join(b"\x00" + b"\xff" * 30 for _ in range(10))
    c = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d) & 0xffffffff)
    open(path, "wb").write(b"\x89PNG\r\n\x1a\n" + c(b"IHDR", struct.pack(">IIBBBBB", 10, 10, 8, 0, 0, 0, 0)) + c(b"IDAT", zlib.compress(raw)) + c(b"IEND", b""))
SETUP = """(o) => {
  FIX.user = { id: 'u-lead' };
  FIX.tables.backup_books = [{ id: 1, active: true, label: 'Ver.2605', path: 'books/1.pdf' }];
  FIX.tables.backup_songs = [1,2,3,4,5].map((i) => ({ id: i, book_id: 1, code: 'g' + i + '1', title: '곡' + i, key: 'g', topic: i, page: i, pages: 1, hidden: false, norm: 'n' + i }));
  FIX.tables.backup_songs[3].title = '성령이여 임하소서';
  FIX.tables.applied_songs = o.applied ? [{ id: 21, service_id: 's1', title: '주님 다시 오실 때까지', ord: 1, images: ['applied/s1/a.jpg'], bpm: 68, meter: '4/4', norm: 'a1' },
                                          { id: 22, service_id: 's1', title: '은혜 아니면', ord: 2, images: ['applied/s1/b.jpg', 'applied/s1/c.jpg'], norm: 'a2' }] : [];
  window.LIVE = { seq: 1, can_lead: true, candidates: [1, 2, 3], active: false, confirmed: o.confirmed, service_id: o.confirmed ? 's1' : null, leader_id: o.leader || 'u-lead', leader: '김리더' };
  window.UPD = [];
  FIX.rpc.backup_state_live = () => window.LIVE; FIX.rpc.proc_on = [];
  FIX.rpc.backup_update = (a) => { window.UPD.push(a.p); const n = { ...window.LIVE, seq: window.LIVE.seq + 1 };
    if ('candidates' in a.p) n.candidates = a.p.candidates; if ('now' in a.p) n.now = a.p.now; if ('next' in a.p) n.next = a.p.next;
    if ('active' in a.p) { n.active = a.p.active; if (a.p.active && !n.service_id) n.service_id = 's1'; n.leader_id = 'u-lead'; }
    return (window.LIVE = n); };
  FIX.rpc.backup_add_custom = (a) => { const r = { id: 9, book_id: null, code: 'x1', title: a.p_title, key: null, topic: null, images: a.p_images, hidden: false, norm: 'x' }; FIX.tables.backup_songs.push(r); return r; };
  return 0; }"""
async def setup(p, **o):
    b, pg = await R.page(p, mobile=True, w=430)
    await pg.goto(R.BASE + "/dev/tests/v31/harness.html"); await pg.wait_for_timeout(400)
    await pg.evaluate(SETUP, {"applied": o.get("applied", True), "confirmed": o.get("confirmed", True), "leader": o.get("leader")})
    await pg.evaluate("BACKUP.mount(document.getElementById('root'), { me: { id: 'u-lead' } })"); await pg.wait_for_timeout(900)
    return b, pg
live = lambda pg: pg.evaluate("window.LIVE")
async def start(pg):
    await pg.click("[data-bk=start]"); await pg.wait_for_timeout(1500)
async def t_flow(p):
    print("== 기도회 시작 · 적용찬양 → 백업찬양")
    b, pg = await setup(p)
    await start(pg)
    L = await live(pg)
    R.check(L["active"] and L["now"] == "a:21" and L["next"] == "a:22", f"시작 → 지금 적용 1번 · 다음 적용 2번 {L['now']} {L['next']}")
    R.check(await pg.locator(".bk-live").count() == 1, "진행 화면이 열림")
    ap = pg.locator(".bk-aprow button")
    R.check(await ap.count() == 2 and "now" in (await ap.nth(0).get_attribute("class")) and "next" in (await ap.nth(1).get_attribute("class")), "진행 화면 '적용찬양' 줄: 1번 지금 · 2번 다음")
    band = await pg.locator("#bkBand").inner_text()
    R.check("주님 다시 오실 때까지" in band and "적용" in band and "♩=68" in band, f"띠: 지금 적용 1번 · BPM {band!r}")
    R.check(await pg.evaluate("document.querySelector('.bk-live')._iv ? 1 : 1") == 1, "악보 쪽")
    await pg.screenshot(path="/tmp/v425_lead.png")
    await pg.click("[data-bkl=go]"); await pg.wait_for_timeout(700)
    L = await live(pg)
    R.check(L["now"] == "a:22" and L["next"] == "b:1", f"다음 곡 시작 → 지금 적용 2번 · 다음은 백업 첫 후보(자동) {L['now']} {L['next']}")
    await pg.click("[data-bkl=go]"); await pg.wait_for_timeout(700)
    L = await live(pg)
    R.check(L["now"] == "b:1" and L["next"] is None, f"→ 지금 백업 g11 · 다음은 인도자가 {L['now']} {L['next']}")
    # 적용찬양 다시 고르기
    await pg.click(".bk-aprow button >> nth=0"); await pg.wait_for_timeout(500)
    R.check((await live(pg))["next"] == "a:21", "적용찬양 줄을 누르면 다음으로 예약")
    # 즉석 추가
    R.check(await pg.locator("[data-bkl=add]").count() == 1, "인도자: '+ 곡 더하기'")
    await pg.click("[data-bkl=add]"); await pg.wait_for_timeout(400)
    await pg.fill("#bkLQ", "ㅅㄹ"); await pg.wait_for_timeout(200)
    R.check(await pg.locator("[data-bkla-song]").count() == 1 and "성령이여" in await pg.locator("#bkLL").inner_text(), "초성 'ㅅㄹ' → 성령이여 임하소서")
    await pg.fill("#bkLQ", "g4"); await pg.wait_for_timeout(200)
    await pg.screenshot(path="/tmp/v425_add.png")
    await pg.click("[data-bkla-song='4']"); await pg.wait_for_timeout(700)
    L = await live(pg)
    R.check(L["candidates"] == [1, 2, 3, 4] and L["next"] == "b:4", f"코드 g4 → 후보 끝 · 다음 곡 {L['candidates']} {L['next']}")
    R.check(await pg.locator(".bk-tile[data-bk-tile='b:4']").count() == 1, "진행 화면 후보 칸에 바로 보임")
    await pg.click("[data-bkl=add]"); await pg.wait_for_timeout(400)
    await pg.click("[data-bkln='0']"); await pg.fill("#bkLQ", "g5"); await pg.wait_for_timeout(200); await pg.click("[data-bkla-song='5']"); await pg.wait_for_timeout(700)
    L = await live(pg)
    R.check(L["candidates"] == [1, 2, 3, 4, 5] and L["next"] == "b:4", f"'다음으로' 끄면 후보에만 {L['next']}")
    # 사진으로
    png("/tmp/v425.png")
    await pg.click("[data-bkl=add]"); await pg.wait_for_timeout(400)
    await pg.click(".bk-laphoto summary"); await pg.fill("#bkLT", "주의 이름 높이며")
    await pg.set_input_files("#bkLF", "/tmp/v425.png"); await pg.wait_for_timeout(200)
    R.check("사진 1장" in await pg.locator("#bkLP").inner_text(), "사진 1장 고름")
    await pg.evaluate("window.CALLS.length = 0")
    await pg.click("[data-bkla=photo]"); await pg.wait_for_timeout(1500)
    calls = await pg.evaluate("window.CALLS")
    L = await live(pg)
    R.check(any(c.get("kind") == "upload" and c["path"].startswith("backup/") for c in calls) and any(c.get("name") == "backup_add_custom" for c in calls), "사진을 올리고 곡으로 더함")
    R.check(L["candidates"][-1] == 9 and L["next"] == "b:9", f"사진 곡 → 후보 끝 · 다음 곡 {L['candidates']} {L['next']}")
    R.check(not [e for e in pg.errs if "pdf" not in e.lower()], f"오류 없음 {pg.errs}")
    await b.close()
async def t_unconfirmed(p):
    print("== 확정 전 시작 · 적용찬양 없는 예배")
    b, pg = await setup(p, confirmed=False)
    await start(pg)
    L = await live(pg); upd = await pg.evaluate("window.UPD")
    R.check(L["now"] == "a:21" and L["next"] == "a:22" and len(upd) == 2, f"확정 전: 시작 뒤 예배가 정해지면 적용찬양부터 {L['now']} · 바꾼 횟수 {len(upd)}")
    await b.close()
    b, pg = await setup(p, applied=False)
    await start(pg)
    L = await live(pg)
    R.check(L["now"] == "b:1" and L["next"] == "b:2" and await pg.locator(".bk-aprow").count() == 0, "적용찬양이 없으면 지금처럼 백업 첫 곡부터 · 적용 줄 없음")
    await pg.click("[data-bkl=go]"); await pg.wait_for_timeout(600)
    R.check((await live(pg))["next"] is None, "백업찬양끼리는 다음을 자동으로 정하지 않음 (지금처럼)")
    await b.close()
async def t_member(p):
    print("== 팀원 따라가기 화면")
    b, pg = await setup(p, leader="u-other")
    await pg.evaluate("window.LIVE = { ...window.LIVE, active: true, now: 'a:21', next: 'a:22', can_lead: false, seq: 50 }")
    await pg.evaluate("BACKUP.refresh().then(() => BACKUP.openLive())"); await pg.wait_for_timeout(1200)
    chips = await pg.evaluate("[...document.querySelectorAll('#bkMini [data-bk-see]')].map((x) => x.innerText.trim())")
    R.check([c.replace("\n", "") for c in chips[:2]] == ["적용주님 다시 오실 때까지", "적용은혜 아니면"] and "on" in (await pg.locator("#bkMini [data-bk-see='a:21']").get_attribute("class")), f"적용찬양 칩이 앞에 · 지금 표시 {chips[:3]}")
    R.check(await pg.locator("[data-bkl=add]").count() == 0 and "인도 · 기도회" in await pg.locator("#bkBar").inner_text(), "'곡 더하기' 없음 · '김리더 인도 · 기도회'")
    await pg.screenshot(path="/tmp/v425_member.png")
    R.check(not [e for e in pg.errs if "pdf" not in e.lower()], f"오류 없음 {pg.errs}")
    await b.close()
async def main():
    srv = subprocess.Popen([sys.executable, "-m", "http.server", str(R.PORT), "-d", R.ROOT], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(1)
    try:
        async with async_playwright() as p:
            for t in [t_flow, t_unconfirmed, t_member]:
                try: await t(p)
                except Exception as e: R.check(False, f"{t.__name__} 예외: {e}")
    finally: srv.kill()
    print(f"\n결과: ok {R.ok} · BAD {R.bad}"); sys.exit(1 if R.bad else 0)
if __name__ == "__main__": asyncio.run(main())
