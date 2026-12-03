// =====================================================================
//  4.3.3.5 타입 검사 바탕 — 화면 코드(빌드 없는 JS)가 같이 쓰는 모양
//   · 전역(window.X): common.js · brand.js · products.js · ui.js가 만들어요 → 여기 적어 두면 다른 파일에서 이름 · 인자가 맞는지 봐요
//   · 공고 단계 config(jsonb): 관리 · 팀원 · 서버(api/cron.js)가 따로 읽는 모양 — migration_053 · 054 · 055 설명과 같아야 해요
//   · AD · ME 공용 상자: 자주 쓰는 것만 적고 나머지는 any (제품을 옮길 때마다 늘려요)
//   · 표 · 함수 모양은 db.d.ts (dev/types/gen-db-types.mjs가 만들어요)
//  검사: cd dev/types && npm i && npm run check
// =====================================================================
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, Json } from "./db";

declare global {
  type DB = Database["public"];
  type Row<T extends keyof DB["Tables"]> = DB["Tables"][T]["Row"];

  // ------------------------------------------------------------ 공고 단계 config (posting_stages.config)
  /** 평가 단계 결과 (4.3.3.4) — key가 applications.interview_result · closed_reason에 남아요 */
  type EvalResult = {
    key: string;
    label: string;
    tone?: "" | "ok" | "mid" | "gray";
    /** next = 다음 단계로 · next_cond = 다음 단계로 · 조건 · close = 종료 */
    then: "next" | "next_cond" | "close";
    /** auto = 다음 단계에 맞춰 · "" = 안 보냄 · 그 밖 = message_templates.code */
    template_code: string;
    /** 이미 쓴 결과를 뺀 것 (고를 수 없고 이름만 남아요) */
    hidden?: boolean;
  }
  type EvalGrade = { k: string; name: string; pts: number; color?: string }
  type EvalScale = { type: "grade" | "score"; grades?: EvalGrade[]; min?: number; max?: number }
  type EvalConfig = {
    evaluators?: string[];
    scale?: EvalScale;
    rules?: { weak?: { k?: string; max?: number; count: number }; pass?: { avg: number } };
    schedule?: boolean;
    results?: EvalResult[] | null;
    enter_template?: string;
  }
  /** 수습 주차 (4.3.3.3) */
  type TraineeItem = { week: number; title: string; desc: string; plan: string; leader_note: string; template_code: string }
  /** 수습 기록 칸 — key가 TRAINEE_COLS면 trainee_weeks의 그 칸, 아니면 trainee_weeks.values */
  type TraineeField = { key: string; label: string; kind: "attend" | "check" | "person" | "memo"; source?: string; hint?: string }
  type TraineeWeekStart = "practice" | "service" | "monday";
  type TraineeConfig = {
    /** jsonb라 문자열로 들어올 수도 있어요 (traineePlan이 parseInt) */
    weeks?: number | string;
    week_start?: TraineeWeekStart;
    items?: Partial<TraineeItem>[];
    fields?: TraineeField[];
    remind?: boolean;
    service_row?: { title: string; sub: string } | null;
  }
  /** traineePlan()이 빠진 값을 채운 모양 */
  type TraineePlan = {
    weeks: number; week_start: TraineeWeekStart; items: TraineeItem[]; fields: TraineeField[]; remind: boolean;
    service_row: { title: string; sub: string } | null;
  }
  type StageKind = "doc" | "eval" | "trainee" | "final";
  interface PostingStage extends Omit<Row<"posting_stages">, "config" | "kind"> { kind: StageKind; config: (EvalConfig & TraineeConfig) | null }
  interface TraineeState { week: number; paused: boolean; resume?: string; nextWeek?: number }
  interface Postpone { from_week: number; weeks: number }

  // ------------------------------------------------------------ 전역 (common.js)
  var sb: SupabaseClient<Database>;
  var $: (sel: string, root?: ParentNode) => any;
  var $$: (sel: string, root?: ParentNode) => any[];
  var esc: (s: unknown) => string;
  var KO: any;
  var toast: (msg: string, ms?: number) => void;
  var fmtDate: (iso: string, opt?: Intl.DateTimeFormatOptions) => string;
  var fmtDateTime: (iso: string) => string;
  var todayISO: () => string;
  var addDays: (iso: string, n: number) => string;
  var dowOf: (iso: string) => number;
  var WK: { dow: number; name: string };
  var nextSaturday: () => string;
  var upcomingSaturday: (iso?: string) => string;
  var lastSaturday: (iso?: string) => string;
  var nextWorship: (iso?: string) => string;
  var rowDayName: () => string;
  var md: (iso: string) => string;
  var mdw: (iso: string) => string;
  var sundaysOf: (monthISO: string) => string[];
  var saturdaysOf: (monthISO: string) => string[];
  var monthOf: (iso: string) => string;
  var addMonths: (monthISO: string, n: number) => string;
  var monthLabel: (monthISO: string) => string;
  var dday: (iso: string) => string;
  var hm: (t: string | null | undefined) => string;
  var timeRange: (a: string | null, b?: string | null) => string;
  var toMin: (t: string) => number;
  var fromMin: (n: number) => string;
  var DEFAULT_TIMES: { sat_practice_start: string; sat_practice_end: string; sunday_start: string; sunday_end: string };
  var DEFAULT_LISTS: Record<string, any>;
  var loadSettings: (force?: boolean) => Promise<any>;
  var satTime: (row: any, st: any) => [string, string];
  var sunTime: (svc: any, st: any) => [string, string];
  var pollDays: (mi: any) => string[];
  var pollTimes: (mi: any) => string[];
  var GENDER: Record<string, string>;
  var nextBirthday: (birth: string, today?: string) => any;
  var birthLabel: (birth: string | null) => string;
  var GIFT: Record<string, string>;
  var ATT: Record<string, string>;
  var ACT: {
    rows: any[]; set(rows: any[] | null): void; row(c: string): any; n(c: string): string; s(c: string): string; j(c: string, jo: string, short?: boolean): string;
    date(c: string, sat: string): string; base(c: string): boolean; dc(c: string): string; generic(): any[]; hits(c: string, sat: string): boolean;
    day(row: any, c: string): any; state(row: any, c: string, sat: string): string; time(row: any, c: string): [string | null, string | null];
    asks(sat: string): any[]; needs(sat: string): any[]; all(c: string): boolean; slots(sun: string): any[];
  };
  var REASON_TAGS: any[];
  var MEETING: Record<string, string>;
  var traineeWeekSat: (start: string, n: number, postpones?: Postpone[]) => string;
  var traineeState: (start: string | null, postpones?: Postpone[], weeks?: number) => TraineeState;
  var traineeWeek: (start: string | null, postpones?: Postpone[], weeks?: number) => number;
  var TRAINEE_COLS: Record<string, TraineeField["kind"]>;
  var TRAINEE_FIELDS_DEFAULT: TraineeField[];
  var traineePlan: (cfg: TraineeConfig | null | undefined) => TraineePlan;
  var traineeStartDay: (ws: TraineeWeekStart) => string;
  var traineeStartDayName: (ws: TraineeWeekStart) => string;
  var traineeRowIn: (s: string) => string;
  var loadPositions: (force?: boolean) => Promise<Row<"positions">[]>;
  var positionName: (code: string | null | undefined) => string;
  var POS_SHORT: Record<string, string>;
  var safeNext: (v: any) => string | null;
  var requireMember: (o?: { admin?: boolean }) => Promise<any>;
  var logout: () => Promise<void>;
  var fillTemplate: (body: string, v?: Record<string, any>) => string;
  var copyText: (text: string) => Promise<boolean>;
  var ICON: Record<string, string>;
  var PWA: any;
  var NOTIFY_KIND: Record<string, string>;
  var LTABLE: any;
  // 다른 파일 (brand.js · products.js · ui.js · proc.js)
  var BRAND: Readonly<{ teamName: string; [k: string]: any }>;
  var PRODUCTS: { on(name: string): boolean; [k: string]: any };
  var UI: any;
  var PROCK: any;
  // 4.3.4 팀 운영 파일이 부르는 다른 파일 (impact.js · conti.js — 찬양을 옮길 때(4.3.5) 모양을 적어요)
  var IMPACT: any;
  var LIVE: { watch(views: string | string[], tables: string | string[]): void; listen(tables: string | string[], fn: (row: { tbl: string; actor: string | null }) => void): () => void; start(o: { me(): string; view(): string; refresh(): Promise<void>; name(id: string): Promise<string> }): void; hide(): void; [k: string]: any };
  var CONTI: any;
  var HISTORY: any;   // 4.3.5 찬양 (products/worship/history.js)
  var BACKUP: any;    // 4.3.5 찬양 (products/worship/backup.js)
  var INK: any;       // 4.3.5.3 찬양 필기 (products/worship/ink.js)
  var PEDAL: any;     // 4.3.5.3 페달 (products/worship/pedal.js)
  var YTP: any;       // 4.3.5.3 영상 재생 (products/worship/ytp.js)
  interface Window { XLSX?: any; pdfjsLib?: any; PDFLib?: any; webkitAudioContext?: any; __share?: any }   // 엑셀 · PDF 도구(필요할 때만 불러와요) · 예전 사파리 소리 · 섬김이 링크 시험용
  var supabase: any;
  var APP_CONFIG: any;
  // 4.5.1 데모 모드 (assets/demo/boot.js · client.js) — 빌더(부모 창)가 주는 설정 · DB, 시험이 보는 오류 목록
  interface Window { __DEMO_CONFIG?: any; __DEMO_DB?: any }
  var DEMO: any; var DEMO_BOOT: { reset: boolean; as: string | null; seed: string | null } | undefined;
  var SETTINGS_FILE: { FORMAT: string; VERSION: number; TABLES: any[]; build(sb: any, meta?: any): Promise<any>; summary(obj: any): [string, number][]; check(obj: any): any; read(file: File): Promise<any>; download(obj: any, name?: string): void; save(blob: Blob, name: string): void };   // 4.5.1.3 var __DEMO: any; var __DEMO_ERRORS: { what: string; message: string; code: string; demo: boolean }[] | undefined
  var __demoRealFetch: typeof fetch | undefined; var __DEMO_FILES: Map<string, Blob> | undefined; var DEMO_PGLITE_URL: string | undefined; var DEMO_ROOT: string | undefined

  // ------------------------------------------------------------ DOM은 처음 단계에서 느슨하게 (입력칸 값 · 눌린 곳)
  //  제품 코드가 querySelector 결과를 입력칸으로 쓰는 곳이 많아요. 타입 단언을 줄줄이 넣지 않고 여기서 받아 줘요
  interface Element { value?: any; checked?: any; disabled?: any; hidden?: any; dataset?: DOMStringMap; focus?(): void
    selectionStart?: number; setSelectionRange?(a: number, b: number): void; select?(): void; click?(): void; style?: CSSStyleDeclaration; _viewer?: any }   // 4.3.5.3 찬양 화면
  interface EventTarget { closest?(sel: string): any; matches?(sel: string): boolean; id?: string; value?: any; checked?: any; dataset?: DOMStringMap
    name?: string; files?: FileList; disabled?: any; textContent?: string }   // 4.3.5.3
  interface Navigator { standalone?: boolean; connection?: any; audioSession?: any }
  var __allPositions: any;
  /** 4.4.6 포지션 표 전부(숨긴 것 포함) — 이름 찾기 · 설정 카드 · 배치표 칸. __allPositions는 숨기지 않은 것만 */
  var __posAll: any;

  // ------------------------------------------------------------ 공용 상자 (자주 쓰는 것만 — 나머지 any)
  interface ADState {
    me: Row<"members"> | null;
    apps: Row<"applications">[];
    members: Row<"members">[];
    pstages?: PostingStage[];
    templates: Row<"message_templates">[];
    [k: string]: any;
  }
  interface ADBox {
    S: ADState;
    on(ev: string, fn: (...a: any[]) => void): void;
    emit(ev: string, ...a: any[]): void;
    keep(name: string, o: object, ks: string[]): void;
    saveRpc(name: string, args: Record<string, any>): Promise<{ conflict?: { field: string; label: string; now: any }[]; [k: string]: any }>;
    /** 4.3.3.3 지원자의 수습 주 수 (사람 제품이 등록) */
    traineeWeeksOf?: (a: Row<"applications">) => number;
    /** 4.5.4 기본 · 고급: 이 분류(또는 "posting")의 고급을 펼칠지 — 기기 기억 > features["settings.simple"] */
    advOpen(key: string): boolean;
    advSet(key: string, open: boolean): void;
    /** 접기 줄 HTML (n = 접힌 개수, what = 한 줄 설명) */
    advRow(key: string, n: number, what?: string): string;
    advBind(root: ParentNode, key: string, again: () => void): void;
    [k: string]: any;
  }
  interface MEBox { [k: string]: any }
  var AD: ADBox;
  var ME: MEBox;
}
export {};
