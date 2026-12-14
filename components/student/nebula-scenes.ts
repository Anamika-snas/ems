import type { Mode } from "@/lib/utils/mesh";

/** What one sky is drawn from. */
export type Spec = {
  /** Everything that changes the picture: a new id is a new scene. */
  id: string;
  /** The event (seeds the shape of the clouds). */
  key: string;
  palette: string[];
  /** The club picked the colours: draw clouds in them, in either theme. */
  themed: boolean;
  mode: Mode;
  /** Phones: one cloud layer, fewer stars. */
  lite: boolean;
  /** Portrait screens get a portrait picture. */
  tall: boolean;
};

export type Scene = {
  spec: Spec;
  /** Its clouds are drawn. */
  ready: boolean;
  /** It replaces a sky that is showing, so it fades in over it. */
  swap: boolean;
};

/**
 * The list of skies after asking for `spec`. One sky normally; two while a
 * new one (the poster's colours arrived, the theme changed) fades in over the
 * old. Returns the same list when there is nothing to change.
 */
export function lineUp(list: Scene[], spec: Spec): Scene[] {
  // Another event's sky is still fading out: wait for it to clear.
  if (list.length && list[0].spec.key !== spec.key) return list;
  const top = list[list.length - 1];
  if (top && top.spec.id === spec.id) return list;
  // Keep only what is on screen underneath; a sky still being drawn that
  // nobody wants any more is dropped.
  const showing = [...list].reverse().find((s) => s.ready);
  if (showing && showing.spec.id === spec.id) return [showing];
  return [
    ...(showing ? [showing] : []),
    { spec, ready: false, swap: !!showing },
  ];
}
