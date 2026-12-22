"use client";

import { Problem } from "@/components/problem";

/** Inside the shell, so the side bar and the running shop stay up. */
export default function ErrorPage(props: { error: unknown; retry: () => void }) {
  return <Problem {...props} />;
}
