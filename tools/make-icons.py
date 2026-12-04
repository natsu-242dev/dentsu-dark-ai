import math
import struct
import zlib
import os

OUT = "icons"
os.makedirs(OUT, exist_ok=True)


def clamp(v, a=0.0, b=1.0):
    return a if v < a else b if v > b else v


def lerp(a, b, t):
    return a + (b - a) * t


def rounded_rect(x, y, x0, y0, x1, y1, r):
    cx = min(max(x, x0 + r), x1 - r)
    cy = min(max(y, y0 + r), y1 - r)
    dx = x - cx
    dy = y - cy
    return (dx * dx + dy * dy) <= r * r


def d_shape(x, y, x0, x1, y0, y1, thickness):
    h = y1 - y0
    r_out = h / 2.0
    cx_out = x1 - r_out
    ymid = (y0 + y1) / 2.0

    outer_rect = x0 <= x <= cx_out and y0 <= y <= y1
    outer_circle = ((x - cx_out) ** 2 + (y - ymid) ** 2) <= r_out * r_out
    if not (outer_rect or outer_circle):
        return False

    ix0 = x0 + thickness
    r_in = r_out - thickness
    cx_in = x1 - r_out
    inner_rect = ix0 <= x <= cx_in and (y0 + thickness) <= y <= (y1 - thickness)
    inner_circle = ((x - cx_in) ** 2 + (y - ymid) ** 2) <= r_in * r_in
    return not (inner_rect or inner_circle)


def render(size, bleed):
    img = bytearray(size * size * 4)
    pad = 0 if bleed else size * 0.19
    tile_r = 0 if bleed else size * 0.235
    x0, y0 = pad, pad
    x1, y1 = size - pad, size - pad

    letters_x0 = size * (0.20 if not bleed else 0.26)
    letters_x1 = size * (0.80 if not bleed else 0.74)
    top = size * (0.31 if not bleed else 0.335)
    bottom = size * (0.69 if not bleed else 0.665)
    thick = (bottom - top) * 0.20
    gap = (letters_x1 - letters_x0) * 0.085
    d_width = (letters_x1 - letters_x0 - gap * 2) * 0.40
    i_width = (letters_x1 - letters_x0 - gap * 2) * 0.16

    a0 = letters_x0
    a1 = a0 + d_width
    b0 = a1 + gap
    b1 = b0 + d_width
    i0 = b1 + gap
    i1 = i0 + i_width

    samples = 2
    inv = 1.0 / (samples * samples)

    for py in range(size):
        for px in range(size):
            rr = gg = bb = aa = 0.0

            for sy in range(samples):
                for sx in range(samples):
                    x = px + (sx + 0.5) / samples
                    y = py + (sy + 0.5) / samples

                    if not bleed and not rounded_rect(x, y, x0, y0, x1, y1, tile_r):
                        continue

                    gx = (x - x0) / max(1.0, (x1 - x0))
                    gy = (y - y0) / max(1.0, (y1 - y0))
                    base_r = lerp(18, 7, gy)
                    base_g = lerp(21, 9, gy)
                    base_b = lerp(28, 13, gy)

                    hx = x1 - size * 0.18
                    hy = y0 + size * 0.12
                    hd = math.hypot(x - hx, y - hy) / (size * 0.55)
                    halo = clamp(1.0 - hd) ** 2
                    base_r += 12 * halo
                    base_g += 38 * halo
                    base_b += 78 * halo

                    letter = (
                        d_shape(x, y, a0, a1, top, bottom, thick)
                        or d_shape(x, y, b0, b1, top, bottom, thick)
                        or (i0 <= x <= i1 and top <= y <= bottom)
                    )

                    if letter:
                        t = clamp(((x - letters_x0) / (letters_x1 - letters_x0)) * 0.65 + gy * 0.35)
                        rr += lerp(255, 126, t)
                        gg += lerp(255, 180, t)
                        bb += lerp(255, 255, t)
                    else:
                        rr += base_r
                        gg += base_g
                        bb += base_b

                    aa += 1.0

            idx = (py * size + px) * 4
            if aa <= 0:
                img[idx:idx + 4] = b"\x00\x00\x00\x00"
                continue

            coverage = aa * inv
            img[idx] = int(round(clamp(rr / aa, 0, 255)))
            img[idx + 1] = int(round(clamp(gg / aa, 0, 255)))
            img[idx + 2] = int(round(clamp(bb / aa, 0, 255)))
            img[idx + 3] = int(round(255 * clamp(coverage)))

    return bytes(img)


def write_png(path, size, raw):
    rows = b"".join(b"\x00" + raw[y * size * 4:(y + 1) * size * 4] for y in range(size))

    def chunk(tag, data):
        return (
            struct.pack(">I", len(data))
            + tag
            + data
            + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)
        )

    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(rows, 9))
    png += chunk(b"IEND", b"")
    with open(path, "wb") as handle:
        handle.write(png)


for size, bleed, name in [
    (192, False, "icon-192.png"),
    (512, False, "icon-512.png"),
    (512, True, "icon-maskable-512.png"),
    (180, False, "apple-touch-icon.png"),
]:
    write_png(os.path.join(OUT, name), size, render(size, bleed))
    print("wrote", name)
