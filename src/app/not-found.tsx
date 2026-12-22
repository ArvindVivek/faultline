import Link from "next/link";
import { Logo } from "@/components/logo";
import { buttonClass } from "@/components/classes";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[560px] flex-col justify-center px-5">
      <Logo className="text-ink-2" />
      <h1 className="mt-8 text-2xl tracking-[-0.02em]">There is no page here</h1>
      <p className="mt-2 text-base text-ink-2">The address may have a typo, or the page has moved.</p>
      <div className="mt-6 flex gap-2">
        <Link href="/app" className={buttonClass("primary")}>
          Go to the live system
        </Link>
        <Link href="/" className={buttonClass()}>
          Home page
        </Link>
      </div>
    </main>
  );
}
