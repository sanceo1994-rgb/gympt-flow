import { createFileRoute, Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { LEGAL_DOCUMENTS } from "@/legal/documents";

export const Route = createFileRoute("/terms/")({
  head: () => ({ meta: [{ title: "약관 및 정책 — 픽짐피티 PickGymPT" }] }),
  component: TermsIndex,
});

function TermsIndex() {
  return (
    <main className="min-h-screen bg-surface-muted px-4 py-8 sm:py-14">
      <div className="mx-auto max-w-3xl overflow-hidden rounded-3xl border border-border bg-white shadow-pop">
        <header className="border-b border-border px-5 py-7 sm:px-9 sm:py-10">
          <Link to="/" className="text-[12px] font-extrabold text-primary hover:underline">
            ← PickGymPT 홈
          </Link>
          <h1 className="mt-4 text-[28px] font-black tracking-tight text-ink sm:text-[34px]">약관 및 정책</h1>
        </header>
        <ul className="divide-y divide-border">
          {LEGAL_DOCUMENTS.map((doc) => (
            <li key={doc.id}>
              <Link
                to="/terms/$id"
                params={{ id: doc.id }}
                className="flex items-center gap-4 px-5 py-5 hover:bg-surface-muted sm:px-9"
              >
                <span className="min-w-0 flex-1">
                  <span className="block text-[16px] font-black text-ink">{doc.title}</span>
                  <span className="mt-1 block text-[12.5px] leading-5 text-ink-soft">{doc.description}</span>
                  <span className="mt-1.5 block text-[11.5px] font-bold tabular-nums text-ink-soft">
                    시행일 {doc.versions[0].date}
                  </span>
                </span>
                <ChevronRight className="h-5 w-5 shrink-0 text-ink-soft" />
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </main>
  );
}
