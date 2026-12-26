"use client";

import {
  createContext,
  type ReactNode,
  useContext,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from "react";

import { Select } from "@/components/field";
import { TextLink } from "@/components/text-link";
import { PREFECTURES } from "@/lib/japanese-address";

import {
  type PurchaseAmounts,
  purchaseAmounts,
  type PurchaseProduct,
  reachesFreeShipping,
  untilFreeShipping,
} from "./purchase-amounts";

// 商品ページ(SCR-009)の、お届け先と数量を選んで、送料と合計を示す部分(FR-032、FR-026)。
// 価格のすぐ下の枠(PurchaseBox)と、画面の下に残る帯(PurchaseBar)が、同じ値を示すため、選んだ値を PurchaseProvider で持つ。
// 送料の額は、サーバーが、商品と送料のモジュールの処理で求めて渡す(SYS-019)。ここでは、額を作らず、渡された額を選ぶだけにする。
// 合計の計算は、purchase-amounts.ts に置く。
//
// お届け先を選ぶ欄は、地域別の送料の商品にだけ出す(送料無料と全国一律は、選ばなくても額が決まるため)。
// 「北海道と沖縄には送らない」(FR-284)を選べるのは、送料無料と全国一律の商品だけのため、この欄から都道府県を外すことはない。
// お届け先を選ぶ欄は、地域別の送料の商品にだけ置く(送料無料と全国一律は、選ばなくても額が決まるため)。
// 「北海道と沖縄には送らない」は、送料無料と全国一律の商品だけが選べるため(FR-284)、この欄で、選べない都道府県を扱う必要はない。
// 届けられないことは、「お届けについて」に示す(FR-283)。
//
// お届け先は、最初は選んでいない状態にする。選ぶ前に、どこかの都道府県あての額を合計として示すと、
// ほかの地域の購入者が、実際より安い合計を見ることになるためである。
// 一度選んだ都道府県は、ブラウザに覚え、次に開いた商品ページでも、選んだ状態にする(毎回選ばなくて済むようにするため)。

// 選んだ都道府県を覚える、ブラウザの保存の名前。
const PREFECTURE_STORAGE_KEY = "morimachi-delivery-prefecture";

// 選んだ都道府県を、ブラウザの保存に置き、同じページの枠と帯、ほかのタブに伝える。
// 保存は、使えないことがある(プライベートブラウズなど)。そのときも、この画面では選んだ値を使えるよう、選んだ値を、ここにも持つ。
let chosenInThisPage: string | null = null;
const storedPrefectureListeners = new Set<() => void>();

function subscribeStoredPrefecture(listener: () => void): () => void {
  storedPrefectureListeners.add(listener);
  window.addEventListener("storage", listener);
  return () => {
    storedPrefectureListeners.delete(listener);
    window.removeEventListener("storage", listener);
  };
}

function readStoredPrefecture(): string {
  if (chosenInThisPage !== null) {
    return chosenInThisPage;
  }
  try {
    return window.localStorage.getItem(PREFECTURE_STORAGE_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeStoredPrefecture(code: number | null): void {
  chosenInThisPage = code === null ? "" : String(code);
  try {
    if (code === null) {
      window.localStorage.removeItem(PREFECTURE_STORAGE_KEY);
    } else {
      window.localStorage.setItem(PREFECTURE_STORAGE_KEY, String(code));
    }
  } catch {
    // 覚えられないときも、この画面では選んだ値を使う。
  }
  for (const listener of storedPrefectureListeners) {
    listener();
  }
}

type PurchaseState = {
  product: PurchaseProduct;
  quantity: number;
  setQuantity: (quantity: number) => void;
  // 選んだ都道府県の番号。選んでいないときは null。
  prefectureCode: number | null;
  setPrefectureCode: (code: number | null) => void;
  // お届け先を選ぶ欄の id(帯から、欄へ移るのに使う)。
  prefectureFieldId: string;
};

const PurchaseContext = createContext<PurchaseState | null>(null);

function usePurchase(): PurchaseState {
  const state = useContext(PurchaseContext);
  if (!state) {
    throw new Error("PurchaseProvider の外で使われました");
  }
  return state;
}

export function PurchaseProvider({
  product,
  children,
}: {
  product: PurchaseProduct;
  children: ReactNode;
}) {
  const [quantity, setQuantity] = useState(1);
  const prefectureFieldId = useId();
  // 覚えた都道府県は、ブラウザの保存から読む。サーバーが作る画面では、選んでいない状態にする(保存を読めないため)。
  const stored = useSyncExternalStore(
    subscribeStoredPrefecture,
    readStoredPrefecture,
    () => "",
  );
  const storedCode = Number(stored);
  const prefectureCode =
    stored !== "" && isPrefectureCode(storedCode) ? storedCode : null;
  const state = useMemo<PurchaseState>(
    () => ({
      product,
      quantity,
      setQuantity,
      prefectureCode,
      setPrefectureCode: writeStoredPrefecture,
      prefectureFieldId,
    }),
    [product, quantity, prefectureCode, prefectureFieldId],
  );
  return (
    <PurchaseContext.Provider value={state}>
      {children}
    </PurchaseContext.Provider>
  );
}

function isPrefectureCode(code: number): boolean {
  return Number.isInteger(code) && code >= 1 && code <= PREFECTURES.length;
}

function yen(amount: number): string {
  return `¥${amount.toLocaleString("ja-JP")}`;
}

// 価格のすぐ下の枠。上から、お届け先(地域別の商品だけ)、数量、商品の額、送料、合計。
export function PurchaseBox({
  shippingRatesPath,
}: {
  shippingRatesPath: string;
}) {
  const state = usePurchase();
  const { product, quantity, prefectureCode } = state;
  const { delivery } = product;
  const amounts = purchaseAmounts(
    state.product,
    state.quantity,
    state.prefectureCode,
  );
  const quantityId = useId();
  const pickup = delivery.kind === "pickup";
  return (
    <section
      aria-label="数量と合計"
      className="flex flex-col gap-4 rounded-card border-2 border-brand bg-white p-4"
    >
      {delivery.kind === "regional" ? (
        <div className="flex flex-col gap-1.5">
          <label
            htmlFor={state.prefectureFieldId}
            className="text-card font-bold"
          >
            お届け先
          </label>
          <Select
            id={state.prefectureFieldId}
            value={prefectureCode ?? ""}
            onChange={(event) =>
              state.setPrefectureCode(
                event.target.value === "" ? null : Number(event.target.value),
              )
            }
            className="tablet:max-w-field-prefecture"
          >
            <option value="">都道府県を選ぶ</option>
            {PREFECTURES.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </Select>
        </div>
      ) : null}
      <div className="flex items-center justify-between gap-3">
        <span id={quantityId} className="text-card font-bold">
          数量
        </span>
        <div
          role="group"
          aria-labelledby={quantityId}
          className="flex items-center gap-2"
        >
          <StepButton
            label="数量を1つ減らす"
            disabled={quantity <= 1}
            onClick={() => state.setQuantity(quantity - 1)}
          >
            −
          </StepButton>
          <output
            aria-live="polite"
            className="min-w-16 text-center text-price font-bold"
          >
            {quantity}
            <span className="pl-1 text-card font-normal">
              {product.unitLabel}
            </span>
          </output>
          <StepButton
            label="数量を1つ増やす"
            disabled={quantity >= product.maxSelectable}
            onClick={() => state.setQuantity(quantity + 1)}
          >
            +
          </StepButton>
        </div>
      </div>
      {product.limitedBy === "cap" ? (
        <p className="-mt-2 text-right text-note text-text-muted">
          数を限って販売しています。1回の注文で、{product.maxSelectable}
          {product.unitLabel}までです。
        </p>
      ) : quantity >= product.maxSelectable ? (
        <p className="-mt-2 text-right text-note text-text-muted">
          {product.limitedBy === "ceiling"
            ? `1回の注文は、${product.maxSelectable}${product.unitLabel}までです。`
            : `在庫は、${product.maxSelectable}${product.unitLabel}です。`}
        </p>
      ) : null}
      <FreeShippingNote product={product} quantity={quantity} />
      <dl className="flex flex-col gap-2 border-t border-border pt-4">
        <AmountRow term={`商品(${yen(product.price)} × ${quantity})`}>
          {yen(amounts.subtotal)}
        </AmountRow>
        {pickup ? null : (
          <AmountRow term={shippingTerm(state)}>
            <ShippingAmount state={state} amounts={amounts} />
          </AmountRow>
        )}
        <div className="flex items-end justify-between gap-3 border-t border-border pt-3">
          <dt className="font-bold">
            合計
            <span className="pl-1 text-note font-normal text-text-muted">
              {pickup ? "税込" : "税込・送料込み"}
            </span>
          </dt>
          <dd aria-live="polite" className="text-right">
            {amounts.total !== null ? (
              <span className="text-title leading-tight font-bold">
                {yen(amounts.total)}
              </span>
            ) : (
              <span className="text-card text-text-muted">
                {amounts.reason === "needsPrefecture"
                  ? "お届け先を選ぶと表示されます"
                  : "購入手続きで確かめられます"}
              </span>
            )}
          </dd>
        </div>
      </dl>
      {delivery.kind === "regional" ? (
        <p className="text-note">
          <TextLink href={shippingRatesPath}>送料について(運賃表)</TextLink>
        </p>
      ) : null}
    </section>
  );
}

function shippingTerm(state: PurchaseState): string {
  const { delivery } = state.product;
  if (delivery.kind === "regional" && state.prefectureCode !== null) {
    return `送料(${PREFECTURES[state.prefectureCode - 1]})`;
  }
  if (delivery.kind === "flat") {
    return "送料(全国一律)";
  }
  return "送料";
}

function ShippingAmount({
  state,
  amounts,
}: {
  state: PurchaseState;
  amounts: PurchaseAmounts;
}) {
  const { delivery } = state.product;
  if (delivery.kind === "free") {
    return <>送料無料</>;
  }
  if (reachesFreeShipping(state.product, state.quantity)) {
    return <span className="font-bold text-brand">送料無料</span>;
  }
  if (amounts.shipping !== null) {
    return <>{yen(amounts.shipping)}</>;
  }
  if (delivery.kind === "regional" && amounts.reason === "needsPrefecture") {
    return (
      <>
        {yen(delivery.min)}
        {delivery.max > delivery.min ? `〜${yen(delivery.max)}` : ""}
        <span className="block text-note text-text-muted">
          お届け先を選ぶと決まります
        </span>
      </>
    );
  }
  return <>購入手続きで確かめられます</>;
}

// まとめて買うと送料無料になる商品の案内。届く前は、あと何個かを示す。届いたら、送料無料になったことを示す。
function FreeShippingNote({
  product,
  quantity,
}: {
  product: PurchaseProduct;
  quantity: number;
}) {
  const { delivery, freeShippingFrom, unitLabel } = product;
  if (
    freeShippingFrom === null ||
    (delivery.kind !== "flat" && delivery.kind !== "regional")
  ) {
    return null;
  }
  const until = untilFreeShipping(product, quantity);
  if (until === null && !reachesFreeShipping(product, quantity)) {
    return null;
  }
  return (
    <p
      aria-live="polite"
      className="rounded-card bg-brand-surface px-3 py-2 text-card font-bold text-brand"
    >
      {until === null
        ? `${freeShippingFrom}${unitLabel}以上のため、送料無料です`
        : `${freeShippingFrom}${unitLabel}以上で送料無料。あと${until}${unitLabel}です`}
    </p>
  );
}

function AmountRow({ term, children }: { term: string; children: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-card text-text-muted">{term}</dt>
      <dd className="text-right">{children}</dd>
    </div>
  );
}

function StepButton({
  label,
  disabled,
  onClick,
  children,
}: {
  label: string;
  disabled: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className="inline-flex size-11 items-center justify-center rounded-full border-2 border-brand bg-white text-heading leading-none font-bold text-brand hover:bg-brand-surface focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-info disabled:cursor-not-allowed disabled:border-disabled disabled:text-text-muted"
    >
      {children}
    </button>
  );
}

// 画面の下に残る帯。合計を、どこまで読み進めても見えるようにする。商品ページの中身(main)の最後に置く
// (ページの下の枠まで進むと、帯は、枠の上で止まる)。
// action には、「購入手続きに進む」のボタンを渡す(購入手続きを作る作業で足す)。
export function PurchaseBar({ action }: { action?: ReactNode }) {
  const state = usePurchase();
  const amounts = purchaseAmounts(
    state.product,
    state.quantity,
    state.prefectureCode,
  );
  const pickup = state.product.delivery.kind === "pickup";
  return (
    <div
      role="region"
      aria-label="合計"
      className="sticky bottom-0 z-10 mt-8 border-t border-border bg-white shadow-float"
    >
      <div className="mx-auto flex w-full max-w-content items-center justify-end gap-4 px-4 py-3 tablet:px-6 pc:px-8">
        <p className="min-w-0 text-right leading-tight">
          {amounts.total !== null ? (
            <>
              <span className="block text-heading font-bold">
                {yen(amounts.total)}
              </span>
              <span className="block text-note text-text-muted">
                {pickup ? "合計(税込)" : "合計(税込・送料込み)"}
              </span>
            </>
          ) : amounts.reason === "needsPrefecture" ? (
            <a
              href={`#${state.prefectureFieldId}`}
              className="inline-flex min-h-11 items-center text-card font-bold text-brand underline"
            >
              お届け先を選ぶと、合計が表示されます
            </a>
          ) : (
            <span className="text-card text-text-muted">
              合計は、購入手続きで確かめられます
            </span>
          )}
        </p>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </div>
  );
}
