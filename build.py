#!/usr/bin/env python3
"""Metro Effect build: journey.json + images -> one self-contained index.html.

  python3 build.py journey.json -o dist/index.html

Local images are resized and embedded as data URIs, so the page works as a single
file (Claude artifact, Hostinger, any static host). Local MP3s are copied next to the
page into audio/ (or embedded with --embed-audio). Remote image URLs are kept as they
are; they only show on the station screens when the host sends CORS headers.
"""
import argparse, base64, html, io, json, mimetypes, pathlib, re, shutil, sys

ROOT = pathlib.Path(__file__).resolve().parent
ENGINE = ROOT / 'engine' / 'metro.html'
LIMITS = {'title': 40, 'intro': 110, 'name': 34, 'subtitle': 60, 'meta': 16, 'detail': 90, 'voice': 320}
PRESETS = {'modern', 'classic', 'steel', 'night'}

def warn(msg): print('  ! ' + msg)

def embed_image(src, base, max_px, quality):
    if not src or re.match(r'^(data:|https?:)', src):
        if src and src.startswith('http'):
            warn(f'remote image kept as a URL (needs CORS to show on the screens): {src[:80]}')
        return src
    p = (base / src).resolve()
    if not p.exists():
        warn(f'image not found, skipped: {src}')
        return None
    data, mime = p.read_bytes(), mimetypes.guess_type(p.name)[0] or 'image/jpeg'
    try:
        from PIL import Image, ImageOps
        im = ImageOps.exif_transpose(Image.open(p))
        im.thumbnail((max_px, max_px))
        buf = io.BytesIO()
        if im.mode in ('RGBA', 'LA', 'P') and p.suffix.lower() == '.png':
            im.save(buf, 'PNG', optimize=True); mime = 'image/png'
        else:
            im.convert('RGB').save(buf, 'JPEG', quality=quality, optimize=True, progressive=True); mime = 'image/jpeg'
        data = buf.getvalue()
    except ImportError:
        warn('Pillow is not installed, so images are embedded without resizing (pip install pillow)')
    return f'data:{mime};base64,' + base64.b64encode(data).decode()

def place_audio(src, base, out_dir, embed):
    if not src or re.match(r'^(data:|https?:)', src):
        return src
    p = (base / src).resolve()
    if not p.exists():
        warn(f'audio not found, skipped: {src}')
        return None
    if embed:
        return f'data:{mimetypes.guess_type(p.name)[0] or "audio/mpeg"};base64,' + base64.b64encode(p.read_bytes()).decode()
    (out_dir / 'audio').mkdir(parents=True, exist_ok=True)
    shutil.copy2(p, out_dir / 'audio' / p.name)
    return 'audio/' + p.name

def check(j):
    errors = []
    if not j.get('title'): errors.append('"title" is required')
    if not j.get('intro'): errors.append('"intro" (the one-line entry) is required')
    st = j.get('stations') or []
    if len(st) < 2: errors.append('add at least 2 stations')
    if len(st) > 14: warn('more than 14 stations: only the first 14 are used')
    for k in ('title', 'intro'):
        if len(j.get(k) or '') > LIMITS[k]: warn(f'"{k}" is long ({len(j[k])} chars, aim for {LIMITS[k]} or fewer)')
    for i, s in enumerate(st, 1):
        if not s.get('name'): errors.append(f'station {i} needs a "name"')
        for k in ('name', 'subtitle', 'meta', 'voice'):
            if len(s.get(k) or '') > LIMITS[k]: warn(f'station {i} "{k}" is long ({len(s[k])} chars, aim for {LIMITS[k]} or fewer)')
        d = s.get('details') or []
        if isinstance(d, str): d = [d]
        if len(d) > 5: warn(f'station {i} has {len(d)} details; 2 to 4 read best')
        for t in d:
            if len(t) > LIMITS['detail']: warn(f'station {i} detail is long ({len(t)} chars): "{t[:50]}..."')
    pr = (j.get('theme') or {}).get('preset')
    if pr and pr not in PRESETS: warn(f'unknown theme preset "{pr}", using modern ({", ".join(sorted(PRESETS))})')
    return errors

def main():
    ap = argparse.ArgumentParser(description='Build a Metro Effect page from journey.json')
    ap.add_argument('journey')
    ap.add_argument('-o', '--out', default='dist/index.html')
    ap.add_argument('--max-image', type=int, default=1600)
    ap.add_argument('--quality', type=int, default=82)
    ap.add_argument('--no-embed', action='store_true', help='keep image paths instead of embedding them')
    ap.add_argument('--embed-audio', action='store_true', help='embed MP3s in the page (bigger file, one file to host)')
    a = ap.parse_args()

    src = pathlib.Path(a.journey).resolve()
    base, out = src.parent, pathlib.Path(a.out).resolve()
    out.parent.mkdir(parents=True, exist_ok=True)
    j = json.loads(src.read_text(encoding='utf-8'))
    print(f'Metro Effect: {src.name}')
    errors = check(j)
    if errors:
        for e in errors: print('  x ' + e)
        sys.exit(1)

    img = (lambda s: s) if a.no_embed else (lambda s: embed_image(s, base, a.max_image, a.quality))
    j['image'] = img(j.get('image'))
    for s in j['stations']:
        s['image'] = img(s.get('image'))
        s['audio'] = place_audio(s.get('audio'), base, out.parent, a.embed_audio)
    for ad in j.get('ads') or []:
        ad['image'] = img(ad.get('image'))
    v = j.setdefault('voice', {})
    v['introAudio'] = place_audio(v.get('introAudio'), base, out.parent, a.embed_audio)
    j = json.loads(json.dumps(j), object_hook=lambda d: {k: v for k, v in d.items() if v is not None})

    page = ENGINE.read_text(encoding='utf-8')
    payload = json.dumps(j, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')
    page = re.sub(r'(<script type="application/json" id="journey">)[\s\S]*?(</script>)', lambda m: m.group(1) + '\n' + payload + '\n' + m.group(2), page, count=1)
    title = html.escape(j['title'] + (' · ' + j['subtitle'] if j.get('subtitle') else ''))
    desc = html.escape(j.get('description') or j['intro'])
    page = page.replace('<title>Metro Effect</title>', f'<title>{title}</title>', 1)
    page = page.replace('<meta name="description" content="A first-person metro journey.">', f'<meta name="description" content="{desc}">', 1)
    page = page.replace('<meta property="og:title" content="Metro Effect">', f'<meta property="og:title" content="{title}">', 1)
    page = page.replace('<meta property="og:description" content="A first-person metro journey.">', f'<meta property="og:description" content="{desc}">', 1)
    if j.get('lang'):
        page = page.replace('<html lang="en">', f'<html lang="{html.escape(j["lang"])}">', 1)
    out.write_text(page, encoding='utf-8')
    n = len(j['stations']); imgs = sum(1 for s in j['stations'] if s.get('image'))
    print(f'  {n} stations, {imgs} with images -> {out} ({out.stat().st_size // 1024} KB)')

if __name__ == '__main__':
    main()
