"use client";

import { type ReactNode, useActionState, useState } from "react";

import { buttonClass } from "@/components/button";
import { Checkbox, RadioGroup } from "@/components/choice";
import { submitWithoutReset } from "@/components/form-submit";
import {
  Field,
  fieldDescribedBy,
  FieldError,
  INPUT_CLASS,
  Select,
  TextInput,
} from "@/components/field";
import { FormSection } from "@/components/form-section";
import { errorCountTitle, Notice } from "@/components/notice";
import {
  type ErrorField,
  ErrorFieldLinks,
  SubmitResult,
} from "@/components/submit-result";
import { TextLink } from "@/components/text-link";
import { Textarea } from "@/components/textarea";
import { characterLength } from "@/lib/text-length";
import type {
  ProductField,
  ProductInput,
  ProductInputError,
} from "@/modules/product";
// 価格を入れるたびに、ブラウザーで受け取る額を求めるため、計算のファイルを直接読み込む(payout.ts の注記)。
import { estimatePayout } from "@/modules/product/payout";

import { saveProductAction } from "./actions";
import {
  hasReturnFeeField,
  parseInteger,
  productFieldLabel,
  remainingErrorFields,
} from "./form-errors";
import { createPhotoUploadAction } from "./photo-actions";
import { type FormPhoto, PhotoField } from "./photo-field";
import {
  initialProductFormState,
  missingMessage,
  productEditPath,
  type ProductFormState,
  type ProductFormTarget,
  productErrorMessage,
} from "./state";

// 商品の登録と更新の画面(SCR-038)のフォーム。写真、商品のこと、受け渡し、価格と受け取る額、お客さんに書いてもらうこと、
// 食品や化粧品の表示、確認の順で欄を置き、選んだ受け渡しの方法と送料の決め方に要る欄だけを示す。
// 価格を、受け渡しのあとに置くのは、受け取る額が送料の決め方で変わるためである(上から順に入れると、価格を入れた時点で、
// 受け取る額の内訳がそろう)。
// 入力は、状態(useState)で持つ。誤りを返したときに、入れた値を消さないためである。
// 隠れた欄の値は、送らない(モジュールが、合わない値を捨てるが、送る値を画面に見えるものと同じにするため)。
// 「お客さんからの見え方を確かめる」は「商品の一覧と商品ページ」の作業で足す。

export type ProductFormLimits = {
  nameMaxLength: number;
  descriptionMaxLength: number;
  labelingMaxLength: number;
  pickupPlaceMaxLength: number;
  orderQuestionMaxLength: number;
  unitLabelMaxLength: number;
  defaultUnitLabel: string;
  regionalSizes: readonly number[];
  coolSizeMax: number;
  preparationDaysMax: number;
  deliveryDaysMax: number;
  photosMaxCount: number;
};

const TAX_RATE_OPTIONS = [
  { value: "standard", label: "10%", description: "ふつうの商品" },
  {
    value: "reduced",
    label: "8%",
    description: "食べ物と飲み物(お酒を除く)",
  },
  {
    value: "exempt",
    label: "対象外",
    description: "消費税を納めていない方(免税事業者)",
  },
] as const;

const FULFILLMENT_OPTIONS = [
  { value: "shipping", label: "発送する", description: "運送会社で送ります" },
  {
    value: "pickup",
    label: "店頭で渡す",
    description: "お客さんが、店に取りに来ます。送料はかかりません",
  },
] as const;

const SHIPPING_FEE_OPTIONS = [
  {
    value: "free",
    label: "送料無料(おすすめ)",
    description:
      "送料と梱包の分を、価格に含めます。お客さんは、表示の価格だけで買えます",
  },
  { value: "flat", label: "全国一律", description: "どこに送っても同じ額" },
  {
    value: "regional",
    label: "地域別",
    description: "ヤマト運輸の料金を、お届け先に合わせて自動で計算します",
  },
] as const;

const DELIVERY_DATE_OPTIONS = [
  {
    value: "on",
    label: "受ける",
    description: "お客さんが、届く日を選べます",
  },
  { value: "off", label: "受けない" },
] as const;

const RETURNS_OPTIONS = [
  { value: "yes", label: "受ける" },
  { value: "no", label: "受けない" },
] as const;

// 誤りを返したが、項目ごとの誤りがないとき(データベースの決まりで断られたとき)の文。
const FORM_ERROR = "保存できませんでした。入力を確かめてください。";

export function ProductForm({
  initial,
  initialPhotos,
  initialTarget,
  savedMessage,
  published,
  shownHideIds,
  applicationFeePercent,
  limits,
}: {
  initial: ProductInput;
  // 保存してある写真。
  initialPhotos: FormPhoto[];
  // 直す商品と、画面を開いたときの版の番号。新しい商品では null。
  initialTarget: ProductFormTarget;
  // 保存したあとに開き直したときの、結果の文。送信のボタンのすぐ上に示す。
  savedMessage: string | null;
  // 公開した商品か、森びとが非公開にした商品。下書きに戻せず、受け渡しの方法を変えられない(FR-312)。
  published: boolean;
  // 公開停止の商品では、この画面に示している、解除されていない公開停止の記録の id。公開停止でない商品では、空である。
  // 公開停止の商品の保存のボタンは「保存して、修正を報告する」の1つで、保存と一緒に、修正を森町マルシェに報告する(Issue #478)。
  // 報告は、示していた公開停止にだけ記録する(画面を開いたあとに追加された公開停止を、見ていないのに「修正した」と記録しないため)。
  shownHideIds: string[];
  applicationFeePercent: number;
  limits: ProductFormLimits;
}) {
  const [state, formAction, pending] = useActionState(
    saveProductAction,
    initialProductFormState,
  );
  const [values, setValues] = useState<ProductInput>(
    state.status === "idle" ? initial : state.input,
  );
  const [licenseConfirmed, setLicenseConfirmed] = useState(
    state.status === "idle" ? false : state.licenseConfirmed,
  );
  // 写真は、画面に示す画像の URL と一緒に、入力の値とは分けて持つ。保存に失敗しても、送った写真は残る。
  const [photos, setPhotos] = useState(initialPhotos);
  const [uploading, setUploading] = useState(false);
  const busy = pending || uploading;
  const target = state.status === "idle" ? initialTarget : state.target;
  const [opened] = useState({ values, photos });
  const update = (key: Exclude<ProductField, "photoPaths">, value: string) =>
    setValues((current) => ({ ...current, [key]: value }));
  const label = (field: ProductField) => productFieldLabel(field, values);

  // 送ったあとに値を変えた欄は、赤い文字も、帯の項目の名前も、送り直す前に消す。
  const remaining =
    state.status === "idle"
      ? []
      : remainingErrorFields(stateErrorFields(state), state.input, {
          ...values,
          photoPaths: photos.map((photo) => photo.path),
        });
  const error = (field: ProductField) =>
    remaining.some((item) => item.field === field)
      ? fieldErrorMessage(state, field)
      : undefined;
  const licenseError = isLicenseMissing(state) && !licenseConfirmed;
  // 保存の結果は、そのあとに値を変えたら消す。ボタンのすぐ上に残すと、変えた値も保存したように見えるため。
  const edited =
    values !== opened.values || photos !== opened.photos || licenseConfirmed;

  // 数え方が空のときは、保存で「個」になるため、画面でも「個」と示す。
  const unit = values.unitLabel.trim() || limits.defaultUnitLabel;
  const isShipping = values.fulfillmentMethod === "shipping";
  const isPickup = values.fulfillmentMethod === "pickup";
  const acceptsDeliveryDate = isPickup || values.acceptsDeliveryDate === "on";
  const preparationDays = parseInteger(values.preparationDays);
  const hasReturnFee = hasReturnFeeField(values);
  const coolSizeTooLarge = (size: number) =>
    values.regionalCool === "on" && size > limits.coolSizeMax;

  return (
    <form
      action={formAction}
      onSubmit={submitWithoutReset(formAction)}
      className="flex flex-col gap-10"
      noValidate
    >
      {target ? (
        <>
          <input type="hidden" name="productId" value={target.productId} />
          <input type="hidden" name="version" value={target.version} />
          {shownHideIds.map((id) => (
            <input key={id} type="hidden" name="shownHideId" value={id} />
          ))}
        </>
      ) : null}
      <FormSection id="product-photo" number={1} title="写真">
        <PhotoField
          photos={photos}
          onChange={setPhotos}
          onUploadingChange={setUploading}
          createUpload={createPhotoUploadAction}
          maxCount={limits.photosMaxCount}
          error={error("photoPaths")}
        />
      </FormSection>

      <FormSection id="product-about" number={2} title="商品のこと">
        <TextField
          id="product-name"
          name="name"
          label={label("name")}
          required
          maxLength={limits.nameMaxLength}
          value={values.name}
          error={error("name")}
          onChange={(value) => update("name", value)}
        />
        <TextAreaField
          id="product-description"
          name="description"
          label={label("description")}
          required
          hint="書くことの見出し(▼ どんな商品か など)を、初めから入れてあります。要らない見出しは、消してかまいません。"
          rows={8}
          maxLength={limits.descriptionMaxLength}
          value={values.description}
          error={error("description")}
          onChange={(value) => update("description", value)}
        />
        <TextField
          id="product-unitLabel"
          name="unitLabel"
          label={label("unitLabel")}
          hint="在庫の数と、買える数の単位です。「パック」「本」「袋」などに変えられます。"
          maxLength={limits.unitLabelMaxLength}
          widthClass="tablet:max-w-field-postal"
          value={values.unitLabel}
          error={error("unitLabel")}
          onChange={(value) => update("unitLabel", value)}
        />
        <TextField
          id="product-stock"
          name="stock"
          label={label("stock")}
          required
          hint="売れると、自動で減ります。0になると「在庫切れ」と出ます。"
          inputMode="numeric"
          suffix={unit}
          widthClass="tablet:max-w-field-postal"
          value={values.stock}
          error={error("stock")}
          onChange={(value) => update("stock", value)}
        />
      </FormSection>

      <FormSection id="product-fulfillment" number={3} title="受け渡し">
        {published ? (
          // 無効にした選択肢は送られないため、選んだ値を隠した欄で送る(公開の関数は、変えていないことを確かめる)。
          <input
            type="hidden"
            name="fulfillmentMethod"
            value={values.fulfillmentMethod}
          />
        ) : null}
        <RadioGroup
          id="product-fulfillmentMethod"
          name={published ? "fulfillmentMethodShown" : "fulfillmentMethod"}
          legend={label("fulfillmentMethod")}
          options={FULFILLMENT_OPTIONS}
          value={values.fulfillmentMethod}
          onChange={(value) => update("fulfillmentMethod", value)}
          required
          disabled={published}
          hint={
            published
              ? "公開した商品の受け渡しの方法は、変えられません。変えるときは、商品をコピーして、別の商品として登録してください。"
              : "「発送する」と「店頭で渡す」の両方で販売するときは、商品をコピーして、もう1つ登録してください。"
          }
          error={error("fulfillmentMethod")}
        />

        {isShipping ? (
          <>
            <RadioGroup
              id="product-shippingFeeType"
              name="shippingFeeType"
              legend={label("shippingFeeType")}
              options={SHIPPING_FEE_OPTIONS}
              value={values.shippingFeeType}
              onChange={(value) => update("shippingFeeType", value)}
              required
              error={error("shippingFeeType")}
            />
            {values.shippingFeeType === "flat" ? (
              <TextField
                id="product-flatShippingFee"
                name="flatShippingFee"
                label={label("flatShippingFee")}
                required
                inputMode="numeric"
                prefix="¥"
                widthClass="tablet:max-w-field-phone"
                value={values.flatShippingFee}
                error={error("flatShippingFee")}
                onChange={(value) => update("flatShippingFee", value)}
              />
            ) : null}
            {values.shippingFeeType === "regional" ? (
              <>
                <Field
                  id="product-regionalSize"
                  label={label("regionalSize")}
                  required
                  hint={`ふつうの宅急便は200サイズまで、クール宅急便は${limits.coolSizeMax}サイズまでです。`}
                  error={error("regionalSize")}
                >
                  <Select
                    id="product-regionalSize"
                    name="regionalSize"
                    value={values.regionalSize}
                    onChange={(event) =>
                      update("regionalSize", event.target.value)
                    }
                    aria-invalid={error("regionalSize") !== undefined}
                    aria-describedby={fieldDescribedBy("product-regionalSize", {
                      hint: true,
                      error: error("regionalSize"),
                    })}
                    className="tablet:max-w-field-prefecture"
                  >
                    <option value="">選んでください</option>
                    {limits.regionalSizes.map((size) => (
                      <option
                        key={size}
                        value={String(size)}
                        disabled={coolSizeTooLarge(size)}
                      >
                        {size} サイズ
                      </option>
                    ))}
                  </Select>
                </Field>
                <p className="text-note text-text-muted">
                  数が増えて箱が大きくなっても、お客さんが払う送料は、このサイズの額のままです。
                </p>
                <Checkbox
                  name="regionalCool"
                  label="クール宅急便で送る"
                  checked={values.regionalCool === "on"}
                  onChange={(event) =>
                    update("regionalCool", event.target.checked ? "on" : "")
                  }
                />
              </>
            ) : null}
            {values.shippingFeeType === "free" ||
            values.shippingFeeType === "flat" ? (
              <Checkbox
                name="noHokkaidoOkinawa"
                label="北海道と沖縄には送らない"
                checked={values.noHokkaidoOkinawa === "on"}
                onChange={(event) =>
                  update("noHokkaidoOkinawa", event.target.checked ? "on" : "")
                }
              />
            ) : null}
            {values.shippingFeeType === "flat" ||
            values.shippingFeeType === "regional" ? (
              <TextField
                id="product-freeShippingMinQuantity"
                name="freeShippingMinQuantity"
                label={label("freeShippingMinQuantity")}
                hint="入れると、この数以上の注文は、送料無料になります(送料は、森びとの負担です)。使わないときは、空のままにします。"
                inputMode="numeric"
                suffix={`${unit}以上`}
                widthClass="tablet:max-w-field-postal"
                value={values.freeShippingMinQuantity}
                error={error("freeShippingMinQuantity")}
                onChange={(value) => update("freeShippingMinQuantity", value)}
              />
            ) : null}
            <Notice kind="info" role="note">
              販売手数料のうち、決済手数料は、送料を含む支払いの総額にかかります。アプリケーション手数料は、商品の価格にかかり、送料にはかかりません。お客さんの都合で、発送したあとに返金するときは、お客さんが払った送料を引いて返します。
            </Notice>
          </>
        ) : null}

        {/* 受け渡しの方法を選ぶ前から示す。どの商品でも入れられる欄のため */}
        <TextField
          id="product-maxQuantity"
          name="maxQuantity"
          label={label("maxQuantity")}
          hint="空のままなら、お客さんは、在庫の数まで買えます。「お一人様1点まで」のように、数を限って売るときだけ入れます。"
          inputMode="numeric"
          suffix={`${unit}まで`}
          widthClass="tablet:max-w-field-postal"
          value={values.maxQuantity}
          error={error("maxQuantity")}
          onChange={(value) => update("maxQuantity", value)}
        />

        {isShipping ? (
          <>
            <TextField
              id="product-deliveryDays"
              name="deliveryDays"
              label={label("deliveryDays")}
              required
              hint={`1日から${limits.deliveryDaysMax}日までです。`}
              inputMode="numeric"
              prefix="注文から"
              suffix="日以内"
              widthClass="tablet:max-w-field-postal"
              value={values.deliveryDays}
              error={error("deliveryDays")}
              onChange={(value) => update("deliveryDays", value)}
            />
            <RadioGroup
              id="product-acceptsDeliveryDate"
              name="acceptsDeliveryDate"
              legend={label("acceptsDeliveryDate")}
              options={DELIVERY_DATE_OPTIONS}
              value={values.acceptsDeliveryDate === "on" ? "on" : "off"}
              onChange={(value) =>
                update("acceptsDeliveryDate", value === "on" ? "on" : "")
              }
              required
            />
            <Notice kind="info" role="note">
              注文から30日を超えて発送する商品は、売れません。American Express
              で支払われた注文は、注文から7日以内に発送する必要があります。
            </Notice>
          </>
        ) : null}

        {isPickup ? (
          <TextAreaField
            id="product-pickupPlace"
            name="pickupPlace"
            label={label("pickupPlace")}
            required
            hint="お客さんが受け取りに行く場所です。店の名前と住所、目印などを書きます。"
            rows={3}
            maxLength={limits.pickupPlaceMaxLength}
            value={values.pickupPlace}
            error={error("pickupPlace")}
            onChange={(value) => update("pickupPlace", value)}
          />
        ) : null}

        {acceptsDeliveryDate ? (
          <>
            <TextField
              id="product-preparationDays"
              name="preparationDays"
              label={label("preparationDays")}
              required
              hint={
                isPickup
                  ? "注文の日から数えて、何日後から受け取れるかです。0日にすると、注文の当日に受け取れます。"
                  : "注文の日から数えて、何日後の日から選べるかです。"
              }
              inputMode="numeric"
              prefix="注文の"
              suffix="日後から"
              widthClass="tablet:max-w-field-postal"
              value={values.preparationDays}
              error={error("preparationDays")}
              onChange={(value) => update("preparationDays", value)}
            />
            {isPickup && preparationDays === 0 ? (
              <Field
                id="product-sameDayOrderDeadline"
                label={label("sameDayOrderDeadline")}
                required
                hint="この時刻までの注文は、その日に受け取れます。過ぎた注文は、翌日からの受け取りになります。"
                error={error("sameDayOrderDeadline")}
              >
                <TextInput
                  id="product-sameDayOrderDeadline"
                  name="sameDayOrderDeadline"
                  type="time"
                  value={values.sameDayOrderDeadline}
                  onChange={(event) =>
                    update("sameDayOrderDeadline", event.target.value)
                  }
                  aria-invalid={error("sameDayOrderDeadline") !== undefined}
                  aria-describedby={fieldDescribedBy(
                    "product-sameDayOrderDeadline",
                    { hint: true, error: error("sameDayOrderDeadline") },
                  )}
                  className="tablet:max-w-field-date"
                />
              </Field>
            ) : null}
            <Notice kind="info" role="note">
              お客さんが選べる日は、注文の日の28日後までです。American Express
              で払うお客さんは、5日後までの日だけ選べます。
            </Notice>
          </>
        ) : null}

        {isPickup ? (
          <TextField
            id="product-cancellationFeePercent"
            name="cancellationFeePercent"
            label={label("cancellationFeePercent")}
            required
            hint="受け取る日の前日までのキャンセルは、無料です。当日のキャンセルと、受け取りに来なかったときに、価格のこの率までのキャンセル料をいただけます。率は、お客さんが買う前に示します。"
            inputMode="numeric"
            prefix="価格の"
            suffix="%"
            widthClass="tablet:max-w-field-postal"
            value={values.cancellationFeePercent}
            error={error("cancellationFeePercent")}
            onChange={(value) => update("cancellationFeePercent", value)}
          />
        ) : null}

        <RadioGroup
          id="product-acceptsBuyerReturns"
          name="acceptsBuyerReturns"
          legend={label("acceptsBuyerReturns")}
          options={RETURNS_OPTIONS}
          value={values.acceptsBuyerReturns}
          onChange={(value) => update("acceptsBuyerReturns", value)}
          required
          hint="「受けない」にすると、お客さんの都合の返品を断れます(商品ページに示します)。商品の不具合の申し出は、どちらでも受けます。"
          error={error("acceptsBuyerReturns")}
        />
        {hasReturnFee ? (
          <TextField
            id="product-returnFee"
            name="returnFee"
            label={label("returnFee")}
            hint={
              values.shippingFeeType === "free"
                ? "お客さんの都合の返品のときに、返金の額から引く額です。行きの送料と梱包にかかった分を入れます。空のままなら、引きません。送り返す送料は、お客さんの負担です。"
                : `${values.freeShippingMinQuantity.trim()}${unit}以上の注文(送料無料)を、お客さんの都合で返品するときに、返金の額から引く額です。行きの送料と梱包にかかった分を入れます。空のままなら、引きません。送料をいただいた注文では、引きません(いただいた送料を返さないため)。`
            }
            inputMode="numeric"
            prefix="¥"
            widthClass="tablet:max-w-field-phone"
            value={values.returnFee}
            error={error("returnFee")}
            onChange={(value) => update("returnFee", value)}
          />
        ) : null}
      </FormSection>

      <FormSection
        id="product-price-section"
        number={4}
        title="価格と受け取る額"
      >
        <RadioGroup
          id="product-taxRate"
          name="taxRate"
          legend={label("taxRate")}
          options={TAX_RATE_OPTIONS}
          value={values.taxRate}
          onChange={(value) => update("taxRate", value)}
          hint="価格に含まれる消費税の率です。"
          required
          error={error("taxRate")}
        />
        <TextField
          id="product-price"
          name="price"
          label={label("price")}
          required
          hint={priceHint(values)}
          inputMode="numeric"
          prefix="¥"
          widthClass="tablet:max-w-field-phone"
          value={values.price}
          error={error("price")}
          onChange={(value) => update("price", value)}
        />
        <PayoutEstimateBox
          values={values}
          unit={unit}
          applicationFeePercent={applicationFeePercent}
        />
      </FormSection>

      <FormSection
        id="product-question"
        number={5}
        title="お客さんに書いてもらうこと"
      >
        <TextAreaField
          id="product-orderQuestion"
          name="orderQuestion"
          label={label("orderQuestion")}
          hint="詰め合わせの中身など、注文のときに聞きたいことがあれば書きます。例: 「おにぎりの種類と数を書いてください(うめ、鮭、シーチキン)」"
          rows={3}
          maxLength={limits.orderQuestionMaxLength}
          value={values.orderQuestion}
          error={error("orderQuestion")}
          onChange={(value) => update("orderQuestion", value)}
        />
        {values.orderQuestion.trim() !== "" ? (
          <Checkbox
            name="orderAnswerRequired"
            label="この質問への答えを、必ず書いてもらう"
            checked={values.orderAnswerRequired === "on"}
            onChange={(event) =>
              update("orderAnswerRequired", event.target.checked ? "on" : "")
            }
          />
        ) : null}
      </FormSection>

      <FormSection id="product-labeling" number={6} title="食品や化粧品の表示">
        <TextAreaField
          id="product-labelingText"
          name="labeling"
          label={label("labeling")}
          hint="原材料、内容量、賞味期限、保存方法など、法律で表示が必要なものを書きます。"
          rows={4}
          maxLength={limits.labelingMaxLength}
          value={values.labeling}
          error={error("labeling")}
          onChange={(value) => update("labeling", value)}
        />
      </FormSection>

      <FormSection id="product-confirm" number={7} title="確認">
        {published ? null : (
          <div className="flex flex-col gap-1.5 rounded-input border border-border-strong px-4 py-3">
            <Checkbox
              name="licenseConfirmed"
              label="この商品を作って売るために必要な許可や届け出は、すべて済ませていて、期限も切れていません"
              checked={licenseConfirmed}
              onChange={(event) => setLicenseConfirmed(event.target.checked)}
              error={licenseError}
              aria-describedby={
                licenseError ? "product-license-error" : undefined
              }
            />
            {licenseError ? (
              <FieldError id="product-license-error">
                公開するには、確かめてチェックを入れてください。
              </FieldError>
            ) : (
              <p className="text-note text-text-muted">
                公開するたびに確かめます。下書きの保存には要りません。
              </p>
            )}
          </div>
        )}
        <SubmitResult pending={pending}>
          <FormNotice
            state={state}
            remaining={remaining}
            licenseError={licenseError}
            published={published}
            target={target}
            savedMessage={edited ? null : savedMessage}
          />
        </SubmitResult>
        {published ? (
          <button
            type="submit"
            name="intent"
            value="update"
            disabled={busy}
            className={buttonClass({ fullWidth: true })}
          >
            {submitLabel(
              pending,
              uploading,
              shownHideIds.length > 0
                ? "保存して、修正を報告する"
                : "変更を保存する",
            )}
          </button>
        ) : (
          <>
            <button
              type="submit"
              name="intent"
              value="publish"
              disabled={busy}
              className={buttonClass({ fullWidth: true })}
            >
              {submitLabel(pending, uploading, "この内容で公開する")}
            </button>
            <button
              type="submit"
              name="intent"
              value="draft"
              disabled={busy}
              className={buttonClass({ variant: "outline", fullWidth: true })}
            >
              下書きに保存する
            </button>
          </>
        )}
      </FormSection>
    </form>
  );
}

// 価格の欄の説明。送料をだれが払うかで、価格に入れるものが変わるため、選んだ受け渡しに合わせて示す。
function priceHint(values: ProductInput): string {
  const base = "消費税を含めた、商品の価格です。";
  const min = "50円から入れられます。";
  if (values.fulfillmentMethod === "pickup") {
    return `${base}${min}`;
  }
  if (values.shippingFeeType === "free") {
    return `${base}送料無料のため、送料の分も、この価格に含めてください。${min}`;
  }
  return `${base}送料は含めません(お客さんが、別に払います)。${min}`;
}

function submitLabel(
  pending: boolean,
  uploading: boolean,
  label: string,
): string {
  if (pending) {
    return "保存しています";
  }
  return uploading ? "写真を送っています" : label;
}

// 価格(と全国一律の送料)を入れると、その場で、販売手数料と受け取る額を示す(FR-320)。数え方の1つ分を売ったときの額である。
// 販売手数料は、決済手数料とアプリケーション手数料を足した額で、1行で示す。内訳は、利用規約(販売者向け)に書く。
// 率は、画面に示さない(議事録_2026_1221)。
function PayoutEstimateBox({
  values,
  unit,
  applicationFeePercent,
}: {
  values: ProductInput;
  unit: string;
  applicationFeePercent: number;
}) {
  const price = parseInteger(values.price);
  const isShipping = values.fulfillmentMethod === "shipping";
  const isFlat = isShipping && values.shippingFeeType === "flat";
  const flatFee = isFlat ? parseInteger(values.flatShippingFee) : null;
  const taxPercent =
    values.taxRate === "standard"
      ? 10
      : values.taxRate === "reduced"
        ? 8
        : null;
  const estimate =
    price !== null && price >= 50
      ? estimatePayout({
          price,
          shippingFee: flatFee ?? 0,
          applicationFeePercent,
        })
      : null;

  return (
    <section
      aria-labelledby="payout-heading"
      className="flex flex-col gap-1 rounded-card bg-brand-surface px-4 py-3"
    >
      <h3 id="payout-heading" className="font-bold">
        受け取る額の内訳
      </h3>
      {estimate ? (
        <dl className="flex flex-col gap-1 tabular-nums" aria-live="polite">
          <Row label="価格(税込)" value={yen(estimate.price)} />
          {taxPercent !== null ? (
            <div className="flex justify-between gap-4 pl-4 text-note text-text-muted">
              <dt>うち消費税({taxPercent}%)</dt>
              <dd className="shrink-0">
                {yen(
                  Math.floor(
                    (estimate.price * taxPercent) / (100 + taxPercent),
                  ),
                )}
              </dd>
            </div>
          ) : null}
          {isFlat && flatFee !== null ? (
            <Row
              label="送料(お客さんが払う額)"
              value={`+ ${yen(estimate.shippingFee)}`}
            />
          ) : null}
          <Row
            label="販売手数料"
            value={`− ${yen(estimate.paymentFee + estimate.applicationFee)}`}
          />
          <div className="mt-1 flex justify-between gap-4 border-t border-border pt-1 text-heading font-bold">
            <dt>受け取る額</dt>
            <dd>{yen(estimate.payout)}</dd>
          </div>
        </dl>
      ) : (
        <p>価格を入れると、その場で計算します。</p>
      )}
      <p className="mt-1 text-note text-text-muted">
        1{unit}を売ったときの、およその額です。
        {isShipping && values.shippingFeeType === "free"
          ? "送料無料のため、運送会社に払う送料は、この額から、あなたが払います。"
          : null}
        {isFlat ? "運送会社に払う送料は、この額から、あなたが払います。" : null}
        {isShipping && values.shippingFeeType === "regional"
          ? "地域別の送料は、お届け先で変わるため、入れていません。"
          : null}
        販売手数料について、詳しくは、
        <TextLink href="/producer-terms">利用規約(販売者向け)</TextLink>
        をご覧ください。
      </p>
    </section>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt>{label}</dt>
      <dd className="shrink-0">{value}</dd>
    </div>
  );
}

// 送信のボタンのすぐ上に示す帯。保存した結果と、保存しなかったとき、下書きには保存したが公開できなかったときの、
// 理由と直す欄を示す。直す欄(remaining)がなくなったら、帯も消す。
function FormNotice({
  state,
  remaining,
  licenseError,
  published,
  target,
  savedMessage,
}: {
  state: ProductFormState;
  remaining: (ErrorField & { field: ProductField })[];
  licenseError: boolean;
  published: boolean;
  target: ProductFormTarget;
  savedMessage: string | null;
}) {
  switch (state.status) {
    case "idle":
      return savedMessage ? <Notice kind="info">{savedMessage}</Notice> : null;
    case "invalid":
      return remaining.length > 0 ? (
        <Notice
          kind="error"
          title={errorCountTitle(remaining.length, {
            allMissing: remaining.every(
              ({ field }) => state.errors[field] === "required",
            ),
          })}
        >
          <ErrorFieldLinks fields={remaining} />
        </Notice>
      ) : null;
    case "save_failed":
      switch (state.failure) {
        case "conflict":
          return (
            <Notice
              kind="error"
              title="保存できませんでした。画面を開いたあとに、ほかの操作で商品が変わりました。"
            >
              入れた値は、まだ保存していません。
              {target ? (
                <>
                  <TextLink href={productEditPath(target.productId)}>
                    開き直して
                  </TextLink>
                  、今の内容を確かめてから、もう一度入れてください。
                </>
              ) : null}
            </Notice>
          );
        case "fulfillment_locked":
          return (
            <Notice kind="error" title="保存できませんでした。">
              公開した商品の受け渡しの方法は、変えられません。変えるときは、商品をコピーして、別の商品として登録してください。
            </Notice>
          );
        case "photo_missing":
          return (
            <Notice kind="error" title="保存できませんでした。">
              選んでから時間がたった写真があります。新しく加えた写真を外して、選び直してください。
            </Notice>
          );
        case "invalid":
          if (!published || state.missing.length === 0) {
            return <Notice kind="error">{FORM_ERROR}</Notice>;
          }
          return remaining.length > 0 ? (
            <Notice
              kind="error"
              title={`公開した商品は、必須の項目を空にできません。入力していない項目が${remaining.length}つあります。`}
            >
              <ErrorFieldLinks fields={remaining} />
            </Notice>
          ) : null;
      }
      return null;
    case "not_published":
      if (
        (state.publish === "incomplete" && remaining.length === 0) ||
        (state.publish === "license_not_confirmed" && !licenseError)
      ) {
        return null;
      }
      return (
        <Notice
          kind="error"
          title="下書きに保存しました。まだ公開していません。"
        >
          {publishMessage(state.publish, remaining)}
        </Notice>
      );
  }
}

function publishMessage(
  result: Extract<ProductFormState, { status: "not_published" }>["publish"],
  remaining: ErrorField[],
): ReactNode {
  switch (result) {
    case "license_not_confirmed":
      return "公開するには、販売に必要な許可を確かめて、「確認」のチェックを入れてください。";
    case "legal_notice_missing":
      return (
        <>
          公開するには、先に、
          <TextLink href="/producer/profile">森びとの情報</TextLink>
          の画面で、特定商取引法に基づく表記を登録してください。
        </>
      );
    case "shipping_origin_missing":
      return (
        <>
          発送する商品を公開するには、先に、
          <TextLink href="/producer/profile">森びとの情報</TextLink>
          の画面で、発送元の都道府県を登録してください。
        </>
      );
    case "incomplete":
      return (
        <>
          <p>
            公開するには、入力していない項目が{remaining.length}
            つあります。赤い文字の欄を入れてください。
          </p>
          <ErrorFieldLinks fields={remaining} />
        </>
      );
    case "cannot_publish":
      return "今は、商品を公開できません。森町マルシェにお問い合わせください。";
    case "not_draft":
      return "この商品は、すでに公開しています。画面を開き直してください。";
    case "not_found":
    case "not_producer":
      return null;
  }
}

function isLicenseMissing(state: ProductFormState): boolean {
  return (
    state.status === "not_published" &&
    state.publish === "license_not_confirmed"
  );
}

// 誤りのある欄。入力の誤りか、公開(または公開中の商品の保存)に足りない項目である。
function stateErrorFields(
  state: Exclude<ProductFormState, { status: "idle" }>,
): ProductField[] {
  return state.status === "invalid"
    ? (Object.keys(state.errors) as ProductField[])
    : state.missing;
}

// 誤りのある欄の下に示す文。
function fieldErrorMessage(
  state: ProductFormState,
  field: ProductField,
): string | undefined {
  if (state.status === "invalid") {
    const error: ProductInputError | undefined = state.errors[field];
    return error ? productErrorMessage(field, error) : undefined;
  }
  return missingMessage(field);
}

function TextField({
  id,
  name,
  label,
  required = false,
  hint,
  inputMode,
  maxLength,
  prefix,
  suffix,
  widthClass,
  value,
  error,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  required?: boolean;
  hint?: string;
  inputMode?: "numeric";
  maxLength?: number;
  prefix?: string;
  suffix?: string;
  widthClass?: string;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  const count =
    maxLength !== undefined
      ? { length: characterLength(value.trim()), max: maxLength }
      : undefined;
  const input = (
    <input
      id={id}
      name={name}
      type="text"
      inputMode={inputMode}
      autoComplete="off"
      value={value}
      onChange={(event) => onChange(event.target.value)}
      aria-invalid={error !== undefined}
      aria-describedby={fieldDescribedBy(id, { hint, count, error })}
      className={`${INPUT_CLASS} ${widthClass ?? ""}`}
    />
  );
  return (
    <Field
      id={id}
      label={label}
      required={required}
      hint={hint}
      count={count}
      error={error}
    >
      {prefix || suffix ? (
        <div className="flex items-center gap-2">
          {prefix ? <span className="shrink-0 font-bold">{prefix}</span> : null}
          {input}
          {suffix ? <span className="shrink-0">{suffix}</span> : null}
        </div>
      ) : (
        input
      )}
    </Field>
  );
}

function TextAreaField({
  id,
  name,
  label,
  required = false,
  hint,
  rows,
  maxLength,
  value,
  error,
  onChange,
}: {
  id: string;
  name: string;
  label: string;
  required?: boolean;
  hint?: string;
  rows: number;
  maxLength: number;
  value: string;
  error: string | undefined;
  onChange: (value: string) => void;
}) {
  const count = { length: characterLength(value.trim()), max: maxLength };
  return (
    <Field
      id={id}
      label={label}
      required={required}
      hint={hint}
      count={count}
      error={error}
    >
      <Textarea
        id={id}
        name={name}
        rows={rows}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        aria-invalid={error !== undefined}
        aria-describedby={fieldDescribedBy(id, { hint, count, error })}
      />
    </Field>
  );
}

function yen(value: number): string {
  return `¥${value.toLocaleString("ja-JP")}`;
}
