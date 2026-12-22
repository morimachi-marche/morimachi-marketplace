import {
  ARTICLE_BODY_MAX_LENGTH,
  ARTICLE_HEADING_MAX_LENGTH,
  ARTICLE_MAX_COUNT,
} from "@/modules/producer";

import type { ArticleFormLimits } from "./article-form";

// 記事のフォームに渡す上限。登録の画面と、更新の画面で同じにする。
export const articleFormLimits: ArticleFormLimits = {
  headingMaxLength: ARTICLE_HEADING_MAX_LENGTH,
  bodyMaxLength: ARTICLE_BODY_MAX_LENGTH,
  maxCount: ARTICLE_MAX_COUNT,
};
