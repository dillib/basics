import { Button } from "@/components/ui/button";
import { Download, FileText } from "lucide-react";
import type { Topic, Principle } from "@shared/schema";

interface ReferenceSheetGeneratorProps {
  topic: Topic;
  principles: Principle[];
  /** default: filled; outline: a secondary action beside the lesson title
   *  (the quiz keeps the one filled button); compact: icon in the toolbar. */
  variant?: "default" | "outline" | "compact";
  className?: string;
}

/**
 * Opens the lesson's printable reference sheet (/topic/:slug/sheet) in a new
 * tab, where the print dialog (Save as PDF) opens once it has rendered.
 */
export default function ReferenceSheetGenerator({ topic, principles, variant = "default", className = "" }: ReferenceSheetGeneratorProps) {
  const open = () => window.open(`/topic/${encodeURIComponent(topic.slug)}/sheet?print=1`, "_blank", "noopener");
  const disabled = principles.length === 0;

  if (variant === "compact") {
    return (
      <Button variant="ghost" size="icon" onClick={open} disabled={disabled} className={className} data-testid="button-download-sheet-compact" title="Reference sheet (print or save as PDF)">
        <Download className="h-4 w-4" />
        <span className="sr-only">Reference sheet</span>
      </Button>
    );
  }

  return (
    <Button variant={variant === "outline" ? "outline" : "default"} onClick={open} disabled={disabled} className={className} data-testid="button-download-sheet">
      <FileText className="h-4 w-4" aria-hidden />
      Reference sheet
    </Button>
  );
}
