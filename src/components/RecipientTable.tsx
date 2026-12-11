import { useMemo, useState } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown, Check } from "lucide-react";

export type Recipient = {
  name: string;
  isOt: boolean;
  lastPT: string;
  /** Epoch milliseconds; null when there has been no session yet. */
  lastPTAt: number | null;
  remaining: number;
  joinedAt: string;
  joinedAtMs: number;
  avatarUrl?: string | null;
  /** Trainer-only note, shown small under the name to tell same-name members apart. */
  note?: string;
};

type SortKey = "name" | "type" | "lastPT" | "remaining" | "joined";

const COLUMNS: { key: SortKey; label: string; align: string }[] = [
  { key: "name", label: "성함", align: "text-left" },
  { key: "type", label: "회원유형", align: "text-center" },
  { key: "lastPT", label: "최근 PT", align: "text-center" },
  { key: "remaining", label: "잔여", align: "text-right" },
  { key: "joined", label: "등록일", align: "text-right" },
];

function compare(a: Recipient, b: Recipient, key: SortKey) {
  if (key === "name") return a.name.localeCompare(b.name, "ko");
  if (key === "type") return Number(a.isOt) - Number(b.isOt);
  if (key === "remaining") return a.remaining - b.remaining;
  if (key === "joined") return a.joinedAtMs - b.joinedAtMs;
  return (a.lastPTAt ?? 0) - (b.lastPTAt ?? 0);
}

/** Spreadsheet-style recipient picker; every column header sorts the rows. */
export function RecipientTable({
  students,
  locked = [],
  selected,
  onToggle,
  onSelectAll,
  emptyText,
}: {
  students: Recipient[];
  /** Shown for reference only: members whose turn has not come yet. */
  locked?: Recipient[];
  selected: Set<string>;
  onToggle: (name: string) => void;
  onSelectAll: (checked: boolean) => void;
  emptyText: string;
}) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean } | null>(null);
  const lockedNames = useMemo(() => new Set(locked.map((s) => s.name)), [locked]);
  const rows = useMemo(() => {
    const all = [...students, ...locked];
    if (!sort) return all;
    return all.sort((a, b) => {
      // Members without any session stay at the bottom in both directions.
      if (sort.key === "lastPT" && (a.lastPTAt == null) !== (b.lastPTAt == null))
        return a.lastPTAt == null ? 1 : -1;
      const order = compare(a, b, sort.key) * (sort.desc ? -1 : 1);
      return order || a.name.localeCompare(b.name, "ko");
    });
  }, [students, locked, sort]);
  const allChecked = students.length > 0 && students.every((s) => selected.has(s.name));

  const box = (checked: boolean) => (
    <span
      className={`mx-auto grid h-4.5 w-4.5 place-items-center rounded border-2 ${
        checked ? "border-primary bg-primary" : "border-border-strong bg-white"
      }`}
    >
      {checked && <Check className="h-3 w-3 text-white" strokeWidth={3.5} />}
    </span>
  );

  return (
    <div className="max-h-[50vh] overflow-auto rounded-lg border border-border-strong">
      <table className="w-full min-w-[440px] border-separate border-spacing-0 whitespace-nowrap text-[12.5px] text-ink [&_td]:border-b [&_td]:border-r [&_td]:border-border [&_th]:border-b [&_th]:border-r [&_th]:border-border-strong [&_tr>*:last-child]:border-r-0 [&_tbody_tr:last-child>td]:border-b-0">
        <thead>
          <tr>
            <th className="sticky top-0 z-10 w-10 bg-surface-muted p-0">
              <button
                type="button"
                role="checkbox"
                aria-checked={allChecked}
                aria-label="전체 선택"
                onClick={() => onSelectAll(!allChecked)}
                className="grid h-10 w-full place-items-center"
              >
                {box(allChecked)}
              </button>
            </th>
            {COLUMNS.map(({ key, label, align }) => {
              const active = sort?.key === key;
              const Icon = !active ? ArrowUpDown : sort.desc ? ArrowDown : ArrowUp;
              return (
                <th
                  key={key}
                  aria-sort={!active ? "none" : sort.desc ? "descending" : "ascending"}
                  className="sticky top-0 z-10 bg-surface-muted p-0"
                >
                  <button
                    type="button"
                    onClick={() => setSort({ key, desc: active ? !sort.desc : false })}
                    className={`h-10 w-full px-2.5 font-extrabold hover:bg-ink/5 ${align} ${active ? "text-primary" : "text-ink"}`}
                  >
                    {label}
                    <Icon
                      className={`ml-1 inline h-3 w-3 align-[-1px] ${active ? "" : "text-ink-soft/50"}`}
                    />
                  </button>
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((s) => {
            const isLocked = lockedNames.has(s.name);
            const checked = !isLocked && selected.has(s.name);
            return (
              <tr
                key={s.name}
                onClick={isLocked ? undefined : () => onToggle(s.name)}
                className={
                  isLocked
                    ? "bg-surface-muted/60 text-ink-soft"
                    : `cursor-pointer ${checked ? "bg-primary/[0.06]" : "bg-white hover:bg-muted/50"}`
                }
              >
                <td className="h-10 text-center">
                  {!isLocked && (
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={checked}
                      aria-label={`${s.name} 선택`}
                      onClick={(event) => {
                        event.stopPropagation();
                        onToggle(s.name);
                      }}
                      className="grid h-10 w-full place-items-center"
                    >
                      {box(checked)}
                    </button>
                  )}
                </td>
                <td className="px-2.5 py-1.5 font-bold">
                  <div className="flex items-center gap-2">
                    {s.avatarUrl ? (
                      <img src={s.avatarUrl} alt="" className="h-6 w-6 shrink-0 rounded-full object-cover" />
                    ) : (
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-surface-muted text-[10px] font-black">
                        {s.name[0]}
                      </span>
                    )}
                    <div className="min-w-0 leading-tight">
                      <p>{s.name}</p>
                      {s.note && (
                        <p className="max-w-[160px] truncate text-[10.5px] font-semibold text-ink-soft" title={s.note}>
                          {s.note}
                        </p>
                      )}
                    </div>
                  </div>
                </td>
                <td className="px-2.5 text-center">
                  <span
                    className={`inline-block rounded px-1.5 py-0.5 text-[11px] font-black ${
                      s.isOt ? "bg-[#FFF2C7] text-[#8A5A00]" : "bg-[#E9F8EF] text-[#167349]"
                    }`}
                  >
                    {s.isOt ? "OT" : "PT"}
                  </span>
                  {isLocked && <span className="ml-1.5 text-[11px]">PT 확정 후</span>}
                </td>
                <td className="px-2.5 text-center tabular-nums">{s.lastPT}</td>
                <td
                  className={`px-2.5 text-right tabular-nums ${!s.isOt && s.remaining <= 5 ? "font-bold text-destructive" : ""}`}
                >
                  {s.remaining}회
                </td>
                <td className="px-2.5 text-right tabular-nums">{s.joinedAt}</td>
              </tr>
            );
          })}
          {rows.length === 0 && (
            <tr>
              <td colSpan={6} className="px-3 py-8 text-center font-bold text-ink-soft">
                {emptyText}
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}
