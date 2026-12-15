# Menghapus latar abu-abu pada stiker maskot & memperkecil ukuran (Foto/ -> public/mascot/).
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

SRC = 'Foto/Gemini_Generated_Image_'
MAP = {
  'khdod5khdod5khdo.png': 'cape', 'hh7qurhh7qurhh7q.png': 'monitor', '8y96jx8y96jx8y96.png': 'badge',
  't41htgt41htgt41h.png': 'hacker', 'nqhigenqhigenqhi.jpeg': 'clipboard', 'huilzthuilzthuil.png': 'https',
  'u7bletu7bletu7bl.png': 'firewall', 'v3o59iv3o59iv3o5.png': 'server', 'nqynxgnqynxgnqyn.png': 'lock',
  'zthekzthekzthekz.png': 'alarm',
}
SIZE = 640
import sys; PREV = sys.argv[1]

def process(src, name):
    im = Image.open(SRC + src).convert('RGB').resize((SIZE, SIZE), Image.LANCZOS)
    a = np.asarray(im).astype(int)
    border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    bg = np.median(border, axis=0)
    is_white = bg.min() > 235
    # 1) flood fill dari tepi (latar luar)
    work = im.copy(); MAG = (255, 0, 255)
    thr = 14 if is_white else 40
    for i in range(0, SIZE, 24):
        for pt in [(i, 0), (i, SIZE - 1), (0, i), (SIZE - 1, i)]:
            px = work.getpixel(pt)
            if px != MAG and max(abs(px[k] - bg[k]) for k in range(3)) < 30:
                ImageDraw.floodfill(work, pt, MAG, thresh=thr)
    w = np.asarray(work).astype(int)
    outer = (w == MAG).all(axis=2)
    # 2) kantong latar yang terkurung (mis. di antara ekor & badan): cocokkan warna latar secara global
    near = (np.abs(a - bg).max(axis=2) < 16)
    sat = a.max(axis=2) - a.min(axis=2)
    bgmask = outer | (near & (sat < 22) & ~is_white)
    fg = ~bgmask
    alpha = Image.fromarray((fg * 255).astype('uint8'))
    alpha = alpha.filter(ImageFilter.MinFilter(5)).filter(ImageFilter.MaxFilter(5))   # buang bintik
    alpha = alpha.filter(ImageFilter.MinFilter(3)).filter(ImageFilter.GaussianBlur(1.1))
    out = im.convert('RGBA'); out.putalpha(alpha)
    out = out.crop(out.getbbox())
    out.save(f'public/mascot/{name}.png', optimize=True)
    # pratinjau di atas latar gelap
    prev = Image.new('RGBA', out.size, (19, 20, 22, 255)); prev.alpha_composite(out)
    prev.convert('RGB').save(PREV + f'/prev_{name}.png')

for s, n in MAP.items():
    process(s, n); print(n)
