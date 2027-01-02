"use client";

import { useActionState, useState } from "react";

import { submitWithoutReset } from "@/components/form-submit";
import { Notice } from "@/components/notice";
import { SubmitResult } from "@/components/submit-result";
import { WEEKDAY_MARKS, weekdayOf } from "@/lib/japan-date";
import type { ShopClosures } from "@/modules/producer";

import { shopClosureTexts } from "../../(shop)/shop-closure-text";
import { saveShopClosuresAction } from "./actions";
import { SubmitButton } from "./form-parts";
import { ShopClosuresCalendar } from "./shop-closures-calendar";
import type { ShopClosuresFormState } from "./state";

// 生産者の情報の画面(SCR-039)のうち、店の休み(Issue #509)。定休日は曜日を選び、臨時の休みは、カレンダーの日を押して選ぶ。
// 選んだ定休日は、すぐにカレンダーに出る。2つを、1つのボタンでまとめて保存する。

const initialState: ShopClosuresFormState = { status: "idle" };

export function ShopClosuresForm({
  initial,
  today,
  lastDay,
  savedMessage,
}: {
  initial: ShopClosures;
  today: string;
  // 臨時の休みを選べる、最後の日。
  lastDay: string;
  savedMessage: string | null;
}) {
  const [state, formAction, pending] = useActionState(
    saveShopClosuresAction,
    initialState,
  );
  const [value, setValue] = useState(initial);
  const { closedWeekdays } = value;
  // 定休日に当たる日は、臨時の休みに数えない。定休日を外すと、前に選んだ日に戻る。
  const closedDates = value.closedDates.filter(
    (date) => !closedWeekdays.includes(weekdayOf(date)),
  );
  const changed = value !== initial;
  const texts = shopClosureTexts({ closedWeekdays, closedDates }, today);

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="space-y-6"
    >
      {closedWeekdays.map((weekday) => (
        <input key={weekday} type="hidden" name="weekday" value={weekday} />
      ))}
      {closedDates.map((date) => (
        <input key={date} type="hidden" name="closedDate" value={date} />
      ))}
      <fieldset aria-describedby="closed-weekdays-hint">
        <legend className="text-card font-bold">定休日</legend>
        <p
          id="closed-weekdays-hint"
          className="mt-1.5 text-note text-text-muted"
        >
          毎週休む曜日を押します。もう一度押すと、外せます。
        </p>
        {/* 下のカレンダーの曜日の列とそろえるため、幅、余白、並ぶ順を、カレンダーと同じにする */}
        <div className="mt-3 grid max-w-form grid-cols-7 gap-1 border border-transparent px-2 tablet:px-4">
          {WEEKDAY_MARKS.map((mark, weekday) => {
            const selected = closedWeekdays.includes(weekday);
            return (
              <button
                key={mark}
                type="button"
                aria-pressed={selected}
                aria-label={`${mark}曜日`}
                onClick={() =>
                  setValue({
                    ...value,
                    closedWeekdays: selected
                      ? closedWeekdays.filter((closed) => closed !== weekday)
                      : [...closedWeekdays, weekday],
                  })
                }
                className={`min-h-12 rounded-input border font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-info ${
                  selected
                    ? "border-text-muted bg-text-muted text-white"
                    : "border-border-strong bg-white hover:bg-brand-surface"
                }`}
              >
                {mark}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-col gap-3">
        <div>
          <h4 className="text-card font-bold">臨時の休み</h4>
          <p className="mt-1.5 text-note text-text-muted">
            休む日を、カレンダーで押します。もう一度押すと、取り消せます。
          </p>
        </div>
        <ShopClosuresCalendar
          today={today}
          lastDay={lastDay}
          closedWeekdays={closedWeekdays}
          closedDates={closedDates}
          onToggle={(date) =>
            setValue({
              ...value,
              closedDates: value.closedDates.includes(date)
                ? value.closedDates.filter((closed) => closed !== date)
                : [...value.closedDates, date],
            })
          }
        />
        <div aria-live="polite">
          <p className="text-note font-bold text-text-muted">
            選んだ臨時の休み
          </p>
          {texts.temporary.length === 0 ? (
            <p>ありません。</p>
          ) : (
            <ul>
              {texts.temporary.map((text) => (
                <li key={text}>{text}</li>
              ))}
            </ul>
          )}
        </div>
      </div>
      <SubmitResult pending={pending}>
        {changed ? (
          state.status === "invalid" ? (
            <Notice kind="error">
              保存できませんでした。ページを開き直して、もう一度選んでください。
            </Notice>
          ) : null
        ) : savedMessage ? (
          <Notice kind="info">{savedMessage}</Notice>
        ) : null}
      </SubmitResult>
      {changed ? (
        <p className="text-center text-card font-bold">
          変更は、まだ保存されていません。
        </p>
      ) : null}
      <SubmitButton pending={pending} label="店の休みを保存する" />
    </form>
  );
}
