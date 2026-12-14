/**
 * tests/event-ambience.test.ts
 *
 * The event sky's on/off switch (components/student/event-ambience.ts): the
 * open event page turns it on, leaving turns it off.
 */

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, renderHook } from "@testing-library/react";
import {
  closeAmbience,
  getAmbience,
  openAmbience,
  subscribeAmbience,
  useAmbience,
  useEventAmbience,
} from "@/components/student/event-ambience";

const GOLD = ["hsl(42 85% 52%)", "hsl(28 80% 50%)"];
const TEAL = ["hsl(180 60% 40%)", "hsl(200 60% 45%)"];

afterEach(() => {
  closeAmbience();
});

describe("ambience store", () => {
  it("opens, re-tints and closes, telling listeners each time", () => {
    const heard = vi.fn();
    const stop = subscribeAmbience(heard);

    openAmbience("e1", GOLD);
    expect(getAmbience()).toEqual({ key: "e1", palette: GOLD, themed: false });
    expect(heard).toHaveBeenCalledTimes(1);

    // Same event, same colours (a new array): nothing to do.
    openAmbience("e1", [...GOLD]);
    expect(heard).toHaveBeenCalledTimes(1);

    openAmbience("e1", TEAL);
    expect(getAmbience()?.palette).toEqual(TEAL);
    expect(heard).toHaveBeenCalledTimes(2);

    closeAmbience("e1");
    expect(getAmbience()).toBeNull();
    expect(heard).toHaveBeenCalledTimes(3);

    // Already closed.
    closeAmbience("e1");
    expect(heard).toHaveBeenCalledTimes(3);

    stop();
    openAmbience("e2", GOLD);
    expect(heard).toHaveBeenCalledTimes(3);
  });

  it("lets only the page that is showing switch the sky off", () => {
    openAmbience("e2", GOLD);
    // The page for e1 unmounts late, after e2 has opened.
    closeAmbience("e1");
    expect(getAmbience()?.key).toBe("e2");
    closeAmbience();
    expect(getAmbience()).toBeNull();
  });

  it("keeps its own copy of the colours", () => {
    const mine = [...GOLD];
    openAmbience("e1", mine);
    mine[0] = "hsl(0 0% 0%)";
    expect(getAmbience()?.palette).toEqual(GOLD);
  });

  it("feeds useAmbience", () => {
    const { result } = renderHook(() => useAmbience());
    expect(result.current).toBeNull();
    act(() => openAmbience("e1", GOLD));
    expect(result.current).toEqual({ key: "e1", palette: GOLD, themed: false });
    act(() => closeAmbience("e1"));
    expect(result.current).toBeNull();
  });
});

describe("useEventAmbience (the event page's trigger)", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  type Props = { id: string | null; palette: string[]; settled: boolean };
  const mount = (props: Props) =>
    renderHook((p: Props) => useEventAmbience(p.id, p.palette, p.settled), {
      initialProps: props,
    });

  it("stays off until the event is known and its colours have settled", () => {
    const page = mount({ id: null, palette: GOLD, settled: true });
    expect(getAmbience()).toBeNull();

    page.rerender({ id: "e1", palette: GOLD, settled: false });
    expect(getAmbience()).toBeNull();

    page.rerender({ id: "e1", palette: TEAL, settled: true });
    expect(getAmbience()).toEqual({ key: "e1", palette: TEAL, themed: false });
  });

  it("does not wait for ever on a slow poster, then re-tints when it lands", () => {
    const page = mount({ id: "e1", palette: GOLD, settled: false });
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(getAmbience()).toBeNull();
    act(() => {
      vi.advanceTimersByTime(400);
    });
    expect(getAmbience()).toEqual({ key: "e1", palette: GOLD, themed: false });

    page.rerender({ id: "e1", palette: TEAL, settled: true });
    expect(getAmbience()).toEqual({ key: "e1", palette: TEAL, themed: false });
  });

  it("closes when the page goes", () => {
    const page = mount({ id: "e1", palette: GOLD, settled: true });
    expect(getAmbience()?.key).toBe("e1");
    page.unmount();
    expect(getAmbience()).toBeNull();
  });

  it("moves to the next event without leaving the old sky on", () => {
    const page = mount({ id: "e1", palette: GOLD, settled: true });
    // Another event, colours not read yet: the old sky must not linger.
    page.rerender({ id: "e2", palette: TEAL, settled: false });
    expect(getAmbience()).toBeNull();
    page.rerender({ id: "e2", palette: TEAL, settled: true });
    expect(getAmbience()).toEqual({ key: "e2", palette: TEAL, themed: false });
  });
});
