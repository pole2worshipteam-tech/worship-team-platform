# 업데이트 기록

## 4.4.6 (2026-12-03)
- 설정 › 멤버 › 포지션에서 포지션 더하기 · 숨기기, 큐시트 · 메트로놈 권한을 포지션마다 고르기 (`supabase/install.sql` 다시 만듦)
- 화면 글의 '주일'이 설정 › 팀의 예배일 이름을 따라가요

## 4.4.5 (2026-12-03)
- `supabase/install.sql` 처음 값에서 특정 요일 · 시간 빼기 (활동 '연습' · '리허설', 수습 안내 '[모이는 시간]')

## 4.4.4 (2026-12-03)
- `dev/install/check-install.py` — 새로 설치한 Supabase를 한 번에 확인(테스트 계정 · 곡 · 콘티 · 권한 · 악보 저장소)

## 4.4.3.1 (2026-12-03)
- `supabase/install.sql`이 Supabase SQL Editor에서 `\restrict` 줄 오류로 멈추던 것 고침

## 4.4.3 (2026-12-03) — 설명서
- `docs/manual/` 제품 · 화면 · 설정마다 '이럴 때 써요' · 자주 하는 일 — 원본 `help/*.json`

## 4.4 (2026-12) — 처음 공개
- 제품 4개(찬양 · 팀 운영 · 사람 · 소통) · 새 설치 한 파일(`supabase/install.sql`, migration_061까지) · 중립 처음 값 · MIT
- 이 뒤 버전부터 여기에 적어요. 새 버전에 `supabase/migration_0NN.sql`이 있으면 SQL Editor에서 먼저 실행하고 코드를 올려요
