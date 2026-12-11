import { Icon } from "./Icon";

/** `earned` of `total` stars; unearned ones are drawn faint. */
export function Stars({ earned, total = 3, size = 56, pop = false }: { earned: number; total?: number; size?: number; pop?: boolean }) {
  return (
    <div class="stars" role="img" aria-label={`${earned}/${total}`}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} class={`star ${i < earned ? "on" : "off"} ${pop && i < earned ? "pop" : ""}`} style={{ animationDelay: `${i * 160}ms` }}>
          <Icon name="star" size={size} />
        </span>
      ))}
    </div>
  );
}
