import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronDown } from "lucide-react";
import { LegalPage } from "@/components/LegalPage";
import { LEGAL_DOCUMENTS, type LegalDocKey } from "@/legal/documents";

function koreanDate(date: string) {
  const [year, month, day] = date.split("-").map(Number);
  return `${year}년 ${month}월 ${day}일`;
}

const todayInKorea = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

/** One legal document; `/terms` shows the newest version, `/terms/1` the first. */
export function LegalDocumentView({ docKey, versionNo }: { docKey: LegalDocKey; versionNo?: number }) {
  const navigate = useNavigate();
  const doc = LEGAL_DOCUMENTS[docKey];
  const latest = doc.versions[0];
  const version = doc.versions.find((item) => item.no === versionNo) ?? latest;
  const isUpcoming = version.date > todayInKorea();
  const base = `/${doc.key}`;

  return (
    <LegalPage
      title={doc.title}
      description={doc.description}
      effectiveDate={koreanDate(version.date)}
      headerAction={
        <span className="relative inline-flex">
          <select
            aria-label="지난 버전 보기"
            value={version.no}
            onChange={(event) => {
              const no = Number(event.target.value);
              void navigate({ to: no === latest.no ? base : `${base}/${no}` });
            }}
            className="h-10 cursor-pointer appearance-none rounded-lg border border-border-strong bg-white pl-3.5 pr-9 text-[13px] font-bold tabular-nums text-ink outline-none hover:border-ink focus:border-ink"
          >
            {doc.versions.map((item) => (
              <option key={item.no} value={item.no}>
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
            지난 버전을 보고 있어요.{" "}
            <Link to={base} className="underline underline-offset-2">
              최신 버전 보기
            </Link>
          </p>
        ) : isUpcoming ? (
          <p className="mt-4 rounded-xl bg-primary/5 px-4 py-3 text-[12.5px] font-bold text-ink">
            {koreanDate(version.date)}부터 시행돼요.
            {doc.versions.length > 1 && " 그전까지는 지난 버전이 적용돼요."}
          </p>
        ) : null
      }
    >
      <version.Content />
    </LegalPage>
  );
}
