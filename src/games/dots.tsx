/** Colour dots shared by the games that need a few symbols apart: each has its own colour AND its own mark inside, so they stay apart without colour vision. */
export const DOTS = [
  { fill: "#ec6a5e", edge: "#c8473b", ink: "#fff", mark: <path d="M50 27 73 68H27z" /> },
  { fill: "#5b8def", edge: "#3967cb", ink: "#fff", mark: <rect x="32" y="32" width="36" height="36" rx="4" /> },
  { fill: "#f4c542", edge: "#d19e17", ink: "#6b4f00", mark: <path d="M50 24 76 50 50 76 24 50z" /> },
  { fill: "#52bd83", edge: "#2f995f", ink: "#fff", mark: <path d="M42 27h16v15h15v16H58v15H42V58H27V42h15z" /> },
  { fill: "#a577e0", edge: "#7e4fbf", ink: "#fff", mark: <circle cx="50" cy="50" r="17" fill="none" stroke-width="9" /> },
  { fill: "#f28c38", edge: "#cb6916", ink: "#fff", mark: <><rect x="27" y="34" width="46" height="10" rx="5" /><rect x="27" y="56" width="46" height="10" rx="5" /></> },
  { fill: "#ea7db2", edge: "#c45a90", ink: "#fff", mark: <path d="M50 23 57.500 41.500 77 43 62 56 66.500 75 50 64.500 33.500 75 38 56 23 43 42.500 41.500z" /> },
  { fill: "#38b7c4", edge: "#1f95a2", ink: "#fff", mark: <path d="M33 33 67 67M67 33 33 67" fill="none" stroke-width="10" stroke-linecap="round" /> },
];

/** Dot number `i` (0-based, below DOTS.length), sized by CSS through `class`. */
export function Dot({ i, class: cls }: { i: number; class?: string }) {
  const d = DOTS[i];
  return (
    <svg class={cls} viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="44" fill={d.fill} stroke={d.edge} stroke-width="5" />
      <g fill={d.ink} stroke={d.ink}>{d.mark}</g>
    </svg>
  );
}
