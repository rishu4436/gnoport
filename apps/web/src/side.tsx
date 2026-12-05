import Link from "next/link";

export function Side({ base, items, current }: { base: string; items: readonly string[]; current: string }) {
  return (
    <aside className="side">
      {items.map((item) => (
        <Link key={item} href={`${base}/${item}`} data-active={item === current}>
          {item}
        </Link>
      ))}
    </aside>
  );
}
