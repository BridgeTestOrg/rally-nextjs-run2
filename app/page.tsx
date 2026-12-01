import { Faq } from "./_components/Faq";
import { Footer } from "./_components/Footer";
import { Header } from "./_components/Header";
import { Hero } from "./_components/Hero";
import { HowItWorks } from "./_components/HowItWorks";
import { FinderSection } from "./_sections/finder/Section";
import { LiveSection } from "./_sections/live/Section";
import { WaitlistSection } from "./_sections/waitlist/Section";

/**
 * The Rally page. Synchronous, and it reads no request-time value (clock,
 * weather, database or search params). The unresolved `searchParams` promise
 * goes to the Finder only.
 */
export default function Page({ searchParams }: PageProps<"/">) {
  return (
    <>
      <Header />
      <main>
        <Hero />
        <LiveSection />
        <FinderSection searchParams={searchParams} />
        <HowItWorks />
        <WaitlistSection />
        <Faq />
      </main>
      <Footer />
    </>
  );
}
