import { Link } from "wouter";
import { ArrowRight } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Closing panel: Ink in both themes, so the page ends on the brand. */
export default function CTASection() {
  return (
    <section className="container mx-auto px-6 pb-16 sm:pb-20">
      <div className="rounded-card border border-border bg-ink px-6 py-16 text-center text-paper sm:py-20">
        <h2 className="heading-section mx-auto max-w-3xl">
          Your classroom reference library, <span className="italic">built on first principles.</span>
        </h2>
        <p className="mx-auto mt-6 max-w-2xl text-lg leading-relaxed text-paper/80">
          Look up any topic, download printable reference sheets, and build
          deep understanding, whether you're teaching or learning.
        </p>
        <Button asChild size="lg" className="mt-8 h-12 rounded-full border-gold bg-gold px-8 text-base text-ink">
          <Link href="/topics" onClick={() => window.scrollTo(0, 0)} data-testid="button-cta-get-started">
            Browse topic library
            <ArrowRight />
          </Link>
        </Button>
        <p className="mt-4 text-sm text-paper/70">Free sample topics available</p>
      </div>
    </section>
  );
}
