# 4.4.4 설치 확인 — install.sql을 실행한 새 Supabase에 테스트 계정 4명 · 곡 4개(그림 악보) · 이번 주 콘티를 넣고, 진짜 로그인 · 권한 · 함수 · 악보 저장소로 확인해요
#   SB_URL=https://xxxx.supabase.co SB_ANON=<publishable/anon 키> SB_SERVICE=<service_role 키> python3 dev/install/check-install.py
#   · 운영 중인 프로젝트에는 돌리지 마세요(테스트 계정 @demo.test가 생겨요 — 설정 › 데이터 › 테스트 데이터에서 지워요)
#   · 2026-12-03 리허설: 새 프로젝트 · install.sql(SQL Editor) → 이 확인 25 통과 → 화면도 같은 프로젝트로 로그인 · 콘티 · 팀원 찬양 탭 확인
import json, os, sys, io, datetime, uuid, requests
from PIL import Image, ImageDraw, ImageFont

U = os.environ["SB_URL"].rstrip("/")
SK = os.environ["SB_SERVICE"]
ANON = os.environ["SB_ANON"]
PW = os.environ.get("SB_TEST_PW", "Demo-test-2026!")
H = {"apikey": SK, "Authorization": f"Bearer {SK}", "Content-Type": "application/json"}
ok = bad = 0
def check(c, m):
    global ok, bad
    if c: ok += 1; print("  ok ", m)
    else: bad += 1; print("  BAD", m)

PEOPLE = [("leader@demo.test", "김리더", "admin", "leader"), ("singer@demo.test", "이싱어", "member", "singer"),
          ("key@demo.test", "박건반", "member", "key_main"), ("drum@demo.test", "최드럼", "member", "drum")]
SONGS = [("온 땅의 주인", "A"), ("축복송", "F"), ("빈 들에 마른 풀같이", "A"), ("사랑한다 말하시네", "A")]   # 아무 곡 — 악보 파일은 이 스크립트가 그린 그림

def users():
    ids = {}
    ex = requests.get(f"{U}/auth/v1/admin/users?per_page=200", headers=H).json().get("users", [])
    for email, name, role, pos in PEOPLE:
        u = next((x for x in ex if x["email"] == email), None)
        if not u:
            r = requests.post(f"{U}/auth/v1/admin/users", headers=H, json={"email": email, "password": PW, "email_confirm": True})
            u = r.json()
        ids[email] = u["id"]
        r = requests.post(f"{U}/rest/v1/members", headers={**H, "Prefer": "resolution=merge-duplicates"},
                          json={"id": u["id"], "name": name, "email": email, "role": role, "main_position": pos, "must_change_password": False})
        check(r.status_code in (201, 200, 204), f"계정 · 멤버 {name} ({role} · {pos}) {r.status_code} {r.text[:120]}")
    return ids

def login(email):
    r = requests.post(f"{U}/auth/v1/token?grant_type=password", headers={"apikey": ANON, "Content-Type": "application/json"}, json={"email": email, "password": PW})
    t = r.json().get("access_token"); check(bool(t), f"{email} 로그인(진짜 인증)"); return t

def font(sz, w):
    for p in [f"/usr/share/fonts/opentype/noto/NotoSansCJK-{w}.ttc", "/System/Library/Fonts/AppleSDGothicNeo.ttc", "C:/Windows/Fonts/malgun.ttf"]:
        if os.path.exists(p): return ImageFont.truetype(p, sz)
    return ImageFont.load_default()
def sheet_pdf(title, key):
    f = font(64, "Bold")
    s = font(34, "Regular")
    im = Image.new("RGB", (1240, 1754), "white"); d = ImageDraw.Draw(im)
    d.text((100, 120), title, font=f, fill="black"); d.text((100, 220), f"Key {key} · 설치 확인용 악보", font=s, fill=(90, 90, 90))
    for y in range(400, 1600, 160):
        for k in range(5): d.line([(100, y + k * 18), (1140, y + k * 18)], fill=(60, 60, 60), width=2)
    b = io.BytesIO(); im.save(b, "PDF", resolution=150); return b.getvalue()

def main():
    ids = users()
    T = login("leader@demo.test")
    L = {"apikey": ANON, "Authorization": f"Bearer {T}", "Content-Type": "application/json"}
    rpc = lambda n, a: requests.post(f"{U}/rest/v1/rpc/{n}", headers=L, json=a)
    check(rpc("is_admin", {}).json() is True, "리더가 관리자로 확인됨(is_admin)")
    # 이번 주 예배 + 인도 배치 (리더 권한으로 — 팀 운영 켬 기준)
    today = datetime.date.today(); sun = today + datetime.timedelta(days=(6 - today.weekday()) % 7 or 7)
    r = requests.get(f"{U}/rest/v1/services?service_date=eq.{sun}&select=id", headers=L).json()
    if r: sid = r[0]["id"]
    else:
        r = requests.post(f"{U}/rest/v1/services", headers={**L, "Prefer": "return=representation"}, json={"service_date": str(sun), "status": "published"})
        check(r.status_code == 201, f"예배 {sun} 만들기 {r.status_code} {r.text[:160]}"); sid = r.json()[0]["id"]
    r = requests.post(f"{U}/rest/v1/assignments", headers={**L, "Prefer": "resolution=merge-duplicates"}, json={"service_id": sid, "member_id": ids["leader@demo.test"], "position_code": "leader"})
    check(r.status_code in (201, 204, 409), f"인도 배치 {r.status_code} {r.text[:120]}")
    items = []
    for title, key in SONGS:
        a = rpc("add_song", {"p_title": title}); song = a.json()
        check(isinstance(song, int), f"곡 더하기 '{title}' → {song}")
        path = f"sheets/{song}/{uuid.uuid4()}.pdf"; pdf = sheet_pdf(title, key)
        up = requests.post(f"{U}/storage/v1/object/sheets/{path}", headers={"apikey": ANON, "Authorization": f"Bearer {T}", "Content-Type": "application/pdf"}, data=pdf)
        check(up.status_code == 200, f"  악보 파일 올리기(저장소 권한 규칙) {up.status_code} {up.text[:120]}")
        s = rpc("add_song_sheet", {"p_service": sid, "p_song": song, "p_medley": None, "p_name": f"{title} {key}", "p_key": key, "p_path": path, "p_pages": 1, "p_size": len(pdf), "p_thumb": None})
        sh = s.json(); check(s.status_code == 200 and isinstance(sh, dict) and sh.get("id"), f"  악보 저장 {s.status_code} {str(sh)[:120]}")
        items.append({"song_id": song, "key": key, "medley": False, "join_prev": False, "medley_id": None, "diff_key": False, "refs": [], "duration_sec": None, "duration_src": None, "memo": None, "sheet_id": sh.get("id") if isinstance(sh, dict) else None, "bpm": None, "meter": None})
    v = rpc("save_setlist", {"p_service": sid, "p_data": {"target_sec": None, "pages": None, "items": items}, "p_publish": True, "p_base": None})
    check(v.status_code == 200, f"콘티 올리기 {v.status_code} {v.text[:160]}")
    one = rpc("conti_one", {"p_service": sid}).json()
    st = one.get("setlist") or {}
    check(st.get("status") == "published" and len(st.get("items") or []) == 4, f"콘티 읽기: {st.get('status')} · {len(st.get('items') or [])}곡 · 목표 {one.get('target_sec')}")
    # 팀원이 읽는지(권한 규칙)
    M = login("singer@demo.test")
    ML = {"apikey": ANON, "Authorization": f"Bearer {M}", "Content-Type": "application/json"}
    one2 = requests.post(f"{U}/rest/v1/rpc/conti_one", headers=ML, json={"p_service": sid}).json()
    check(len((one2.get("setlist") or {}).get("items") or []) == 4, "팀원이 콘티 읽음")
    p0 = (one2.get("setlist") or {}).get("items", [{}])[0].get("sheet_path")
    if p0:
        dl = requests.get(f"{U}/storage/v1/object/authenticated/sheets/{p0}", headers={"apikey": ANON, "Authorization": f"Bearer {M}"})
        check(dl.status_code == 200 and dl.content[:4] == b"%PDF", f"팀원이 악보 파일 받음 {dl.status_code}")
    else: check(False, f"콘티 곡에 악보 경로 없음 {str(one2)[:200]}")
    adm = requests.post(f"{U}/rest/v1/rpc/is_admin", headers=ML, json={}).json()
    check(adm is False, "팀원은 관리자가 아님")
    print(f"\n결과: ok {ok} · BAD {bad} · 예배 {sid} ({sun})")
main()
