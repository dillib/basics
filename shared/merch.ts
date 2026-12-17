/**
 * The merch catalog (/merch). Nothing is for sale yet: every item collects
 * requests so we can see what people want before ordering stock.
 *
 * To change an item's badge, edit its `status`. Only mark something
 * "sold_out" once it has actually sold out; until then use "coming_soon".
 */

export type MerchStatus = "coming_soon" | "sold_out";

export const ADULT_SIZES = ["XS", "S", "M", "L", "XL", "XXL"] as const;
export const KID_SIZES = ["Kids XS (4-5)", "Kids S (6-7)", "Kids M (8-9)", "Kids L (10-12)", "Kids XL (13-14)"] as const;

export interface MerchItem {
  id: string;
  name: string;
  blurb: string;
  details: string[];
  status: MerchStatus;
  /** Icon key, mapped to an icon on the page. */
  icon: "notebook" | "shirt" | "baby" | "cards" | "sticker" | "coffee" | "poster" | "bag";
  sizes?: readonly string[];
  /** Product preview photo (a design mockup until the item exists). */
  image: string;
}

export const MERCH: MerchItem[] = [
  {
    id: "notebook",
    image: "/merch/notebook.webp",
    name: "First Principles Notebook",
    blurb: "A dot-grid notebook built for figuring things out.",
    details: ["Every page has a small Why? → Because → So prompt in the margin", "A5, 160 pages, lies flat"],
    status: "coming_soon",
    icon: "notebook",
  },
  {
    id: "big-ideas-cards",
    image: "/merch/big-ideas-cards.webp",
    name: "Big Ideas Card Deck",
    blurb: "52 cards, one big idea each, explained from the ground up.",
    details: ["Gravity, money, vaccines, the internet and more", "A question on the back to talk about"],
    status: "coming_soon",
    icon: "cards",
  },
  {
    id: "ask-why-tee",
    image: "/merch/ask-why-tee.webp",
    name: "Ask Why Tee",
    blurb: "A soft tee for people who don't stop at the first answer.",
    details: ["100% cotton", "Adult sizes"],
    status: "coming_soon",
    icon: "shirt",
    sizes: ADULT_SIZES,
  },
  {
    id: "little-thinker-tee",
    image: "/merch/little-thinker-tee.webp",
    name: "Little Thinker Kids Tee",
    blurb: "For curious kids who ask how everything works.",
    details: ["100% cotton", "Kids sizes"],
    status: "coming_soon",
    icon: "baby",
    sizes: KID_SIZES,
  },
  {
    id: "sticker-pack",
    image: "/merch/sticker-pack.webp",
    name: "Concept Sticker Pack",
    blurb: "12 stickers for laptops, notebooks and water bottles.",
    details: ["Atom, gear, lightbulb, DNA, rocket and more", "Waterproof vinyl"],
    status: "coming_soon",
    icon: "sticker",
  },
  {
    id: "first-principles-poster",
    image: "/merch/first-principles-poster.webp",
    name: "How to Think from First Principles Poster",
    blurb: "The method on one page, for a classroom or desk wall.",
    details: ["Break it down, find what's true, build it back up", "18 × 24 in, matte"],
    status: "coming_soon",
    icon: "poster",
  },
  {
    id: "explain-it-mug",
    image: "/merch/explain-it-mug.webp",
    name: "Explain It Simply Mug",
    blurb: "For study sessions and long explanations.",
    details: ["11 oz ceramic", "Dishwasher safe"],
    status: "coming_soon",
    icon: "coffee",
  },
  {
    id: "tote",
    image: "/merch/tote.webp",
    name: "Understand Anything Tote",
    blurb: "A sturdy canvas tote for books and notebooks.",
    details: ["Heavy cotton canvas", "Inside pocket"],
    status: "coming_soon",
    icon: "bag",
  },
];

export const MERCH_STATUS_LABEL: Record<MerchStatus, string> = {
  coming_soon: "Coming soon",
  sold_out: "Sold out",
};

export function merchItem(id: string): MerchItem | undefined {
  return MERCH.find((m) => m.id === id);
}

export interface MerchRequestInput {
  email: string;
  item: string;
  size?: string;
}

/** Check a request against the catalog. Returns an error message, or null if valid. */
export function merchRequestError(input: { email?: unknown; item?: unknown; size?: unknown }): string | null {
  const email = typeof input.email === "string" ? input.email.trim() : "";
  if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return "Enter a valid email address.";
  const item = typeof input.item === "string" ? merchItem(input.item) : undefined;
  if (!item) return "That item isn't in the shop.";
  if (input.size !== undefined && input.size !== null && input.size !== "") {
    if (typeof input.size !== "string" || !item.sizes?.includes(input.size)) return "Pick a size from the list.";
  }
  return null;
}
