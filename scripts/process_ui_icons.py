#!/usr/bin/env python3
from collections import deque
import os
from PIL import Image

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(BASE_DIR, 'assets')

CELL_SIZE = 192
INNER_MAX = 156


def is_near_white(r: int, g: int, b: int, thresh: int = 238, sat_thresh: int = 20) -> bool:
    return r >= thresh and g >= thresh and b >= thresh and (max(r, g, b) - min(r, g, b)) <= sat_thresh


def remove_white_bg_floodfill(im: Image.Image) -> Image.Image:
    rgba = im.convert('RGBA')
    w, h = rgba.size
    px = rgba.load()

    visited = [[False] * w for _ in range(h)]
    bg_mask = [[False] * w for _ in range(h)]
    q = deque()

    for x in range(w):
        for y in (0, h - 1):
            r, g, b, _ = px[x, y]
            if is_near_white(r, g, b):
                visited[y][x] = True
                bg_mask[y][x] = True
                q.append((x, y))
    for y in range(1, h - 1):
        for x in (0, w - 1):
            r, g, b, _ = px[x, y]
            if is_near_white(r, g, b):
                visited[y][x] = True
                bg_mask[y][x] = True
                q.append((x, y))

    dirs = ((1, 0), (-1, 0), (0, 1), (0, -1))
    while q:
        cx, cy = q.popleft()
        for dx, dy in dirs:
            nx, ny = cx + dx, cy + dy
            if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx]:
                r, g, b, _ = px[nx, ny]
                if is_near_white(r, g, b):
                    visited[ny][nx] = True
                    bg_mask[ny][nx] = True
                    q.append((nx, ny))

    for y in range(h):
        for x in range(w):
            if bg_mask[y][x]:
                r, g, b, _ = px[x, y]
                px[x, y] = (r, g, b, 0)

    # 1px 过渡抗锯齿羽化
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if bg_mask[y][x]:
                continue
            if any(bg_mask[y + dy][x + dx] for dx, dy in dirs):
                r, g, b, _ = px[x, y]
                lum = (r + g + b) / 3.0
                if lum > 220 and (max(r, g, b) - min(r, g, b)) < 25:
                    alpha = int(max(0, min(255, (240 - lum) / 20.0 * 255)))
                    px[x, y] = (r, g, b, alpha)

    return rgba


def process_sheet(src_name: str, dest_name: str) -> None:
    src_path = os.path.join(BASE_DIR, src_name)
    if not os.path.exists(src_path):
        src_path = os.path.join(BASE_DIR, 'creative_apply', src_name)
    im = Image.open(src_path).convert('RGB')
    w, h = im.size
    cw, ch = w // 3, h // 2

    out = Image.new('RGBA', (CELL_SIZE * 3, CELL_SIZE * 2), (0, 0, 0, 0))

    for r in range(2):
        for c in range(3):
            cell = im.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            clean = remove_white_bg_floodfill(cell)
            bbox = clean.getchannel('A').getbbox()
            if not bbox:
                continue
            item = clean.crop(bbox)
            iw, ih = item.size
            scale = INNER_MAX / max(iw, ih)
            nw = max(1, round(iw * scale))
            nh = max(1, round(ih * scale))
            resized = item.resize((nw, nh), Image.LANCZOS)

            px = c * CELL_SIZE + (CELL_SIZE - nw) // 2
            py = r * CELL_SIZE + (CELL_SIZE - nh) // 2
            out.paste(resized, (px, py), resized)

    dest_path = os.path.join(ASSETS_DIR, dest_name)
    out.save(dest_path, optimize=True)
    print(f'Saved {dest_path} ({out.size}, {os.path.getsize(dest_path) / 1024:.1f} KB)')


def main():
    process_sheet('Mobile_game_UI_icons_sprite_33c912c1.jpg', 'ui_icons_shop.png')
    process_sheet('Mobile_game_menu_icons_grid_46d42431.jpg', 'ui_icons_home.png')
    process_sheet('vfx_icons_raw.jpg', 'ui_icons_vfx.png')


if __name__ == '__main__':
    main()

