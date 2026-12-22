import { SAMPLES } from "@/lib/real-client";
import { Tag } from "./ui";

/** The first incidents came with the app. They are real runs, but not this visitor's. */
export function SampleTag({ id }: { id: string }) {
  if (Number(id.replace(/\D/g, "")) > SAMPLES) return null;
  return <Tag title="A real run, made earlier so there is something to look at. The date is made up.">Sample</Tag>;
}
