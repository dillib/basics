import type { ReactNode } from "react";
import { motion } from "framer-motion";

/**
 * Shared hero for secondary pages (Method, Help, Contact, Support, legal).
 * Type does the work: a gold eyebrow, a Fraunces title and plenty of room
 * (docs/DESIGN.md: no glows, no dot or star backgrounds).
 */
export default function PageHero({
  eyebrow,
  title,
  subtitle,
  children,
  compact = false,
  titleTestId,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
  /** Shorter band for utility/legal pages. */
  compact?: boolean;
  titleTestId?: string;
}) {
  return (
    <section className={`relative overflow-hidden border-b border-border/60 ${compact ? "py-14 sm:py-16" : "py-16 sm:py-20"}`}>
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="relative z-10 container mx-auto px-6 text-center"
      >
        <div className="mx-auto max-w-3xl">
          {eyebrow && (
            <span className="mb-4 inline-flex items-center gap-2 text-sm font-medium text-brand-accent-text">
              {eyebrow}
            </span>
          )}
          <h1
            className={`font-display [text-wrap:balance] ${compact ? "text-3xl sm:text-4xl" : "text-4xl sm:text-5xl lg:text-6xl"}`}
            data-testid={titleTestId}
          >
            {title}
          </h1>
          {subtitle && (
            <p className={`mx-auto mt-5 max-w-2xl text-muted-foreground [text-wrap:pretty] ${compact ? "text-base sm:text-lg" : "text-lg sm:text-xl leading-relaxed"}`}>
              {subtitle}
            </p>
          )}
          {children && <div className="mt-8">{children}</div>}
        </div>
      </motion.div>
    </section>
  );
}
