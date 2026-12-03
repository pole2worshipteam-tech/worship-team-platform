# 4.3.2 시험 — 소통을 assets/products/comm/로 옮긴 뒤 소통 화면이 이전과 픽셀 · 글자 0인지 (기도제목 · 다짐 · 공지 투표가 있는 데이터로)
#   python3 dev/tests/v42/run19.py <새 코드> <이전 코드> [출력 폴더]
#   run18 · run12의 기본 데이터에는 기도제목 · 투표 · 다짐이 없어서 소통 화면이 비어 있어요 → 여기서는 채워서 비교해요
#   관리(1280 · 390): 나눔 관리(기도 · 다짐 탭) · 공지 보내기 · 투표 탭 · 보낸 기록 · 멤버 상세 '다짐 · 면담' · 설정 › 소통 · 설정 › 알림
#   팀원(390 · 1280): 홈(내 다짐 · 할 일 투표 · 이번 주 기도제목) · 나눔(기도제목 · 내 다짐) · 알림함(투표 칸) · 수습생 홈(투표 · 기도제목 바로가기)
import asyncio, os, sys, json
from PIL import Image, ImageChops
NEW, OLD = sys.argv[1], sys.argv[2]
OUT = sys.argv[3] if len(sys.argv) > 3 else "/tmp/v432"
src = open(os.path.join(NEW, "dev/tests/v42/run12.py"), encoding="utf-8").read()
src = src[:src.rindex("asyncio.run(main())")]
sys.argv = [sys.argv[0], NEW, OLD, OUT]
G = {"__name__": "v432base"}; exec(src, G)
check, fix_js, serve, async_playwright, CHROME, open_with, fixture, GG, PRODS = (G[k] for k in
    ["check", "fix_js", "serve", "async_playwright", "CHROME", "open_with", "fixture", "GG", "PRODS"])
import datetime
TODAY = datetime.date.today()
SAT = TODAY - datetime.timedelta(days=(TODAY.weekday() - 5) % 7)   # 지난(또는 오늘) 토요일 = 이번 주 기도제목 주
DL = (TODAY + datetime.timedelta(days=5)).isoformat() + "T12:00:00Z"

def fx():
    t = fixture(None)
    ms = [m for m in t["members"] if m.get("is_active", True)]
    lead = next(m for m in ms if m["id"] == "u-lead")
    other = next(m for m in ms if m["id"] != "u-lead")
    t["pledges"] = [{"id": 1, "member_id": "u-lead", "body": "콘티가 올라오면 이틀 안에 곡을 다 듣기", "created_at": "2026-11-20T10:00:00Z", "updated_at": "2026-11-22T10:00:00Z", "ended_at": None},
                    {"id": 2, "member_id": "u-lead", "body": "예전 다짐", "created_at": "2026-09-01T10:00:00Z", "updated_at": "2026-09-01T10:00:00Z", "ended_at": "2026-11-20T09:00:00Z"},
                    {"id": 3, "member_id": other["id"], "body": "연습 10분 전 도착", "created_at": "2026-11-25T10:00:00Z", "updated_at": "2026-11-25T10:00:00Z", "ended_at": None}]
    t["pledge_talks"] = [{"id": 1, "member_id": "u-lead", "talk_date": "2026-11-21", "kind": "quarter", "body": "분기 면담 기록", "author_id": other["id"], "created_at": "2026-11-21T10:00:00Z"}]
    t["prayers"] = [{"id": i + 1, "week_of": SAT.isoformat(), "member_id": m["id"], "author_id": m["id"], "body": f"{m['name']} 기도제목", "anon": False, "urgent": i == 0, "created_at": f"{SAT.isoformat()}T0{i}:00:00Z", "hidden_at": None} for i, m in enumerate(ms[:3])]
    t["notifications"] = [{"id": 12, "kind": "notice", "title": "[공지] MT 장소 투표", "body": "골라 주세요", "url": "/me.html#alerts/12", "created_at": "2026-11-28T03:00:00Z", "target": "all", "sent_by": "u-lead", "recipients": 5}]
    t["notification_inbox"] = [{"notification_id": 12, "member_id": m["id"], "title": "[공지] MT 장소 투표", "body": "골라 주세요", "read_at": None,
                                "notifications": {"kind": "notice", "url": "/me.html#alerts/12", "created_at": "2026-11-28T03:00:00Z"}} for m in ms]
    t["polls"] = [{"id": 1, "notification_id": 12, "question": "MT 장소", "options": ["강촌", "가평"], "multi": False, "anonymous": False, "deadline": DL, "closed_at": None, "created_at": "2026-11-28T03:00:00Z"}]
    return t

POLL = {"id": 1, "notification_id": 12, "question": "MT 장소", "options": ["강촌", "가평"], "multi": False, "anonymous": False, "deadline": DL, "closed_at": None,
        "ended": False, "eligible": True, "my": [], "voters": 2, "targets": 5, "counts": None, "results": None}
def rpc(uid):
    rows = [{"id": p["id"], "week_of": p["week_of"], "member_id": p["member_id"], "author_id": p["author_id"], "body": p["body"], "anon": p["anon"], "urgent": p["urgent"],
             "created_at": p["created_at"], "hidden_at": None, "mine": p["member_id"] == uid, "prayed": 2} for p in fx()["prayers"]]
    roster = [{"id": m["id"], "name": m["name"], "main_position": m.get("main_position"), "status": m.get("status")} for m in fx()["members"]]
    return "Object.assign(window.FIX.rpc, %s);" % json.dumps({"poll_views": [POLL], "poll_view": POLL, "prayer_rows": rows, "prayer_status": [{"week_of": SAT.isoformat(), "count": 4}], "team_roster": roster}, ensure_ascii=False)

ADMIN = [("sharing", None), ("sharing", "[data-shtab]:nth-child(2)"), ("notify", None), ("notify", "[data-ntab=votes]"), ("notify", "[data-ntab=log]"),
         ("member/u-lead", None), ("settings/comm", None), ("settings/notify", None), ("settings", None)]
MEMBER = [("home", None), ("pray", None), ("pray", "[data-pv=pledge]"), ("alerts", None), ("alerts/12", None)]

async def shoot(b, port, path, w, click, t, uid, e):
    ctx, pg = await open_with(b, port, path, w, fix_js(t, uid) + rpc(uid), e, PRODS)
    await pg.wait_for_timeout(1200)
    if click:
        el = await pg.query_selector(click)
        if el: await el.click(); await pg.wait_for_timeout(1200)
        else: e.append(f"{path}: {click} 없음")
    await pg.add_style_tag(content="*{caret-color:transparent!important;animation:none!important;transition:none!important}")
    await pg.wait_for_timeout(300)
    f = f"{OUT}/{port}_{path.replace('/', '_').replace('#', '_')}_{w}_{abs(hash(click)) % 999}.png"
    await pg.screenshot(path=f, full_page=True)
    tx = (await pg.evaluate("document.body.innerText")).replace(str(port), "PORT")
    await ctx.close()
    return f, tx

async def one(b, label, path, w, click, t, uid):
    for n in range(5):   # 홈 · 종 칸은 비동기로 채워져서 이전 코드끼리도 가끔 몇 픽셀 달라요
        e1, e2 = [], []
        fo, to = await shoot(b, 8963, path, w, click, t, uid, e1)
        fn, tn = await shoot(b, 8964, path, w, click, t, uid, e2)
        A, C = Image.open(fo).convert("RGB"), Image.open(fn).convert("RGB")
        n_px = -1 if A.size != C.size else sum(1 for v in ImageChops.difference(A, C).convert("L").getdata() if v)
        if n_px == 0 and to == tn: break
    tag = f"[{label}] {path}{' · ' + click if click else ''} @{w}"
    check(n_px == 0, f"{tag}: 달라진 픽셀 {n_px if n_px >= 0 else '크기 다름 ' + str(A.size) + ' → ' + str(C.size)}")
    check(to == tn, f"{tag}: 글자 같음" + ("" if to == tn else f" — 새 글 {[l for l in tn.splitlines() if l not in to.splitlines()][:3]}"))
    check(not e1 and not e2, f"{tag}: 페이지 오류 없음 {e1 + e2}")

async def main():
    os.makedirs(OUT, exist_ok=True)
    serve(OLD, 8963); serve(NEW, 8964)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path=CHROME)
        t = fx()
        print("1) 관리 — 소통 화면 (기도제목 · 다짐 · 투표 있음)")
        for w in (1280, 390):
            for path, click in ADMIN: await one(b, "관리", f"admin.html#{path}", w, click, t, "u-lead")
        print("2) 팀원 — 정식 팀원")
        for w in (390, 1280):
            for path, click in MEMBER: await one(b, "팀원", f"me.html#{path}", w, click, t, "u-lead")
        print("3) 팀원 — 수습생 홈 (투표 · 기도제목 바로가기 · 팀모임 순서)")
        t2 = fx(); tr = next(m for m in t2["members"] if m["id"] != "u-lead"); tr["status"] = "trainee"
        t2["applications"] = [{"id": "a9", "user_id": tr["id"], "name": tr["name"], "stage": "trainee", "trainee_start": (TODAY - datetime.timedelta(days=10)).isoformat(), "created_at": "2026-11-01T00:00:00Z"}]
        for w in (390,):
            for path, click in [("home", None), ("pray", None)]: await one(b, "수습", f"me.html#{path}", w, click, t2, tr["id"])
        await b.close()
    print(f"\n결과: ok {GG['ok']} · BAD {GG['bad']}")
    sys.exit(1 if GG["bad"] else 0)

asyncio.run(main())
