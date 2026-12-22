import { Fragment } from "react";

/**
 * Problem text the way a textbook prints it: 3/4 as a stacked fraction, and a
 * "?" that stands for a missing number as an empty box to fill in.
 */
// No lookbehind: older iPads can't read it.
const TOKEN = /([−-]?(?:[\dx]+|\?)\/(?:[\dx]+|\?))|(^|[\s:(=])\?(?=[\s:),]|$)/g;

const Blank = () => <span className="mx-0.5 inline-block h-7 w-10 rounded-control border border-current align-middle opacity-60" role="img" aria-label="blank" />;

function Fraction({ text }: { text: string }) {
  const minus = /^[−-]/.test(text);
  const [n, d] = text.replace(/^[−-]/, "").split("/");
  const side = (x: string) => (x === "?" ? <Blank /> : x);
  return (
    <span className="mx-0.5 inline-flex items-center align-middle" role="img" aria-label={text}>
      {minus && "−"}
      <span className="inline-flex flex-col items-center text-center text-[0.9em] leading-tight" aria-hidden>
        <span className="px-1">{side(n)}</span>
        <span className="border-t border-current px-1">{side(d)}</span>
      </span>
    </span>
  );
}

export default function MathText({ children }: { children: string }) {
  const out: React.ReactNode[] = [];
  let last = 0;
  for (const m of Array.from(children.matchAll(TOKEN))) {
    out.push(children.slice(last, m.index) + (m[2] ?? ""), m[1] ? <Fraction text={m[1]} /> : <Blank />);
    last = m.index! + m[0].length;
  }
  out.push(children.slice(last));
  return <>{out.map((x, i) => <Fragment key={i}>{x}</Fragment>)}</>;
}
