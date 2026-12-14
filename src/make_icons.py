#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""生成 PWA 图标：蓝底 + 「语」字，带兜底几何图形。"""
import os
try:
    from PIL import Image, ImageDraw, ImageFont
except ImportError:
    raise SystemExit("需要 Pillow")

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(os.path.dirname(HERE), "icons")
os.makedirs(OUT, exist_ok=True)
FONTS = ["/System/Library/Fonts/PingFang.ttc", "/System/Library/Fonts/Hiragino Sans GB.ttc",
         "/System/Library/Fonts/STHeiti Medium.ttc"]

def make(size, path, pad_ratio=0.0):
    S = size * 4  # 超采样后缩小，边缘干净
    img = Image.new("RGBA", (S, S), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    radius = int(S * (0.22 if pad_ratio == 0 else 0.5))
    d.rounded_rectangle([0, 0, S - 1, S - 1], radius=radius, fill=(10, 132, 255, 255))
    txt = "语"
    font = None
    for f in FONTS:
        if os.path.exists(f):
            try:
                font = ImageFont.truetype(f, int(S * 0.56)); break
            except Exception:
                continue
    if font is None:
        font = ImageFont.load_default()
    box = d.textbbox((0, 0), txt, font=font)
    w, h = box[2] - box[0], box[3] - box[1]
    d.text(((S - w) / 2 - box[0], (S - h) / 2 - box[1] - S * 0.01), txt, font=font, fill=(255, 255, 255, 255))
    img = img.resize((size, size), Image.LANCZOS)
    img.save(path)
    print("wrote", path, size)

for s in (180, 192, 512):
    make(s, os.path.join(OUT, "icon-%d.png" % s))
