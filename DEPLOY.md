# 설치 순서 (새 팀)

> 모두 무료 계정으로 돼요: GitHub · Vercel · Supabase. 30분쯤 걸려요. (4.4.2에 새로 씀 — 예전 순서는 migration을 하나씩 돌렸어요)

## 1. Supabase — DB
`supabase/SETUP.md` 순서대로:
1. 새 프로젝트(지역 Seoul)
2. SQL Editor에 `supabase/install.sql` 전체를 붙여넣고 한 번 실행 — 표 · 함수 · 권한 · 처음 값 · 악보 저장소 · 실시간까지
3. 회원가입 막기 · 첫 관리자 계정 · 키 확인

## 2. 이 코드를 내 GitHub로
- 이 저장소를 **Fork** 하거나, 코드를 받아 새 저장소(비공개 추천)에 올려요

## 3. 설치 설정 — `assets/config.js`
- `SUPABASE_URL` · `SUPABASE_ANON_KEY` — Supabase › Project Settings › API (anon public 키는 웹에 공개돼도 괜찮아요. **service_role 키는 절대 여기에 넣지 마세요**)
- `TEAM_NAME` · `BRAND`(앱 이름 · 짧은 이름 · 색 · 로고) · `CONTACT_EMAIL`(개인정보처리방침 문의)
- `PRODUCTS` — 쓸 제품만: 찬양(`worship`) · 팀 운영(`ops`) · 사람(`people`) · 소통(`comm`). 빼도 데이터는 그대로이고 나중에 다시 넣으면 돼요
- 홈 화면 아이콘 이름은 `manifest.webmanifest`의 `name` · `short_name`

## 4. Vercel — 사이트
1. vercel.com › Add New › Project › 내 저장소 Import (Framework Preset: Other)
2. Environment Variables (Project › Settings › Environment Variables)

| 이름 | 꼭 | 무엇 |
|---|---|---|
| `SUPABASE_URL` | ✓ | Supabase Project URL |
| `SUPABASE_SERVICE_ROLE_KEY` | ✓ | Supabase service_role 키 (서버에서만) |
| `VAPID_PUBLIC_KEY` · `VAPID_PRIVATE_KEY` | 알림 | 휴대폰 알림 키 — `npx web-push generate-vapid-keys`로 만들어요 |
| `VAPID_SUBJECT` | | 알림 보내는 쪽 연락처 (예: `mailto:team@example.com`) |
| `CRON_SECRET` | 예약 알림 | 아무 긴 글자 — 5번 cron과 같게 |
| `PRODUCTS` | | config.js PRODUCTS와 같은 목록을 쉼표로 (예: `worship,ops`). 없으면 전부 |
| `YOUTUBE_API_KEY` | 찬양 영상 | 예배 영상 연결 · 곡 시간 (설정 › 찬양 '예배 영상 연결'을 쓸 때만) |
| `GOOGLE_CLIENT_ID` · `GOOGLE_CLIENT_SECRET` · `GOOGLE_YOUTUBE_REFRESH_TOKEN` | 콘티 재생목록 | 콘티를 올리면 유튜브 재생목록을 만들 때만 |
| `NURTURE_GRADES_URL` · `NURTURE_SHARE_KEY` | | 다른 양육 플랫폼과 출석 등급을 잇는 경우만 (보통 안 씀) |

3. Deploy → 주소(예: `your-team.vercel.app`)로 들어가서 첫 관리자 계정으로 로그인

## 5. 예약 알림 (선택)
- Supabase › Database › Extensions에서 `pg_cron` · `pg_net` 켜기 → `supabase/cron_012.sql`의 사이트 주소 · 비밀 키(`CRON_SECRET`)를 바꿔서 SQL Editor에서 실행

## 6. 백업 (선택 · 추천)
- GitHub › Settings › Secrets and variables › Actions에 `SUPABASE_DB_URL` · `SUPABASE_URL` · `SUPABASE_SERVICE_ROLE_KEY` · `BACKUP_PASSPHRASE`를 넣으면 매주 암호화한 백업을 만들어요(`.github/workflows/backup.yml`). 되살리기는 `RESTORE-GUIDE.md`

## 확인해 볼 것
0. (선택 · 개발자) 설치가 제대로 됐는지 한 번에: `SB_URL=… SB_ANON=… SB_SERVICE=… python3 dev/install/check-install.py` — 테스트 계정 4명 · 곡 4개 · 콘티를 넣고 로그인 · 권한 · 함수 · 악보 저장소를 확인해요(`pip install requests pillow`). 운영 중인 프로젝트에는 돌리지 마세요
1. 관리 화면 › 설정 — 팀 이름 · 정기 예배 · 포지션 · 직책 · 예배 순서 · 서약서를 우리 팀에 맞게
2. 설정 › 데이터 › 리더십 테스트 데이터 — 가짜 팀원으로 둘러보고, 실제로 쓰기 전에 지우기
3. 팀원 계정을 하나 만들어 휴대폰에서 로그인 · 알림 받기

## 업데이트를 받을 때
- 새 버전의 `supabase/migration_0NN.sql`이 있으면 Supabase SQL Editor에서 번호 순서대로 먼저 실행하고, 그다음 코드를 올려요 (SQL 먼저 · 파일 나중)
