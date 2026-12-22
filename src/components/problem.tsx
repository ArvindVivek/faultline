"use client";

import Link from "next/link";
import { useEffect } from "react";
import { Button, buttonClass } from "./ui";

/** Plain words for a page that broke. The details go to the console only. */
export function Problem({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);
  return (
    <div className="mx-auto max-w-[560px] px-5 py-24">
      <h1 className="text-2xl tracking-[-0.02em]">This page broke, and not on purpose</h1>
      <p className="mt-2 text-base text-ink-2">Your incidents are safe. They are saved in this browser as they happen.</p>
      <div className="mt-6 flex gap-2">
        <Button look="primary" onClick={retry}>
          Try again
        </Button>
        <Link href="/app" className={buttonClass()}>
          Go to the live system
        </Link>
      </div>
    </div>
  );
}
