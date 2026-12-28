import Link from "next/link";

// ダッシュボード(SCR-046)の「対応が必要なもの」の1行。種類ごとの件数を示し、行の全体が、その一覧へのリンクになる。
// where は、開く先の画面の名前である(メニューの項目の名前)。
export type DashboardTodoItem = {
  key: string;
  label: string;
  where: string;
  count: number;
  href: string;
};

// 「対応が必要なもの」(FR-116、FR-136)。0件の種類も示す(行の場所が、日によって変わらないようにするため)。
// 対応が必要なものが1件もないときは、ないことを、行の上に示す。
export function DashboardTodoList({ items }: { items: DashboardTodoItem[] }) {
  const nothing = items.every((item) => item.count === 0);
  return (
    <section aria-labelledby="todo-heading" className="mt-8">
      <h2 id="todo-heading" className="font-heading text-heading">
        対応が必要なもの
      </h2>
      {nothing && <p className="mt-4">今、対応が必要なものはありません。</p>}
      <ul
        aria-label="対応が必要なものの種類"
        className="mt-4 overflow-hidden rounded-card border border-border"
      >
        {items.map((item) => (
          <li key={item.key} className="border-b border-border last:border-b-0">
            <Link
              href={item.href}
              className="flex min-h-14 items-center gap-3 px-4 py-2 text-text no-underline hover:bg-brand-surface"
            >
              <span className="min-w-0 flex-1">
                <span className="block">{item.label}</span>
                <span className="block text-note text-text-muted">
                  {item.where}
                </span>
              </span>
              <span
                className={
                  item.count > 0
                    ? "min-w-12 shrink-0 rounded-full border border-warning bg-warning-surface px-3 text-center font-bold text-warning"
                    : "min-w-12 shrink-0 rounded-full bg-surface-muted px-3 text-center text-text-muted"
                }
              >
                {item.count}件
              </span>
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className="shrink-0 text-text-muted"
              >
                <path d="M9 6l6 6-6 6" />
              </svg>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
