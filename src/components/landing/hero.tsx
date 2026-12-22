import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Logo } from "../logo";

export const BREAK_IT = "/app?break=1";

export function TopBar() {
  return (
    <header className="absolute inset-x-0 top-0 z-20 flex h-18 items-center justify-between px-5 sm:px-10">
      <Logo />
      <Link href="/app" className="lp-button lp-button-small">
        Open the app
      </Link>
    </header>
  );
}

/** Words cut in two by the fault. The right side steps up, like the mark in the logo. */
function Broken({ children }: { children: string }) {
  return (
    <span className="lp-broken">
      <span className="lp-broken-left">{children}</span>
      <span className="lp-broken-right" aria-hidden>
        {children}
      </span>
    </span>
  );
}

export function Hero() {
  return (
    <section id="top" className="lp-hero">
      <h1 className="font-display lp-title">
        <Broken>Something broke.</Broken>
        <span className="block">Prove what did it.</span>
      </h1>
      <p className="lp-lead">
        <span>Agents suggest.</span> <span>Experiments test.</span> <span>Code decides.</span>
      </p>
      <div className="mt-7 flex justify-center gap-2.5 sm:gap-3">
        <Link href={BREAK_IT} className="lp-button lp-button-main">
          Break the shop <ArrowRight size={18} aria-hidden />
        </Link>
        <Link href="/app/how-it-works" className="lp-button">
          How it works
        </Link>
      </div>
    </section>
  );
}
