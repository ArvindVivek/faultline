import type { ReactNode } from "react";
import { Shell } from "@/components/shell";
import FaultlineProvider from "@/lib/faultline-context";

export default function AppLayout({ children }: { children: ReactNode }) {
  return (
    <FaultlineProvider>
      <Shell>{children}</Shell>
    </FaultlineProvider>
  );
}
