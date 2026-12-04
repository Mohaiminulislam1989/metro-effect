#!/usr/bin/env python3
"""Screenshot a built Metro Effect page at key moments (entry, boarding, travel, every page of a station, end).

  python3 tools/shoot.py dist/index.html --out shots --viewport both [--vendor /tmp/metro-vendor/node_modules]

--vendor serves the CDN libraries (three, gsap, lenis) and fonts from a local node_modules folder, for machines
that cannot reach jsdelivr or Google Fonts. Install with:
  npm install --prefix /tmp/metro-vendor three@0.186.1 gsap@3.15.0 lenis@1.3.27 @fontsource-variable/archivo @fontsource/jetbrains-mono
Needs: pip install playwright (and a Chrome or `playwright install chromium`).
"""
import argparse, asyncio, json, os, pathlib, shutil, sys
from playwright.async_api import async_playwright

def router(vendor):
    V = pathlib.Path(vendor) if vendor else None
    fcss = ''
    if V:
        a = V / '@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2'
        m4 = V / '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-400-normal.woff2'
        m6 = V / '@fontsource/jetbrains-mono/files/jetbrains-mono-latin-600-normal.woff2'
        if a.exists():
            fcss += "@font-face{font-family:'Archivo';font-weight:100 900;font-stretch:62% 125%;src:url(https://fonts.gstatic.com/__local/archivo.woff2) format('woff2')}"
        if m4.exists():
            fcss += "@font-face{font-family:'JetBrains Mono';font-weight:400;src:url(https://fonts.gstatic.com/__local/jbm4.woff2) format('woff2')}"
            fcss += "@font-face{font-family:'JetBrains Mono';font-weight:600 800;src:url(https://fonts.gstatic.com/__local/jbm6.woff2) format('woff2')}"
        fonts = {'archivo.woff2': a, 'jbm4.woff2': m4, 'jbm6.woff2': m6}
    async def route(r):
        u = r.request.url
        if V and 'cdn.jsdelivr.net/npm/' in u:
            pkg, rest = u.split('/npm/')[1].split('/', 1)
            f = V / pkg.rsplit('@', 1)[0] / rest
            if f.exists():
                return await r.fulfill(path=str(f), content_type='application/javascript')
        if V and 'fonts.googleapis.com/css2' in u and fcss:
            return await r.fulfill(body=fcss, content_type='text/css')
        if V and 'fonts.gstatic.com/__local/' in u:
            f = fonts.get(u.rsplit('/', 1)[1])
            if f and f.exists():
                return await r.fulfill(path=str(f), content_type='font/woff2')
        if u.startswith(('file:', 'data:', 'blob:')) or not V:
            return await r.continue_()
        return await r.abort()
    return route

async def run(page_path, out, vp, vendor, gl):
    W, H = {'d': (1440, 900), 'm': (390, 844)}[vp]
    async with async_playwright() as p:
        exe = shutil.which('google-chrome') or shutil.which('chromium')
        args = ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] if gl == 'swiftshader' else []
        b = await p.chromium.launch(executable_path=exe, args=args) if exe else await p.chromium.launch(args=args)
        pg = await b.new_page(viewport={'width': W, 'height': H})
        await pg.add_init_script('window.__TEST=1;')
        errs = []
        pg.on('pageerror', lambda e: errs.append('error: ' + str(e)))
        pg.on('console', lambda m: errs.append('console: ' + m.text[:160]) if m.type == 'error' and 'ERR_FAILED' not in m.text else None)
        await pg.route('**/*', router(vendor))
        await pg.goto(pathlib.Path(page_path).resolve().as_uri())
        for _ in range(120):
            await pg.wait_for_timeout(500)
            if await pg.evaluate('!!window.__threeReady||document.documentElement.classList.contains("no3d")'):
                break
        await pg.wait_for_timeout(2500)
        info = await pg.evaluate('({no3d:document.documentElement.classList.contains("no3d"),st:window.__rideST?[window.__rideST.start,window.__rideST.end]:null,n:(window.__J.stations||[]).length,pages:(window.__J.stations||[]).map((s,i)=>window.__pages?window.__pages(i+1):1)})')
        shots = []
        if info['st']:
            n, pages = info['n'], info['pages']
            shots += [('entry', ['entry', 0.2]), ('entry-turn', ['entry', 1.22]), ('entry-board', ['entry', 1.95]), ('entry-inside', ['entry', 2.6]), ('travel', ['travel', 0, 0.55])]
            for s in sorted({1, n}):
                for k in range(pages[s - 1]):
                    shots.append((f's{s:02d}-p{k}', ['page', s, k]))
        out.mkdir(parents=True, exist_ok=True)
        for name, args in shots:
            y = await pg.evaluate(f'(()=>{{const st=window.__rideST;return st.start+(st.end-st.start)*window.__metro.pAt(...{json.dumps(args)})}})()')
            await pg.evaluate(f'window.__lenis?window.__lenis.scrollTo({int(y)},{{immediate:true}}):window.scrollTo(0,{int(y)})')
            await pg.wait_for_timeout(2600)
            await pg.screenshot(path=str(out / f'{vp}-{name}.png'))
        await pg.evaluate('document.getElementById("end").scrollIntoView()')
        await pg.wait_for_timeout(1500)
        await pg.screenshot(path=str(out / f'{vp}-end.png'))
        await b.close()
        print(f'{vp}: {len(shots) + 1} shots in {out}', '| no WebGL, showed the station list' if info['no3d'] else '')
        for e in errs[:12]:
            print('  ' + e)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('page'); ap.add_argument('--out', default='shots'); ap.add_argument('--viewport', default='both', choices=['d', 'm', 'both'])
    ap.add_argument('--vendor', default=None); ap.add_argument('--gl', default='swiftshader', choices=['swiftshader', 'gpu'])
    a = ap.parse_args()
    for vp in (['d', 'm'] if a.viewport == 'both' else [a.viewport]):
        asyncio.run(run(a.page, pathlib.Path(a.out), vp, a.vendor, a.gl))

if __name__ == '__main__':
    main()
