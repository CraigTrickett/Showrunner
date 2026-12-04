import React, { useId, useMemo } from "react";
import { GanttChartSquare } from "lucide-react";
import type { Task } from "@/types/tasks";
import { daysUntil, isOverdue, sortTasks, todayIso } from "@/lib/tasks";
import { formatDate } from "@/lib/utils";

const DAY_MS = 86_400_000;
const day = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

const barColour = (t: Task, today: string) =>
  t.status === "done"
    ? "bg-[#00823b]"
    : isOverdue(t, today)
      ? "bg-[#da3832]"
      : t.priority === "high"
        ? "bg-[#c26a00]"
        : "bg-[#0063a3]";

/**
 * Plots every task that has a due date. A bar runs from the day the task was
 * added to the day it is due; a vertical line marks today.
 */
export const DeadlineGantt: React.FC<{ tasks: Task[]; today?: string }> = ({
  tasks,
  today = todayIso(),
}) => {
  const uid = useId();
  const rows = useMemo(
    () =>
      sortTasks(
        tasks.filter((t) => t.dueDate),
        today,
      ).sort((a, b) => a.dueDate!.localeCompare(b.dueDate!)),
    [tasks, today],
  );

  const range = useMemo(() => {
    if (rows.length === 0) return null;
    const starts = rows.map((t) => {
      const s = t.createdAt.slice(0, 10);
      return s <= t.dueDate! ? s : t.dueDate!;
    });
    const all = [...starts, ...rows.map((t) => t.dueDate!), today].map(day);
    const first = new Date(Math.min(...all));
    const start = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1);
    const lastD = new Date(Math.max(...all));
    const end = Date.UTC(lastD.getUTCFullYear(), lastD.getUTCMonth() + 1, 1);
    const months: { label: string; left: number; width: number }[] = [];
    for (
      let m = new Date(start);
      m.getTime() < end;
      m = new Date(Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1))
    ) {
      const next = Date.UTC(m.getUTCFullYear(), m.getUTCMonth() + 1, 1);
      months.push({
        label: `${MONTHS[m.getUTCMonth()]} ${String(m.getUTCFullYear()).slice(2)}`,
        left: (m.getTime() - start) / (end - start),
        width: (next - m.getTime()) / (end - start),
      });
    }
    return { start, span: end - start, months, starts };
  }, [rows, today]);

  return (
    <section
      aria-labelledby={`${uid}-gantt`}
      className="space-y-3 rounded border border-[#d8dce0] bg-white p-4 shadow-2xs"
    >
      <h2
        id={`${uid}-gantt`}
        className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-[#252a2e]"
      >
        <GanttChartSquare
          className="h-4 w-4 text-[#0063a3]"
          aria-hidden="true"
        />
        Gantt chart
      </h2>
      {!range ? (
        <p className="rounded border border-dashed border-[#c5ccd3] px-3 py-6 text-center text-[11px] text-[#5b6770]">
          Give a task a due date and it will be plotted here.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <div className="min-w-[640px]">
            <div className="flex">
              <div className="w-48 shrink-0" />
              <div
                className="relative h-6 flex-1 border-b border-[#e1e5ea]"
                aria-hidden="true"
              >
                {range.months.map((m) => (
                  <span
                    key={m.label}
                    style={{
                      left: `${m.left * 100}%`,
                      width: `${m.width * 100}%`,
                    }}
                    className="absolute top-0 h-full border-l border-[#e1e5ea] pl-1 text-[10px] font-semibold text-[#5b6770]"
                  >
                    {m.label}
                  </span>
                ))}
              </div>
            </div>
            <div className="relative">
              <ul aria-label="Deadline timeline">
                {rows.map((t, i) => {
                  const left =
                    (day(range.starts[i] ?? t.dueDate!) - range.start) /
                    range.span;
                  const right =
                    (day(t.dueDate!) + DAY_MS - range.start) / range.span;
                  const label = `${t.title}: ${formatDate(t.dueDate!)}${t.status === "done" ? ", done" : daysUntil(t.dueDate!, today) < 0 ? ", overdue" : ""}${t.priority ? `, ${t.priority} priority` : ""}`;
                  return (
                    <li
                      key={t.id}
                      className="flex items-center border-b border-[#f0f2f5]"
                    >
                      <div
                        className={`w-48 shrink-0 truncate py-1.5 pr-2 text-xs ${t.status === "done" ? "text-[#5b6770] line-through" : "font-medium text-[#252a2e]"}`}
                        title={t.title}
                      >
                        {t.title}
                      </div>
                      <div className="relative h-7 flex-1">
                        {range.months.map((m) => (
                          <span
                            key={m.label}
                            aria-hidden="true"
                            style={{ left: `${m.left * 100}%` }}
                            className="absolute top-0 h-full border-l border-[#f0f2f5]"
                          />
                        ))}
                        <div
                          role="img"
                          aria-label={label}
                          title={label}
                          style={{
                            left: `${left * 100}%`,
                            width: `${Math.max(right - left, 0.006) * 100}%`,
                          }}
                          className={`absolute top-1.5 h-4 rounded ${barColour(t, today)}`}
                        />
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-y-0 left-48 right-0"
              >
                <span
                  data-testid="gantt-today"
                  style={{
                    left: `${((day(today) - range.start) / range.span) * 100}%`,
                  }}
                  className="absolute inset-y-0 border-l-2 border-dashed border-[#252a2e]/60"
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
};
