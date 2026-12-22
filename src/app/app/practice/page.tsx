import type { Metadata } from "next";
import { PracticePage } from "@/components/practice-page";

export const metadata: Metadata = { title: "Practice" };

export default function Page() {
  return <PracticePage />;
}
