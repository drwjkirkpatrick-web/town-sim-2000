#!/usr/bin/env python3
"""town-sim-2000 — sprite render driver.

Renders items one at a time via scripts/blender/ts2_render.py, verifies each
output with pixel stats, crops/downscales to final game-ready sprites, and
writes a manifest + contact sheet.

Usage:
  python3.10 scripts/blender/render_all.py --group tiles
  python3.10 scripts/blender/render_all.py --items tile-grass,tree-valley-oak
  python3.10 scripts/blender/render_all.py --group all --sheet-only
"""
import argparse, json, os, subprocess, sys, time
from PIL import Image, ImageDraw

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
RENDERER = os.path.join(ROOT, 'scripts', 'blender', 'ts2_render.py')
OUT = os.path.join(ROOT, 'sprites')
RAW = os.path.join(OUT, '_raw')

GROUPS = {
    'tiles': ['tile-grass', 'tile-water', 'tile-beach', 'tile-cliff', 'tile-road', 'tile-rail', 'tile-power',
              'tile-zone-r', 'tile-zone-c', 'tile-zone-i'],
    'trees': None,   # all tree-* items, resolved dynamically
    'buildings': None,  # all building-* items
}

def all_items():
    """Recover the item list by importing the renderer's ITEMS() without bpy."""
    src = open(RENDERER).read()
    # crude but effective: pull the item table keys from ITEMS() source text
    keys = []
    for line in src.splitlines():
        line = line.strip()
        if line.startswith("'tile-") or line.startswith("'tree-") or line.startswith("'building-"):
            k = line.split(':')[0].strip().strip("'")
            keys.append(k)
        elif 'items[\'tree-%s\'' in line or "items['tree-%s'" in line:
            pass
    if 'tree-valley-oak' not in keys:
        # tree items are generated in a loop; expand from TREES table
        import re
        names = re.findall(r"^\s*\('([a-z\-]+)', '(?:round|conifer|columnar|birch|willow|bush|dead)'", src, re.M)
        keys.extend('tree-%s' % n for n, in [(n,) for n in names])
    # Upgraded building tiers are generated in a loop from the base items.
    for k in list(keys):
        if k.startswith('building-') and not k.endswith('-upgraded'):
            keys.append(k + '-upgraded')
    seen = set()
    uniq = []
    for k in keys:
        if k not in seen:
            seen.add(k)
            uniq.append(k)
    return uniq

def blender_env():
    env = dict(os.environ)
    env.pop('PYTHONPATH', None)
    env.pop('PYTHONHOME', None)
    return env

def render_item(item):
    t0 = time.time()
    proc = subprocess.run(
        ['blender', '--background', '--python', RENDERER, '--', '--item', item, '--out', RAW],
        capture_output=True, text=True, env=blender_env(), timeout=600)
    stats = None
    for line in proc.stdout.splitlines():
        if line.startswith('STATS '):
            try:
                stats = json.loads(line[6:])
            except json.JSONDecodeError:
                pass
    if proc.returncode != 0 or not stats:
        return dict(item=item, ok=False, error='blender rc=%s, stderr tail: %s' % (proc.returncode, proc.stderr[-400:]),
                    seconds=round(time.time() - t0, 1))
    if 'error' in stats:
        return dict(item=item, ok=False, error=stats['error'], seconds=round(time.time() - t0, 1))
    return dict(item=item, ok=stats.get('ok', False), raw=stats, seconds=round(time.time() - t0, 1))

def finalize(item, rec):
    """Crop to content + downscale 2x -> final sprite; measure stats."""
    raw_png = os.path.join(RAW, item + '.png')
    final_png = os.path.join(OUT, item + '.png')
    if not os.path.exists(raw_png):
        rec['ok'] = False
        rec['error'] = 'raw png missing'
        return rec
    im = Image.open(raw_png).convert('RGBA')
    alpha = im.getchannel('A')
    bbox = alpha.getbbox()
    if not bbox:
        rec['ok'] = False
        rec['error'] = 'render is fully transparent'
        return rec
    pad = 6
    x0 = max(0, bbox[0] - pad); y0 = max(0, bbox[1] - pad)
    x1 = min(im.width, bbox[2] + pad); y1 = min(im.height, bbox[3] + pad)
    im = im.crop((x0, y0, x1, y1))
    im = im.resize((im.width // 2, im.height // 2), Image.LANCZOS)
    im.save(final_png)
    # anchor: world-origin pixel from the raw canvas, rebased onto the crop
    raw_stats = rec.get('raw') or {}
    ax_raw = raw_stats.get('ax_raw', (x0 + x1) / 2.0)
    ay_raw = raw_stats.get('ay_raw', (y0 + y1) / 2.0)
    rec['ax'] = int(round((ax_raw - x0) / 2.0))
    rec['ay'] = int(round((ay_raw - y0) / 2.0))
    # stats over opaque pixels
    px = im.load()
    n = op = 0
    s = mx = 0.0
    for y in range(im.height):
        for x in range(im.width):
            r, g, b, a = px[x, y]
            n += 1
            if a > 40:
                op += 1
                v = (r + g + b) / 3.0
                s += v
                mx = max(mx, v)
    rec['ok'] = True
    rec['final'] = os.path.relpath(final_png, ROOT)
    rec['w'], rec['h'] = im.width, im.height
    rec['opaque_frac'] = round(op / max(n, 1), 4)
    rec['mean'] = round(s / max(op, 1), 2)
    rec['max'] = round(mx, 1)
    if rec['opaque_frac'] < 0.02:
        rec['ok'] = False
        rec['error'] = 'nearly empty (opaque_frac=%.4f)' % rec['opaque_frac']
    elif rec['mean'] < 3:
        rec['ok'] = False
        rec['error'] = 'nearly black (mean=%.2f)' % rec['mean']
    return rec

def contact_sheet(items, path):
    """Grid contact sheet with labels."""
    cols = 6
    cell = 140
    pad = 14
    label_h = 16
    rows = (len(items) + cols - 1) // cols
    sheet = Image.new('RGBA', (cols * cell + pad, rows * (cell + label_h) + pad), (38, 42, 40, 255))
    d = ImageDraw.Draw(sheet)
    for idx, item in enumerate(items):
        p = os.path.join(OUT, item + '.png')
        if not os.path.exists(p):
            continue
        im = Image.open(p).convert('RGBA')
        f = min((cell - 10) / im.width, (cell - 10) / im.height, 1.0)
        im = im.resize((max(1, int(im.width * f)), max(1, int(im.height * f))), Image.LANCZOS)
        cx = pad + (idx % cols) * cell + (cell - im.width) // 2
        cy = pad + (idx // cols) * (cell + label_h) + (cell - 10 - im.height) // 2
        sheet.alpha_composite(im, (cx, cy))
        d.text((pad + (idx % cols) * cell, pad + (idx // cols) * (cell + label_h) + cell - 2),
               item.replace('building-', 'b:').replace('tile-', 't:').replace('tree-', 'e:'), fill=(220, 220, 210, 255))
    sheet.save(path)

def main():
    global OUT, RAW
    ap = argparse.ArgumentParser()
    ap.add_argument('--items', help='comma-separated item ids')
    ap.add_argument('--group', choices=['tiles', 'trees', 'buildings', 'all'])
    ap.add_argument('--out', default=OUT)
    ap.add_argument('--sheet-only', action='store_true')
    args = ap.parse_args()
    OUT = args.out
    RAW = os.path.join(OUT, '_raw')
    os.makedirs(RAW, exist_ok=True)

    known = all_items()
    trees = sorted(k for k in known if k.startswith('tree-'))
    buildings = sorted(k for k in known if k.startswith('building-'))
    if args.items:
        todo = [x.strip() for x in args.items.split(',') if x.strip()]
    elif args.group == 'tiles':
        todo = GROUPS['tiles']
    elif args.group == 'trees':
        todo = trees
    elif args.group == 'buildings':
        todo = buildings
    elif args.group == 'all':
        todo = GROUPS['tiles'] + trees + buildings
    else:
        todo = []
    if not todo:
        print('no items selected'); return

    if not args.sheet_only:
        results = []
        for item in todo:
            rec = render_item(item)
            if rec.get('ok'):
                rec = finalize(item, rec)
            mark = 'OK ' if rec.get('ok') else 'FAIL'
            print('%s %-28s %5.1fs  %s' % (mark, item, rec.get('seconds', 0),
                                           ('%dx%d op=%.2f mean=%.1f' % (rec.get('w', 0), rec.get('h', 0),
                                                                          rec.get('opaque_frac', 0), rec.get('mean', 0)))
                                           if rec.get('ok') else rec.get('error', '')), flush=True)
            results.append(rec)
        manifest_path = os.path.join(OUT, 'manifest.json')
        manifest = {}
        if os.path.exists(manifest_path):
            try:
                manifest = json.load(open(manifest_path))
            except Exception:
                manifest = {}
        for rec in results:
            manifest[rec['item']] = rec
        json.dump(manifest, open(manifest_path, 'w'), indent=1, sort_keys=True)
        n_ok = sum(1 for r in results if r.get('ok'))
        print('DONE %d/%d ok, manifest at %s' % (n_ok, len(results), manifest_path))

    sheet_groups = [('tiles', GROUPS['tiles']), ('trees', trees), ('buildings', buildings)]
    for gname, gitems in sheet_groups:
        have = [i for i in gitems if os.path.exists(os.path.join(OUT, i + '.png'))]
        if have:
            contact_sheet(have, os.path.join(OUT, 'sheet-%s.png' % gname))
            print('sheet: sheet-%s.png (%d items)' % (gname, len(have)))

if __name__ == '__main__':
    main()
