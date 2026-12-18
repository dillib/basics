import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Plain facts in one quiet line: "Free · Beginner · 20 min". Use instead of a
 * pile of pill badges (docs/DESIGN.md). Empty items are skipped.
 */
export function MetaLine({
  items,
  className,
  ...props
}: { items: React.ReactNode[] } & React.HTMLAttributes<HTMLParagraphElement>) {
  const shown = items.filter((item) => item !== null && item !== undefined && item !== false && item !== "")
  if (shown.length === 0) return null
  return (
    <p className={cn("flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-muted-foreground", className)} {...props}>
      {shown.map((item, i) => (
        <React.Fragment key={i}>
          {i > 0 && <span aria-hidden>·</span>}
          <span className="inline-flex items-center gap-1">{item}</span>
        </React.Fragment>
      ))}
    </p>
  )
}
