"use client";

import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { useId, useMemo, useState, type ReactNode } from "react";

export interface ColumnDef<T> {
  key: string;
  label: string;
  sortable?: boolean;
  type?: "string" | "number";
  sortValue?: (row: T) => string | number;
  render: (row: T) => ReactNode;
  className?: string;
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function SortableTable<T>({
  caption,
  rows,
  columns,
  rowKey,
  emptyMessage = "No records found.",
}: {
  caption: string;
  rows: T[];
  columns: ColumnDef<T>[];
  rowKey: (row: T, idx: number) => string | number;
  emptyMessage?: string;
}) {
  const captionId = useId();
  const [sortCol, setSortCol] = useState<string | null>(null);
  const [sortDir, setSortDir] = useState<"ascending" | "descending">("ascending");
  const [announcement, setAnnouncement] = useState("");

  const sortedRows = useMemo(() => {
    if (!sortCol) return rows;
    const col = columns.find((c) => c.key === sortCol);
    if (!col || !col.sortValue) return rows;

    const factor = sortDir === "ascending" ? 1 : -1;
    return [...rows].sort((a, b) => {
      const va = col.sortValue!(a);
      const vb = col.sortValue!(b);
      if (col.type === "number") {
        return factor * (Number(va) - Number(vb));
      }
      return factor * collator.compare(String(va), String(vb));
    });
  }, [rows, columns, sortCol, sortDir]);

  const handleSort = (col: ColumnDef<T>) => {
    if (!col.sortable || !col.sortValue) return;
    const nextDir: "ascending" | "descending" =
      sortCol === col.key && sortDir === "ascending" ? "descending" : "ascending";
    setSortCol(col.key);
    setSortDir(nextDir);
    setAnnouncement(`Sorted by ${col.label}, ${nextDir}, ${rows.length} rows`);
  };

  if (rows.length === 0) {
    return (
      <div className="rounded-xl border border-slate-800/80 bg-slate-950/40 px-4 py-10 text-center text-sm text-slate-400">
        {emptyMessage}
      </div>
    );
  }

  return (
    <div className="space-y-1">
      <div
        role="region"
        aria-labelledby={captionId}
        tabIndex={0}
        className="table-wrapper border border-slate-800/90 bg-slate-950/50"
      >
        <table className="apsi-table text-left text-sm">
          <caption id={captionId} className="visually-hidden">
            {caption}
          </caption>
          <thead>
            <tr className="border-b border-slate-800 text-xs uppercase tracking-wider text-slate-300">
              {columns.map((col) => {
                const isSorted = sortCol === col.key;
                return (
                  <th
                    key={col.key}
                    scope="col"
                    aria-sort={isSorted ? sortDir : undefined}
                    className={`whitespace-nowrap px-3.5 py-2.5 font-semibold ${col.className || ""}`}
                  >
                    {col.sortable && col.sortValue ? (
                      <button
                        type="button"
                        onClick={() => handleSort(col)}
                        className="hover:text-cyan-300 transition-colors"
                      >
                        <span>{col.label}</span>
                        {isSorted ? (
                          sortDir === "ascending" ? (
                            <ArrowUp className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                          ) : (
                            <ArrowDown className="h-3.5 w-3.5 text-cyan-400" aria-hidden="true" />
                          )
                        ) : (
                          <ArrowUpDown className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        )}
                      </button>
                    ) : (
                      col.label
                    )}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-800/70">
            {sortedRows.map((row, idx) => (
              <tr
                key={rowKey(row, idx)}
                className="transition-colors hover:bg-cyan-500/5"
              >
                {columns.map((col) => (
                  <td
                    key={col.key}
                    className={`px-3.5 py-2.5 align-middle text-slate-200 ${col.className || ""}`}
                  >
                    {col.render(row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div role="status" className="visually-hidden">
        {announcement}
      </div>
    </div>
  );
}

