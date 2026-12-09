import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft, ChevronDown } from "lucide-react";
import { LegalPage } from "@/components/LegalPage";
import { findLegalDocument } from "@/legal/documents";

export const Route = createFileRoute("/terms/$id")({
  validateSearch: (search: Record<string, unknown>): { v?: string } =>
    typeof search.v === "string" ? { v: search.v } : {},
  beforeLoad: ({ params }) => {
    if (!findLegalDocument(params.id)) throw notFound();
  },
  head: ({ params }) => ({
    meta: [{ title: `${findLegalDocument(params.id)?.title ?? "약관"} — 픽짐피티 PickGymPT` }],
  }),
  component: LegalDocumentPage,
});

function koreanDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return `${year}년 ${month}월 ${day}일`;
}

const todayInKorea = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

function LegalDocumentPage() {
  const { id } = Route.useParams();
  const { v } = Route.useSearch();
  const navigate = Route.useNavigate();
  const doc = findLegalDocument(id)!;
  const latest = doc.versions[0];
  const version = doc.versions.find((item) => item.date === v) ?? latest;
  const isUpcoming = version.date > todayInKorea();

  return (
    <LegalPage
      title={doc.title}
      description={doc.description}
      effectiveDate={koreanDate(version.date)}
      headerAction={
        <span className="relative inline-flex">
          <select
            aria-label="시행일별 버전 선택"
            value={version.date}
            onChange={(event) => {
              const date = event.target.value;
              void navigate({ search: date === latest.date ? {} : { v: date } });
            }}
            className="h-10 cursor-pointer appearance-none rounded-lg border border-border-strong bg-white pl-3.5 pr-9 text-[13px] font-bold tabular-nums text-ink outline-none hover:border-ink focus:border-ink"
          >
            {doc.versions.map((item) => (
              <option key={item.date} value={item.date}>
                {item.date}
                {item === latest ? " (최신)" : ""}
              </option>
            ))}
          </select>
          <ChevronDown className="pointer-events-none absolute right-3 top-3 h-4 w-4 text-ink-soft" />
        </span>
      }
      notice={
        version !== latest ? (
          <p className="mt-4 rounded-xl bg-amber-50 px-4 py-3 text-[12.5px] font-bold text-amber-900">
            이전 버전을 보고 있어요.{" "}
            <Link to="/terms/$id" params={{ id }} search={{}} className="underline underline-offset-2">
              최신 버전 보기
            </Link>
          </p>
        ) : isUpcoming ? (
          <p className="mt-4 rounded-xl bg-primary/5 px-4 py-3 text-[12.5px] font-bold text-ink">
            {koreanDate(version.date)}부터 시행돼요.
            {doc.versions.length > 1 && " 그전까지는 이전 버전이 적용돼요."}
          </p>
        ) : null
      }
      backLink={
        <Link to="/terms" className="inline-flex items-center gap-2 text-[14px] font-extrabold text-ink hover:text-primary">
          <ArrowLeft className="h-4 w-4" /> 목록으로
        </Link>
      }
    >
      <version.Content />
    </LegalPage>
  );
}
