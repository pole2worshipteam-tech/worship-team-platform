# Supabase 세팅 순서

## 1. 프로젝트 만들기
- supabase.com → New project
- Region: **Northeast Asia (Seoul)**
- DB 비밀번호는 따로 보관

## 2. 스키마 실행 (4.3.6부터 한 파일)
- 왼쪽 메뉴 **SQL Editor** → `install.sql` 전체 붙여넣기 → Run (한 번만 · 빈 프로젝트에만)
  - 표 · 함수 · 권한 · 처음 값 · 악보 저장소(sheets) · 실시간 등록까지 한 번에 들어가요. 제품 4개 것이 모두 들어가고, 쓸 제품은 `assets/config.js`의 `PRODUCTS`에서 골라요
  - 서약서 · 안내 문구 · 예배 순서 같은 처음 값은 중립 글이에요 — 설치 뒤 관리 화면(설정 › 안내 문구 · 서약서 등)에서 바꿔요
- 예약 알림을 쓰려면 `cron_012.sql`도 (사이트 주소 · 비밀 키를 넣어서)
- **이미 운영 중인 DB**는 `install.sql`이 아니라 새로 나온 `migration_0NN.sql`만 차례로 실행해요
- 예전 방법(`schema.sql` → `migration_002.sql` … 차례로)도 결과는 같아요 (`dev/tests/v42/sql60`이 확인)

## 3. 회원가입 막기 (중요)
- **Authentication → Sign In / Providers → Email**
  - `Allow new users to sign up` **끄기**
  - (계정은 관리자 승인 시 초대 메일로만 생성됨)

## 4. 첫 관리자 계정 만들기
1. **Authentication → Users → Add user → Create new user** 로 본인 이메일·비밀번호 입력 (Auto Confirm User 켜기)
2. SQL Editor에서 실행 (이메일 · 이름만 바꾸면 돼요 — 앱 빌더 › 설치 따라가기가 채워 줘요):

```sql
insert into public.members (id, name, email, role, main_position, is_owner, must_change_password)
select id, '홍길동', email, 'admin', 'leader', true, false from auth.users where lower(email) = lower('본인이메일');
```

리더(관리자)가 여러 명이면 같은 방식으로 추가하거나, 이미 멤버인 사람은:

```sql
update public.members set role = 'admin' where email = '이메일';
```

## 5. 키 확인 (다음 단계에서 사용)
**Project Settings → API**
- `Project URL`, `anon public` 키 → 웹페이지에 넣어도 됨
- `service_role` 키 → **절대 웹페이지에 넣지 말 것.** Vercel 환경변수에만 저장

## 서약서 문구를 바꿀 때
기존 행을 수정하지 말고 새 버전을 추가하세요. 기존 멤버는 자기가 서명한 원문을 계속 보게 됩니다.

```sql
update public.pledge_versions set is_active = false where is_active;
insert into public.pledge_versions (title, content, is_active)
values ('찬양팀 서약서 (v2)', '새 문구...', true);
```
