// 生産者のページに載せる SNS とウェブサイトのリンク(FR-292、FR-293)。入れられたアカウントの名前(ID)か URL を、
// ページに出す https:// の URL に直す。SNS は、行き先を、そのサービスのドメインに限る。
// 直したあとの形は、データベースの決まり(producer_pages の check)と同じ形で、もう一度確かめる(SYS-017)。

export const PAGE_LINK_FIELDS = [
  "instagram",
  "line",
  "x",
  "facebook",
  "website",
] as const;
export type PageLinkField = (typeof PAGE_LINK_FIELDS)[number];

const LINK_MAX_LENGTH = 500;

const STORED_FORMS: Record<PageLinkField, RegExp> = {
  instagram: /^https:\/\/www\.instagram\.com\/[A-Za-z0-9._]{1,30}\/$/,
  line: /^https:\/\/(line\.me\/R\/ti\/p\/%40[a-z0-9._-]{1,30}|lin\.ee\/[A-Za-z0-9_-]{1,50}|page\.line\.me\/[A-Za-z0-9._-]{1,50})$/,
  x: /^https:\/\/x\.com\/[A-Za-z0-9_]{1,15}$/,
  facebook:
    /^https:\/\/www\.facebook\.com\/([A-Za-z0-9._~%/:@+-]+|profile\.php\?id=[0-9]+)$/,
  website:
    /^https:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:[0-9]+)?\/[\x21-\x7e]*$/,
};

// 入れられた値を、ページに出す URL に直す。空のときは null、直せないときは undefined を返す。
export function normalizePageLink(
  field: PageLinkField,
  input: string,
): string | null | undefined {
  // 日本語の入力のまま打った全角の英数字と記号(@ など)も、半角にして受け付ける。URL は、そのまま扱う。
  const trimmed = input.trim();
  if (trimmed === "") {
    return null;
  }
  const value = /^https?:/i.test(trimmed) ? trimmed : trimmed.normalize("NFKC");
  const url = convert(field, value);
  return url !== undefined &&
    url.length <= LINK_MAX_LENGTH &&
    STORED_FORMS[field].test(url)
    ? url
    : undefined;
}

function convert(field: PageLinkField, value: string): string | undefined {
  switch (field) {
    case "instagram":
      return account(value, ["instagram.com"], (name) => {
        return `https://www.instagram.com/${name}/`;
      });
    case "x":
      return account(value, ["x.com", "twitter.com"], (name) => {
        return `https://x.com/${name}`;
      });
    case "line":
      return line(value);
    case "facebook":
      return facebook(value);
    case "website":
      return httpsUrl(value)?.href;
  }
}

// アカウントの名前(@ はあってもなくてもよい)か、そのサービスのプロフィールの URL から、URL を作る。
// 投稿などの URL(パスが2つ以上に分かれるもの)は、プロフィールではないため受け付けない。
function account(
  value: string,
  domains: string[],
  toUrl: (name: string) => string,
): string | undefined {
  const url = serviceUrl(value, domains);
  if (url) {
    const [name, ...rest] = segments(url);
    return name !== undefined && rest.length === 0
      ? toUrl(name.replace(/^@/, ""))
      : undefined;
  }
  return /[/:]/.test(value) ? undefined : toUrl(value.replace(/^@/, ""));
}

// LINE 公式アカウントの ID(@ で始まる)か、公式アカウントの URL を受け付ける。個人の ID と、個人の友だち追加の URL は受け付けない。
// 公式アカウントを開く URL の形は、LINE Developers の公式ページ「LINE URLスキームでLINEの機能を使う」のとおり。
function line(value: string): string | undefined {
  if (value.startsWith("@")) {
    return officialAccountUrl(value);
  }
  const url = serviceUrl(value, ["line.me", "lin.ee"]);
  if (!url) {
    return undefined;
  }
  const path = segments(url);
  if (url.hostname === "lin.ee" || url.hostname === "page.line.me") {
    return path.length === 1
      ? `https://${url.hostname}/${path[0].replace(/^@/, "")}`
      : undefined;
  }
  // https://line.me/R/ti/p/@… と、https://line.me/ti/p/@…
  const rest = path[0] === "R" ? path.slice(1) : path;
  return rest.length === 3 &&
    rest[0] === "ti" &&
    rest[1] === "p" &&
    rest[2].startsWith("@")
    ? officialAccountUrl(rest[2])
    : undefined;
}

function officialAccountUrl(id: string): string {
  return `https://line.me/R/ti/p/%40${id.slice(1).toLowerCase()}`;
}

// Facebook は、名前のないページがあるため、URL だけを受け付ける。追跡のための値(fbclid など)は外す。
function facebook(value: string): string | undefined {
  const url = serviceUrl(value, ["facebook.com"]);
  if (!url || url.pathname === "/") {
    return undefined;
  }
  if (url.pathname === "/profile.php") {
    return `https://www.facebook.com/profile.php?id=${url.searchParams.get("id") ?? ""}`;
  }
  return `https://www.facebook.com${url.pathname}`;
}

// そのサービスのドメイン(サブドメインを含む)の URL のときだけ返す。https:// を省いた形(instagram.com/…)も受け付ける。
function serviceUrl(value: string, domains: string[]): URL | undefined {
  const isService = (hostname: string) =>
    domains.some(
      (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
    );
  const withoutScheme = /^([A-Za-z0-9.-]+)\//.exec(value);
  const url = httpsUrl(
    withoutScheme && isService(withoutScheme[1].toLowerCase())
      ? `https://${value}`
      : value,
  );
  return url && isService(url.hostname) ? url : undefined;
}

// https:// の URL のときだけ返す。ユーザー名とパスワードを含む URL は、行き先を見誤らせるため受け付けない。
function httpsUrl(value: string): URL | undefined {
  if (!URL.canParse(value)) {
    return undefined;
  }
  const url = new URL(value);
  return url.protocol === "https:" && url.username === "" && url.password === ""
    ? url
    : undefined;
}

function segments(url: URL): string[] {
  return url.pathname
    .split("/")
    .filter((part) => part !== "")
    .map((part) => part.replace(/^%40/i, "@"));
}
