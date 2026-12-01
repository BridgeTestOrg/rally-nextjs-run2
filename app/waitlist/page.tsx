import type { Metadata } from "next";
import { Footer } from "../_components/Footer";
import { Header } from "../_components/Header";
import { WaitlistSection } from "../_sections/waitlist/Section";

export const metadata: Metadata = {
  title: "Join the Rally waitlist",
  robots: { index: false },
};

/**
 * The no-JavaScript landing route for the waitlist form post.
 *
 * Under `cacheComponents` the home page has a deferred (Suspense) live
 * section, so Next answers a server action posted to `/` with the resume-only
 * stream: no document, and the result sits in a hidden node that needs
 * JavaScript to reveal. This page is fully static, so a native post to it
 * (the `permalink` of the form's `useActionState`) renders the whole
 * document with the action result in place. It reads no request-time value.
 */
export default function WaitlistPage() {
  return (
    <>
      <Header />
      <main>
        <WaitlistSection />
      </main>
      <Footer />
    </>
  );
}
