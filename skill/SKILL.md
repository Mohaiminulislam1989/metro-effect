---
name: metro-effect
description: Build a first-person 3D metro journey web page (board at a platform, ride station to station, signs, photos, voice-over) from notes, files or a social media link.
---

# Metro Effect

Turns any story told in steps (a career, a company history, a product roadmap, a case study, a course) into a scroll-driven metro ride. The visitor starts on a platform where the station screen shows a one-line intro, turns and boards the train, and at every stop sees the station sign (name, subtitle, dates) first, then the photo and the details on the platform screen, with an optional voice-over.

Engine: https://github.com/Mohaiminulislam1989/metro-effect (MIT, by Mohaiminul Islam). Everything about one journey lives in `journey.json`; never edit the engine for content.

## Setup (once per session)

```bash
[ -d /tmp/metro-effect ] || git clone --depth 1 https://github.com/Mohaiminulislam1989/metro-effect.git /tmp/metro-effect
pip install pillow playwright --break-system-packages -q 2>/dev/null || pip install pillow playwright -q
# For screenshots where the shell cannot reach the CDN (Claude's sandbox):
[ -d /tmp/metro-vendor/node_modules/three ] || npm install --silent --prefix /tmp/metro-vendor three@0.186.1 gsap@3.15.0 lenis@1.3.27 @fontsource-variable/archivo @fontsource/jetbrains-mono
```

`/tmp/metro-effect/README.md` has the full `journey.json` reference, themes and labels. Copy `/tmp/metro-effect/examples/mohaiminul.json` (with images) or `idea-to-launch.json` (no images) as a starting point.

## Workflow

1. **Gather the content.**
   - Notes, a CV, documents or images the person gives you: read them.
   - A link: try WebFetch first. Social networks (Facebook, Instagram, LinkedIn, X) usually need a sign-in. If a browser tool is available, open the page there and read the profile, About section, posts or experience. Otherwise ask the person to paste the text or export it.
   - Whose story it is matters. Build journeys about the person asking, their own company, brand, product or project, or someone who agreed to it. If the link is another private person's profile, ask whose journey it is and whether that person agreed before you use it. For public figures, use public facts only and no photos taken from the web.
   - Never invent facts, numbers, dates, quotes, clients or photos. If something is missing, ask or leave it out.

2. **Shape the journey.** Write `journey.json` next to a working folder:
   - `title` (40 characters or fewer), `subtitle`, `meta`, and `intro`: ONE line that sets the topic or situation (110 or fewer).
   - 4 to 10 `stations` in order of time or logic. Each: `name` (34 or fewer), `subtitle` (60 or fewer), `meta` (16 or fewer: years, a step, a date), `details` with 2 to 4 short lines (90 or fewer each), `detailsLabel` ("Responsibilities", "Highlights", "What we shipped"), optional `image` and `imageCaption`, and `voice`: 1 or 2 spoken sentences (320 or fewer).
   - `end`: a closing line and links (email, website, profiles).
   - When the content came from a link or a long document, show the outline (title, intro, station names, one line each) and take one round of edits before building.

3. **Images for the station zoom.** Each station's image fills the platform screen when the camera zooms in, before the details. Ask the person for one photo per station (their own posts, product shots, team or event photos), save them next to `journey.json` and reference them by relative path; the build embeds them. Landscape 16:9 works best. Without a photo the screen uses text layouts, which is fine. Only use photos the person owns or may use.

4. **Theme.** `theme.preset`: `modern`, `classic`, `steel` or `night`. Set `line.color` to the brand colour and `line.name` to something that fits ("Line M", "Launch Line"). Change the train interior or stations when asked: `theme.car` (`wall`, `seat`, `seatA`, `seatB`, `seatStyle` bench or bucket, `floor`, `poles`, `body`, `stripe`, `light` cool, neutral, warm or a hex, `led`) and `theme.station` (`tile`, `grout`, `floor`, `ceiling`, `cross`). `ads` puts the person's own messages on the platform lightboxes and car cards (for example their services or "hiring" note).

5. **Voice-over.** Write `voice.intro` and each station's `voice`. Set `voice.lang` (for example `en-GB`, `bn-BD`) and `lang`. The browser voice reads them; for a recorded voice put MP3s next to `journey.json` and set `audio` per station and `voice.introAudio`. Turn off the automatic "This is {name}." with `voice.announce: false`. Sound only starts when the visitor clicks Sound.

6. **Other languages.** Translate on-screen words with `labels` (keys in the README). For non-Latin scripts set `theme.font` to a Google Font that covers them.

7. **Build.**
   ```bash
   python3 /tmp/metro-effect/build.py journey.json -o out/index.html
   ```
   Fix every line marked `x`. Lines marked `!` are advice: shorten long text rather than ignore it.

8. **Check.**
   ```bash
   python3 /tmp/metro-effect/tools/shoot.py out/index.html --out shots --viewport both --vendor /tmp/metro-vendor/node_modules
   ```
   Look at the screenshots: the entry screen and intro line, boarding, the station sign, the photo page and each details page, on desktop and phone. Shorten text that is cut off, then rebuild. Report console errors if any.

9. **Deliver.** Publish `out/index.html` as an artifact when the session has an artifact tool, so the person can preview and share it. Also zip the `out/` folder (with `out/audio/` if there are MP3s) for static hosting: upload `index.html` to Hostinger `public_html`, Netlify, GitHub Pages or any web host. Tell the person which facts or photos to confirm.

## Good journeys

- One idea per station; the station name is the headline (a role, a year, a milestone, a chapter).
- 6 to 9 stations; each takes about three screens of scrolling.
- Details are short and concrete: numbers, outcomes, things built.
- The intro line names the topic and invites the ride: "Ride with me through 15 years of building products."
- The last station can be the call to action ("Your Team", "Your Launch"), with the end card holding the links.
