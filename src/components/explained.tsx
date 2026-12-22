"use client";

import { useEffect, useId, useLayoutEffect, useRef, useState, type RefObject } from "react";
import { GLOSSARY } from "@/lib/format";

// One group, so split() keeps the codes. Longest first, so no code hides inside a longer one.
const CODES = new RegExp(`\\b(${Object.keys(GLOSSARY).sort((a, b) => b.length - a.length).join("|")})\\b`);

/**
 * Text that may hold a code such as POOL_TIMEOUT. Each known code gets a dotted underline and one
 * plain line of explanation on hover, focus or tap. Not for use inside a button or a link.
 */
export function Explained({ text }: { text: string }) {
  // The joiner keeps a comma on the same line as the code before it.
  const parts = text.split(CODES);
  return parts.map((p, i) => (i % 2 ? <Term key={i} code={p} /> : i > 0 && /^[,.;:]/.test(p) ? `\u2060${p}` : p));
}

function Term({ code }: { code: string }) {
  const [open, setOpen] = useState(false);
  const word = useRef<HTMLButtonElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const close = () => setOpen(false);
    const outside = (e: PointerEvent) => {
      if (!word.current?.contains(e.target as Node)) close();
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", close, { capture: true, passive: true });
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", close, { capture: true });
    };
  }, [open]);

  return (
    <>
      <button
        ref={word}
        type="button"
        aria-describedby={open ? id : undefined}
        onPointerEnter={(e) => e.pointerType === "mouse" && setOpen(true)}
        onPointerLeave={(e) => e.pointerType === "mouse" && setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          // Some titles sit in a row that opens on click.
          e.preventDefault();
          e.stopPropagation();
          setOpen(true);
        }}
        className="relative cursor-help rounded-xs text-left [font:inherit] break-all underline decoration-ink-3 decoration-dotted decoration-[1.5px] underline-offset-[3px] after:absolute after:-inset-x-1 after:-inset-y-3"
      >
        {code}
      </button>
      {open && <Hint id={id} anchor={word} text={GLOSSARY[code] ?? ""} />}
    </>
  );
}

/** Drawn above everything by the browser, so no box can cut it off. */
function Hint({ id, anchor, text }: { id: string; anchor: RefObject<HTMLButtonElement | null>; text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const at = anchor.current?.getBoundingClientRect();
    if (!el || !at) return;
    el.showPopover?.();
    const { width, height } = el.getBoundingClientRect();
    const above = at.top - height - 8;
    el.style.left = `${Math.max(8, Math.min(at.left, document.documentElement.clientWidth - width - 8))}px`;
    el.style.top = `${above > 56 ? above : at.bottom + 8}px`;
  }, [anchor]);
  return (
    <span
      ref={ref}
      id={id}
      role="tooltip"
      popover="manual"
      className="pointer-events-none fixed inset-auto m-0 w-max max-w-[min(280px,calc(100vw-16px))] rounded-md border border-line-strong bg-raised px-2.5 py-1.5 text-xs font-normal whitespace-normal text-ink no-underline shadow-[0_8px_24px_rgb(0_0_0/0.5)]"
    >
      {text}
    </span>
  );
}
