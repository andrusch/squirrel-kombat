# Render classic Mac icl8/ics8 icons (with ICN#/ics# masks) using the standard Mac 8-bit system palette.
import sys, rsrc, imgs
def mac_palette():
    lv = [0xFF, 0xCC, 0x99, 0x66, 0x33, 0x00]
    pal = [(r, g, b) for r in lv for g in lv for b in lv][:215]
    ramp = [0xEE, 0xDD, 0xBB, 0xAA, 0x88, 0x77, 0x55, 0x44, 0x22, 0x11]
    pal += [(v, 0, 0) for v in ramp] + [(0, v, 0) for v in ramp] + [(0, 0, v) for v in ramp] + [(v, v, v) for v in ramp]
    pal.append((0, 0, 0))
    return pal
PAL = mac_palette()
def icon(res, rid, small=False):
    n = 16 if small else 32
    pix = res['ics8' if small else 'icl8'][rid][1]
    m = res['ics#' if small else 'ICN#'][rid][1]
    mrow = n // 8; mask = m[mrow * n:]
    out = bytearray(n * n * 4)
    for y in range(n):
        for x in range(n):
            c = PAL[pix[y * n + x]]; a = 255 if (mask[y * mrow + x // 8] >> (7 - x % 8)) & 1 else 0
            out[(y * n + x) * 4:(y * n + x) * 4 + 4] = bytes((*c, a))
    return n, out
if __name__ == '__main__':
    path, out = sys.argv[1], sys.argv[2]
    r = rsrc.parse(path)
    for rid in r.get('icl8', {}):
        for small in (False, True):
            n, px = icon(r, rid, small)
            open(f'{out}/icon_{rid}_{n}.png', 'wb').write(imgs.png(n, n, px))
            print(rid, n)
