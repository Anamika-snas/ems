# Four seasons background: report

30 December 2026

This covers the shared background behind the site's pages. The backgrounds of single events were not part of the work
and look exactly as before.

![The four seasons by day and by night](overview.jpg)

## Result

- The looping stock videos are gone. The site has its own paintings now: **one lake through the year**, by day in the
  light theme and by night in the dark theme. The same small violet boat is in every picture.
- On computers the pictures move gently. Phones, people who ask for less motion, the club workspace and the sign-in
  pages get the same picture standing still.
- The background loads 65 to 96 % less than before (see [Speed](#speed)).
- All 24 event backgrounds are identical to the last pixel in both themes.
- The season still follows the date, and the season buttons in development and the theme button work as before.
- Everything is saved in the working tree on `main`. **Nothing is committed.**

## The four seasons

| Season                           | Day (light theme)                                                                  | Night (dark theme)                                                          | What moves                                                             |
| -------------------------------- | ---------------------------------------------------------------------------------- | --------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| **Spring:** renewal and serenity | [Weeping cherry over a pink morning lake, the boat moored](desktop/spring-day.jpg) | [Violet dusk, a lantern left burning by the boat](desktop/spring-night.jpg) | Branches, a few petals, water, mist                                    |
| **Summer:** radiance and energy  | [Low golden sun, a jetty, the boat out on the water](desktop/summer-day.jpg)       | [Afterglow and fireflies](desktop/summer-night.jpg)                         | Water and the light on it, grass, seeds in the sun, fireflies at night |
| **Autumn:** warmth and elegance  | [Copper trees in warm haze, the boat pulled ashore](desktop/autumn-day.jpg)        | [The same trees in the last ember of dusk](desktop/autumn-night.jpg)        | Falling leaves, mist, branches                                         |
| **Winter:** stillness and wonder | [Snowy firs and a frozen lake, the boat under snow](desktop/winter-day.jpg)        | [Moon over the peak and the ice](desktop/winter-night.jpg)                  | Snow, light on the ice, stars, thin mist                               |

The middle of every painting is quiet on purpose: that is where the text of the pages sits.

### All pictures in this folder

- `desktop/`: the student dashboard in all eight pictures, 1536 x 864 (a 1920 x 1080 screen at 125 % scaling)
- `phone/`: the same page at 390 x 844; every picture was composed again for the upright shape
- `pages/`: home, events, clubs, calendar, teams, club workspace and sign-in
- `paintings/`: the eight pictures alone, without a page in front of them
- `overview.jpg`, `overview-phone.jpg`: everything on one sheet
- `before-after.jpg`: the old videos next to the new pictures
- `event-backgrounds-dark.jpg`, `event-backgrounds-light.jpg`: every event background before and after

The dashboard, teams page and club workspace show made-up sample data; no real account was used. The season buttons
that exist only in development were hidden.

## Speed

Why the old background was slow: every season was a full-screen video that played as long as the page was open. The
browser had to download 0.8 to 3.6 MB, decode it without a break, and play two videos at once whenever the theme or the
season changed.

**Download for the background, first visit** (counted at the server, everything included; nothing is loaded again on
the next page or after a reload):

|               | Before   | After  | Less |
| ------------- | -------- | ------ | ---- |
| Spring, day   | 1,225 KB | 249 KB | 80 % |
| Spring, night | 2,029 KB | 222 KB | 89 % |
| Summer, day   | 3,611 KB | 136 KB | 96 % |
| Summer, night | 2,983 KB | 122 KB | 96 % |
| Autumn, day   | 877 KB   | 292 KB | 67 % |
| Autumn, night | 778 KB   | 276 KB | 65 % |
| Winter, day   | 1,335 KB | 138 KB | 90 % |
| Winter, night | 2,457 KB | 131 KB | 95 % |

Phones load one picture of 40 to 85 KB. That is more than before (16 to 29 KB), because they used to get a blurred
frame of the video. The code for the moving picture adds about 20 KB to a first visit.

**While the page is open** (production builds, old and new in turns, three rounds, middle value):

|                                          | `/student`, dark | `/events`, dark | `/discover`, light | `/clubs`, light |
| ---------------------------------------- | ---------------- | --------------- | ------------------ | --------------- |
| Processor (100 % is one core)            | 11.1 → 10.4 %    | 16.6 → 14.8 %   | 11.2 → 10.4 %      | 11.9 → 10.9 %   |
| Graphics chip, drawing                   | 12.1 → 12.0 %    | 14.8 → 15.3 %   | 11.6 → 11.0 %      | 12.6 → 11.8 %   |
| Graphics chip, video decoding            | 6.4 → 0 %        | 5.7 → 0 %       | 11.1 → 0 %         | 11.3 → 0 %      |
| Graphics memory                          | 179 → 145 MB     | 229 → 195 MB    | 169 → 135 MB       | 176 → 138 MB    |
| Longest freeze when the theme is changed | 73 → 18 ms       | 51 → 24 ms      | 43 → 26 ms         | 27 → 25 ms      |

Scrolling `/events` runs at 159.5 frames a second on this 165 Hz screen (158.0 before); the longest single frame went
from 24.6 to 20.2 ms.

In plain words: far less to download, no video decoding, about 35 MB less graphics memory and shorter freezes.
Processor load is a little lower. The drawing work of the graphics chip is about the same as before while the picture
moves, and zero when it rests: in a hidden tab, on event pages, and after 90 seconds without mouse, scrolling or keys.

**The background is drawn 24 times a second, not 60.** This is a choice. The browser has to put the whole page together
again for every new background picture, and everything in it moves so slowly (two pixels a step at most) that more
pictures would cost power without looking smoother. The page itself, scrolling and buttons run at the full rate of the
screen. The number is `rate` in [sky-worker.ts](../../components/student/season/sky-worker.ts).

Measured in Chrome on a Core i9-13900H with Intel UHD graphics, 1920 x 1080, 165 Hz. The table was made just before the
last small change to the haze (one more multiplication in the drawing code), which was not measured again.

## Event backgrounds

Every event page of the site was photographed before the first change and again with the finished code, with the page
content hidden so that only the background shows. **24 events in both themes: all 48 pictures are identical to the last
pixel** ([dark](event-backgrounds-dark.jpg), [light](event-backgrounds-light.jpg)).

- The 15 files behind the event backgrounds and the landing page have the same checksum as before: `EventAmbience.tsx`,
  `event-ambience.ts`, `NebulaLayer.tsx`, `NebulaLive.tsx`, `nebula-scenes.ts`, `EventPage.tsx`, `student.css`,
  `usePosterPalette.ts`, `nebula.ts`, `mesh.ts`, `palette.ts`, `light-clouds.png`, `hero-art.css`, `stage.css`,
  `landing.css`.
- When an event opens, its own background takes over and the season stops drawing. When you leave, the season is back
  at once. Tested in both themes.

In the order of the sheets:

1. zenith
2. Workshop Carnival
3. HackFest 2025
4. Cybersecurity Summit
5. AI Workshop Series
6. Web Development Bootcamp
7. IIC Speaker Series: Startup Ecosystem
8. Workshop on AI and I4.0 Tools for Innovators and Entrepreneurs
9. Boot camp on Problem Solving/Ideation
10. Session on Achieving Problem-Solution Fit
11. Inter-Institutional Hackathon
12. Engineer's Day
13. Institution's Innovation Day
14. National Entrepreneurship Day
15. IP Awareness and Patent Filing Workshops
16. Sponsored/Seed Grant Proposal Writing Workshops
17. Faculty & Student R&D Orientation Program
18. Intra-Institutional Innovation Challenge
19. Inter/Intra Institutional Hackathon/Idea Challenge
20. IPR Basics for Innovators & Entrepreneurs
21. Technology Acceleration Program (Block Chain)
22. Demo Day/Idea Showcase
23. Awareness Workshop: "Entrepreneurship & Innovation" as Career Opportunities
24. IIC Council formation or upgradation

## What was checked

| Check                             | Result                                                                                                                                                     |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Types, lint, formatting           | No errors, no warnings                                                                                                                                     |
| Whole test suite                  | 461 tests in 44 files, all pass (41 of them are for the background)                                                                                        |
| Production build                  | No errors, no warnings. Built in a copy of the project, because the development server was running                                                         |
| Season by date                    | One build, opened with the clock set to April, October and December, shows the right season each time                                                      |
| Reload, page changes, theme       | Filmed picture by picture: no flash, no wrong season, no layout shift from the background                                                                  |
| Hidden tab                        | Stops drawing at once, frees its memory after 20 seconds, starts again when the tab is back                                                                |
| 24 season changes in a row        | Memory stays level (page: 17.0 to 17.1 MB), still one canvas and one worker                                                                                |
| Slow computer (simulated)         | Draws fewer pixels, then fewer pictures; a very slow one gets the still picture after about 20 seconds                                                     |
| Reduced motion, phones, club area | Still picture only: no worker is started and only that picture is loaded                                                                                   |
| Moving picture over the still one | Same colours (difference below 2 of 255), so the change-over cannot be seen                                                                                |
| Firefox and WebKit                | Firefox shows the moving picture, the WebKit test build the still one; no errors from the background                                                       |
| Text on the picture               | At every size at least 98.6 % of the texts reach a contrast of 4.5 (WCAG AA). Six widths from 390 to 1920 pixels, all eight pictures, scrolled up and down |
| Console                           | No errors or warnings from the background                                                                                                                  |

## Limits and open points

**Not verified**

- Real phones and Safari on a Mac or iPhone. Phones were tested as a screen size in Chrome. Safari was only tested with
  the WebKit engine for Windows, which shows the still picture; a current Safari may show the moving one.
- Weak computers were simulated, and all numbers come from one machine.

**Known**

- The violet link "Send a request to the college" at the foot of `/clubs` has a contrast of 2.7 to 4.3 on some pictures
  (4.5 is the goal). It is readable, but below the standard. Its colour belongs to the interface, so it was left alone.
- A few small texts reach 3.7 to 4.4 on single pictures: a club name and "All events" on the home page at 1280 and
  1366 pixels, and the zeros on the club filters on tablets.
- Admin and faculty pages keep their plain navy sheet. They were never part of the seasonal background.

**Found on the way, not touched**

- **Light theme, `/events`: date, venue, club and description on the event cards are nearly invisible**, light grey on
  white (contrast 1.3 to 2.5). See `text-zinc-300` and `text-zinc-400` around line 101 in
  [DiscoverEventCard.tsx](../../components/discover/DiscoverEventCard.tsx). Worth fixing before go-live.
- Supabase Storage dropped several poster downloads during the tests. An event page without its poster has always used
  fallback colours, so in such a moment an event can appear in other colours than usual.
- For signed-in users the console sometimes shows "Hydration failed": the server sends the sidebar with "Login", the
  browser already knows the user and draws "Log out".

**Still there from the first background task**

These belong to the interface, not to the background, and were made before this redesign: lighter panels on the
dashboard, the see-through sidebar, top bar and footer, firmer grey text over the picture, navy bars on admin pages.
They are unchanged and can be taken out if you do not want them. One of them is already gone: a darker violet accent
that made the text on "View & register" harder to read. The original violet is back.

## Changed files

| File                                                                                                                          | Change                                                                        |
| ----------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------- |
| [SeasonSky.tsx](../../components/student/SeasonSky.tsx)                                                                       | Rewritten: picks season and theme, decides between moving and still           |
| [season-sky.css](../../components/student/season-sky.css)                                                                     | Background part rewritten; interface rules as before, except the violet above |
| [season/pictures.css](../../components/student/season/pictures.css)                                                           | New: where the pictures are, with a tiny preview of each                      |
| [season/scenes.ts](../../components/student/season/scenes.ts)                                                                 | New: how each season moves                                                    |
| [season/stage.ts](../../components/student/season/stage.ts)                                                                   | New: starts, pauses and frees the moving picture                              |
| [season/sky-worker.ts](../../components/student/season/sky-worker.ts), [sky-gl.ts](../../components/student/season/sky-gl.ts) | New: draw it, away from the page's own work                                   |
| [PageBackdrop.tsx](../../components/shell/PageBackdrop.tsx)                                                                   | Tells the background which pages use the whole width                          |
| [next.config.ts](../../next.config.ts)                                                                                        | Only added: browsers keep `/season/` files for a week                         |
| `public/season/`                                                                                                              | 58 new files, 4.4 MB for all seasons and screen shapes                        |
| `tests/season-sky.test.tsx`, `tests/page-backdrop.test.tsx`                                                                   | New and extended tests                                                        |
| `cook/seasons/`                                                                                                               | New: the scripts that make the paintings                                      |
| `cook/season-footage/`                                                                                                        | The old videos (`old-*`) and the old code (`old-code/`) moved here            |

## Tools

- **Paintings:** Blender 5.3 with scenes written in Python, then light, colour, mist and brush strokes in Python with
  numpy and OpenCV. No stock pictures, no image generator.
- **Movement:** own WebGL2 code in TypeScript, drawn in a web worker. No new package was added.
- **Checks:** Playwright with Chrome, Firefox and WebKit; Vitest, ESLint, Prettier, TypeScript.
- **Unicorn Studio was the first choice but could not be used.** The connection works, but the free plan has no image
  credits, exports code only on the paid Legend plan, and puts a watermark on published scenes. Image generation in
  Figma and Higgsfield had no credits left either. Two empty files from these attempts can be deleted: "EMS four
  seasons" in Unicorn Studio and "EMS seasonal backgrounds (artwork)" in Figma.

## Working with it

- **See every season:** in development, the buttons at the bottom left. "Today" goes back to the date.
- **After pulling these changes:** restart the development server once, or some pages may keep their old markup.
- **More or less haze behind the text:** the values at the top of `season-sky.css`. The moving picture reads them too.
- **More or less movement:** the values per season in `scenes.ts`.
- **New or changed paintings:** [cook/seasons/README.md](../../cook/seasons/README.md).
- **Back to the old videos:** the old code is in `cook/season-footage/old-code/`. The videos next to it are too large
  for git and exist only on this computer.
