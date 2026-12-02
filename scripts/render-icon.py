#!/usr/bin/env python3
"""Resize the Stream Cleric PNGs into the icons electron-builder expects.

The art lives in build/brand. This does not redraw it. Exact sizes are copied
from the matching source PNG. 16 and 48 are area-averaged from the next larger
source. Windows ICO and macOS ICNS are packed from those pixels. Stdlib only.
"""

import math
import struct
import sys
import zlib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
BRAND = ROOT / "build" / "brand"
ICON_DIR = ROOT / "build" / "icons"
SOURCE_SIZES = (32, 64, 128, 256, 512, 1024)


def clamp(value: float) -> int:
    return max(0, min(255, int(round(value))))


def paeth(left: int, up: int, upper_left: int) -> int:
    estimate = left + up - upper_left
    left_distance = abs(estimate - left)
    up_distance = abs(estimate - up)
    upper_distance = abs(estimate - upper_left)
    if left_distance <= up_distance and left_distance <= upper_distance:
        return left
    if up_distance <= upper_distance:
        return up
    return upper_left


def read_png(path: Path) -> tuple[int, int, bytes]:
    data = path.read_bytes()
    if data[:8] != b"\x89PNG\r\n\x1a\n":
        raise SystemExit(f"{path} is not a PNG")
    pos = 8
    width = height = bit_depth = color_type = None
    idat = b""
    while pos + 8 <= len(data):
        length = struct.unpack(">I", data[pos : pos + 4])[0]
        tag = data[pos + 4 : pos + 8]
        chunk = data[pos + 8 : pos + 8 + length]
        pos += 12 + length
        if tag == b"IHDR":
            width, height, bit_depth, color_type, compression, png_filter, interlace = struct.unpack(">IIBBBBB", chunk)
            if bit_depth != 8 or compression != 0 or png_filter != 0 or interlace != 0:
                raise SystemExit(f"{path} uses a PNG layout this script does not resize")
            if color_type not in (2, 6):
                raise SystemExit(f"{path} is not an RGB or RGBA PNG")
        elif tag == b"IDAT":
            idat += chunk
        elif tag == b"IEND":
            break
    if width is None or height is None or color_type is None:
        raise SystemExit(f"{path} is missing an image header")
    channels = 4 if color_type == 6 else 3
    raw = zlib.decompress(idat)
    stride = width * channels
    rows = []
    cursor = 0
    previous = bytearray(stride)
    for _y in range(height):
        filter_type = raw[cursor]
        cursor += 1
        row = bytearray(raw[cursor : cursor + stride])
        cursor += stride
        if filter_type == 1:
            for x in range(stride):
                left = row[x - channels] if x >= channels else 0
                row[x] = (row[x] + left) & 255
        elif filter_type == 2:
            for x in range(stride):
                row[x] = (row[x] + previous[x]) & 255
        elif filter_type == 3:
            for x in range(stride):
                left = row[x - channels] if x >= channels else 0
                row[x] = (row[x] + ((left + previous[x]) // 2)) & 255
        elif filter_type == 4:
            for x in range(stride):
                left = row[x - channels] if x >= channels else 0
                up = previous[x]
                upper_left = previous[x - channels] if x >= channels else 0
                row[x] = (row[x] + paeth(left, up, upper_left)) & 255
        elif filter_type != 0:
            raise SystemExit(f"{path} has an unknown PNG filter")
        previous = row
        rows.append(row)
    rgba = bytearray(width * height * 4)
    for y, row in enumerate(rows):
        for x in range(width):
            src = x * channels
            dst = (y * width + x) * 4
            rgba[dst] = row[src]
            rgba[dst + 1] = row[src + 1]
            rgba[dst + 2] = row[src + 2]
            rgba[dst + 3] = row[src + 3] if channels == 4 else 255
    return width, height, bytes(rgba)


def resize(src_w: int, src_h: int, src: bytes, dst: int) -> bytes:
    """Area-average one square image down to dst x dst. Alpha is premultiplied."""
    out = bytearray(dst * dst * 4)
    for y in range(dst):
        y0 = y * src_h / dst
        y1 = (y + 1) * src_h / dst
        y_start = int(y0)
        y_end = min(src_h, math.ceil(y1))
        for x in range(dst):
            x0 = x * src_w / dst
            x1 = (x + 1) * src_w / dst
            x_start = int(x0)
            x_end = min(src_w, math.ceil(x1))
            acc = [0.0, 0.0, 0.0, 0.0]
            for sy in range(y_start, y_end):
                y_cover = min(sy + 1, y1) - max(sy, y0)
                if y_cover <= 0:
                    continue
                row = sy * src_w
                for sx in range(x_start, x_end):
                    x_cover = min(sx + 1, x1) - max(sx, x0)
                    if x_cover <= 0:
                        continue
                    weight = x_cover * y_cover
                    index = (row + sx) * 4
                    alpha = src[index + 3] / 255
                    acc[0] += src[index] * alpha * weight
                    acc[1] += src[index + 1] * alpha * weight
                    acc[2] += src[index + 2] * alpha * weight
                    acc[3] += alpha * weight
            offset = (y * dst + x) * 4
            if acc[3] <= 0:
                continue
            for channel in range(3):
                out[offset + channel] = clamp(acc[channel] / acc[3])
            out[offset + 3] = clamp(acc[3] / ((x1 - x0) * (y1 - y0)) * 255)
    return bytes(out)


def load_icons() -> dict[int, tuple[int, int, bytes]]:
    loaded = {}
    for size in SOURCE_SIZES:
        path = BRAND / f"icon-{size}.png"
        if not path.exists():
            raise SystemExit(f"missing {path}")
        loaded[size] = read_png(path)
    return loaded


def icon_rgba(size: int, sources: dict[int, tuple[int, int, bytes]]) -> bytes:
    if size in sources:
        width, height, rgba = sources[size]
        if (width, height) != (size, size):
            raise SystemExit(f"icon-{size}.png is {width}x{height}")
        return rgba
    larger = min(source for source in sources if source > size)
    width, height, rgba = sources[larger]
    return resize(width, height, rgba, size)


def png_bytes(size: int, rgba: bytes) -> bytes:
    def chunk(tag: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + tag + data + struct.pack(">I", zlib.crc32(tag + data) & 0xFFFFFFFF)

    raw = b"".join(b"\x00" + rgba[y * size * 4 : (y + 1) * size * 4] for y in range(size))
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", struct.pack(">IIBBBBB", size, size, 8, 6, 0, 0, 0))
    png += chunk(b"IDAT", zlib.compress(raw, 9))
    png += chunk(b"IEND", b"")
    return png


def write_png(path: Path, size: int, rgba: bytes) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(png_bytes(size, rgba))


def samples_for(size: int) -> int:
    """Kept so the icns packaging probe can still report a size table."""
    if size <= 32:
        return 6
    if size <= 64:
        return 4
    if size <= 128:
        return 3
    if size <= 512:
        return 2
    return 1


def write_ico(path: Path, pngs: list[tuple[int, bytes]]) -> None:
    count = len(pngs)
    header = struct.pack("<HHH", 0, 1, count)
    offset = 6 + 16 * count
    entries = b""
    blobs = b""
    for size, data in pngs:
        width = 0 if size >= 256 else size
        height = 0 if size >= 256 else size
        entries += struct.pack("<BBBBHHII", width, height, 0, 0, 1, 32, len(data), offset)
        offset += len(data)
        blobs += data
    path.write_bytes(header + entries + blobs)


def linux_png_sizes():
    """PNG files written under build/icons. Linux packaging reads that directory."""
    return (16, 32, 48, 64, 128, 256, 512)


def icns_kinds():
    """OSTypes stored in build/icon.icns. ic10 is 512pt at 2x (1024px)."""
    return [
        (16, b"icp4"),
        (32, b"icp5"),
        (32, b"ic11"),
        (64, b"icp6"),
        (64, b"ic12"),
        (128, b"ic07"),
        (256, b"ic08"),
        (256, b"ic13"),
        (512, b"ic09"),
        (512, b"ic14"),
        (1024, b"ic10"),
    ]


def sizes_to_render():
    sizes = list(linux_png_sizes())
    for size, _tag in icns_kinds():
        if size not in sizes:
            sizes.append(size)
    return tuple(sizes)


def write_icns(path: Path, pngs: dict[int, bytes]) -> None:
    chunks = b""
    for size, tag in icns_kinds():
        data = pngs.get(size)
        if data is None:
            continue
        chunks += tag + struct.pack(">I", len(data) + 8) + data
    path.write_bytes(b"icns" + struct.pack(">I", len(chunks) + 8) + chunks)


def probe(size: int, rgba: bytes) -> None:
    import json

    def pixel(x, y):
        index = (y * size + x) * 4
        return list(rgba[index : index + 4])

    blue = 0
    gold = 0
    for index in range(0, len(rgba), 4):
        red, green, blue_channel, alpha = rgba[index : index + 4]
        if alpha < 200:
            continue
        if blue_channel > red + 30 and blue_channel > 80:
            blue += 1
        if red > 150 and green > 90 and red > blue_channel + 40:
            gold += 1
    print(json.dumps({
        "center": pixel(size // 2, size // 2),
        "corner": pixel(0, 0),
        "mid": pixel(size // 2, size // 3),
        "blue": blue,
        "gold": gold,
    }))


def write_logo(size: int) -> None:
    source = BRAND / "logo-4096.png"
    if not source.exists():
        raise SystemExit(f"missing {source}")
    width, height, rgba = read_png(source)
    if width != height:
        raise SystemExit(f"{source} is not square")
    scaled = rgba if width == size else resize(width, height, rgba, size)
    write_png(ROOT / "src" / "renderer" / "logo.png", size, scaled)


def main() -> None:
    sources = load_icons()
    args = sys.argv[1:]
    if "--probe" in args:
        size = int(args[args.index("--size") + 1]) if "--size" in args else 32
        probe(size, icon_rgba(size, sources))
        return
    rendered = {}
    linux_sizes = linux_png_sizes()
    for size in sizes_to_render():
        rgba = icon_rgba(size, sources)
        rendered[size] = rgba
        if size not in linux_sizes:
            continue
        destination = ICON_DIR / f"{size}x{size}.png"
        write_png(destination, size, rgba)
        print(destination)
    packaging = ROOT / "packaging" / "stream-cleric.png"
    write_png(packaging, 256, rendered[256])
    print(packaging)
    write_png(ROOT / "build" / "icon.png", 256, rendered[256])
    write_png(ROOT / "src" / "renderer" / "favicon.png", 32, rendered[32])
    write_logo(512)
    encoded = {size: png_bytes(size, rgba) for size, rgba in rendered.items()}
    ico = ROOT / "build" / "icon.ico"
    icns = ROOT / "build" / "icon.icns"
    write_ico(ico, [(size, encoded[size]) for size in (16, 32, 48, 64, 128, 256) if size in encoded])
    write_icns(icns, encoded)
    print(ico)
    print(icns)


if __name__ == "__main__":
    main()
