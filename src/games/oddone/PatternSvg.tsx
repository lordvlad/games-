import { PALETTE, regions, SHAPES, SLOT, type Pt, type Tile } from "./patterns";

const pts = (poly: readonly Pt[]) => poly.map(([x, y]) => `${x.toFixed(3)},${y.toFixed(3)}`).join(" ");

/** One figure tile. The same geometry (`regions`, `SHAPES`) that the generator checks is what gets drawn. */
export function PatternSvg({ tile, marksOn }: { tile: Tile; marksOn: boolean }) {
  const color = PALETTE[tile.color];
  const shape = SHAPES[tile.shape];
  return (
    <svg class="figure" viewBox="-1.3 -1.3 2.6 2.6" aria-hidden="true">
      <g transform={marksOn ? "translate(0 -0.2) scale(0.82)" : undefined}>
        <g transform={`scale(${tile.size}) rotate(${tile.alpha})`}>
          <polygon points={pts(shape.poly)} fill="#fff" stroke={color} stroke-width="0.09" stroke-linejoin="round" stroke-dasharray={tile.line ? "0.22 0.16" : undefined} />
          <g transform={`rotate(${tile.k * SLOT(tile.shape)}) scale(${tile.m ? -1 : 1} 1)`}>
            {regions(tile.shape, tile.fill).map((r, i) => (
              <polygon key={i} points={pts(r)} fill={color} stroke={color} stroke-width="0.03" stroke-linejoin="round" />
            ))}
          </g>
        </g>
      </g>
      {marksOn &&
        Array.from({ length: tile.marks }, (_, i) => <circle key={i} cx={(i - (tile.marks - 1) / 2) * 0.3} cy={1.14} r={0.09} fill="#5b668f" />)}
    </svg>
  );
}
