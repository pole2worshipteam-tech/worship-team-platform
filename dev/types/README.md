# 타입 검사 (4.3.3.5)

빌드 없는 화면 JS를 그대로 두고, JSDoc + `tsc --checkJs`로 **코드 조각끼리 맞게 부르는지**만 봐요. 사이트에는 안 올라가요(`dev/`는 `.vercelignore`).

```
npm i   # 저장소 맨 위 — @supabase/supabase-js 타입이 있어야 canary 5개를 다 잡아요
cd dev/types && npm i && npm run check
```
- `ok 화면 파일 타입 오류 0` + `ok canary.js 틀린 줄 5개 모두 잡음` 이어야 올려요
- canary.js = 일부러 틀린 줄 5개(표 이름 · 함수 인자 · 수습 설정 칸 · 지원서 칸 · 인자 종류). 설정이 망가져 검사가 꺼지면 여기서 알 수 있어요

## 파일
| 파일 | 하는 일 |
|---|---|
| `jsconfig.json` | 검사할 화면 파일 목록(`files`) · 느슨한 설정(strict 끔 · 타입 안 적은 곳 허용) |
| `types.d.ts` | 전역(window.X) · 공고 단계 config 모양(평가 결과 · 수습) · AD · ME 공용 상자(자주 쓰는 것만) · DOM 느슨하게 |
| `db.d.ts` | 표 · 함수 모양 — **자동으로 만든 파일**, 직접 고치지 않아요 |
| `gen-db-types.mjs` | db.d.ts 만들기(표 · 뷰 · 함수 · 바깥 키). migration을 바꾸면 다시 돌려요 |
| `canary.js` · `jsconfig.canary.json` · `check.mjs` | 검사가 정말 잡는지 확인 |

## migration을 바꿨을 때
1. 로컬 Postgres에 schema ~ 최신 migration (`sudo bash dev/tests/v42/sql56/run.sh` → DB `t56`, 새 번호면 그 시험 틀)
2. `DB_URL=postgres:///t56 node dev/types/gen-db-types.mjs` (postgres 사용자로 — 폴더와 `db.d.ts` 쓰기 권한을 잠깐 열기)
3. `npm run check`

supabase CLI의 `gen types`는 Docker가 필요해서 같은 모양(Tables · Views · Functions)을 직접 만들어요. json · jsonb를 돌려주는 함수는 함수마다 모양이 달라 `any`예요.

## 검사를 켠 파일 (늘려 가요)
`common.js` · `base/admin-core.js` · `base/member-core.js` · `base/admin-members.js` · `base/member-home.js` · `products/people/admin.js` · `member.js` · `apply.js` · `products/ops/admin.js` · `member.js` (4.3.4)
- 4.3.5 찬양을 옮길 때 그 제품 파일을 `files`에 더해요. `api/*.js`도 그때
- 4.3.4부터 `db.d.ts`에 바깥 키(Relationships)가 있어서 `select("*, attendance(*)")`처럼 이어 읽는 칸도 검사해요. 조건에 따라 붙이는 select 글(`${…}`)은 JSDoc으로 가장 긴 모양을 적어요
- 새 공용 함수 · config 칸을 만들면 `types.d.ts`에도 적어요 (관리 · 팀원 · 서버가 같이 읽는 것 먼저)

## 못 잡는 것 (그대로 시험이 맡아요)
화면 픽셀 · 크기 · SQL 안의 실수 · `esc()` 빠뜨림 · `$()`로 찾은 입력칸 종류(DOM은 느슨하게 둠)
