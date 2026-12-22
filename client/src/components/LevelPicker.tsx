import { LEVELS, LEVEL_CHOICES, LEVEL_HINTS, type Level } from "@shared/levels";
import { LEVEL_POINT } from "@/lib/levelColors";
import { saveLevel } from "@/lib/levelChoice";

/**
 * "Explain it for": who a new lesson is written for. Every option says what it
 * means before it's picked, and the pick is remembered on this device.
 */
export default function LevelPicker({ value, onChange, disabled = false, testIdPrefix }: { value: Level; onChange(level: Level): void; disabled?: boolean; testIdPrefix: string }) {
  return (
    <fieldset className="min-w-0">
      <legend className="mb-2 text-sm font-medium text-muted-foreground">Explain it for</legend>
      <div role="radiogroup" aria-label="Explain it for" className="grid gap-2 sm:grid-cols-3">
        {LEVELS.map((lv) => (
          <button
            key={lv}
            type="button"
            role="radio"
            aria-checked={value === lv}
            disabled={disabled}
            onClick={() => { saveLevel(lv); onChange(lv); }}
            className={`flex min-h-11 items-center justify-between gap-x-3 rounded-control border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 sm:flex-col sm:items-start sm:justify-start ${value === lv ? "border-primary bg-primary/10" : "border-border hover:border-primary/40 hover:bg-muted/60"}`}
            data-testid={`${testIdPrefix}-${lv}`}
          >
            <span className="inline-flex items-center gap-2 text-sm font-medium text-foreground">
              <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${LEVEL_POINT[lv]}`} />
              {LEVEL_CHOICES[lv]}
            </span>
            <span className="text-xs text-muted-foreground">{LEVEL_HINTS[lv]}</span>
          </button>
        ))}
      </div>
    </fieldset>
  );
}
