import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Mark } from "../logo";
import { BREAK_IT } from "./hero";

/** The same place as the hero, with the fault closed. */
export function Closing() {
  return (
    <section id="end" className="lp-end">
      <h2 className="font-display lp-title">Now break it yourself.</h2>
      <div className="mt-8 flex flex-wrap justify-center gap-3">
        <Link href={BREAK_IT} className="lp-button lp-button-main">
          Break the shop <ArrowRight size={18} aria-hidden />
        </Link>
      </div>
      <footer className="lp-footer">
        <Mark size={16} />
        <p>The shop, its shoppers and the bank are made up. The database is real Postgres, running in your browser.</p>
      </footer>
    </section>
  );
}
