import { useEffect, useState } from "react";
import {
  BookOpen, Check, Coffee, Grid3x3, Image as ImageIcon, Layers, Loader2, Shirt, ShoppingBag, Smile, Sticker, type LucideIcon,
} from "lucide-react";
import Footer from "@/components/Footer";
import PageHero from "@/components/PageHero";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { MERCH, MERCH_STATUS_LABEL, merchRequestError, type MerchItem } from "@shared/merch";

const ICONS: Record<MerchItem["icon"], LucideIcon> = {
  notebook: BookOpen,
  cards: Layers,
  shirt: Shirt,
  baby: Smile,
  sticker: Sticker,
  poster: ImageIcon,
  coffee: Coffee,
  bag: ShoppingBag,
  mat: Grid3x3,
};

const REQUESTED_KEY = "merch:requested";

function loadRequested(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(REQUESTED_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

function RequestForm({ item, onDone }: { item: MerchItem; onDone: () => void }) {
  const [email, setEmail] = useState("");
  const [size, setSize] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    const body = { email: email.trim(), item: item.id, ...(size ? { size } : {}) };
    const problem = merchRequestError(body);
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      const res = await fetch("/api/merch/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Something went wrong. Please try again.");
      onDone();
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit} className="mt-4 space-y-2" aria-label={`Request ${item.name}`}>
      {item.sizes && (
        <select
          value={size}
          onChange={(e) => setSize(e.target.value)}
          aria-label="Size"
          className="h-10 w-full rounded-md border bg-background px-3 text-sm"
          data-testid={`select-size-${item.id}`}
        >
          <option value="">Size (optional)</option>
          {item.sizes.map((s) => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
      )}
      <div className="flex gap-2">
        <Input
          type="email"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Your email"
          aria-label="Your email"
          data-testid={`input-email-${item.id}`}
        />
        <Button type="submit" disabled={busy} data-testid={`button-send-${item.id}`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send"}
        </Button>
      </div>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}

function MerchCard({ item, requested, onRequested }: { item: MerchItem; requested: boolean; onRequested: () => void }) {
  const [open, setOpen] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);
  const Icon = ICONS[item.icon];
  const soldOut = item.status === "sold_out";

  return (
    <article className="flex flex-col overflow-hidden rounded-2xl border bg-card shadow-sm" data-testid={`merch-${item.id}`}>
      <div className="relative aspect-square overflow-hidden bg-gradient-to-br from-primary/15 via-primary/5 to-amber-400/15">
        {imgFailed ? (
          <div className="flex h-full items-center justify-center">
            <Icon className="h-16 w-16 text-primary" strokeWidth={1.25} aria-hidden />
          </div>
        ) : (
          <img
            src={item.image}
            alt={`${item.name} (design preview)`}
            loading="lazy"
            width={800}
            height={800}
            onError={() => setImgFailed(true)}
            className={`h-full w-full object-cover ${soldOut ? "opacity-60 grayscale" : ""}`}
          />
        )}
        <Badge
          variant={soldOut ? "secondary" : "default"}
          className="absolute left-3 top-3"
          data-testid={`status-${item.id}`}
        >
          {MERCH_STATUS_LABEL[item.status]}
        </Badge>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h2 className="text-lg font-semibold leading-snug">{item.name}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{item.blurb}</p>
        <ul className="mt-3 space-y-1 text-sm text-foreground/80">
          {item.details.map((d) => (
            <li key={d} className="flex gap-2">
              <span aria-hidden className="mt-2 h-1 w-1 shrink-0 rounded-full bg-primary" />
              {d}
            </li>
          ))}
        </ul>
        <div className="mt-auto pt-5">
          {requested ? (
            <p className="flex items-center gap-2 text-sm font-medium text-primary" role="status">
              <Check className="h-4 w-4" /> Requested. We'll email you when it's ready.
            </p>
          ) : open ? (
            <RequestForm
              item={item}
              onDone={() => {
                setOpen(false);
                onRequested();
              }}
            />
          ) : (
            <Button variant="outline" className="w-full" onClick={() => setOpen(true)} data-testid={`button-request-${item.id}`}>
              {soldOut ? "Request a restock" : "Request this"}
            </Button>
          )}
        </div>
      </div>
    </article>
  );
}

/** /merch: one page, nothing for sale yet. Requests tell us what to make first. */
export default function MerchPage() {
  const [requested, setRequested] = useState<string[]>([]);
  useEffect(() => setRequested(loadRequested()), []);

  function markRequested(id: string) {
    const next = Array.from(new Set([...requested, id]));
    setRequested(next);
    try {
      localStorage.setItem(REQUESTED_KEY, JSON.stringify(next));
    } catch {}
  }

  return (
    <div className="min-h-screen">
      <PageHero
        eyebrow="Merch"
        title={<>Gear for <span className="text-brand-emphasis">curious minds.</span></>}
        subtitle="Notebooks, cards and tees for people who like to understand how things work. Nothing is on sale yet. Request what you'd like and we'll make the most-wanted items first."
        compact
      />
      <main className="container mx-auto max-w-6xl px-4 py-12">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {MERCH.map((item) => (
            <MerchCard
              key={item.id}
              item={item}
              requested={requested.includes(item.id)}
              onRequested={() => markRequested(item.id)}
            />
          ))}
        </div>
        <p className="mx-auto mt-10 max-w-2xl text-center text-sm text-muted-foreground">
          Photos are design previews; the final products may look slightly different. Requesting is free and doesn't commit you to buy. We'll only email you about the items you request.
          Under 13? Ask a parent to request for you.
        </p>
      </main>
      <Footer />
    </div>
  );
}
