"use client";

import { useEffect, useState } from "react";
import { cx } from "../ui";

export function Contents({ items }: { items: { id: string; title: string }[] }) {
  const [here, setHere] = useState(items[0]?.id);
  useEffect(() => {
    const watch = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setHere(top.target.id);
      },
      { rootMargin: "-64px 0px -65% 0px" },
    );
    for (const i of items) {
      const el = document.getElementById(i.id);
      if (el) watch.observe(el);
    }
    return () => watch.disconnect();
  }, [items]);
  return (
    <nav aria-label="On this page" className="sticky top-20 hidden w-48 shrink-0 self-start xl:block">
      <p className="mb-2 text-xs font-medium text-ink-3">On this page</p>
      <ul className="border-l">
        {items.map((i) => (
          <li key={i.id}>
            <a
              href={`#${i.id}`}
              aria-current={here === i.id ? "location" : undefined}
              className={cx("-ml-px block border-l py-1 pl-3 transition-colors duration-(--fast)", here === i.id ? "border-accent text-ink" : "border-transparent text-ink-2 hover:text-ink")}
            >
              {i.title}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
