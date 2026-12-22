import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { REAL_EXAMPLE } from "@/components/example/real";
import { FourCopies } from "@/components/landing/four-copies";
import { HeroTrace } from "@/components/landing/hero-trace";
import { ProductExample } from "@/components/landing/product-example";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/classes";

const PARTS = [
  { title: "Agents suggest.", text: "Three AI investigators read requests, queries and changes. A fourth turns what they found into at most three theories. They can look, but they cannot touch the shop." },
  { title: "Experiments test.", text: "The outage is rebuilt in throwaway copies with the same recorded requests. One suspect is left out, then put back. Each test runs three times." },
  { title: "Code decides.", text: "A short function reads the results and says proven, ruled out or not proven. No AI is involved, so the same results always give the same answer." },
];

const LIMITS = [
  { title: "The shop is ours.", text: "It is a small demo shop that runs in your browser on its own clock. The database is real Postgres. The shoppers and the bank are made up." },
  { title: "A copy is not the live shop.", text: "Experiments prove what caused the rebuilt outage. The gradual rollout then checks that the repair holds on live traffic, and undoes it if not." },
  { title: "Sometimes the answer is \u201cnot proven\u201d.", text: "When no theory passes, Faultline says so, changes nothing and hands a person everything it ruled out." },
];

const WRAP = "mx-auto w-full max-w-[1168px] px-4 sm:px-6";

export default function Landing() {
  return (
    <div className="overflow-x-clip">
      <header className={`${WRAP} flex h-16 items-center justify-between`}>
        <Logo />
        <nav aria-label="Main" className="flex items-center gap-1">
          <Link href="/app/how-it-works" className={buttonClass("quiet", "sm", "max-sm:hidden")}>
            How it works
          </Link>
          <Link href="/app" className={buttonClass("plain")}>
            Open the app
          </Link>
        </nav>
      </header>

      <main>
        <section className={`${WRAP} pt-14 pb-10 sm:pt-20 sm:pb-14`}>
          <h1 className="text-[clamp(40px,7vw,76px)] leading-[1.02] font-semibold tracking-[-0.04em]">
            Don&rsquo;t guess the cause.
            <br />
            Prove it.
          </h1>
          <div className="mt-6 flex flex-wrap items-end justify-between gap-x-12 gap-y-7">
            <p className="max-w-[52ch] text-[17px] leading-[27px] text-ink-2">Faultline rebuilds an outage in throwaway copies, tests every suspect by experiment, and repairs only what it can prove.</p>
            <div className="flex flex-wrap gap-2.5">
              <Link href="/app" className={buttonClass("primary", "lg")}>
                Break the shop <ArrowRight size={16} aria-hidden />
              </Link>
              <Link href="/app/how-it-works" className={buttonClass("plain", "lg")}>
                How it works
              </Link>
            </div>
          </div>
        </section>
        <HeroTrace />

        {REAL_EXAMPLE && (
        <section className={`${WRAP} pt-20 sm:pt-28`}>
          <h2 className="max-w-[24ch] text-[clamp(26px,3.6vw,38px)] leading-[1.12] tracking-[-0.03em]">The last change is the first suspect. It is often innocent.</h2>
          <p className="mt-3 max-w-[62ch] text-base text-ink-2">Here a banner went live seconds before adding to cart broke. The experiments cleared it and found the real cause, an earlier change to the cart.</p>
          <div className="mt-9">
            <ProductExample view={REAL_EXAMPLE} />
          </div>
        </section>
        )}

        {REAL_EXAMPLE && (
        <section className={`${WRAP} pt-24 sm:pt-32`}>
          <h2 className="max-w-[24ch] text-[clamp(26px,3.6vw,38px)] leading-[1.12] tracking-[-0.03em]">Four copies of one outage</h2>
          <p className="mt-3 max-w-[62ch] text-base text-ink-2">Every copy starts from the same recorded requests, and new shoppers follow if it needs a longer look. Only one thing differs. A cause is proven when all four come out exactly like this, and it can also break a healthy copy on its own.</p>
          <div className="mt-9">
            <FourCopies view={REAL_EXAMPLE} />
          </div>
          <p className="mt-3 text-xs text-ink-3">A real run, recorded. Lines show the share of all requests that failed.</p>
        </section>
        )}

        <section className={`${WRAP} pt-24 sm:pt-32`}>
          <div className="grid gap-10 border-t pt-10 md:grid-cols-3">
            {PARTS.map((p) => (
              <div key={p.title}>
                <h2 className="text-[26px] leading-8 tracking-[-0.025em]">{p.title}</h2>
                <p className="mt-3 max-w-[44ch] text-base text-ink-2">{p.text}</p>
              </div>
            ))}
          </div>
        </section>

        <section className={`${WRAP} grid gap-x-16 gap-y-8 py-24 sm:py-32 md:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]`}>
          <h2 className="text-[clamp(26px,3.6vw,38px)] leading-[1.12] tracking-[-0.03em]">What it does not claim</h2>
          <dl className="divide-y border-y">
            {LIMITS.map((l) => (
              <div key={l.title} className="py-5">
                <dt className="text-lg font-semibold">{l.title}</dt>
                <dd className="mt-1 max-w-[64ch] text-base text-ink-2">{l.text}</dd>
              </div>
            ))}
          </dl>
        </section>
      </main>

      <footer className="border-t">
        <div className={`${WRAP} flex flex-wrap items-center justify-between gap-x-8 gap-y-4 py-7`}>
          <Logo className="text-ink-2" />
          <nav aria-label="Footer" className="flex flex-wrap gap-1">
            <Link href="/app" className={buttonClass("quiet")}>
              Live system
            </Link>
            <Link href="/app/practice" className={buttonClass("quiet")}>
              Measured results
            </Link>
            <Link href="/app/how-it-works" className={buttonClass("quiet")}>
              How it works
            </Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
