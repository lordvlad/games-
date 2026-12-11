import { useEffect, useLayoutEffect, useRef, useState } from "preact/hooks";

/** Live content size of an element; re-measures on every resize so layouts follow the window. */
export function useSize<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, size] as const;
}

const ROUTE_EVENT = "routechange";
const readRoute = () => location.hash.replace(/^#\/?/, "");

/** The part of location.hash after "#/", e.g. "g/memory". */
export function useRoute() {
  const [route, setRoute] = useState(readRoute);
  useEffect(() => {
    const on = () => setRoute(readRoute());
    addEventListener("popstate", on);
    addEventListener(ROUTE_EVENT, on);
    return () => {
      removeEventListener("popstate", on);
      removeEventListener(ROUTE_EVENT, on);
    };
  }, []);
  return route;
}

/** Navigates forward (a history entry, so the browser/Android back button returns here). */
export function go(route: string) {
  history.pushState({ nav: true }, "", "#/" + route);
  dispatchEvent(new Event(ROUTE_EVENT));
}

/** Leaves the current screen: back if we navigated here ourselves, else straight to the home route. */
export function goBack() {
  if (history.state?.nav) history.back();
  else {
    history.replaceState(null, "", "#/");
    dispatchEvent(new Event(ROUTE_EVENT));
  }
}

/** Stopwatch of active time: pauses while the page is hidden, so a phone left in a pocket does not count as playing. */
export function useStopwatch() {
  const w = useRef({ acc: 0, since: document.hidden ? null : performance.now() as number | null });
  useEffect(() => {
    const on = () => {
      const s = w.current;
      if (document.hidden && s.since !== null) {
        s.acc += performance.now() - s.since;
        s.since = null;
      } else if (!document.hidden && s.since === null) s.since = performance.now();
    };
    document.addEventListener("visibilitychange", on);
    return () => document.removeEventListener("visibilitychange", on);
  }, []);
  return useRef({
    read: () => w.current.acc + (w.current.since === null ? 0 : performance.now() - w.current.since),
    reset: () => {
      w.current = { acc: 0, since: document.hidden ? null : performance.now() };
    },
  }).current;
}
