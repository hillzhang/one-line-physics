#!/usr/bin/env python3
import os
import shutil
import subprocess
from PIL import Image

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ASSETS_DIR = os.path.join(BASE_DIR, 'assets')
CORE_DIR = os.path.join(BASE_DIR, 'subCoreAssets')
THEME_DIR = os.path.join(BASE_DIR, 'subThemeAssets')

# 核心分包素材清单 (基础棋盘、主页背景、默认方块贴图、初始解锁水果/猫咪/甜品主题与音频)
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
    'sprite_cats.png',
    'sprite_cats_2.png',
    'sprite_desserts.png',
    'sprite_desserts_2.png'
]

# 进阶主题分包素材清单 (高阶可解锁主题与商城棋盘背景)
THEME_IMAGES = [
    'game_board_bg_beach.png',
    'game_board_bg_autumn.png',
    'game_board_bg_night.png',
    'game_board_bg_snow.png',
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

def compress_image(src_path, dest_path):
    os.makedirs(os.path.dirname(dest_path), exist_ok=True)
    orig_size = os.path.getsize(src_path)
    
    # 小图 (< 50KB) 直接保存或拷贝
    if orig_size < 50 * 1024:
        shutil.copy2(src_path, dest_path)
        new_size = os.path.getsize(dest_path)
        print(f"  [Copy] {os.path.basename(src_path)}: {orig_size/1024:.1f}KB")
        return

    with Image.open(src_path) as im:
        if im.mode == 'RGBA':
            # RGBA 雪碧图：采用 256 色 FASTOCTREE 量化保留透明通道
            q = im.quantize(colors=256, method=Image.FASTOCTREE)
            q.save(dest_path, optimize=True)
        elif im.mode == 'RGB':
            # RGB 背景图：自适应 256 色调色板量化
            q = im.convert('P', palette=Image.ADAPTIVE, colors=256)
            q.save(dest_path, optimize=True)
        else:
            # 其它格式 (如已是 P 模式)
            im.save(dest_path, optimize=True)
            
    new_size = os.path.getsize(dest_path)
    ratio = (1 - new_size / orig_size) * 100
    print(f"  [Quantize] {os.path.basename(src_path)}: {orig_size/1024:.1f}KB -> {new_size/1024:.1f}KB (-{ratio:.1f}%)")

def process_audio():
    audio_dest_dir = os.path.join(CORE_DIR, 'audio')
    os.makedirs(audio_dest_dir, exist_ok=True)
    
    # 1. 压缩 BGM 到 64kbps MP3
    bgm_src = os.path.join(ASSETS_DIR, 'bgm_new.mp3')
    bgm_dest = os.path.join(audio_dest_dir, 'bgm_new.mp3')
    orig_bgm_sz = os.path.getsize(bgm_src)
    
    cmd = [
        'ffmpeg', '-y', '-i', bgm_src,
        '-b:a', '64k',
        bgm_dest
    ]
    subprocess.run(cmd, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
    new_bgm_sz = os.path.getsize(bgm_dest)
    print(f"  [BGM] bgm_new.mp3: {orig_bgm_sz/1024:.1f}KB -> {new_bgm_sz/1024:.1f}KB (-{(1 - new_bgm_sz/orig_bgm_sz)*100:.1f}%)")
    
    # 2. 复制短音效
    for wav_name in ['clear.wav', 'click.wav']:
        src = os.path.join(ASSETS_DIR, wav_name)
        dest = os.path.join(audio_dest_dir, wav_name)
        shutil.copy2(src, dest)
        print(f"  [Audio] {wav_name}: {os.path.getsize(dest)/1024:.1f}KB")

def get_dir_size(path):
    total = 0
    for root, _, files in os.walk(path):
        for f in files:
            total += os.path.getsize(os.path.join(root, f))
    return total

def main():
    print("=== 开始构建微信小游戏分包 ===")
    
    # 清理并创建目标目录
    if os.path.exists(CORE_DIR):
        shutil.rmtree(CORE_DIR)
    if os.path.exists(THEME_DIR):
        shutil.rmtree(THEME_DIR)
    os.makedirs(CORE_DIR, exist_ok=True)
    os.makedirs(THEME_DIR, exist_ok=True)
    
    print("\n1. 处理音频素材...")
    process_audio()
    
    print("\n2. 处理核心素材分包 (subCoreAssets)...")
    for img in CORE_IMAGES:
        src = os.path.join(ASSETS_DIR, img)
        dest = os.path.join(CORE_DIR, img)
        if os.path.exists(src):
            compress_image(src, dest)
        else:
            print(f"  [Warning] 未找到素材: {img}")
            
    print("\n3. 处理进阶主题分包 (subThemeAssets)...")
    for img in THEME_IMAGES:
        src = os.path.join(ASSETS_DIR, img)
        dest = os.path.join(THEME_DIR, img)
        if os.path.exists(src):
            compress_image(src, dest)
        else:
            print(f"  [Warning] 未找到素材: {img}")
            
    # 微信小游戏分包规范：分包根目录必须包含 game.js 入口文件
    print("\n4. 生成分包入口文件 game.js...")
    with open(os.path.join(CORE_DIR, 'game.js'), 'w') as f:
        f.write('// Subpackage entry for subCoreAssets\n')
    with open(os.path.join(THEME_DIR, 'game.js'), 'w') as f:
        f.write('// Subpackage entry for subThemeAssets\n')
    print("  [Entry] subCoreAssets/game.js")
    print("  [Entry] subThemeAssets/game.js")
            
    core_sz = get_dir_size(CORE_DIR) / (1024 * 1024)
    theme_sz = get_dir_size(THEME_DIR) / (1024 * 1024)
    total_sz = core_sz + theme_sz
    
    print("\n=== 分包构建完成 ===")
    print(f"subCoreAssets 体积 : {core_sz:.2f} MB (限额 4.0 MB) -> {'[合格]' if core_sz <= 4.0 else '[超标!]'}")
    print(f"subThemeAssets 体积: {theme_sz:.2f} MB (限额 4.0 MB) -> {'[合格]' if theme_sz <= 4.0 else '[超标!]'}")
    print(f"总素材包体体积     : {total_sz:.2f} MB (限额 20.0 MB) -> {'[合格]' if total_sz <= 20.0 else '[超标!]'}")

if __name__ == '__main__':
    main()
