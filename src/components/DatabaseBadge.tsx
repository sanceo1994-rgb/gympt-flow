/**
 * Small corner label so a page is never mistaken for another environment:
 * yellow on the dev/test database, red on a local page that uses the prod
 * database (the 실서비스 확인 사이트 on 8081). pickgympt.kr shows nothing.
 * Projects are identified by ref (docs/ENVIRONMENTS.md); names may change.
 */
const DEV_REF = "symnrjcgtltcgizwbaax";
const PROD_REF = "fgmnwsaecuuwylstlkcs";

export function DatabaseBadge() {
  const url = String(import.meta.env.VITE_SUPABASE_URL ?? "");
  const local = typeof window !== "undefined" && /^(localhost|127\.0\.0\.1)$/.test(window.location.hostname);
  const label = url.includes(DEV_REF)
    ? { text: "테스트 DB", tone: "bg-amber-400 text-amber-950", hint: "개발(테스트) DB에 연결돼 있어요. 실제 회원 데이터가 아닙니다." }
    : local && url.includes(PROD_REF)
      ? { text: "실서비스 DB · 실제 데이터", tone: "bg-red-600 text-white", hint: "운영 DB에 연결돼 있어요. 여기서 바꾸면 실제 서비스 데이터가 바뀝니다." }
      : null;
  if (!label) return null;
  return (
    <div
      className={`pointer-events-none fixed bottom-3 left-3 z-[100] rounded-full px-2.5 py-1 text-[11px] font-black shadow ${label.tone}`}
      title={label.hint}
    >
      {label.text}
    </div>
  );
}
