import { TextLink } from "./text-link";

// 今いる場所(パンくず)。最後の項目は、今のページで、リンクにしない。配置は、見た目の案(Issue #371)のとおり。
export function Breadcrumb({
  items,
}: {
  items: readonly { label: string; href?: string }[];
}) {
  return (
    <nav aria-label="今いる場所" className="bg-brand-surface">
      <ol className="mx-auto flex w-full max-w-content flex-wrap items-center gap-2 px-4 py-2 text-note tablet:px-6 pc:px-8">
        {items.map((item, index) => (
          <li key={item.label} className="flex min-w-0 items-center gap-2">
            {index > 0 ? (
              <span aria-hidden="true" className="text-text-muted">
                /
              </span>
            ) : null}
            {item.href ? (
              <TextLink href={item.href}>{item.label}</TextLink>
            ) : (
              <span aria-current="page" className="truncate">
                {item.label}
              </span>
            )}
          </li>
        ))}
      </ol>
    </nav>
  );
}
