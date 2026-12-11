/**
 * Small corner label whenever the app talks to the dev/test database, so a test
 * page is never mistaken for the real service. Production shows nothing.
 * Projects are identified by ref (docs/ENVIRONMENTS.md); names may change.
 */
const DEV_REF = "symnrjcgtltcgizwbaax";

export function DatabaseBadge() {
  const url = String(import.meta.env.VITE_SUPABASE_URL ?? "");
  if (!url.includes(DEV_REF)) return null;
  return (
    <div
      className="pointer-events-none fixed bottom-3 left-3 z-[100] rounded-full bg-amber-400 px-2.5 py-1 text-[11px] font-black text-amber-950 shadow"
      title="개발(테스트) DB에 연결돼 있어요. 실제 회원 데이터가 아닙니다."
    >
      테스트 DB
    </div>
  );
}
