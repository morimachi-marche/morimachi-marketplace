"use client";

import { useState } from "react";

import {
  addDays,
  formatDate,
  WEEKDAY_MARKS,
  weekdayOf,
} from "@/lib/japan-date";

// 店の休みを選ぶカレンダー(Issue #509)。1か月ずつ示し、日曜日から並べる。
// 定休日と臨時の休みは、色だけに頼らず、日の下の文字でも示す。定休日、過ぎた日、1年後より先の日は、押せない。
export function ShopClosuresCalendar({
  today,
  lastDay,
  closedWeekdays,
  closedDates,
  onToggle,
}: {
  today: string;
  lastDay: string;
  closedWeekdays: readonly number[];
  closedDates: readonly string[];
  onToggle: (date: string) => void;
}) {
  // 示している月(YYYY-MM)。
  const [month, setMonth] = useState(today.slice(0, 7));
  const first = `${month}-01`;
  const nextMonth = addDays(first, 31).slice(0, 7);
  const previousMonth = addDays(first, -1).slice(0, 7);
  const days: string[] = [];
  for (let date = first; date.startsWith(month); date = addDays(date, 1)) {
    days.push(date);
  }
  const title = `${Number(month.slice(0, 4))}年${Number(month.slice(5))}月`;

  return (
    <div
      role="group"
      aria-label="臨時の休みを選ぶカレンダー"
      className="max-w-form rounded-card border border-border-strong bg-white p-2 tablet:p-4"
    >
      <div className="flex items-center justify-between">
        <MonthButton
          label="前の月"
          mark="‹"
          disabled={previousMonth < today.slice(0, 7)}
          onClick={() => setMonth(previousMonth)}
        />
        <p aria-live="polite" className="font-bold">
          {title}
        </p>
        <MonthButton
          label="次の月"
          mark="›"
          disabled={nextMonth > lastDay.slice(0, 7)}
          onClick={() => setMonth(nextMonth)}
        />
      </div>
      <div className="mt-1 grid grid-cols-7 gap-1 text-center">
        {WEEKDAY_MARKS.map((mark) => (
          <span
            key={mark}
            aria-hidden="true"
            className="py-1 text-note text-text-muted"
          >
            {mark}
          </span>
        ))}
        {days.map((date, index) => {
          const regular = closedWeekdays.includes(weekdayOf(date));
          const temporary = !regular && closedDates.includes(date);
          const outside = date < today || date > lastDay;
          const note = regular ? "定休" : temporary ? "休み" : "";
          return (
            <button
              key={date}
              type="button"
              disabled={regular || outside}
              aria-pressed={temporary}
              aria-label={`${formatDate(date, today)}${regular ? " 定休日" : temporary ? " 臨時の休み" : ""}`}
              onClick={() => onToggle(date)}
              style={
                index === 0 ? { gridColumnStart: weekdayOf(date) + 1 } : {}
              }
              className={`flex min-h-12 flex-col items-center justify-center rounded-input leading-tight focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-info ${
                outside
                  ? "text-text-muted opacity-50"
                  : regular
                    ? "bg-disabled text-text"
                    : temporary
                      ? "bg-brand font-bold text-white"
                      : "border border-border hover:bg-brand-surface"
              } ${date === today ? "underline underline-offset-4" : ""}`}
            >
              <span>{Number(date.slice(8))}</span>
              {note && !outside ? (
                <span className="text-note leading-tight">{note}</span>
              ) : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function MonthButton({
  label,
  mark,
  disabled,
  onClick,
}: {
  label: string;
  mark: string;
  disabled: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      className="inline-flex min-h-11 items-center gap-1 rounded-full px-4 text-card font-bold text-brand hover:bg-brand-surface disabled:text-text-muted disabled:opacity-50"
    >
      {mark === "‹" ? <span aria-hidden="true">{mark}</span> : null}
      {label}
      {mark === "›" ? <span aria-hidden="true">{mark}</span> : null}
    </button>
  );
}
