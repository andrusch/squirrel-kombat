# Build favicon.ico, apple-icon.png and the 1200x630 social card from the original resources.
# usage: python3 card.py <app .rsrc fork> <out dir>
import sys, struct, rsrc, imgs, icons

def blank(w, h, c=(0, 0, 0, 255)): return [w, h, bytearray(bytes(c) * (w * h))]
def blit(dst, src, x0, y0, scale=1, key_white=False, alpha=1.0):
    W, H, D = dst; w, h, P = src
    for y in range(h * scale):
        ty = y0 + y
        if not 0 <= ty < H: continue
        for x in range(w * scale):
            tx = x0 + x
            if not 0 <= tx < W: continue
            o = ((y // scale) * w + x // scale) * 4
            r, g, b, a = P[o:o + 4]
            if key_white and r == g == b == 255: continue
            a = a / 255 * alpha
            if a <= 0: continue
            d = (ty * W + tx) * 4
            for k, c in enumerate((r, g, b)): D[d + k] = int(D[d + k] * (1 - a) + c * a)
def save(img, path): open(path, 'wb').write(imgs.png(img[0], img[1], img[2]))

res = rsrc.parse(sys.argv[1]); out = sys.argv[2]
cicn = lambda i: list(imgs.cicn(res['cicn'][i][1]))
pict = lambda i: list(imgs.pict(res['PICT'][i][1]))

# --- favicon.ico (PNG-in-ICO, 16 + 32) ---
entries = []
for small in (True, False):
    n, px = icons.icon(res, 128, small)
    entries.append((n, imgs.png(n, n, px)))
hdr = struct.pack('<HHH', 0, 1, len(entries)); off = 6 + 16 * len(entries); dirs = b''; body = b''
for n, data in entries:
    dirs += struct.pack('<BBBBHHII', n, n, 0, 0, 1, 32, len(data), off + len(body)); body += data
open(f'{out}/favicon.ico', 'wb').write(hdr + dirs + body)

# --- apple-icon.png 180x180: 32px icon at 5x on dark red ---
n, px = icons.icon(res, 128)
apple = blank(180, 180, (40, 0, 0, 255)); blit(apple, [n, n, px], 10, 10, 5); save(apple, f'{out}/apple-icon.png')

# --- social card 1200x630 ---
W, H = 1200, 630
card = blank(W, H)
blit(card, pict(7000), (W - 1280) // 2, (H - 960) // 2 - 40, 2)          # title backdrop at 2x
D = card[2]
for y in range(H):                                                     # darken toward the edges
    for x in range(W):
        dx, dy = (x - W / 2) / (W / 2), (y - H / 2) / (H / 2)
        f = max(0.35, 1 - 0.55 * (dx * dx + dy * dy))
        o = (y * W + x) * 4
        for k in range(3): D[o + k] = int(D[o + k] * f)
# "SQUIRREL KOMBAT" logo from the title-screen letter cicns (1120..1134, 1128 = space), 2x
x0 = (W - 15 * 72) // 2 - 12
for i in range(15):
    if 1120 + i == 1128: continue
    blit(card, cicn(1120 + i), x0 + i * 72, 70, 3, key_white=True)
# Monkey Farm "SOFTWARE"-style subtitle: reuse the intro's MONKEY FARM letters (5129-5139) at 1x
mf = [5129, 5130, 5131, 5132, 5133, 5134, None, 5136, 5137, 5138, 5139]
x1 = (W - len(mf) * 44) // 2
for i, pid in enumerate(mf):
    if pid: blit(card, pict(pid), x1 + i * 44, 215, 1, key_white=True)
# the 12 fighters at 3x, facing the centre, standing on a dark ground strip
bases = [128, 202, 270, 339, 405, 504, 595, 667, 757, 847, 915, 1008]
for y in range(590, H):
    for x in range(W):
        o = (y * W + x) * 4; D[o] = D[o] // 4; D[o + 1] = D[o + 1] // 4; D[o + 2] = D[o + 2] // 4
gx = (W - 12 * 96) // 2
for i, b in enumerate(bases):
    frame = 0 if i < 6 else 5
    blit(card, cicn(b + frame), gx + i * 96, 590 - 96 + 3, 3, key_white=True)
save(card, f'{out}/opengraph-image.png')
print('ok')
