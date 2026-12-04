# 설치 순서 (새 팀)

> 모두 무료 계정으로 돼요: GitHub · Vercel · Supabase. 30분쯤 걸려요.
> **(4.5.3) 앱 빌더 › 설치 따라가기**(공개판 사이트 `/builder/install.html`)가 아래 순서를 한 단계씩 안내하고, 넣을 값(설치 설정 · 알림 키 · 비밀 값 · SQL)을 만들어 줘요. 여기는 같은 순서를 글로 적은 것이에요.

## 1. 이 코드를 내 GitHub로 — Fork
- 이 저장소를 **Fork** 해요(이름 그대로). 나중에 GitHub의 **Sync fork** 단추로 업데이트를 받아요
- Fork는 공개 저장소예요. 비밀 값은 저장소에 넣지 않고 Vercel · GitHub Secrets에만 넣어요

## 2. Supabase — DB
`supabase/SETUP.md` 순서대로:
1. 새 프로젝트(지역 Seoul) · DB 비밀번호는 따로 보관(백업에 써요)
2. SQL Editor에 `supabase/install.sql` 전체를 붙여넣고 한 번 실행 — 표 · 함수 · 권한 · 처음 값 · 악보 저장소 · 실시간까지 (빌더의 'install.sql 복사'를 쓰면 GitHub Raw 캐시로 예전 파일이 붙는 일이 없어요)
3. 회원가입 막기 · 첫 관리자 계정(이메일로 찾아 넣는 SQL) · 키 확인(Project URL · anon public)

## 3. 설치 설정 — Vercel 환경 변수 `APP_CONFIG` (4.5.3)
- `assets/config.js`를 고치지 않아요. 같은 칸을 JSON 한 줄로 Vercel 환경 변수 `APP_CONFIG`에 넣으면 `assets/config.js`(예시 값)가 `/api/config`에서 읽어 와요
- 칸: `SUPABASE_URL` · `SUPABASE_ANON_KEY`(anon public — 웹에 공개돼도 괜찮아요) · `TEAM_NAME` · `BRAND`(name · short · color · logo · logoWhite · storagePrefix) · `CONTACT_EMAIL` · `PRODUCTS`(찬양 `worship` · 팀 운영 `ops` · 사람 `people` · 소통 `comm`) · `DEMO: false`
  - 예: `{"SUPABASE_URL":"https://abcd.supabase.co","SUPABASE_ANON_KEY":"…","TEAM_NAME":"○○교회 찬양팀","BRAND":{"name":"○○ 찬양팀","short":"○○","color":"#18181B"},"PRODUCTS":["worship","ops"],"DEMO":false}`
  - **service_role 키를 여기에 넣으면 사이트가 내보내지 않고 오류를 보여요** — service_role은 아래 `SUPABASE_SERVICE_ROLE_KEY`에만
- 서버도 `APP_CONFIG`에서 `SUPABASE_URL` · `PRODUCTS`를 읽어요(따로 넣으면 그 값이 먼저)
- 예전처럼 `assets/config.js`에 값을 직접 넣어도 돼요 — 그러면 `APP_CONFIG`는 안 읽어요
- 홈 화면 아이콘 이름은 `manifest.webmanifest`의 `name` · `short_name`

## 4. Vercel — 사이트
1. vercel.com › Add New › Project › 1번 저장소 Import (Framework Preset: Other)
2. Environment Variables (Project › Settings › Environment Variables) — 빌더의 '모두 복사'를 이름 칸에 붙여 넣으면 한 번에 들어가요

| 이름 | 꼭 | 무엇 |
|---|---|---|
| `APP_CONFIG` | ✓ | 3번 설치 설정(JSON 한 줄) |
| `SUPABASE_SERVICE_ROLE_KEY` | ✓ | Supabase service_role(secret) 키 (서버에서만) |
| `VAPID_PUBLIC_KEY` · `VAPID_PRIVATE_KEY` | 알림 | 휴대폰 알림 키 — 빌더가 만들어 줘요(또는 `npx web-push generate-vapid-keys`) |
| `VAPID_SUBJECT` | | 알림 보내는 쪽 연락처 (예: `mailto:team@example.com`) |
| `CRON_SECRET` | 예약 알림 | 아무 긴 글자 — 5번 cron과 같게 |
| `SUPABASE_URL` · `PRODUCTS` | | 보통 안 넣어요(APP_CONFIG 값을 써요). 넣으면 그 값이 먼저 |
| `YOUTUBE_API_KEY` | 찬양 영상 | 예배 영상 연결 · 곡 시간 (설정 › 찬양 '예배 영상 연결'을 쓸 때만) |
| `GOOGLE_CLIENT_ID` · `GOOGLE_CLIENT_SECRET` · `GOOGLE_YOUTUBE_REFRESH_TOKEN` | 콘티 재생목록 | 콘티를 올리면 유튜브 재생목록을 만들 때만 — 값 받는 법은 7번 |
| `NURTURE_GRADES_URL` · `NURTURE_SHARE_KEY` | | 다른 양육 플랫폼과 출석 등급을 잇는 경우만 (보통 안 씀) |

3. Deploy → 주소(예: `your-team.vercel.app`)의 `/api/health`에서 설치 점검(있음 / 없음만 보여요) → 첫 관리자 계정으로 로그인 → 설정 › 데이터 › 설정 파일 › 가져오기(빌더에서 받은 파일)
- 환경 변수를 나중에 고치면 Deployments › ⋯ › **Redeploy**를 해야 반영돼요
- Production 가지를 main이 아닌 가지로 바꾸려면 그 가지 배포가 하나 있어야 해요(빈 커밋을 먼저 올려요)

## 5. 예약 알림 (선택)
- `supabase/cron_012.sql`의 사이트 주소 · 비밀 키(`CRON_SECRET`)를 바꿔서 SQL Editor에서 실행(pg_cron · pg_net을 같이 켜요) — 빌더가 값을 채운 SQL을 만들어 줘요. 실제 키는 저장소 파일에 적어 두지 마세요
- 키를 바꿀 때: Vercel `CRON_SECRET`을 새 값으로 → Redeploy → 같은 SQL을 새 값으로 한 번 더 실행

## 6. 백업 (선택 · 추천)
- Fork는 Actions가 꺼져 있어요 — 저장소 › Actions 탭에서 먼저 켜요
- GitHub › Settings › Secrets and variables › Actions에 `SUPABASE_DB_URL` · `SUPABASE_URL` · `SUPABASE_SERVICE_ROLE_KEY` · `BACKUP_PASSPHRASE`를 넣으면 매주 암호화한 백업을 만들어요(`.github/workflows/backup.yml`). 되살리기는 `RESTORE-GUIDE.md`
- 악보를 사람이 읽는 이름으로 구글 드라이브에도 두려면 7번(악보 사본)

## 7. 구글 연결 (선택) — 콘티 재생목록 · 악보 사본
두 기능 모두 팀이 같이 쓰는 구글 계정 하나로 이어요(개인 계정보다 팀 공용 계정을 추천). 안 쓰면 건너뛰어도 돼요 — 값이 없으면 둘 다 꺼진 채로 있어요.
- **콘티 재생목록**: 콘티를 올리면 레퍼런스 영상으로 'YYMMDD 찬양콘티' 유튜브 재생목록(일부 공개)을 만들고, 카톡 복사 문구에 링크를 넣어요. 콘티를 고쳐 올리면 같은 재생목록을 고쳐요
- **악보 사본**: 매주 백업(6번)이 끝나면 곡 악보를 사람이 읽는 이름으로 드라이브 폴더에 올려요. 공유 필기를 그려 넣고, 바뀐 것만 올리고, 지운 악보는 '9 지난 악보'로 옮겨요. 6번 백업을 먼저 켜야 해요

### 7-1. Google Cloud 준비 (한 번)
1. [console.cloud.google.com](https://console.cloud.google.com)에 팀 구글 계정으로 들어가 새 프로젝트를 만들어요
2. API 및 서비스 › 라이브러리에서 쓸 것만 사용 설정 — 재생목록은 **YouTube Data API v3**, 악보 사본은 **Google Drive API**
3. OAuth 동의 화면: 사용자 유형 **외부** · 앱 이름 · 지원 이메일 · 승인된 도메인(사이트 주소, 예: `your-team.vercel.app`) · 개인정보처리방침 `https://<사이트 주소>/privacy.html`
4. 게시 상태를 **프로덕션으로 게시**해요. '테스트'로 두면 7일마다 연결이 끊겨요. 허용할 때 '확인되지 않은 앱' 경고가 떠도 우리 계정만 쓰는 것이라 '고급 › 이동'으로 넘어가면 돼요
5. 사용자 인증 정보 › 사용자 인증 정보 만들기 › OAuth 클라이언트 ID: **웹 애플리케이션** · 승인된 리디렉션 URI `https://developers.google.com/oauthplayground` → **클라이언트 ID** · **클라이언트 보안 비밀번호**를 적어 둬요

### 7-2. refresh token 받기 (기능마다 하나)
유튜브 권한은 다른 권한과 한 번에 받을 수 없어요. 쓰는 기능마다 따로 한 번씩 받아요.
1. [OAuth Playground](https://developers.google.com/oauthplayground) › 오른쪽 위 ⚙ › **Use your own OAuth credentials** 체크 → 7-1의 클라이언트 ID · 보안 비밀번호
2. 왼쪽 Step 1 아래 입력칸에 권한 주소를 넣고 **Authorize APIs** → 팀 구글 계정으로 허용
   - 콘티 재생목록: `https://www.googleapis.com/auth/youtube` — 팀 계정에 유튜브 채널이 있어야 해요(없으면 먼저 만들기). 허용할 때 그 채널을 골라요
   - 악보 사본: `https://www.googleapis.com/auth/drive.file` — 이 앱이 만든 폴더 · 파일만 보는 권한이에요
3. Step 2 › **Exchange authorization code for tokens** → 나온 **Refresh token**을 적어 둬요. 비밀번호처럼 다뤄 주세요

### 7-3. 콘티 재생목록 켜기 — Vercel
1. Vercel 환경 변수(4번)에 `GOOGLE_CLIENT_ID` · `GOOGLE_CLIENT_SECRET` · `GOOGLE_YOUTUBE_REFRESH_TOKEN`(7-2의 유튜브 토큰) → **Redeploy**
2. 확인: 콘티를 올리면 '유튜브 재생목록을 만들었어요'가 떠요. 못 만들었으면 콘티의 카톡 복사 창에서 '재생목록 만들기'로 다시 만들 수 있어요
- 유튜브 무료 할당량(하루 10,000)이면 콘티 몇 개는 충분해요

### 7-4. 악보 사본 켜기 — GitHub Actions
1. GitHub › Settings › Secrets and variables › Actions
   - Secrets: 6번의 `SUPABASE_URL` · `SUPABASE_SERVICE_ROLE_KEY` + `GOOGLE_CLIENT_ID` · `GOOGLE_CLIENT_SECRET` · `GOOGLE_DRIVE_REFRESH_TOKEN`(7-2의 드라이브 토큰)
   - Variables(선택): `DRIVE_ROOT_NAME` — 드라이브 맨 위 폴더 이름 (기본 '찬양팀 악보')
2. Actions › **악보 사본 (드라이브)** › Run workflow — 먼저 '시험만'을 켜고 한 번(드라이브는 그대로 두고 할 일만 보여 줘요) → 끄고 한 번 더. 그다음부터는 매주 백업 뒤에 저절로 돌아요
3. 폴더는 첫 실행 때 팀 계정 드라이브에 생겨요. **암호화하지 않은 사본**이라 리더십에게만 공유해 주세요
- 무료 드라이브는 15GB(지메일과 같이 써요) — 처음 올리기 전에 악보 전체 크기를 한 번 봐 두세요

## 확인해 볼 것
0. (선택 · 개발자) 설치가 제대로 됐는지 한 번에: `SB_URL=… SB_ANON=… SB_SERVICE=… python3 dev/install/check-install.py` — 테스트 계정 4명 · 곡 4개 · 콘티를 넣고 로그인 · 권한 · 함수 · 악보 저장소를 확인해요(`pip install requests pillow`). 운영 중인 프로젝트에는 돌리지 마세요
1. 관리 화면 › 설정 — 팀 이름 · 정기 예배 · 포지션 · 직책 · 예배 순서 · 서약서를 우리 팀에 맞게
2. 설정 › 데이터 › 리더십 테스트 데이터 — 가짜 팀원으로 둘러보고, 실제로 쓰기 전에 지우기
3. 팀원 계정을 하나 만들어 휴대폰에서 로그인 · 알림 받기

## 업데이트를 받을 때
1. 새 버전의 `supabase/migration_0NN.sql`이 있으면 Supabase SQL Editor에서 번호 순서대로 먼저 실행해요 (SQL 먼저 · 파일 나중)
2. GitHub 내 저장소(Fork) › **Sync fork** › Update branch → Vercel이 저절로 다시 배포해요 (설치 설정은 환경 변수라 충돌하지 않아요)
