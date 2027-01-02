"use client";

import {
  useEffect,
  useLayoutEffect,
  useRef,
  useSyncExternalStore,
} from "react";
import {
  SEASONS,
  seasonOf,
  seasonOfMonth,
  type Season,
} from "@/lib/student/season";
import { useAmbience } from "./event-ambience";
import { useThemeMode } from "./usePosterPalette";
import { FESTIVALS, WEATHERS } from "./season/mood";
import { holdSky, setSky, TALL } from "./season/stage";
import "./season/pictures.css";
import "./season-sky.css";

/** How long one season, or day and night, takes to give way to the next. */
const SEASON_FADE_MS = 1500;
const THEME_FADE_MS = 1000;

const PICK_EVENT = "ems:season-pick";
const DEV = process.env.NODE_ENV !== "production";

/** Dev only: look at every season, weather and festival (and "today"). */
function DevSeasonPicker({ current }: { current: Season }) {
  const pick = (value: Season | null) => {
    if (value) window.localStorage.setItem("ems:season", value);
    else {
      window.localStorage.removeItem("ems:season");
      window.localStorage.removeItem("ems:mood");
    }
    window.dispatchEvent(new Event(PICK_EVENT));
  };
  return (
    <div
      className="st-season-dev"
      role="group"
      aria-label="Preview season (dev only)"
    >
      {SEASONS.map((n) => (
        <button
          key={n}
          type="button"
          data-active={current === n}
          onClick={() => pick(n)}
        >
          {n}
        </button>
      ))}
      <button type="button" onClick={() => pick(null)}>
        today
      </button>
      {[...WEATHERS, ...FESTIVALS].map((n) => (
        <button
          key={n}
          type="button"
          onClick={() => {
            window.localStorage.setItem("ems:mood", n);
            window.dispatchEvent(new Event(PICK_EVENT));
          }}
        >
          {n}
        </button>
      ))}
    </div>
  );
}

/**
 * Today's season. A `localStorage["ems:season"]` value wins outside
 * production, so every season can be looked at without waiting for the month.
 */
function currentSeason(): Season {
  if (DEV) {
    try {
      const forced = window.localStorage.getItem("ems:season");
      const hit = SEASONS.find((s) => s === forced);
      if (hit) return hit;
    } catch {
      /* storage blocked: use the date */
    }
  }
  return seasonOf();
}

/** A tab left open over midnight, or opened again later, looks again. */
function watchSeason(notify: () => void) {
  window.addEventListener(PICK_EVENT, notify);
  document.addEventListener("visibilitychange", notify);
  return () => {
    window.removeEventListener(PICK_EVENT, notify);
    document.removeEventListener("visibilitychange", notify);
  };
}

function watchTab(notify: () => void) {
  document.addEventListener("visibilitychange", notify);
  return () => document.removeEventListener("visibilitychange", notify);
}
const tabHidden = () => document.hidden;

/**
 * Most pages are built once and served for months, so the season written into
 * them can be an old one. This runs while the browser is still reading the
 * page and puts today's season in (or the dev picker's), so the wrong picture
 * is never seen, nor downloaded. The bars get their see-through look at the
 * same moment. India is five and a half hours ahead of UTC.
 */
const SEASON_BY_MONTH = Array.from({ length: 12 }, (_, i) =>
  seasonOfMonth(i + 1)
);
const SET_SEASON = `(function(){
  var s=${JSON.stringify(SEASON_BY_MONTH)}[new Date(Date.now()+198e5).getUTCMonth()];
  ${DEV ? `try{var f=localStorage.getItem("ems:season");if(${JSON.stringify(SEASONS)}.indexOf(f)>-1)s=f}catch(e){}` : ""}
  document.currentScript.parentNode.setAttribute("data-season",s);
  document.documentElement.setAttribute("data-season-sky","");
})()`;

/** False while React takes over the server's page, true from then on. */
const nothing = () => () => {};
function useArrived() {
  return useSyncExternalStore(
    nothing,
    () => true,
    () => false
  );
}

function useMedia(query: string) {
  return useSyncExternalStore(
    (notify) => {
      const media = window.matchMedia(query);
      media.addEventListener("change", notify);
      return () => media.removeEventListener("change", notify);
    },
    () => window.matchMedia(query).matches,
    () => false
  );
}

/**
 * The season behind the site: one lake through the year, a painting for each
 * season by day (light theme) and by night (dark theme). See season/scenes.ts
 * for the pictures and season/stage.ts for how they are put on screen.
 *
 * The picture is plain CSS (season/pictures.css) and is there from the first
 * paint. On computers it then starts to move (petals, water, mist, snow). It
 * keeps still on phones, under reduced motion, while the tab is hidden and when
 * nobody has touched the computer for a while, and steps aside when an event
 * page draws its own sky.
 *
 * `calm` is for screens people work in (club workspace, sign-in): the still
 * picture under a heavier veil. `full` is for pages whose content runs from
 * wall to wall: the sides of the picture are toned down behind it.
 */
export function SeasonSky({
  calm = false,
  full = false,
}: {
  calm?: boolean;
  full?: boolean;
}) {
  const season = useSyncExternalStore(watchSeason, currentSeason, seasonOf);
  const mode = useThemeMode();
  const reduced = useMedia("(prefers-reduced-motion: reduce)");
  // Upright or on its side.
  const phone = useMedia("(max-width: 760px), (max-height: 480px)");
  const tall = useMedia(TALL);
  const hidden = useSyncExternalStore(watchTab, tabHidden, () => false);
  const arrived = useArrived();
  const eventSky = useAmbience() !== null;
  const holder = useRef<HTMLDivElement>(null);
  const lastSeason = useRef(season);

  useLayoutEffect(() => holdSky(holder.current!), []);

  // React leaves alone what the server sent, even if it is out of date.
  useLayoutEffect(() => {
    holder.current!.dataset.season = season;
  }, [season]);

  const wide = !phone && !tall;
  const moving = wide && !calm && !reduced && !hidden && !eventSky;
  useLayoutEffect(() => {
    // Theme and screen are only guesses until the page has arrived.
    if (!arrived) return;
    const turned = lastSeason.current !== season;
    lastSeason.current = season;
    const fade = turned ? SEASON_FADE_MS : THEME_FADE_MS;
    setSky({
      name: `${season}-${mode}`,
      moving,
      wide,
      fade: reduced ? 0 : fade,
    });
    // `full` changes the haze (season-sky.css), which the moving sky must hear of.
  }, [arrived, season, mode, moving, wide, reduced, full]);

  // Tells the top bar and sidebar (season-sky.css) to let the sky run under them.
  useEffect(() => {
    if (eventSky) return;
    const root = document.documentElement;
    root.setAttribute("data-season-sky", "");
    return () => root.removeAttribute("data-season-sky");
  }, [eventSky]);

  return (
    <>
      {DEV && <DevSeasonPicker current={season} />}
      <div
        ref={holder}
        className="st-season"
        data-hidden={eventSky}
        data-season={season}
        data-calm={calm}
        data-full={full}
        aria-hidden="true"
        suppressHydrationWarning
      >
        {!arrived && (
          <script
            dangerouslySetInnerHTML={{ __html: SET_SEASON }}
            suppressHydrationWarning
          />
        )}
        <div className="st-still" />
      </div>
    </>
  );
}
