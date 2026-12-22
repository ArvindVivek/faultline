import type { Metadata } from "next";
import { IncidentPage } from "@/components/incident/incident-page";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  return { title: decodeURIComponent((await params).id) };
}

export default async function Page({ params }: Props) {
  return <IncidentPage id={decodeURIComponent((await params).id)} />;
}
