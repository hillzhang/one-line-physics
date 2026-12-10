#!/usr/bin/env python3
from collections import deque
import glob
import os
from PIL import Image

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(BASE_DIR, 'assets')


def clean_tiny_fragments(cell: Image.Image, min_pixels: int = 120) -> Image.Image:
    w, h = cell.size
    px = cell.load()
    visited = [[False] * w for _ in range(h)]
    dirs = ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1))

    for y in range(h):
        for x in range(w):
            if visited[y][x] or px[x, y][3] == 0:
                continue
            comp = []
            q = deque([(x, y)])
            visited[y][x] = True
            while q:
                cx, cy = q.popleft()
                comp.append((cx, cy))
                for dx, dy in dirs:
                    nx, ny = cx + dx, cy + dy
                    if 0 <= nx < w and 0 <= ny < h and not visited[ny][nx] and px[nx, ny][3] > 0:
                        visited[ny][nx] = True
                        q.append((nx, ny))
            if len(comp) < min_pixels:
                for cx, cy in comp:
                    r, g, b, _ = px[cx, cy]
                    px[cx, cy] = (r, g, b, 0)
    return cell


def defringe_and_bleed(cell: Image.Image) -> Image.Image:
    """剥离深色背景抠图残留的不透明暗色轮廓(2~3px)，并外扩实体颜色防止缩放产生黑边"""
    w, h = cell.size
    px = cell.load()
    dirs4 = ((1, 0), (-1, 0), (0, 1), (0, -1))
    dirs8 = ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (-1, -1), (1, -1), (-1, 1))

    # 1. 清理极淡的孤立/暗色残留像素
    for y in range(h):
        for x in range(w):
            if px[x, y][3] < 96:
                px[x, y] = (0, 0, 0, 0)

    # 2. 剥离紧邻透明区的暗黑轮廓死皮 (最多向内剥 3 层，只剥亮度明显偏暗且非深色主体的外圈像素)
    for _ in range(3):
        to_clear = []
        for y in range(h):
            for x in range(w):
                r, g, b, a = px[x, y]
                if a == 0:
                    continue
                touches_transparent = False
                for dx, dy in dirs4:
                    nx, ny = x + dx, y + dy
                    if nx < 0 or nx >= w or ny < 0 or ny >= h or px[nx, ny][3] == 0:
                        touches_transparent = True
                        break
                if touches_transparent:
                    lum = (r + g + b) / 3.0
                    # 外圈明显染黑/染灰的轮廓 (lum < 120 且饱和度不高，或极暗 < 70)
                    sat = max(r, g, b) - min(r, g, b)
                    if lum < 75 or (lum < 125 and sat < 45) or a < 220:
                        to_clear.append((x, y))
        if not to_clear:
            break
        for x, y in to_clear:
            px[x, y] = (0, 0, 0, 0)

    # 3. 对最外层 1px 实体边缘做轻微半透明柔化抗锯齿 (保留鲜亮 RGB，A 设为 210)
    soft_edges = []
    for y in range(1, h - 1):
        for x in range(1, w - 1):
            r, g, b, a = px[x, y]
            if a >= 220:
                if any(px[x + dx, y + dy][3] == 0 for dx, dy in dirs4):
                    soft_edges.append((x, y, (r, g, b, 210)))
    for x, y, val in soft_edges:
        px[x, y] = val

    # 4. 对 alpha == 0 且紧邻非透明像素的外圈 2px 填充临近色 (alpha 仍为 0)，防止 LANCZOS 缩放混入黑底
    for _ in range(2):
        bleed = []
        for y in range(h):
            for x in range(w):
                if px[x, y][3] == 0 and px[x, y][:3] == (0, 0, 0):
                    sr = sg = sb = cnt = 0
                    for dx, dy in dirs8:
                        nx, ny = x + dx, y + dy
                        if 0 <= nx < w and 0 <= ny < h:
                            nr, ng, nb, na = px[nx, ny]
                            if na > 0 or (nr, ng, nb) != (0, 0, 0):
                                sr += nr
                                sg += ng
                                sb += nb
                                cnt += 1
                    if cnt > 0:
                        bleed.append((x, y, (sr // cnt, sg // cnt, sb // cnt, 0)))
        for x, y, val in bleed:
            px[x, y] = val

    return cell


def normalize_sheet(path: str) -> None:
    im = Image.open(path).convert('RGBA')
    w, h = im.size
    out = Image.new('RGBA', (w, h), (0, 0, 0, 0))

    cell_w = w / 3.0
    cell_h = h / 3.0
    target_max = int(min(cell_w, cell_h) * 0.78)

    for row in range(3):
        for col in range(3):
            x0 = round(col * cell_w)
            y0 = round(row * cell_h)
            x1 = round((col + 1) * cell_w)
            y1 = round((row + 1) * cell_h)
            cw = x1 - x0
            ch = y1 - y0

            cell = clean_tiny_fragments(im.crop((x0, y0, x1, y1)))
            cell = defringe_and_bleed(cell)
            bbox = cell.getchannel('A').getbbox()
            if not bbox:
                continue

            item = cell.crop(bbox)
            iw, ih = item.size
            scale = target_max / max(iw, ih)
            nw = max(1, round(iw * scale))
            nh = max(1, round(ih * scale))
            resized = item.resize((nw, nh), Image.LANCZOS)

            px = x0 + (cw - nw) // 2
            py = y0 + (ch - nh) // 2
            out.paste(resized, (px, py), resized)

    out.save(path, optimize=True)


def main():
    sheets = sorted(glob.glob(os.path.join(ASSETS_DIR, 'sprite_*.png')))
    for p in sheets:
        normalize_sheet(p)
        print('Centered:', os.path.basename(p))
    print(f'Done! Normalized {len(sheets)} sprite sheets.')


if __name__ == '__main__':
    main()
