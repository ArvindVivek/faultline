import { Architecture } from "@/components/landing/architecture";
import { Closing, Footer } from "@/components/landing/closing";
import { evidenceData, fixData, heroData, journalData, proofData, resultsData } from "@/components/landing/data";
import { Fix } from "@/components/landing/fix";
import { Hero, TopBar } from "@/components/landing/hero";
import { Investigate } from "@/components/landing/investigate";
import { Prove } from "@/components/landing/prove";
import { Results } from "@/components/landing/results";
import "./landing.css";

/** Built once, from recorded incidents. Nothing on this page is fetched or computed for a visitor. */
export default async function Landing() {
  return (
    <div className="lp">
      <TopBar />
      <main>
        <Hero facts={await heroData()} />
        <Investigate facts={evidenceData()} />
        <Prove facts={proofData()} />
        <Fix facts={fixData()} />
        <Architecture journal={journalData()} />
        <Results facts={resultsData()} />
        <Closing />
      </main>
      <Footer />
    </div>
  );
}
