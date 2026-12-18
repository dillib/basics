import * as React from "react"

import { cn } from "@/lib/utils"

/**
 * Short items in one surface, split by hairlines (docs/DESIGN.md). Use for
 * lists such as contents, sources and settings, instead of a stack of small
 * cards. `framed` draws the surface; leave it off inside a card or sidebar.
 */
const RowList = React.forwardRef<
  HTMLUListElement,
  React.HTMLAttributes<HTMLUListElement> & { framed?: boolean }
>(({ className, framed = false, ...props }, ref) => (
  <ul
    ref={ref}
    className={cn(
      "divide-y divide-border",
      framed && "rounded-card border border-card-border bg-card",
      className,
    )}
    {...props}
  />
))
RowList.displayName = "RowList"

const Row = React.forwardRef<HTMLLIElement, React.LiHTMLAttributes<HTMLLIElement>>(
  ({ className, ...props }, ref) => (
    <li ref={ref} className={cn("flex items-start gap-3 py-3", className)} {...props} />
  ),
)
Row.displayName = "Row"

export { RowList, Row }
