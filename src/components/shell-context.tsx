"use client";

import { createContext, useContext } from "react";
import type { Scenario } from "@/core/types";

export interface ShellActions {
  openBreak(): void;
  openPalette(): void;
  /** Breaks the shop, then opens the incident as soon as the alarm rings. */
  breakShop(scenario: Scenario): void;
}

export const ShellContext = createContext<ShellActions | null>(null);

export function useShell(): ShellActions {
  const value = useContext(ShellContext);
  if (!value) throw new Error("useShell needs the app shell above it");
  return value;
}
