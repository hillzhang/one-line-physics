#!/usr/bin/env python3
import os
from collections import deque
from PIL import Image

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INPUT_PATH = os.path.join(BASE_DIR, 'creative_apply', 'Game_tile_blocks_grid_fe8cc00b.jpg')
ASSETS_DIR = os.path.join(BASE_DIR, 'assets')

NAMES = [
    ['default', 'mahjong', 'jelly'],
    ['wood', 'metal', 'biscuit'],
]

TARGET_CANVAS_W = 252
TARGET_CANVAS_H = 285
TARGET_TILE_W = 183
TARGET_TILE_H = 207
ANCHOR_Y = 126


def is_near_white(r: int, g: int, b: int, thresh: int = 236, sat_thresh: int = 20) -> bool:
    return r >= thresh and g >= thresh and b >= thresh and (max(r, g, b) - min(r, g, b)) <= sat_thresh


def remove_white_bg_floodfill(im: Image.Image) -> Image.Image:
    rgba = im.convert('RGBA')
    w, h = rgba.size
    px = rgba.load()

    visited = [[False] * w for _ in range(h)]
    bg_mask = [[False] * w for _ in range(h)]
    q = deque()

    # 从四条边开始 BFS 泛洪，保护牌面内部的白色区域不被误伤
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

    # 1. 背景全透明
    for y in range(h):
        for x in range(w):
            if bg_mask[y][x]:
                r, g, b, _ = px[x, y]
                px[x, y] = (r, g, b, 0)

    # 2. 对紧邻透明背景的 1px 浅色过渡边缘做柔和羽化抗锯齿
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            if bg_mask[y][x]:
                continue
            touches_bg = any(bg_mask[y + dy][x + dx] for dx, dy in dirs)
            if touches_bg:
                r, g, b, _ = px[x, y]
                lum = (r + g + b) / 3.0
                if lum > 220 and (max(r, g, b) - min(r, g, b)) < 25:
                    # 越接近 240 越透明
                    alpha = int(max(0, min(255, (240 - lum) / 20.0 * 255)))
                    px[x, y] = (r, g, b, alpha)

    return rgba


def main():
    if not os.path.exists(INPUT_PATH):
        raise FileNotFoundError(f'Input not found: {INPUT_PATH}')

    sheet = Image.open(INPUT_PATH).convert('RGB')
    w, h = sheet.size
    cw, ch = w // 3, h // 2

    for r in range(2):
        for c in range(3):
            name = NAMES[r][c]
            cell = sheet.crop((c * cw, r * ch, (c + 1) * cw, (r + 1) * ch))
            clean = remove_white_bg_floodfill(cell)

            bbox = clean.getbbox()
            if not bbox:
                raise RuntimeError(f'Empty bbox for {name}')
            cropped = clean.crop(bbox)

            new_w = TARGET_TILE_W
            new_h = TARGET_TILE_H
            resized = cropped.resize((new_w, new_h), Image.LANCZOS)

            canvas = Image.new('RGBA', (TARGET_CANVAS_W, TARGET_CANVAS_H), (0, 0, 0, 0))
            paste_x = (TARGET_CANVAS_W - new_w) // 2
            # 拉伸成竖长方体后，顶面视觉中心约在高度 40% 处，对齐 ANCHOR_Y = 84
            paste_y = ANCHOR_Y - round(new_h * 0.40)
            canvas.paste(resized, (paste_x, paste_y), resized)

            out_path = os.path.join(ASSETS_DIR, f'tile_{name}_v7.png')
            canvas.save(out_path, optimize=True)
            print(f'Saved {out_path} ({new_w}x{new_h} at ({paste_x}, {paste_y}))')


if __name__ == '__main__':
    main()

