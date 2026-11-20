# 產生 PWA 圖示：航空信封（紅藍斜紋邊）＋郵票＋郵戳
import os
from PIL import Image, ImageDraw
out = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'icons')
os.makedirs(out, exist_ok=True)

def draw(size, pad):
    s = 4 * size
    im = Image.new('RGB', (s, s), '#1F3F73')
    d = ImageDraw.Draw(im)
    x0, x1 = pad * s, (1 - pad) * s
    w = x1 - x0
    ex0, ey0, ex1, ey1 = x0 + w * .06, x0 + w * .2, x1 - w * .06, x1 - w * .2
    # 斜紋邊
    band = Image.new('RGB', (s, s), '#FFFFFF'); bd = ImageDraw.Draw(band)
    step = w * .09
    k = -s
    i = 0
    while k < 2 * s:
        col = '#C8473B' if i % 2 == 0 else '#1F3F73'
        bd.polygon([(k, 0), (k + step * .6, 0), (k + step * .6 - s, s), (k - s, s)], fill=col)
        k += step; i += 1
    mask = Image.new('L', (s, s), 0); md = ImageDraw.Draw(mask)
    md.rectangle([ex0, ey0, ex1, ey1], fill=255)
    im.paste(band, (0, 0), mask)
    m = w * .045
    d.rectangle([ex0 + m, ey0 + m, ex1 - m, ey1 - m], fill='#F7F1E3')
    # 封口三角
    d.line([(ex0 + m, ey0 + m), ((ex0 + ex1) / 2, (ey0 + ey1) / 2), (ex1 - m, ey0 + m)], fill='#C9B48C', width=int(w * .02))
    # 郵票
    sx1, sy0 = ex1 - m - w * .04, ey0 + m + w * .04
    sx0, sy1 = sx1 - w * .2, sy0 + w * .24
    d.rectangle([sx0, sy0, sx1, sy1], fill='#2F6B4F')
    d.rectangle([sx0 + w * .02, sy0 + w * .02, sx1 - w * .02, sy1 - w * .02], fill='#FFFFFF')
    d.rectangle([sx0 + w * .04, sy0 + w * .04, sx1 - w * .04, sy1 - w * .04], fill='#2F6B4F')
    # 郵戳
    cx, cy, r = sx0 - w * .08, sy0 + w * .14, w * .1
    d.ellipse([cx - r, cy - r, cx + r, cy + r], outline='#C8473B', width=int(w * .018))
    # 文字線
    for j, yy in enumerate((.58, .66, .74)):
        d.rectangle([ex0 + w * .14, ey0 + (ey1 - ey0) * yy, ex0 + w * (.55 if j < 2 else .4), ey0 + (ey1 - ey0) * yy + w * .025], fill='#6A6255')
    return im.resize((size, size), Image.LANCZOS)

draw(192, .04).save(os.path.join(out, 'icon-192.png'))
draw(512, .04).save(os.path.join(out, 'icon-512.png'))
draw(512, .16).save(os.path.join(out, 'icon-maskable-512.png'))
print('ok')
