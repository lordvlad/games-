import type { ComponentChildren } from "preact";
import { useMemo, useRef } from "preact/hooks";
import type { Dictionary, Scene } from "../../oddone-engine";
import { darken, FRAME, ink, layoutScene, type DrawItem, type Geometry, type SceneLayout, type XY } from "./scene-layout";

let counter = 0;

const EMOJI_FONT = '"Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji","Twemoji Mozilla",sans-serif';
/** Share of the extent taken by the emoji's font size. */
const EMOJI_SIZE = 0.82;
/** Stripes: period and width in frame units (a stripe is wider than 4% of the option). */
const STRIPE_PERIOD = 9;
const STRIPE_WIDTH = 4.6;
/** Duotone: dark parts of the artwork become a dark shade of the colour (the darker the colour, the darker the shade); contrast stretch of the luminance. */
const DARK_BASE = 0.1;
const DARK_SPAN = 0.2;
const GAIN = 1.45;
/** Light colours lean toward the colour itself, dark ones toward the shade. */
const OFFSET_BASE = -0.2;
const OFFSET_LUM = 0.45;

const hexRgb = (hex: string): [number, number, number] => {
  const n = Number.parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

/** A tint this light would vanish on the white tile: the artwork gets a thin darker rim. */
const isLight = (hex: string): boolean => {
  const [r, g, b] = hexRgb(hex);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.78;
};
const RIM = 0.9;
const HALO = 1.1;

/** feColorMatrix values: luminance of the artwork mapped from a dark shade of the colour to the colour; alpha untouched. */
function duotoneMatrix(hex: string): string {
  const [r, g, b] = hexRgb(hex);
  const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  const dark = DARK_BASE + DARK_SPAN * lum;
  const offset = OFFSET_BASE + OFFSET_LUM * lum;
  const row = (c: number): string => {
    const d = c * dark;
    const a = (c - d) * GAIN;
    return `${(a * 0.2126).toFixed(4)} ${(a * 0.7152).toFixed(4)} ${(a * 0.0722).toFixed(4)} 0 ${(d + (c - d) * offset).toFixed(4)}`;
  };
  return `${row(r)} ${row(g)} ${row(b)} 0 0 0 1 0`;
}

const idPart = (hex: string): string => hex.slice(1);

/** Colours the items need patterns and filters for. */
function resources(layout: SceneLayout): { stripes: string[]; tints: { hex: string; halo: boolean }[] } {
  const stripes = new Set<string>();
  const tints = new Map<string, { hex: string; halo: boolean }>();
  for (const it of layout.items) {
    const hex = it.colour ?? ink;
    if (it.kind === "pictogram") {
      if (it.tint === "duotone") tints.set(`${hex}${it.halo ? "h" : ""}`, { hex, halo: it.halo });
    } else if (it.fill === "striped") stripes.add(hex);
  }
  return { stripes: [...stripes], tints: [...tints.values()] };
}

/** One closed outline of a geometry in element coordinates. */
function Outline({ g, ...p }: { g: Geometry } & Record<string, unknown>) {
  if (g.type === "circle") return <circle r={g.r} {...p} />;
  if (g.type === "rect") return <rect x={-g.half} y={-g.half} width={g.half * 2} height={g.half * 2} rx={g.radius} {...p} />;
  return <polygon points={g.points.map(([x, y]) => `${x},${y}`).join(" ")} stroke-linejoin="round" {...p} />;
}

const pts = (poly: XY[]): string => poly.map(([x, y]) => `${x},${y}`).join(" ");

/** Shape, swatch or split shape: white halo, edge underlay, fill and outline. */
function Figure({ it, uid }: { it: DrawItem; uid: number }) {
  const col = it.colour ?? ink;
  const edgeW = it.extent * 0.04;
  const sw = it.fill === "striped" ? it.extent * 0.05 : it.stroke;
  const paint = it.fill === "striped" ? `url(#s${uid}-${idPart(col)})` : col;
  const layers: ComponentChildren[] = [];
  const poly = (p: Record<string, unknown>, key: string) => (it.geometry ? <Outline key={key} g={it.geometry} {...p} /> : null);
  if (it.halo) layers.push(poly({ fill: "#fff", stroke: "#fff", "stroke-width": 3 }, "halo"));
  if (it.split) {
    const sp = it.split;
    const regions = sp.regions;
    if (it.edge) for (const [i, r] of regions.entries()) layers.push(<polygon key={`e${i}`} points={pts(r)} fill="none" stroke={it.edge} stroke-width={it.stroke + edgeW} stroke-linejoin="round" />);
    for (const [i, r] of regions.entries()) {
      const shaded = i === sp.shaded;
      layers.push(<polygon key={`r${i}`} points={pts(r)} fill={shaded ? (it.fill === "striped" ? paint : col) : "#fff"} stroke={col} stroke-width={it.stroke} stroke-linejoin="round" />);
    }
    layers.push(<line key="cut" x1={sp.cut[0][0]} y1={sp.cut[0][1]} x2={sp.cut[1][0]} y2={sp.cut[1][1]} stroke={col} stroke-width={it.stroke} stroke-linecap="round" />);
  } else if (it.fill === "solid") {
    layers.push(poly({ fill: col, ...(it.edge ? { stroke: it.edge, "stroke-width": edgeW } : {}) }, "solid"));
  } else {
    if (it.edge) layers.push(poly({ fill: it.fill === "outline" ? "#fff" : "none", stroke: it.edge, "stroke-width": sw + edgeW }, "edge"));
    layers.push(poly({ fill: it.fill === "outline" ? (it.edge ? "none" : "#fff") : paint, stroke: col, "stroke-width": sw }, "main"));
  }
  return <>{layers}</>;
}

function Item({ it, uid }: { it: DrawItem; uid: number }) {
  const transform = `translate(${it.cx} ${it.cy})${it.turn ? ` rotate(${it.turn})` : ""}${it.mirror ? " scale(-1 1)" : ""}`;
  if (it.text !== null) {
    // a word is text: one size for all short words, a palette colour (or the neutral ink); a very light colour gets a thin darker rim
    const rim = it.colour !== null && isLight(it.colour);
    return (
      <g transform={`translate(${it.cx} ${it.cy})`}>
        <text
          text-anchor="middle"
          dominant-baseline="central"
          font-size={it.fontSize}
          font-weight="700"
          fill={it.colour ?? ink}
          {...(rim ? { stroke: darken(it.colour as string), "stroke-width": it.fontSize * 0.04, "paint-order": "stroke", "stroke-linejoin": "round" } : {})}
        >
          {it.text}
        </text>
      </g>
    );
  }
  if (it.kind === "pictogram") {
    const filter = it.tint === "duotone" ? `url(#t${uid}-${idPart(it.colour ?? ink)}${it.halo ? "h" : ""})` : undefined;
    return (
      <g transform={transform}>
        <text
          text-anchor="middle"
          dominant-baseline="central"
          font-size={it.extent * EMOJI_SIZE}
          font-family={EMOJI_FONT}
          filter={filter}
        >
          {it.emoji}
        </text>
      </g>
    );
  }
  return (
    <g transform={transform}>
      <Figure it={it} uid={uid} />
    </g>
  );
}

/**
 * One option of an odd-one-out puzzle as an SVG in a 100 x 100 frame with a transparent background (the tile supplies the
 * white). Fill the tile with it (`width: 100%; height: 100%`); without `label` it is hidden from screen readers (the tile
 * carries the description), with `label` it is an image with that name.
 */
export function SceneSvg({ scene, dict, label }: { scene: Scene; dict: Dictionary; label?: string }) {
  const uidRef = useRef(0);
  if (uidRef.current === 0) uidRef.current = ++counter;
  const uid = uidRef.current;
  const layout = useMemo(() => layoutScene(scene, dict), [scene, dict]);
  const res = useMemo(() => resources(layout), [layout]);
  const a11y = label ? { role: "img" as const, "aria-label": label } : { "aria-hidden": "true" as const };
  return (
    <svg viewBox={`0 0 ${FRAME} ${FRAME}`} class="scene" {...a11y}>
      <defs>
        {res.stripes.map((hex) => (
          <pattern key={hex} id={`s${uid}-${idPart(hex)}`} patternUnits="userSpaceOnUse" width={STRIPE_PERIOD} height={STRIPE_PERIOD} patternTransform="rotate(45)">
            <rect width={STRIPE_PERIOD} height={STRIPE_PERIOD} fill="#fff" />
            <rect width={STRIPE_PERIOD} height={STRIPE_WIDTH} fill={hex} />
          </pattern>
        ))}
        {res.tints.map(({ hex, halo }) => (
          <filter key={hex + halo} id={`t${uid}-${idPart(hex)}${halo ? "h" : ""}`} x="-30%" y="-30%" width="160%" height="160%" color-interpolation-filters="sRGB">
            <feColorMatrix in="SourceGraphic" type="matrix" values={duotoneMatrix(hex)} result="duo" />
            {halo && (
              <>
                <feMorphology in="SourceAlpha" operator="dilate" radius={HALO + (isLight(hex) ? RIM : 0)} result="growWhite" />
                <feFlood flood-color="#fff" result="white" />
                <feComposite in="white" in2="growWhite" operator="in" result="halo" />
              </>
            )}
            {isLight(hex) && (
              <>
                <feMorphology in="SourceAlpha" operator="dilate" radius={RIM} result="growRim" />
                <feFlood flood-color={darken(hex)} result="rimColour" />
                <feComposite in="rimColour" in2="growRim" operator="in" result="rim" />
              </>
            )}
            {halo || isLight(hex) ? (
              <feMerge>
                {halo && <feMergeNode in="halo" />}
                {isLight(hex) && <feMergeNode in="rim" />}
                <feMergeNode in="duo" />
              </feMerge>
            ) : null}
          </filter>
        ))}
      </defs>
      {layout.lines.map((l, i) => (
        <line key={i} x1={l.x1} y1={l.y1} x2={l.x2} y2={l.y2} stroke={ink} stroke-width={layout.lineWidth} stroke-linecap="round" />
      ))}
      {layout.items.map((it) => (
        <Item key={it.index} it={it} uid={uid} />
      ))}
    </svg>
  );
}
