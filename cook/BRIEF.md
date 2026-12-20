# Brief: EMS landing hero, immersive iPhone

Target: static one-screen EMS landing page (Next.js 15). Unicorn "iPhone Video Mockup (Remix)" scene is the background effect; EMS copy sits in front; the phone shows real EMS screens locked to the glass. Stack: Next.js 15, React 19, Tailwind 4.
References: Unicorn design yJ7pWsAhI51KxuDzt0Qt (camera path re-timed 8.5s: wide shot, push-in, front hero pose). Recreate closely.
Bar: screen overlay pixel-locked to glass every frame; no Unicorn page ever visible; every animation 60fps (compulsory); text readable; desktop/tablet/mobile hold.
Rules: keep EMS violet brand. No scroll. Keep nav/links/auth-aware buttons. Only real EMS features. Phone = Unicorn model, deep-blue colourway, 17 Pro Max aspect EMS screen.
Time: hard cap 3h. Started: 2026-12-17 ~10:00.
Hardware: weak GPU assumed. Transform/opacity only.
Deliverable: working changes in repo + screenshots (throwaway test page deleted). No commit/push/publish.
Screens (10): Login, Discover, Events, Event detail, Entry pass, Clubs, Calendar, Dashboard, Announcements, Certificates.
Cleanup: delete PhoneTour.tsx, phone.css, tour.css (my earlier untracked files).
User's words: "keep every animation at 60fps compulsory"
