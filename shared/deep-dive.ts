/** "Go deeper" on one principle (server/deep-dive.ts). */
export interface DeepDive {
  /** How it really works underneath. Paragraphs separated by blank lines. */
  mechanism: string;
  /** One concrete worked example. */
  example: string;
  /** Where the principle stops being true or gets complicated. */
  limits: string;
  misconceptions: { myth: string; truth: string }[];
  /** Short lesson titles to learn next. */
  further: string[];
}
