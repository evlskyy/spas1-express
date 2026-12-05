#!/usr/bin/env python3
"""Pure-python PNG reader/resizer/writer (no deps). Builds PWA icons from assets/icon-master.png."""
import zlib, struct, os

def read_png(path):
    d = open(path, 'rb').read()
    assert d[:8] == b'\x89PNG\r\n\x1a\n'
    pos = 8; idat = b''; w = h = bd = ct = None
    while pos < len(d):
        ln = struct.unpack('>I', d[pos:pos+4])[0]; typ = d[pos+4:pos+8]
        data = d[pos+8:pos+8+ln]; pos += 12 + ln
        if typ == b'IHDR':
            w, h, bd, ct = struct.unpack('>IIBB', data[:10])
        elif typ == b'IDAT':
            idat += data
        elif typ == b'IEND':
            break
    assert bd == 8 and ct in (2, 6), (bd, ct)
    bpp = 3 if ct == 2 else 4
    raw = zlib.decompress(idat)
    stride = w * bpp
    out = bytearray(h * stride)
    prev = bytearray(stride)
    p = 0
    for y in range(h):
        f = raw[p]; p += 1
        row = bytearray(raw[p:p+stride]); p += stride
        if f == 1:
            for x in range(bpp, stride): row[x] = (row[x] + row[x-bpp]) & 255
        elif f == 2:
            for x in range(stride): row[x] = (row[x] + prev[x]) & 255
        elif f == 3:
            for x in range(stride):
                a = row[x-bpp] if x >= bpp else 0
                row[x] = (row[x] + ((a + prev[x]) >> 1)) & 255
        elif f == 4:
            for x in range(stride):
                a = row[x-bpp] if x >= bpp else 0
                b = prev[x]; c = prev[x-bpp] if x >= bpp else 0
                pa = abs(b - c); pb = abs(a - c); pc = abs(a + b - 2*c)
                pr = a if (pa <= pb and pa <= pc) else (b if pb <= pc else c)
                row[x] = (row[x] + pr) & 255
        out[y*stride:(y+1)*stride] = row
        prev = row
    return w, h, bpp, out

def resize(w, h, bpp, px, tw, th):
    out = bytearray(tw * th * bpp)
    sx = w / tw; sy = h / th
    for ty in range(th):
        y0 = int(ty * sy); y1 = max(y0 + 1, int((ty + 1) * sy))
        for tx in range(tw):
            x0 = int(tx * sx); x1 = max(x0 + 1, int((tx + 1) * sx))
            n = 0; sums = [0] * bpp
            for yy in range(y0, y1):
                base = yy * w * bpp
                for xx in range(x0, x1):
                    i = base + xx * bpp
                    for k in range(bpp): sums[k] += px[i+k]
                    n += 1
            o = (ty * tw + tx) * bpp
            for k in range(bpp): out[o+k] = sums[k] // n
    return out

def fullbleed(size, bpp, px, orange=(238, 77, 45)):
    """Paint pixels outside the rounded-rect tile with brand orange (maskable-safe)."""
    r = int(size * 0.235)
    out = bytearray(px)
    for y in range(size):
        for x in range(size):
            cx = cy = None
            if x < r and y < r: cx, cy = r, r
            elif x >= size - r and y < r: cx, cy = size - r - 1, r
            elif x < r and y >= size - r: cx, cy = r, size - r - 1
            elif x >= size - r and y >= size - r: cx, cy = size - r - 1, size - r - 1
            if cx is not None and (x - cx)**2 + (y - cy)**2 > r * r:
                i = (y * size + x) * bpp
                out[i], out[i+1], out[i+2] = orange
                if bpp == 4: out[i+3] = 255
    return out

def write_png(path, w, h, bpp, px):
    ct = 2 if bpp == 3 else 6
    stride = w * bpp
    raw = b''.join(b'\x00' + bytes(px[y*stride:(y+1)*stride]) for y in range(h))
    def chunk(typ, data):
        c = struct.pack('>I', len(data)) + typ + data
        return c + struct.pack('>I', zlib.crc32(typ + data) & 0xffffffff)
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, ct, 0, 0, 0))
    png += chunk(b'IDAT', zlib.compress(raw, 9))
    png += chunk(b'IEND', b'')
    open(path, 'wb').write(png)
    print('wrote', path, w, 'x', h)

os.makedirs('icons', exist_ok=True)
w, h, bpp, px = read_png('assets/icon-master.png')
print('master', w, h, bpp)
for size in (512, 192):
    small = resize(w, h, bpp, px, size, size)
    write_png(f'icons/icon-{size}.png', size, size, bpp, small)
    fb = fullbleed(size, bpp, small)
    if size == 512:
        write_png('icons/maskable-512.png', 512, 512, bpp, fb)
if True:
    a180 = resize(w, h, bpp, px, 180, 180)
    write_png('icons/apple-touch-icon.png', 180, 180, bpp, fullbleed(180, bpp, a180))
    a32 = resize(w, h, bpp, px, 32, 32)
    write_png('icons/favicon-32.png', 32, 32, bpp, fullbleed(32, bpp, a32))
print('done')
