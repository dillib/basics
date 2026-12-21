import { LESSON_SHELL } from "@/lib/layout";
import { useEffect, useState } from "react";
import { Flag, Images } from "lucide-react";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import type { LessonPhoto } from "@shared/photos";

/**
 * Photo references for a lesson (server/photos.ts): real photos and diagrams
 * from Wikimedia Commons, each checked for relevance and safety, with a
 * caption, credit and license. Chosen once per lesson; the first reader of a
 * lesson triggers it quietly in the background.
 */
export default function PhotoReferences({ topicId, principleTitles }: { topicId: string; principleTitles: string[] }) {
  const [photos, setPhotos] = useState<LessonPhoto[]>([]);
  const [open, setOpen] = useState<LessonPhoto | null>(null);
  const [reported, setReported] = useState<Set<string>>(new Set());

  useEffect(() => {
    let live = true;
    const base = `/api/topics/${encodeURIComponent(topicId)}/photos`;
    fetch(base, { credentials: "include" })
      .then((r) => r.json())
      .then((b: { photos: LessonPhoto[] | null; pending?: boolean }) => {
        if (b.photos) return b.photos;
        if (!b.pending) return [];
        return fetch(base, { method: "POST", credentials: "include" }).then((r) => r.json()).then((x: { photos?: LessonPhoto[] }) => x.photos ?? []);
      })
      .then((p) => { if (live && Array.isArray(p)) setPhotos(p); })
      .catch(() => {});
    return () => { live = false; };
  }, [topicId]);

  function report(p: LessonPhoto) {
    setReported((s) => new Set(s).add(p.url));
    setOpen(null);
    fetch(`/api/topics/${encodeURIComponent(topicId)}/photos/report`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url: p.url }) }).catch(() => {});
  }

  const shown = photos.filter((p) => !reported.has(p.url));
  if (!shown.length) return reported.size ? <p className="container mx-auto px-4 py-4 text-sm text-muted-foreground">Thanks, that photo has been removed.</p> : null;

  return (
    <section className="border-t border-border" aria-labelledby="photo-refs-title">
      <div className={`${LESSON_SHELL} py-12`}>
        <div className="max-w-3xl">
          <div className="mb-1 flex items-center gap-2">
            <Images className="h-5 w-5 text-primary" />
            <h2 id="photo-refs-title" className="text-xl font-semibold">See it for real</h2>
          </div>
          <p className="mb-5 text-sm text-muted-foreground">Photos and diagrams of what this lesson describes, from Wikimedia Commons.</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {shown.map((p) => (
              <figure key={p.url} className="overflow-hidden rounded-xl border bg-card">
                <button onClick={() => setOpen(p)} className="block w-full bg-muted" aria-label={`View larger: ${p.caption}`}>
                  <img src={p.url} alt={p.caption} loading="lazy" referrerPolicy="no-referrer" className="aspect-[4/3] w-full object-cover" width={p.width} height={p.height} />
                </button>
                <figcaption className="p-3 text-sm">
                  <p>{p.caption}</p>
                  {p.principle !== undefined && principleTitles[p.principle] && (
                    <p className="mt-1 text-xs text-primary">Principle {p.principle + 1}: {principleTitles[p.principle]}</p>
                  )}
                  <Credit p={p} />
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-4xl">
          {open && (
            <>
              <DialogTitle className="sr-only">{open.caption}</DialogTitle>
              <img src={open.url} alt={open.caption} referrerPolicy="no-referrer" className="max-h-[70vh] w-full rounded-lg object-contain" />
              <p>{open.caption}</p>
              <div className="flex items-center justify-between gap-3">
                <Credit p={open} />
                <button onClick={() => report(open)} className="inline-flex shrink-0 items-center gap-1 text-xs text-muted-foreground hover:text-destructive">
                  <Flag className="h-3.5 w-3.5" /> Report this photo
                </button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function Credit({ p }: { p: LessonPhoto }) {
  return (
    <p className="mt-1.5 text-xs text-muted-foreground">
      {p.author} ·{" "}
      {p.licenseUrl ? <a href={p.licenseUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">{p.license}</a> : p.license} ·{" "}
      <a href={p.pageUrl} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">Wikimedia Commons</a>
    </p>
  );
}
