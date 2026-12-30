# Brief: EMS landing hero rebuilt in Blender

Target: render the hero iPhone shot natively in Blender (Cycles) at 1728x1080, 60 fps (and 120 fps), instead of upscaling Unicorn's 720p export. Real geometry, real reflections, real detail. Stack: Blender 5.3.1 headless + Python, existing Next.js page.
References: current hero frames (cook/landing-bake output) and phone-hero.webp. Same camera move (phone-track.json), same dark violet haze look, deep-blue titanium phone. Match quality, own build, better detail.
Bar: composition 99, light 95+, colour 98, materials 95+ (bezel, glass, buttons readable), detail near 95+, motion 9/10 (60 fps, no flicker, no banding in dark gradients).
Calibration offset: none yet.
Rules: zero external assets (all procedural). Screen glass stays dark: the page draws the live EMS screen. New phone-track.json is exported from the Blender camera so the overlay stays pixel-locked. No Unicorn watermark. Keep EMS violet.
Extra bans: slop list (glow orbs, particles, purple gradient blobs).
Time: floor 3h, user wants "more better"; cap 6h. Started: 2026-12-25.
Usage: about 20% of window per hour, never 100%.
Hardware: RTX 5050 laptop 8 GB (OptiX), Intel UHD display.
Deliverable: public/landing/phone-intro.mp4 (60), phone-intro-120.mp4, phone-start.webp, phone-hero.webp, phone-track.json updated in repo. No commit, no push. Final bulk render only after user approves stills.
User's words: "use blender and make it more better'?"
