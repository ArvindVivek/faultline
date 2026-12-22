import { Activity, BookOpen, Brain, Dumbbell, ListTree, type LucideIcon } from "lucide-react";

interface NavItem {
  href: string;
  label: string;
  short: string;
  icon: LucideIcon;
  key: string;
}
export const NAV: NavItem[] = [
  { href: "/app", label: "Live system", short: "Live", icon: Activity, key: "L" },
  { href: "/app/incidents", label: "Incidents", short: "Incidents", icon: ListTree, key: "I" },
  { href: "/app/memory", label: "Memory", short: "Memory", icon: Brain, key: "M" },
  { href: "/app/practice", label: "Practice", short: "Practice", icon: Dumbbell, key: "P" },
  { href: "/app/how-it-works", label: "How it works", short: "Guide", icon: BookOpen, key: "H" },
];
