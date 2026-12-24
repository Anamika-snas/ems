import { useEffect } from "react";

/**
 * Scrolls to #id when a link pointed there but the section was not on the
 * page yet (it renders after its data loads, so the browser missed it).
 */
export function useHashTarget(id: string, ready: boolean) {
  useEffect(() => {
    if (ready && window.location.hash === `#${id}`)
      document.getElementById(id)?.scrollIntoView({ block: "start" });
  }, [id, ready]);
}
