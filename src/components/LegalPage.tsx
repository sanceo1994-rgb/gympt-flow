import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";

export const COMPANY = {
  name: "픽짐피티 주식회사",
  representative: "김재성",
  registrationNumber: "596-81-03128",
  address: "서울시 마포구 서강로 22, 2층 4호",
  email: "pickgympt@gmail.com",
};

export function LegalPage({
  title,
  description,
  effectiveDate = "2026년 7월 20일",
  headerAction,
  notice,
  backLink,
  children,
}: {
  title: string;
  description: string;
  effectiveDate?: string;
  /** Sits at the top right, next to the title. */
  headerAction?: ReactNode;
  notice?: ReactNode;
  /** Shown under the text. */
  backLink?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main className="min-h-screen bg-surface-muted px-4 py-8 sm:py-14">
      <article className="mx-auto max-w-3xl overflow-hidden rounded-3xl border border-border bg-white shadow-pop">
        <header className="border-b border-border px-5 py-7 sm:px-9 sm:py-10">
          <Link to="/" className="text-[12px] font-extrabold text-primary hover:underline">
            ← PickGymPT 홈
          </Link>
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-[28px] font-black tracking-tight text-ink sm:text-[34px]">{title}</h1>
            {headerAction}
          </div>
          <p className="mt-3 text-[13px] leading-6 text-ink-soft">{description}</p>
          <p className="mt-4 text-[11px] font-bold text-ink-soft">시행일: {effectiveDate}</p>
          {notice}
        </header>
        <div className="legal-content px-5 py-7 text-[13px] leading-7 text-ink sm:px-9 sm:py-10">
          {children}
          {backLink && <div className="mt-10 border-t border-border pt-6">{backLink}</div>}
        </div>
        <footer className="border-t border-border bg-surface-muted px-5 py-5 text-[11px] leading-5 text-ink-soft sm:px-9">
          <p>{COMPANY.name} · 대표 {COMPANY.representative} · 사업자등록번호 {COMPANY.registrationNumber}</p>
          <p>{COMPANY.address} · {COMPANY.email}</p>
        </footer>
      </article>
    </main>
  );
}

export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-9 last:mb-0">
      <h2 className="mb-3 text-[17px] font-black text-ink">{title}</h2>
      <div className="space-y-3 text-ink-soft">{children}</div>
    </section>
  );
}

export function LegalTable({
  headers,
  rows,
}: {
  headers: string[];
  rows: Array<Array<ReactNode>>;
}) {
  return (
    <div className="my-4 overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[640px] border-collapse text-left text-[12px] leading-5">
        <thead className="bg-surface-muted text-ink">
          <tr>{headers.map((header) => <th key={header} className="border-b border-border px-3 py-2.5 font-extrabold">{header}</th>)}</tr>
        </thead>
        <tbody>
          {rows.map((row, rowIndex) => (
            <tr key={rowIndex} className="align-top">
              {row.map((cell, cellIndex) => <td key={cellIndex} className="border-b border-border px-3 py-3 last:border-b-0">{cell}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DotList({ children }: { children: ReactNode }) {
  return <ul className="list-disc space-y-1 pl-5">{children}</ul>;
}

/** Links to the current version of a document (see src/legal/documents.ts). */
export function LegalLink({
  doc,
  children,
}: {
  doc: "terms" | "privacy" | "refund" | "marketing";
  children: ReactNode;
}) {
  return (
    <Link to={`/${doc}`} className="font-bold text-primary underline">
      {children}
    </Link>
  );
}
