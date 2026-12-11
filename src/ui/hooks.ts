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
