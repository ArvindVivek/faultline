"use client";

import { Problem } from "@/components/problem";

export default function ErrorPage(props: { error: unknown; retry: () => void }) {
  return <Problem {...props} />;
}
