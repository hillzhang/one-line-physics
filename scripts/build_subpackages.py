#!/usr/bin/env python3
import os
import shutil
import subprocess
from PIL import Image

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(BASE_DIR, 'assets')

# 1. 主包核心素材 (随主包秒开加载，绝不报分包尚未加载错误，总计 ~1.15MB)
CORE_DIR = os.path.join(BASE_DIR, 'coreAssets')

# 2. 分包 1: 进阶主题图集 (~2.0MB ≤ 4MB)
THEME_DIR = os.path.join(BASE_DIR, 'subThemeAssets')

# 3. 分包 2: 商城棋盘背景与 BGM (~3.2MB ≤ 4MB)
MEDIA_DIR = os.path.join(BASE_DIR, 'subMediaAssets')

# 4. 分包 3: 扩展商城棋盘背景 (~1.8MB ≤ 4MB)
EXTRA_MEDIA_DIR = os.path.join(BASE_DIR, 'subMediaExtra')

# 主包素材清单 (启动主页背景、默认棋盘、方块贴图、初始水果主题与短音效)
CORE_IMAGES = [
    'bg.png',
    'game_board_bg.png',
    'game_board_bg_solid_green.png',
    'game_board_bg_solid_blue.png',
    'loading_art.png',
    'tile_default_v7.png',
    'tile_mahjong_v7.png',
    'tile_jelly_v7.png',
    'tile_wood_v7.png',
    'tile_metal_v7.png',
    'tile_biscuit_v7.png',
    'sprite_fruits.png',
    'sprite_fruits_2.png',
    'ui_icons_shop.png',
    'ui_icons_home.png',
    'ui_icons_vfx.png',
    'icon_restart.png',
    'icon_lock.png',
    'icon_coin.png'
]

# 进阶主题图集清单
THEME_IMAGES = [
    'sprite_cats.png',
    'sprite_cats_2.png',
    'sprite_desserts.png',
    'sprite_desserts_2.png',
    'sprite_ocean.png',
    'sprite_ocean_2.png',
    'sprite_cars.png',
    'sprite_cars_2.png',
    'sprite_animals.png',
    'sprite_animals_2.png',
    'sprite_succulents.png',
    'sprite_succulents_2.png',
    'sprite_space.png',
    'sprite_space_2.png',
    'sprite_sushi.png',
    'sprite_sushi_2.png',
    'sprite_gems.png',
    'sprite_gems_2.png'
]

# 商城背景清单
MEDIA_IMAGES = [
    'game_board_bg_beach.png',
    'game_board_bg_autumn.png',
    'game_board_bg_night.png',
    'game_board_bg_snow.png'
]

# 扩展商城背景清单
EXTRA_MEDIA_IMAGES = [
    'game_board_bg_sakura.png',
    'game_board_bg_underwater.png',
    'game_board_bg_lantern.png',
    'game_board_bg_mushroom.png'
]

def compress_image(src_path, dest_path):
    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    orig_size = os.path.getsize(src_path)
    
    # 图标与材质保留 RGBA 高清平滑边缘，避免 256 色量化产生暗色毛边
    if orig_size < 120 * 1024 or os.path.basename(src_path).startswith('tile_') or os.path.basename(src_path).startswith('sprite_fruits'):
        with Image.open(src_path) as im:
            im.save(dest_path, optimize=True)
        return

    with Image.open(src_path) as im:
        if im.mode == 'RGBA':
            # 清理全透明像素的黑底 RGB，防止量化混合出黑毛边
            px = im.load()
            w, h = im.size
            for y in range(h):
                for x in range(w):
                    if px[x, y][3] == 0:
                        px[x, y] = (255, 255, 255, 0)
            q = im.quantize(colors=256, method=Image.FASTOCTREE)
            q.save(dest_path, optimize=True)
        elif im.mode == 'RGB':
            q = im.convert('P', palette=Image.ADAPTIVE, colors=256)
            q.save(dest_path, optimize=True)
        else:
            im.save(dest_path, optimize=True)

def process_audio():
    # 短音效放主包 (仅 65KB)，保证无延迟播放
    core_audio_dir = os.path.join(CORE_DIR, 'audio')
    os.makedirs(core_audio_dir, exist_ok=True)
    for wav_name in ['clear.wav', 'click.wav']:
        shutil.copy2(os.path.join(ASSETS_DIR, wav_name), os.path.join(core_audio_dir, wav_name))
        
    # BGM 放在分包 subMediaAssets
    media_audio_dir = os.path.join(MEDIA_DIR, 'audio')
    os.makedirs(media_audio_dir, exist_ok=True)
    bgm_src = os.path.join(ASSETS_DIR, 'bgm_new.mp3')
    bgm_dest = os.path.join(media_audio_dir, 'bgm_new.mp3')
    
    cmd = [
        'ffmpeg', '-y', '-i', bgm_src,
        '-b:a', '64k',
        bgm_dest
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)

def get_dir_size(path):
    total = 0
    for root, _, files in os.walk(path):
        for f in files:
            total += os.path.getsize(os.path.join(root, f))
    return total

def main():
    print("=== 开始构建小游戏包体架构 (主包核心 + 分包扩展) ===")
    
    # 清理并创建目录
    for d in [CORE_DIR, THEME_DIR, MEDIA_DIR, EXTRA_MEDIA_DIR]:
        if os.path.exists(d):
            shutil.rmtree(d)
        os.makedirs(d, exist_ok=True)
        
    # 删除废弃的 subCoreAssets
    old_sub_core = os.path.join(BASE_DIR, 'subCoreAssets')
    if os.path.exists(old_sub_core):
        shutil.rmtree(old_sub_core)
        
    print("\n1. 处理音频素材...")
    process_audio()
    
    print("\n2. 处理主包核心素材 (coreAssets)...")
    for img in CORE_IMAGES:
        src = os.path.join(ASSETS_DIR, img)
        dest = os.path.join(CORE_DIR, img)
        if os.path.exists(src):
            compress_image(src, dest)
            
    print("\n3. 处理分包 1: 进阶主题 (subThemeAssets)...")
    for img in THEME_IMAGES:
        src = os.path.join(ASSETS_DIR, img)
        dest = os.path.join(THEME_DIR, img)
        if os.path.exists(src):
            compress_image(src, dest)
            
    print("\n4. 处理分包 2: 媒体与商城背景 (subMediaAssets)...")
    for img in MEDIA_IMAGES:
        src = os.path.join(ASSETS_DIR, img)
        dest = os.path.join(MEDIA_DIR, img)
        if os.path.exists(src):
            compress_image(src, dest)
            
    print("\n5. 处理分包 3: 扩展商城背景 (subMediaExtra)...")
    for img in EXTRA_MEDIA_IMAGES:
        src = os.path.join(ASSETS_DIR, img)
        dest = os.path.join(EXTRA_MEDIA_DIR, img)
        if os.path.exists(src):
            compress_image(src, dest)
            
    # 微信分包规范：分包必须有 game.js
    with open(os.path.join(THEME_DIR, 'game.js'), 'w') as f:
        f.write('// Subpackage entry for subThemeAssets\n')
    with open(os.path.join(MEDIA_DIR, 'game.js'), 'w') as f:
        f.write('// Subpackage entry for subMediaAssets\n')
    with open(os.path.join(EXTRA_MEDIA_DIR, 'game.js'), 'w') as f:
        f.write('// Subpackage entry for subMediaExtra\n')
        
    core_sz = get_dir_size(CORE_DIR) / (1024 * 1024)
    theme_sz = get_dir_size(THEME_DIR) / (1024 * 1024)
    media_sz = get_dir_size(MEDIA_DIR) / (1024 * 1024)
    extra_media_sz = get_dir_size(EXTRA_MEDIA_DIR) / (1024 * 1024)
    main_code_sz = (os.path.getsize(os.path.join(BASE_DIR, 'dist', 'main.js')) + os.path.getsize(os.path.join(BASE_DIR, 'game.js'))) / (1024 * 1024)
    total_main = core_sz + main_code_sz
    total_all = total_main + theme_sz + media_sz + extra_media_sz
    
    print("\n=== 包体大小核验 ===")
    print(f"主包总计 (代码+核心素材): {total_main:.2f} MB (限额 4.0 MB) -> {'[合格!]' if total_main <= 4.0 else '[超标!]'}")
    print(f"分包 1 (subThemeAssets) : {theme_sz:.2f} MB (限额 4.0 MB) -> {'[合格!]' if theme_sz <= 4.0 else '[超标!]'}")
    print(f"分包 2 (subMediaAssets) : {media_sz:.2f} MB (限额 4.0 MB) -> {'[合格!]' if media_sz <= 4.0 else '[超标!]'}")
    print(f"分包 3 (subMediaExtra)  : {extra_media_sz:.2f} MB (限额 4.0 MB) -> {'[合格!]' if extra_media_sz <= 4.0 else '[超标!]'}")
    print(f"分包 2 (subMediaAssets) : {media_sz:.2f} MB (限额 4.0 MB) -> {'[合格!]' if media_sz <= 4.0 else '[超标!]'}")
    print(f"全小游戏总包体积        : {total_all:.2f} MB (限额 20.0 MB) -> {'[合格!]' if total_all <= 20.0 else '[超标!]'}")

if __name__ == '__main__':
    main()
