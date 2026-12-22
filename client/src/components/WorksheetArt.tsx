import type { Art } from "@shared/worksheets";

/**
 * The picture beside a worksheet problem, drawn from its data
 * (shared/worksheets-data/core.ts). Lines use the text colour and shading uses
 * gold, so pictures read on screen, in dark mode and in black and white print.
 */
const GOLD = "hsl(var(--gold))";
const line = { stroke: "currentColor", strokeWidth: 1.5, fill: "none", strokeLinecap: "round", strokeLinejoin: "round" } as const;
const text = { fill: "currentColor", fontSize: 13, textAnchor: "middle", dominantBaseline: "central" } as const;

function Svg({ w, h, max, children }: { w: number; h: number; max?: number; children: React.ReactNode }) {
  return <svg viewBox={`0 0 ${w} ${h}`} width={w} height={h} className="h-auto max-w-full" style={max ? { maxWidth: max } : undefined} aria-hidden focusable="false">{children}</svg>;
}

const polygon = (cx: number, cy: number, r: number, n: number, turn = -90) =>
  Array.from({ length: n }, (_, i) => { const a = ((turn + (360 / n) * i) * Math.PI) / 180; return `${cx + r * Math.cos(a)},${cy + r * Math.sin(a)}`; }).join(" ");
const star = (cx: number, cy: number, r: number) =>
  Array.from({ length: 10 }, (_, i) => { const a = ((-90 + 36 * i) * Math.PI) / 180, k = i % 2 ? r * 0.45 : r; return `${cx + k * Math.cos(a)},${cy + k * Math.sin(a)}`; }).join(" ");

function Thing({ shape, x, y, r = 9, crossed }: { shape: string; x: number; y: number; r?: number; crossed?: boolean }) {
  const p = { ...line, fill: GOLD, fillOpacity: crossed ? 0.15 : 0.55 };
  return (
    <g>
      {shape === "star" ? <polygon points={star(x, y, r * 1.1)} {...p} />
        : shape === "square" ? <rect x={x - r * 0.85} y={y - r * 0.85} width={r * 1.7} height={r * 1.7} {...p} />
        : shape === "triangle" ? <polygon points={polygon(x, y + r * 0.2, r * 1.1, 3)} {...p} />
        : shape === "heart" ? <path d={`M${x} ${y + r * 0.9} C${x - r * 1.8} ${y - r * 0.3} ${x - r * 0.7} ${y - r * 1.4} ${x} ${y - r * 0.4} C${x + r * 0.7} ${y - r * 1.4} ${x + r * 1.8} ${y - r * 0.3} ${x} ${y + r * 0.9}Z`} {...p} />
        : <circle cx={x} cy={y} r={r * 0.9} {...p} />}
      {crossed && <path d={`M${x - r} ${y - r} L${x + r} ${y + r} M${x + r} ${y - r} L${x - r} ${y + r}`} {...line} strokeWidth={2} />}
    </g>
  );
}

/** Rows of five, like a ten-frame, so counting on is easy to see. */
const Things = ({ n, shape, x0 = 0, crossed = 0 }: { n: number; shape: string; x0?: number; crossed?: number }) => (
  <>{Array.from({ length: n }, (_, i) => <Thing key={i} shape={shape} x={x0 + 14 + (i % 5) * 25} y={14 + Math.floor(i / 5) * 25} crossed={i >= n - crossed} />)}</>
);
const rowsOf = (n: number) => Math.max(1, Math.ceil(n / 5));

const COIN: Record<number, { r: number; name: string }> = { 1: { r: 14, name: "1¢" }, 5: { r: 16, name: "5¢" }, 10: { r: 13, name: "10¢" }, 25: { r: 19, name: "25¢" } };

function Shape({ name }: { name: string }) {
  const p = { ...line, strokeWidth: 2, fill: GOLD, fillOpacity: 0.35 };
  switch (name) {
    case "circle": return <circle cx={50} cy={40} r={32} {...p} />;
    case "oval": return <ellipse cx={50} cy={40} rx={44} ry={26} {...p} />;
    case "square": return <rect x={20} y={10} width={60} height={60} {...p} />;
    case "rectangle": return <rect x={6} y={18} width={88} height={44} {...p} />;
    case "triangle": return <polygon points="50,8 90,72 10,72" {...p} />;
    case "pentagon": return <polygon points={polygon(50, 42, 36, 5)} {...p} />;
    case "hexagon": return <polygon points={polygon(50, 40, 36, 6, 0)} {...p} />;
    default: return <polygon points={polygon(50, 40, 34, 8, 22.5)} {...p} />;
  }
}

export default function WorksheetArt({ art: a }: { art: Art }) {
  switch (a.kind) {
    case "count":
      return <Svg w={128} h={rowsOf(a.n) * 25 + 4}><Things n={a.n} shape={a.shape} crossed={a.crossed} /></Svg>;
    case "groups": {
      const h = Math.max(rowsOf(a.a), rowsOf(a.b)) * 25 + 4, top = a.labels ? 20 : 0;
      return (
        <Svg w={296} h={h + top + 4}>
          {a.labels && <><text x={66} y={9} {...text} fontWeight={700}>A</text><text x={230} y={9} {...text} fontWeight={700}>B</text></>}
          <g transform={`translate(0 ${top})`}>
            <rect x={1} y={1} width={132} height={h} rx={10} {...line} strokeOpacity={0.35} /><rect x={163} y={1} width={132} height={h} rx={10} {...line} strokeOpacity={0.35} />
            <g transform="translate(3 2)"><Things n={a.a} shape={a.shape} /><Things n={a.b} shape={a.shape} x0={162} /></g>
            {!a.labels && <text x={148} y={h / 2} {...text} fontSize={20}>+</text>}
          </g>
        </Svg>
      );
    }
    case "shape":
      return <Svg w={100} h={80}><Shape name={a.name} /></Svg>;
    case "blocks": {
      const u = 6, flat = u * 10, gap = 8;
      const tensX = a.hundreds * (flat + gap), onesX = tensX + a.tens * (u + 5) + (a.tens ? gap : 0);
      const cell = (x: number, y: number, cols: number, rows: number, key: string) => (
        <g key={key}>
          <rect x={x} y={y} width={cols * u} height={rows * u} {...line} strokeWidth={1} fill={GOLD} fillOpacity={0.35} />
          <path d={[...Array.from({ length: cols - 1 }, (_, i) => `M${x + (i + 1) * u} ${y}v${rows * u}`), ...Array.from({ length: rows - 1 }, (_, i) => `M${x} ${y + (i + 1) * u}h${cols * u}`)].join("")} {...line} strokeWidth={0.5} />
        </g>
      );
      return (
        <Svg w={Math.max(onesX + (a.ones ? (a.ones > 5 ? 20 : 9) : 0), 40) + 2} h={flat + 2}>
          <g transform="translate(1 1)">
            {Array.from({ length: a.hundreds }, (_, i) => cell(i * (flat + gap), 0, 10, 10, `h${i}`))}
            {Array.from({ length: a.tens }, (_, i) => cell(tensX + i * (u + 5), 0, 1, 10, `t${i}`))}
            {Array.from({ length: a.ones }, (_, i) => cell(onesX + Math.floor(i / 5) * 11, flat - u - (i % 5) * 11, 1, 1, `o${i}`))}
          </g>
        </Svg>
      );
    }
    case "clock": {
      const hand = (deg: number, len: number, width: number) => { const t = ((deg - 90) * Math.PI) / 180; return <line x1={55} y1={55} x2={55 + len * Math.cos(t)} y2={55 + len * Math.sin(t)} {...line} strokeWidth={width} />; };
      return (
        <Svg w={110} h={110}>
          <circle cx={55} cy={55} r={52} {...line} strokeWidth={2} />
          {Array.from({ length: 12 }, (_, i) => { const t = ((i * 30 - 60) * Math.PI) / 180; return <text key={i} x={55 + 41 * Math.cos(t)} y={55 + 41 * Math.sin(t)} {...text} fontSize={12}>{i + 1}</text>; })}
          {Array.from({ length: 60 }, (_, i) => { const t = (i * 6 * Math.PI) / 180, k = i % 5 ? 50 : 48; return <line key={i} x1={55 + 52 * Math.cos(t)} y1={55 + 52 * Math.sin(t)} x2={55 + k * Math.cos(t)} y2={55 + k * Math.sin(t)} {...line} strokeWidth={1} />; })}
          {hand((a.h % 12) * 30 + a.m / 2, 20, 4)}{hand(a.m * 6, 32, 2)}
          <circle cx={55} cy={55} r={3} fill="currentColor" />
        </Svg>
      );
    }
    case "coins": {
      let x = 0, y = 20;
      const spots = a.coins.map((c) => { const r = COIN[c].r; if (x + 2 * r > 170) { x = 0; y += 42; } const cx = x + r + 1; x += 2 * r + 5; return { c, r, cx, y }; });
      return (
        <Svg w={172} h={y + 21}>
          {spots.map((s, i) => <g key={i}><circle cx={s.cx} cy={s.y} r={s.r} {...line} fill={GOLD} fillOpacity={s.c === 1 ? 0.55 : 0.12} /><text x={s.cx} y={s.y} {...text} fontSize={10}>{COIN[s.c].name}</text></g>)}
        </Svg>
      );
    }
    case "array":
      return <Svg w={a.cols * 18 + 2} h={a.rows * 18 + 2}>{Array.from({ length: a.rows * a.cols }, (_, i) => <circle key={i} cx={10 + (i % a.cols) * 18} cy={10 + Math.floor(i / a.cols) * 18} r={6} {...line} fill={GOLD} fillOpacity={0.55} />)}</Svg>;
    case "bars":
      return (
        <Svg w={182} h={a.bars.length * 34 - 6}>
          {a.bars.map(([n, d], b) => (
            <g key={b} transform={`translate(1 ${b * 34 + 1})`}>
              {Array.from({ length: d }, (_, i) => <rect key={i} x={(i * 180) / d} y={0} width={180 / d} height={26} {...line} fill={i < n ? GOLD : "none"} fillOpacity={0.55} />)}
            </g>
          ))}
        </Svg>
      );
    case "rect": {
      const u = Math.min(16, 150 / a.l), w = a.l * u, h = a.w * u;
      return (
        <Svg w={w + 40} h={h + 26}>
          <rect x={2} y={2} width={w} height={h} {...line} strokeWidth={2} fill={GOLD} fillOpacity={0.25} />
          {a.grid ? <path d={[...Array.from({ length: a.l - 1 }, (_, i) => `M${2 + (i + 1) * u} 2v${h}`), ...Array.from({ length: a.w - 1 }, (_, i) => `M2 ${2 + (i + 1) * u}h${w}`)].join("")} {...line} strokeWidth={1} />
            : <><text x={2 + w / 2} y={h + 15} {...text}>{a.l}</text><text x={w + 20} y={2 + h / 2} {...text}>{a.w}</text></>}
        </Svg>
      );
    }
    case "line": {
      const W = 236, X = (i: number) => 14 + (i * W) / a.parts, step = (a.to - a.from) / a.parts;
      const label = (i: number) => { const v = a.from + i * step; return v < 0 ? `−${-v}` : String(Math.round(v * 100) / 100); };
      return (
        <Svg w={W + 28} h={42}>
          <path d={`M4 14H${W + 24}`} {...line} />
          {Array.from({ length: a.parts + 1 }, (_, i) => (
            <g key={i}>
              <path d={`M${X(i)} ${i % a.parts ? 9 : 6}v${i % a.parts ? 10 : 16}`} {...line} />
              {(a.labels === "all" || i % a.parts === 0 || (a.from < 0 && a.from + i * step === 0)) && <text x={X(i)} y={33} {...text}>{label(i)}</text>}
            </g>
          ))}
          <circle cx={X(a.mark)} cy={14} r={6} fill={GOLD} stroke="currentColor" strokeWidth={1.5} />
        </Svg>
      );
    }
    case "box": {
      const k = 74 / Math.max(a.l, a.w * 0.6, a.h), l = Math.max(a.l * k, 22), h = Math.max(a.h * k, 18), d = Math.max(a.w * k * 0.5, 12);
      return (
        <Svg w={l + d + 40} h={h + d + 26}>
          <g transform={`translate(4 ${d + 3})`}>
            <path d={`M0 0L${d} ${-d}H${l + d}L${l} 0Z`} {...line} fill={GOLD} fillOpacity={0.5} />
            <path d={`M${l} 0L${l + d} ${-d}V${h - d}L${l} ${h}Z`} {...line} fill={GOLD} fillOpacity={0.3} />
            <rect width={l} height={h} {...line} fill={GOLD} fillOpacity={0.12} />
            <text x={l / 2} y={h + 12} {...text}>{a.l}</text>
            <text x={l + d / 2 + 9} y={h - d / 2 + 6} {...text}>{a.w}</text>
            <text x={l + d + 12} y={h / 2 - d} {...text}>{a.h}</text>
          </g>
        </Svg>
      );
    }
    case "right":
      return (
        <Svg w={170} h={108}>
          <path d="M34 8V84H144Z" {...line} strokeWidth={2} fill={GOLD} fillOpacity={0.2} /><path d="M34 72H46V84" {...line} />
          <text x={18} y={46} {...text}>{a.a}</text><text x={88} y={98} {...text}>{a.b}</text><text x={102} y={38} {...text}>{a.c}</text>
        </Svg>
      );
    case "circle":
      return (
        <Svg w={110} h={110}>
          <circle cx={55} cy={55} r={50} {...line} strokeWidth={2} fill={GOLD} fillOpacity={0.2} /><circle cx={55} cy={55} r={2.5} fill="currentColor" />
          <path d={a.of === "radius" ? "M55 55H105" : "M5 55H105"} {...line} /><text x={a.of === "radius" ? 80 : 55} y={43} {...text}>{a.label}</text>
        </Svg>
      );
    case "plane": {
      const n = a.hi - a.lo, u = 150 / n, X = (v: number) => 18 + (v - a.lo) * u, Y = (v: number) => 158 - (v - a.lo) * u;
      const [p, q] = a.points;
      let ends: [number, number, number, number] | null = null;
      if (a.line && q) {
        // Run the line to the edges of the grid.
        const dx = q[0] - p[0], dy = q[1] - p[1], ts = [];
        for (const [v0, dv] of [[p[0], dx], [p[1], dy]]) if (dv) ts.push(...[(a.lo - v0) / dv, (a.hi - v0) / dv]);
        const inside = ts.filter((t) => { const x = p[0] + t * dx, y = p[1] + t * dy, e = 1e-9; return x >= a.lo - e && x <= a.hi + e && y >= a.lo - e && y <= a.hi + e; });
        const t0 = Math.min(...inside), t1 = Math.max(...inside);
        ends = [X(p[0] + t0 * dx), Y(p[1] + t0 * dy), X(p[0] + t1 * dx), Y(p[1] + t1 * dy)];
      }
      return (
        <Svg w={176} h={176}>
          <path d={Array.from({ length: n + 1 }, (_, i) => `M${X(a.lo + i)} 8V158M18 ${Y(a.lo + i)}H168`).join("")} {...line} strokeWidth={0.75} strokeOpacity={0.3} />
          <path d={`M${X(Math.max(0, a.lo))} 8V158M18 ${Y(Math.max(0, a.lo))}H168`} {...line} strokeWidth={2} />
          {Array.from({ length: n + 1 }, (_, i) => a.lo + i).filter((v) => v % 2 === 0).map((v) => <g key={v}><text x={X(v)} y={168} {...text} fontSize={10}>{v}</text><text x={9} y={Y(v)} {...text} fontSize={10}>{v}</text></g>)}
          {ends && <line x1={ends[0]} y1={ends[1]} x2={ends[2]} y2={ends[3]} {...line} strokeWidth={2.5} />}
          {a.points.map(([x, y], i) => <circle key={i} cx={X(x)} cy={Y(y)} r={5} fill={GOLD} stroke="currentColor" strokeWidth={1.5} />)}
        </Svg>
      );
    }
    case "stack":
      return (
        <span className="inline-block font-mono text-lg leading-snug" aria-hidden>
          <span className="block text-right">{a.top}</span>
          <span className="flex justify-between gap-3 border-b-2 border-current"><span>{a.op}</span><span>{a.bottom}</span></span>
        </span>
      );
    case "longdiv":
      return (
        <span className="inline-flex items-start pt-7 font-mono text-lg" aria-hidden>
          <span className="px-1 pt-0.5">{a.d}</span><span className="rounded-tl-control border-l-2 border-t-2 border-current px-2 pt-0.5">{a.n}</span>
        </span>
      );
    case "angle": {
      const at = (deg: number, r: number) => { const t = (deg * Math.PI) / 180; return [90 + r * Math.cos(t), 88 - r * Math.sin(t)]; };
      const [x, y] = at(a.deg, 74), arc = (from: number, to: number, r: number) => { const [x0, y0] = at(from, r), [x1, y1] = at(to, r); return `M${x0} ${y0}A${r} ${r} 0 0 0 ${x1} ${y1}`; };
      const name = (deg: number, r: number, s: string) => { const [tx, ty] = at(deg, r); return <text x={tx} y={ty} {...text}>{s}</text>; };
      return (
        <Svg w={a.of !== 180 && a.deg <= 90 ? 100 : 180} h={96}>
          <g transform={a.of !== 180 && a.deg <= 90 ? "translate(-80 0)" : undefined}>
          <path d={a.of === 180 ? "M10 88H170" : "M90 88H170"} {...line} strokeWidth={2} />
          {a.of === 90 && <path d="M90 88V10" {...line} strokeWidth={2} />}
          <path d={`M90 88L${x} ${y}`} {...line} strokeWidth={2} />
          {a.deg === 90 && !a.of ? <path d="M104 88V74H90" {...line} /> : <path d={arc(0, a.deg, 22)} {...line} />}
          {a.of && <path d={arc(a.deg, a.of, 28)} {...line} />}
          {a.of && <>{name(a.deg / 2, 44, `${a.deg}°`)}{name((a.deg + a.of) / 2, 44, "?")}</>}
          </g>
        </Svg>
      );
    }
  }
}
