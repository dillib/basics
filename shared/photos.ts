/** Photo references for a lesson (server/photos.ts): Wikimedia Commons, checked for relevance and safety. */
export interface LessonPhoto {
  /** Thumbnail on upload.wikimedia.org (about 800px wide). */
  url: string;
  width: number;
  height: number;
  /** The file's page on Wikimedia Commons (credit + full license). */
  pageUrl: string;
  /** One factual sentence: what it shows and why it matters for the lesson. */
  caption: string;
  author: string;
  license: string;
  licenseUrl?: string;
  /** Which principle it illustrates (0-based), if one. */
  principle?: number;
}
