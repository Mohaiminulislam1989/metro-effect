# Metro Effect

![Metro Effect: boarding on the platform, the station sign, riding inside the car, the photo on the platform screen](docs/preview.jpg)

A first-person 3D metro journey for the web. Your visitor starts on a station platform, reads a one-line intro, turns around and boards the train. At every stop the doors open, the station sign shows the name, and the platform screen shows a photo and then the details, one page at a time. A voice-over can read each stop.

Use it for a career, a company history, a product roadmap, a case study, a course or any story told in steps.

- **One HTML file.** Host it anywhere: Hostinger, Netlify, GitHub Pages, a Claude artifact.
- **One config file.** Everything lives in `journey.json`: title, intro line, stations, images, voice-over, colours.
- **Real metro, not a toy.** Real proportions, tiled stations, platform screen doors, lit name signs, a route map, door displays, tunnels with lamps, speed blur and floor reflections.
- **Your train, your stations.** Four interior and station themes (`modern`, `classic`, `steel`, `night`), and every colour can be changed.
- **Voice-over.** The browser voice reads each station's script for free; any station can use a recorded MP3 instead.
- **Sound design.** Rumble, rail clicks and door chimes. Everything stays silent until the visitor turns sound on.
- **Phones, accessibility, fallbacks.** Separate camera framing on phones, reduced-motion support, a screen reader summary, and a plain station list when WebGL is not available.

The demo in [`docs/index.html`](docs/index.html) is built from `examples/mohaiminul.json`.

## Quick start

```bash
git clone https://github.com/Mohaiminulislam1989/metro-effect.git
cd metro-effect
pip install pillow            # optional: resizes images before they are embedded
python3 build.py examples/mohaiminul.json -o dist/index.html
```

Open `dist/index.html` in a browser, or upload it to your host. If your journey uses MP3 files, upload the `dist/audio/` folder next to it.

To start your own journey, copy `examples/idea-to-launch.json` (no images) or `examples/mohaiminul.json` (with images), edit it, and build.

## Use it with Claude

The `metro-effect` skill ([`skill/SKILL.md`](skill/SKILL.md)) lets Claude do the whole job: give it notes, a CV, files or a link (website, LinkedIn, Facebook, Instagram and so on), and it writes `journey.json`, asks for photos, builds the page, checks it at desktop and phone sizes, and hands you the result.

## How a journey plays

1. **Entry.** You stand on the platform. The station sign shows the title; the platform screen shows the one-line intro.
2. **Boarding.** Scroll, and you turn to the waiting train and step through the open doors.
3. **Ride.** The doors close and the train runs through the tunnel. The display above the door shows the next station.
4. **Each stop.** The doors open, you step to the door and read the station sign (name, subtitle, dates). Then the view moves to the platform screen: first the photo, then each detail on its own page.
5. **End.** After the last station, an end card with your links.

## journey.json

```jsonc
{
  "title": "Mohaiminul Islam",                 // entry station name (40 characters or fewer)
  "subtitle": "Product Manager",               // under the title on the sign
  "meta": "Dhaka",                             // right side of the sign
  "intro": "Ride with me through 15 years of building products.",  // the one-line entry (110 or fewer)
  "image": "images/entry.jpg",                 // optional, shown next to the intro on the entry screen
  "lang": "en",
  "line": { "name": "Line M", "color": "#e5412d" },
  "clock": { "timeZone": "Asia/Dhaka", "label": "Dhaka" },   // optional clock on the screens
  "theme": {
    "preset": "modern",                        // modern | classic | steel | night
    "font": "",                                // optional Google Font for signs (for example "Noto Sans Bengali")
    "car": { "wall": "#d3d6da", "seat": "#1d2b52", "seatA": "#b8382b", "seatB": "#2c9a95",
             "seatStyle": "bench", "floor": "#4a525b", "poles": "#e6e9ee", "body": "#c3c9d0",
             "stripe": "#e5412d", "light": "cool", "led": "" },
    "station": { "tile": "#eeede8", "grout": "#b2ada3", "floor": "#c8c5be", "ceiling": "#5b5f66", "cross": "#e3e1da" }
  },
  "voice": { "enabled": true, "lang": "en-GB", "voice": "", "rate": 0.95, "pitch": 1,
             "announce": true, "intro": "Welcome aboard.", "introAudio": "", "outro": "" },
  "ads": [ { "kicker": "Productty", "title": "Ship the product people pay for.", "text": "...", "cta": "productty.com",
             "bg": "#2a5bd7", "fg": "#ffffff", "image": "" } ],
  "stations": [
    {
      "name": "Web Developer",                 // 34 or fewer
      "subtitle": "Life Yard Links · RCIT",    // 60 or fewer
      "about": "Longer line for the arrival screen",   // optional
      "meta": "2011-2013",                     // 16 or fewer: years, step, date
      "color": "#1c9a8f",                      // optional, the station's band colour
      "image": "images/station-01.jpg",        // optional, landscape 16:9 works best
      "imageCaption": "First code",
      "detailsLabel": "Responsibilities",
      "details": ["Built school and payroll systems", "Taught web development"],  // 2 to 4 lines, 90 or fewer each
      "voice": "It started with code.",        // read when the train arrives
      "audio": "audio/station-01.mp3"          // optional recorded voice, replaces "voice"
    }
  ],
  "end": { "kicker": "Terminus", "title": "Next stop: your product.", "text": "...",
           "links": [ { "label": "Email me", "url": "mailto:you@example.com" } ] },
  "labels": { "nextStation": "Next station" }  // optional: translate any on-screen word (see below)
}
```

Only `title`, `intro` and at least two `stations` with a `name` are required. 4 to 10 stations feel best; up to 14 are supported.

### Themes

| Preset | Car | Station |
|---|---|---|
| `modern` | light walls, blue patterned benches, cool light | white tiles |
| `classic` | cream walls, red patterned benches, brass poles, warm light | cream tiles |
| `steel` | brushed steel, orange plastic seats, blue floor | pale blue tiles |
| `night` | dark interior, purple and teal accents, floor LED | dark tiles |

`seatStyle` is `bench` (fabric) or `bucket` (individual plastic seats). `light` is `cool`, `neutral`, `warm` or any hex colour.

### Images

Put images next to `journey.json` and use relative paths. The build resizes them (1600 px long edge) and embeds them, so the page stays one file. Remote URLs only work when the host allows CORS. Use your own photos, or photos you have permission to use.

### Voice-over

The browser's built-in voice reads `voice.intro` at the start and each station's `voice` when the train arrives, after "This is {name}." Set `voice.lang` to the language of your scripts. For a recorded voice, add `audio` (MP3) to any station and `voice.introAudio` for the start. Voices differ by device and browser.

### Other languages

Translate the on-screen words with `labels`. Keys and defaults:

`thisStation` This station · `nextStation` Next station · `arriving` Arriving · `doorsOpen` Doors open · mind the gap · `doorsClosing` Doors closing · `doorsRight` Doors open on the right · `arrivedAt` You have arrived at · `welcome` Welcome aboard · `platform` Platform 1 · `routeMap` Route map · `youAreHere` You are here · `keepScrolling` Keep scrolling · `scrollToBoard` Scroll to board · `stations` stations · `station` Station · `start` Start · `terminus` Terminus · thank you for riding · `details` Details · `photo` Photo · `exit` Exit · `wayOut` Way out · `nextTrain` Next train · `due` Due · `terminates` This train terminates · `mindTheGap` Please mind the gap · `holdOn` Hold the handrail while the train is moving. · `nowBoarding` Now boarding · `sound` Sound · `rideAgain` Ride again · `thisIs` This is {name}. · `nextIs` The next station is {name}. · `endKicker` Terminus

For scripts that Archivo does not cover, set `theme.font` to a Google Font that does.

## Check your build

```bash
pip install playwright
python3 tools/shoot.py dist/index.html --out shots --viewport both
```

It saves screenshots of the entry, boarding, travel and every page of the first and last station, at desktop and phone sizes, and prints any console errors. On machines that cannot reach the CDN, install the libraries locally and pass `--vendor`:

```bash
npm install --prefix /tmp/metro-vendor three@0.186.1 gsap@3.15.0 lenis@1.3.27 @fontsource-variable/archivo @fontsource/jetbrains-mono
python3 tools/shoot.py dist/index.html --vendor /tmp/metro-vendor/node_modules
```

## Change the engine

The engine source is in `src/` (`shell.html`, `style.css`, `main.js`, `metro3d.js`). After editing, run `python3 tools/assemble.py` to rebuild `engine/metro.html`, which `build.py` uses.

## Credits

Built by [Mohaiminul Islam](https://mohaiminulislam.com). Runs on [three.js](https://threejs.org) (MIT), [GSAP](https://gsap.com) and [Lenis](https://lenis.darkroom.engineering) (MIT), loaded from jsDelivr. Fonts: Archivo and JetBrains Mono (SIL Open Font License) from Google Fonts. The example images in `examples/images` are illustrations.

MIT License. See [LICENSE](LICENSE).
