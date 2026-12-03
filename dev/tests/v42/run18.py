# 4.3.1 바탕 정리 시험 — admin.js를 바탕 파일(assets/base/admin-*.js) + 제품 코드로 나눈 뒤 '우리 팀 설정' 화면이 이전과 픽셀 · 글자 0인지
#   python3 dev/tests/v42/run18.py <새 코드> <이전 코드> [출력 폴더]
#   run12(조합 30칸)가 보지 않는 화면까지: 설정 분류 9개 · 모집 · 지원자 상세 · 인원 전망 · 사역 · 콘티 · 곡 · 안내 문구 · 백업 · 안내서 …
#   관리 화면 주소 전부 · 팀원 화면(탭 · 바로 가기 주소) × 넓은 화면(1280) · 휴대폰(390)
import asyncio, os, sys
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v431"
src = open(os.path.join(NEW, "dev/tests/v42/run6.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G6 = {"__name__": "v431base"}; exec(src, G6)
check, serve, async_playwright, CHROME, compare, fixture0, GG = (G6[k] for k in ["check", "serve", "async_playwright", "CHROME", "compare", "fixture", "GG"])
import datetime
FUT = (datetime.date.today() + datetime.timedelta(days=20)).isoformat()

def fixture():
    t = fixture0(); t["team_settings"][0].update({"worship_dow": 0, "worship_name": "주일"})
    # 4.4.6 어쿠스틱은 우리 DB처럼 선택 포지션(기본 0) — 인원 전망 · 배치표 칸이 포지션 표를 따라가요 (2.1.0에서 정한 값)
    for p in t["positions"]:
        if p["code"] == "acoustic": p["base_count"] = 0
    t["video_sync"] = [{"id": 1, "playlist": "PLxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx", "pending": False, "full_done": True}]
    msvc = {"id": "ms1", "service_date": FUT, "label": None, "start_time": "19:00:00", "end_time": "21:00:00", "status": "draft", "sort_order": 1, "ministry_id": 7, "assignments": [],
            "ministries": {"id": 7, "name": "겨울 수련회", "ministry_practices": [], "poll_open": False, "poll_deadline": None}}
    t.setdefault("services", []).append(msvc)
    t["ministries"] = [{"id": 7, "name": "겨울 수련회", "response_mode": "separate", "response_open": True, "response_deadline": None, "practice_mode": "poll", "poll_open": False,
                        "poll_deadline": None, "target_mode": "all", "services": [dict(msvc)], "ministry_practices": [], "ministry_targets": [], "ministry_poll": []}]
    t["applications"] = [
        {"id": "a1", "name": "새지원", "email": "a1@x.test", "phone": "010-0000-0001", "stage": "applied", "created_at": "2026-11-20T03:00:00Z", "positions": ["singer"], "gender": "f"},
        {"id": "a2", "name": "수습생", "email": "a2@x.test", "phone": "010-0000-0002", "stage": "trainee", "created_at": "2026-11-01T03:00:00Z", "positions": ["bass"], "gender": "m",
         "trainee_start": "2026-11-08", "user_id": None},
    ]
    # 4.3.3.3 보드 카드의 주차 안내 문구는 안내 문구 표에서 이름을 읽어요 (이전 코드는 ⑤ ⑥ 이름이 코드에 있었어요)
    t["message_templates"] = [{"code": "5", "title": "⑤ 3주차 실전 투입 예고", "timing": "3주차 시작 전 · 수습생 · 담당자", "sensitive": False, "sort_order": 7, "body": "안녕하세요, [이름]님."},
                              {"code": "6", "title": "⑥ 인터뷰 일정 안내", "timing": "5주차 시작 전 · 수습생 · 담당자", "sensitive": False, "sort_order": 8, "body": "안녕하세요, [이름]님."}]
    return t

ADMIN = ["dashboard", "settings", "settings/team", "settings/member", "settings/worship", "settings/ops", "settings/people", "settings/comm", "settings/notify", "settings/data",
         "templates", "audit", "backup", "backup-guide", "pipeline", "app/a1", "app/a2", "members", "member/u3", "forecast", "schedule", "respond", "ministry/7",
         "lineup", "attendance", "conti", "songs", "history", "notify", "sharing", "app", "nope"]
MEMBER = ["home", "worship", "respond", "lineup", "pray", "info", "alerts", "serve", "nope", "practice/1", "alerts/1"]
#  설치 안내(#install)는 화면에 시험 서버 주소(포트 8963 · 8964)가 찍혀서 픽셀로는 못 비교해요 → 포트를 지운 글자로 따로 비교

async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8963); serve(NEW, 8964)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        PG = G6["PAGES"]; pages = [(f"admin.html#{v}", w) for w in (1280, 390) for v in ADMIN] + [(f"me.html#{v}", w) for w in (390, 1280) for v in MEMBER]
        print(f"1) 관리 · 팀원 화면 {len(pages)}개 — 이전 코드와 픽셀 · 글자 같은지 (우리 팀 설정 · 전부 켬)")
        #  휴대폰 하단 영역 탭의 선택 칸이 움직이는 중에 찍히면 몇 픽셀 달라요(이전 코드끼리도) → 다르면 두 번까지 다시 찍어요
        for pg in pages:
            PG[:] = [pg]
            for n in range(3):
                b0, o0 = GG["bad"], GG["ok"]
                await compare(b, "4.3.1 관리", fixture(), fixture())
                if GG["bad"] == b0: break
                if n < 2: GG["bad"], GG["ok"] = b0, o0; print("    ↑ 흔들림일 수 있어 다시 찍어요")
        print("2) 팀원 설치 안내 — 주소의 포트만 빼고 글자 같은지")
        open_with, fix_js = G6["open_with"], G6["fix_js"]
        for w in (390, 1280):
            tx = {}
            for port in (8963, 8964):
                e = []
                ctx, pg = await open_with(b, port, "me.html#install", w, fix_js(fixture()), e, ["worship", "ops", "people", "comm"])
                await pg.wait_for_timeout(1500)
                tx[port] = (await pg.evaluate("document.body.innerText")).replace(str(port), "PORT"); await ctx.close()
                check(not e, f"me.html#install @{w} 페이지 오류 없음 {e}")
            check(tx[8963] == tx[8964], f"me.html#install @{w}: 글자 같음 (포트 빼고)")
        print("3) 의도한 차이 — 팀 운영을 끈 설치의 대시보드 (켜진 제품이 각자 카드를 냄)")
        for P, ops in ((["worship", "people", "comm"], False), (["worship", "ops", "people", "comm"], True)):
            e = []
            ctx, pg = await open_with(b, 8964, "admin.html#dashboard", 1280, fix_js(fixture()), e, P)
            await pg.wait_for_timeout(1500)
            boxes = await pg.evaluate("[...document.querySelectorAll('#content section.box')].map((x) => x.getAttribute('aria-label'))")
            steps = await pg.evaluate("[...document.querySelectorAll('.wk-box .stp span')].map((x) => x.textContent)")
            tm = await pg.evaluate("window.CALLS.filter((c) => c.kind === 'table' && c.table === 'team_meetings').length")
            lab = "팀 운영 켬" if ops else "팀 운영 끔"
            check(not e, f"[{lab}] 페이지 오류 없음 {e}")
            check(("출석" in boxes) == ops, f"[{lab}] 출석 상자 {'있음' if ops else '없음'} {boxes}")
            check(any(x.startswith("출석") for x in steps) == ops and any("연습" in x for x in steps) == ops, f"[{lab}] 이번 주 예배 칸: 연습 · 출석 {'있음' if ops else '없음'} {steps}")
            check((tm > 0) == ops, f"[{lab}] 토요일 표(team_meetings) {'읽음' if ops else '안 읽고 안 만듦'} ({tm})")
            check("이번 주 할 일" in boxes and "팀 구성" in boxes, f"[{lab}] 바탕 상자(할 일 · 팀 구성)는 그대로")
            await ctx.close()
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}")
    sys.exit(1 if GG["bad"] else 0)

asyncio.run(main())
