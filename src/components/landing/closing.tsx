import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Logo } from "../logo";
import { BREAK_IT } from "./parts";

export function Closing() {
  return (
    <section aria-labelledby="end-title" className="lp-section">
      <div className="lp-wrap flex flex-wrap items-end justify-between gap-x-10 gap-y-8">
        <h2 id="end-title" className="lp-h1">
          Break it yourself
        </h2>
        <div className="flex flex-wrap gap-3">
          <Link href={BREAK_IT} className="lp-button lp-button-main">
            Break the shop <ArrowRight size={16} aria-hidden />
          </Link>
          <Link href="/app/how-it-works" className="lp-button">
            How it works
          </Link>
        </div>
      </div>
    </section>
  );
}

const LINKS = [
  ["The app", "/app"],
  ["Incidents", "/app/incidents"],
  ["Memory", "/app/memory"],
  ["Practice", "/app/practice"],
  ["How it works", "/app/how-it-works"],
] as const;

export function Footer() {
  return (
    <footer className="border-t">
      <div className="lp-wrap flex flex-wrap items-start justify-between gap-x-12 gap-y-6 py-10">
        <div>
          <Logo />
          <p className="mt-3 max-w-[56ch] text-sm text-ink-2">The shop, its shoppers and the bank are made up. The database is real Postgres, running in your browser.</p>
        </div>
        <nav aria-label="Footer" className="-mx-2 flex flex-wrap">
          {LINKS.map(([name, href]) => (
            <Link key={name} href={href} className="tap inline-flex items-center px-2 text-sm text-ink-2 transition-colors hover:text-ink">
              {name}
            </Link>
          ))}
        </nav>
      </div>
    </footer>
  );
}
