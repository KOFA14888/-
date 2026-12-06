#!/usr/bin/env python3
"""Генерация legacy PNG-иконок (mipmap-*dpi/ic_launcher.png) для Android 7.0–7.1.

Для Android 8+ используется адаптивная иконка из векторных drawable.
Запуск:  python3 tools/make_icons.py
"""
import math
import os

from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
RES = os.path.join(ROOT, "app", "src", "main", "res")

DENSITIES = {
    "mdpi": 48,
    "hdpi": 72,
    "xhdpi": 96,
    "xxhdpi": 144,
    "xxxhdpi": 192,
}
SS = 8  # суперсэмплинг


def lerp(a, b, t):
    return tuple(int(round(a[i] + (b[i] - a[i]) * t)) for i in range(3))


def gradient_bg(size, seed=216):
    """Диагональный градиент, как в ic_launcher_background.xml."""
    c0, c1, c2 = (16, 24, 32), (22, 35, 46), (10, 42, 63)
    img = Image.new("RGB", (seed, seed))
    px = img.load()
    d = math.hypot(seed, seed)
    for y in range(seed):
        for x in range(seed):
            t = (x + y) / d
            col = lerp(c0, c1, min(1.0, t / 0.55)) if t < 0.55 else lerp(c1, c2, (t - 0.55) / 0.45)
            px[x, y] = col
    return img.resize((size, size), Image.BILINEAR).convert("RGBA")


def layer(size):
    img = Image.new("RGBA", (size, size), (0, 0, 0, 0))
    return img, ImageDraw.Draw(img, "RGBA")


def disc(draw, cx, cy, r, fill):
    draw.ellipse([cx - r, cy - r, cx + r, cy + r], fill=fill)


def sparkle(draw, cx, cy, s, fill):
    """Четырёхконечная звезда с вогнутыми сторонами."""
    path = []
    steps = 96
    for i in range(steps + 1):
        a = 2 * math.pi * i / steps - math.pi / 2
        rr = s * (abs(math.cos(2 * a)) ** 0.6)
        rr = max(rr, s * 0.12)
        path.append((cx + rr * math.cos(a), cy + rr * math.sin(a)))
    draw.polygon(path, fill=fill)


def build(size):
    S = size * SS
    u = S / 108.0
    cx = cy = 54 * u

    img = gradient_bg(S)

    # мягкий диагональный свет
    l, d = layer(S)
    d.polygon([(0, S), (S, 0), (S, S)], fill=(255, 255, 255, 16))
    img.alpha_composite(l)

    # корпус объектива (градиентное кольцо)
    l, d = layer(S)
    steps = int(27 * u)
    for i in range(steps, 0, -1):
        t = i / steps
        col = lerp((18, 85, 127), (120, 225, 255), 1 - t)
        disc(d, cx, cy, i, col + (255,))
    l = l.filter(ImageFilter.GaussianBlur(0.8 * u))
    img.alpha_composite(l)

    # тёмное кольцо
    l, d = layer(S)
    disc(d, cx, cy, 21 * u, (9, 16, 23, 255))
    img.alpha_composite(l)

    # линза (радиальный градиент)
    l, d = layer(S)
    steps = int(12 * u)
    for i in range(steps, 0, -1):
        t = i / steps
        col = lerp((150, 236, 255), (10, 40, 62), t)
        disc(d, cx - 1.2 * u, cy - 1.2 * u, i, col + (255,))
    l = l.filter(ImageFilter.GaussianBlur(0.5 * u))
    img.alpha_composite(l)

    # зрачок + блик
    l, d = layer(S)
    disc(d, cx, cy, 5.5 * u, (4, 16, 26, 235))
    img.alpha_composite(l)
    l, d = layer(S)
    disc(d, cx - 7 * u, cy - 7.5 * u, 2.6 * u, (255, 255, 255, 200))
    img.alpha_composite(l)

    # AI-искры
    l, d = layer(S)
    sparkle(d, 79 * u, 28 * u, 8.5 * u, (255, 255, 255, 255))
    sparkle(d, 28 * u, 80 * u, 5.5 * u, (150, 230, 255, 235))
    l = l.filter(ImageFilter.GaussianBlur(0.3 * u))
    img.alpha_composite(l)

    return img.resize((size, size), Image.LANCZOS)


def main():
    for name, size in DENSITIES.items():
        outdir = os.path.join(RES, "mipmap-%s" % name)
        os.makedirs(outdir, exist_ok=True)
        out = os.path.join(outdir, "ic_launcher.png")
        build(size).save(out, "PNG", optimize=True)
        print("ok", out, os.path.getsize(out), "bytes")


if __name__ == "__main__":
    main()
