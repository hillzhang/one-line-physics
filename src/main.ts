import * as PIXI from 'pixi.js-legacy';
import { install } from '@pixi/unsafe-eval';

try {
    // @ts-ignore
    install(PIXI);
    // 强制双重覆盖，防止某些打包器缓存或冻结 prototype
    const shaderSys = (PIXI as any).ShaderSystem || (PIXI as any).systems?.ShaderSystem;
    if (shaderSys && shaderSys.prototype) {
        shaderSys.prototype.systemCheck = function () { };
    }
} catch (e) {
    console.error('[PIXI] Failed to install unsafe-eval patch:', e);
}
const CORE_ASSETS = 'coreAssets/';
const THEME_ASSETS = 'subThemeAssets/';
const MEDIA_ASSETS = 'subMediaAssets/';
const EXTRA_MEDIA_ASSETS = 'subMediaExtra/';
import { LevelGenerator, TileData } from './core/LevelGenerator';
import { loadingArtBase64 } from './loadingArtBase64';
import { cloudSave, PlayerData, GlobalRankResponse } from './core/cloudSave';

function getTodayString() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// Reusable logo logic
function createPremiumLogoContainer() {
    const titleContainer = new PIXI.Container();
    const chars = ['奇', '趣', '果', '宝', '消'];
    let currentX = -130;
    const charNodes: { node: PIXI.Container, baseX: number, baseY: number, baseRot: number, phase: number }[] = [];

    chars.forEach((char, i) => {
        const charContainer = new PIXI.Container();
        const shadowText = new PIXI.Text(char, { fontFamily: '"PingFang SC", "Helvetica Neue", Arial, sans-serif', fontSize: 70, fontWeight: '900', fill: '#4E2914', stroke: '#4E2914', strokeThickness: 24, lineJoin: 'round' });
        shadowText.y = 6;
        const outlineText = new PIXI.Text(char, { fontFamily: '"PingFang SC", "Helvetica Neue", Arial, sans-serif', fontSize: 70, fontWeight: '900', fill: '#4E2914', stroke: '#4E2914', strokeThickness: 24, lineJoin: 'round' });
        const whiteStroke = new PIXI.Text(char, { fontFamily: '"PingFang SC", "Helvetica Neue", Arial, sans-serif', fontSize: 70, fontWeight: '900', fill: '#FFFFFF', stroke: '#FFFFFF', strokeThickness: 10, lineJoin: 'round' });
        const mainText = new PIXI.Text(char, { fontFamily: '"PingFang SC", "Helvetica Neue", Arial, sans-serif', fontSize: 70, fontWeight: '900', fill: ['#FF5252', '#FF9800'], lineJoin: 'round' });

        [shadowText, outlineText, whiteStroke, mainText].forEach(t => { t.anchor.set(0.5); charContainer.addChild(t); });

        const baseX = currentX;
        const baseY = (i % 2 === 0) ? -6 : 6;
        const baseRot = (Math.random() - 0.5) * 0.2;
        charContainer.x = baseX; charContainer.y = baseY; charContainer.rotation = baseRot;
        titleContainer.addChild(charContainer);
        charNodes.push({ node: charContainer, baseX, baseY, baseRot, phase: i * 0.8 });
        currentX += 65;
    });

    const star1 = new PIXI.Text('⭐', { fontSize: 30 }); star1.position.set(110, -40); star1.anchor.set(0.5); titleContainer.addChild(star1);
    const star2 = new PIXI.Text('✨', { fontSize: 24 }); star2.position.set(-140, 15); star2.anchor.set(0.5); titleContainer.addChild(star2);
    const leaf1 = new PIXI.Text('🌸', { fontSize: 24 }); leaf1.position.set(-110, -35); leaf1.anchor.set(0.5); titleContainer.addChild(leaf1);

    const signContainer = new PIXI.Container(); signContainer.y = 65;
    const ropes = new PIXI.Graphics(); ropes.lineStyle(4, 0x4E2914); ropes.moveTo(-25, -25); ropes.lineTo(-15, 0); ropes.moveTo(25, -25); ropes.lineTo(15, 0); signContainer.addChild(ropes);
    const board = new PIXI.Graphics(); board.beginFill(0xCA9C7A); board.lineStyle(4, 0x4E2914); board.drawRoundedRect(-50, -15, 100, 30, 8); board.endFill();
    board.lineStyle(2, 0x8C5A35, 0.5); board.moveTo(-30, -4); board.lineTo(30, -4); board.moveTo(-40, 6); board.lineTo(20, 6); signContainer.addChild(board);
    const seasonText = new PIXI.Text('S2 赛季', { fontFamily: '"PingFang SC"', fontSize: 14, fill: '#FFFFFF', fontWeight: '900', stroke: '#4E2914', strokeThickness: 4 });
    seasonText.anchor.set(0.5); signContainer.addChild(seasonText);
    titleContainer.addChild(signContainer);

    return { titleContainer, charNodes, star1, star2, leaf1, signContainer };
}

function updatePremiumLogoAnimation(logoObjs: any, titleAnimTime: number, targetTitleScale: number) {
    const { titleContainer, charNodes, star1, star2, leaf1, signContainer } = logoObjs;
    charNodes.forEach((c: any) => {
        c.node.y = c.baseY + Math.sin(titleAnimTime + c.phase) * 5;
        c.node.rotation = c.baseRot + Math.cos(titleAnimTime * 0.8 + c.phase) * 0.04;
    });
    star1.rotation = 0.3 + Math.sin(titleAnimTime * 1.5) * 0.2; star1.scale.set(1 + Math.sin(titleAnimTime * 2) * 0.15);
    star2.rotation = Math.cos(titleAnimTime * 1.2) * 0.2; star2.scale.set(1 + Math.cos(titleAnimTime * 2.5) * 0.15);
    leaf1.rotation = -0.5 + Math.sin(titleAnimTime * 0.8) * 0.1;
    signContainer.rotation = Math.sin(titleAnimTime * 1.2) * 0.05; signContainer.y = 65 + Math.cos(titleAnimTime * 1.5) * 2;
    titleContainer.scale.set(targetTitleScale * (1 + Math.sin(titleAnimTime * 0.6) * 0.015));
}

function getOffsetDateInfo(offset: number) {
    const d = new Date();
    d.setDate(d.getDate() + offset);
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');

    let label = `${mm}-${dd}`;
    if (offset === 0) label = '今天';
    else if (offset === -1) label = '昨天';
    else if (offset === -2) label = '前天';

    return {
        key: `daily_score_${yyyy}-${mm}-${dd}`,
        label: label
    };
}

// ================= 小游戏版本更新检查 =================
if (typeof wx !== 'undefined' && wx.getUpdateManager) {
    const updateManager = wx.getUpdateManager();
    updateManager.onCheckForUpdate(function (res) {
        if (res.hasUpdate) {
            console.log('发现新版本，正在后台下载...');
        }
    });
    updateManager.onUpdateReady(function () {
        wx.showModal({
            title: '更新提示',
            content: '新版本已经准备好，是否重启应用？',
            showCancel: false,
            success: function (res) {
                if (res.confirm) {
                    updateManager.applyUpdate();
                }
            }
        });
    });
    updateManager.onUpdateFailed(function () {
        wx.showToast({
            title: '新版本下载失败，请检查网络',
            icon: 'none'
        });
    });
}

const sysInfo = wx.getSystemInfoSync();

// ================= 0.1. 工具函数: 渐变生成 =================
const gradientCache: { [key: string]: PIXI.Texture } = {};
function getGradientTexture(color1: string, color2: string, width: number, height: number): PIXI.Texture {
    const key = `${color1}-${color2}-${width}-${height}`;
    if (gradientCache[key]) return gradientCache[key];
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (ctx) {
        const grd = ctx.createLinearGradient(0, 0, 0, height);
        grd.addColorStop(0, color1);
        grd.addColorStop(1, color2);
        ctx.fillStyle = grd;
        ctx.fillRect(0, 0, width, height);
    }
    const tex = PIXI.Texture.from(canvas);
    gradientCache[key] = tex;
    return tex;
}

// ================= 0.2. 统一视觉组件 (金币 & 3D立体按钮) =================
function createGoldCoinIcon(radius = 11): PIXI.Container {
    const coin = new PIXI.Container();
    const sprite = new PIXI.Sprite(PIXI.Texture.from(CORE_ASSETS + 'icon_coin.png'));
    sprite.anchor.set(0.5);
    const size = Math.round(radius * 2.25);
    sprite.width = size;
    sprite.height = size;
    coin.addChild(sprite);
    return coin;
}

function create3DButton(
    label: string,
    width: number,
    height: number,
    mainColor: number,
    shadowColor: number,
    fontSize = 18
): {
    container: PIXI.Container;
    updateStyle: (newLabel: string, newMainColor: number, newShadowColor: number) => void;
} {
    const container = new PIXI.Container();
    const body = new PIXI.Graphics();
    const text = new PIXI.Text(label, {
        fontFamily: '"PingFang SC", sans-serif',
        fontSize,
        fill: '#FFFFFF',
        fontWeight: 'bold'
    });
    text.anchor.set(0.5);
    text.y = -1;

    const draw = (mc: number, sc: number) => {
        const r = height / 2;
        const hw = width / 2;
        const hh = height / 2;
        body.clear();
        // 底部立体厚边
        body.beginFill(sc);
        body.drawRoundedRect(-hw, -hh + 4, width, height, r);
        body.endFill();
        // 按钮主体
        body.beginFill(mc);
        body.lineStyle(1.5, 0xFFFFFF, 0.5);
        body.drawRoundedRect(-hw, -hh, width, height, r);
        body.endFill();
        // 顶部高光弧 (无边框)
        body.lineStyle(0);
        body.beginFill(0xFFFFFF, 0.22);
        body.drawRoundedRect(-hw + 12, -hh + 4, width - 24, Math.max(4, height * 0.2), 4);
        body.endFill();
    };

    draw(mainColor, shadowColor);
    container.addChild(body, text);
    container.interactive = true;
    container.buttonMode = true;
    container.on('pointerdown', () => {
        if (container.interactive) container.scale.set(0.96);
    });
    container.on('pointerup', () => container.scale.set(1));
    container.on('pointerupoutside', () => container.scale.set(1));

    return {
        container,
        updateStyle: (newLabel: string, newMainColor: number, newShadowColor: number) => {
            text.text = newLabel;
            draw(newMainColor, newShadowColor);
        }
    };
}

// 缓存不同尺寸屏幕常量
const screenWidth = sysInfo.windowWidth;
const screenHeight = sysInfo.windowHeight;
const pixelRatio = Math.max(sysInfo.pixelRatio || 1, 2); // 强制最低像素比为2，解决PC端模糊问题

// 移除由于微信环境缺少标准 DOM API 而导致崩溃的插件
if (PIXI && PIXI.Renderer && (PIXI.Renderer as any).__plugins) {
    delete (PIXI.Renderer as any).__plugins.accessibility;
}

// 强制 PixiJS 仅请求 WebGL 1，彻底避开微信 WAGame SDK 对 webgl2 的致命崩溃 Bug
PIXI.settings.PREFER_ENV = PIXI.ENV.WEBGL_LEGACY;

// 设置全局分辨率，确保 PIXI.Text 和滤镜等内部渲染也使用高分辨率，彻底解决PC端字体和边缘模糊
PIXI.settings.RESOLUTION = pixelRatio;
PIXI.settings.FILTER_RESOLUTION = pixelRatio;

const app = new PIXI.Application({
    view: GameGlobal.canvas as any,
    width: screenWidth,
    height: screenHeight,
    resolution: pixelRatio,
    autoDensity: true,
    antialias: true, // 开启抗锯齿，显著改善 PC 端边缘锯齿问题
    backgroundColor: 0x87CEEB,
    forceCanvas: false // 开启 WebGL 1，因为 game.js 已经打补丁完美绕过了 WebGL 2 崩溃
});

// ================= 0.5. 音频管理 =================
let bgmAudio: any = null;

let webAudioCtx: any = null;
let clearAudioBuffer: any = null;
let clickAudioBuffer: any = null;

if (typeof wx !== 'undefined') {
    if (wx.createInnerAudioContext) {
        bgmAudio = wx.createInnerAudioContext();
        bgmAudio.loop = true;
        bgmAudio.volume = 0.5;

        // 监听微信前后台切换，控制音乐启停
        let wasBgmPlaying = false;
        wx.onShow(() => {
            if (wasBgmPlaying && playerData?.settings?.bgm && (typeof gameContainer === 'undefined' || !gameContainer || !gameContainer.visible)) {
                playBGM();
            }
        });
        wx.onHide(() => {
            if (bgmAudio && !bgmAudio.paused) {
                wasBgmPlaying = true;
                bgmAudio.pause();
            } else {
                wasBgmPlaying = false;
            }
        });
    }

    if (wx.createWebAudioContext) {
        webAudioCtx = wx.createWebAudioContext();
        const fs = wx.getFileSystemManager();

        fs.readFile({
            filePath: CORE_ASSETS + 'audio/clear.wav',
            success: (res: any) => {
                webAudioCtx.decodeAudioData(res.data, (buffer: any) => clearAudioBuffer = buffer, (err: any) => console.error(err));
            },
            fail: (err: any) => console.error('读取 clear.wav 失败:', err)
        });

        fs.readFile({
            filePath: CORE_ASSETS + 'audio/click.wav',
            success: (res: any) => {
                webAudioCtx.decodeAudioData(res.data, (buffer: any) => clickAudioBuffer = buffer, (err: any) => console.error(err));
            },
            fail: (err: any) => console.error('读取 click.wav 失败:', err)
        });
    }
}

function playSFX(buffer: any, volume: number, playbackRate = 1.0) {
    if (!webAudioCtx || !buffer || playerData?.settings?.sfx === false) return;
    const source = webAudioCtx.createBufferSource();
    source.buffer = buffer;
    if (playbackRate !== 1.0 && 'playbackRate' in source) {
        source.playbackRate.value = playbackRate;
    }
    const gainNode = webAudioCtx.createGain();
    gainNode.gain.value = volume;
    source.connect(gainNode);
    gainNode.connect(webAudioCtx.destination);
    source.start(0);
}

let clearComboCount = 0;
let lastClearTime = 0;
function playClearSFX() {
    const now = Date.now();
    if (now - lastClearTime < 4500) {
        clearComboCount = Math.min(clearComboCount + 1, 3);
    } else {
        clearComboCount = 0;
    }
    lastClearTime = now;
    const rate = 1.0 + clearComboCount * 0.08;
    playSFX(clearAudioBuffer, 0.8, rate);
}

function playClickSFX() {
    playSFX(clickAudioBuffer, 0.5);
}

function playBGM() {
    if (bgmAudio && playerData?.settings?.bgm !== false) bgmAudio.play();
}

function stopBGM() {
    if (bgmAudio) bgmAudio.pause();
}

// @ts-ignore
const stage = app.stage;

// ================= 终极事件接管 =================
// 彻底抛弃 DOM 垫片，直接读取微信原生 Touch 并手动派发给 Pixi 对象
if (typeof wx !== 'undefined' && wx.onTouchStart) {
    const interaction = app.renderer.plugins.interaction;

    const emitBubbling = (target: any, eventName: string, mockEvent: any) => {
        let current = target;
        while (current) {
            current.emit(eventName, mockEvent);
            current = current.parent;
        }
    };

    wx.onTouchStart((res: any) => {
        if (!interaction || !res.changedTouches || !res.changedTouches.length) return;
        const touch = res.changedTouches[0];
        const hitPoint = new PIXI.Point(touch.clientX, touch.clientY);
        const hitTarget = interaction.hitTest(hitPoint, app.stage);
        if (hitTarget) {
            const mockEvent = { data: { global: hitPoint } };
            emitBubbling(hitTarget, 'pointerdown', mockEvent);
            emitBubbling(hitTarget, 'touchstart', mockEvent);
        }
    });

    wx.onTouchMove((res: any) => {
        if (!interaction || !res.changedTouches || !res.changedTouches.length) return;
        const touch = res.changedTouches[0];
        const hitPoint = new PIXI.Point(touch.clientX, touch.clientY);
        const hitTarget = interaction.hitTest(hitPoint, app.stage);
        if (hitTarget) {
            const mockEvent = { data: { global: hitPoint } };
            emitBubbling(hitTarget, 'pointermove', mockEvent);
            emitBubbling(hitTarget, 'touchmove', mockEvent);
        }
    });

    wx.onTouchEnd((res: any) => {
        if (!interaction || !res.changedTouches || !res.changedTouches.length) return;
        const touch = res.changedTouches[0];
        const hitPoint = new PIXI.Point(touch.clientX, touch.clientY);
        const hitTarget = interaction.hitTest(hitPoint, app.stage);
        if (hitTarget) {
            const mockEvent = { data: { global: hitPoint } };
            emitBubbling(hitTarget, 'pointerup', mockEvent);
            emitBubbling(hitTarget, 'touchend', mockEvent);
            emitBubbling(hitTarget, 'pointerupoutside', mockEvent);
        }
    });
}

// ===============================================



const TILE_SIZE = Math.floor(screenWidth / 10); // 确保 10 列宽度的阵型也能安全放下
const TILE_MARGIN = 2; // 增加间距，让方块不要粘连
const TILE_STEP_X = TILE_SIZE + TILE_MARGIN;
const TILE_STEP_Y = TILE_SIZE + 4 + TILE_MARGIN; // Y轴步长必须大于 TILE_SIZE，防止下一行盖住上一行的 3D 厚度
const LAYER_OFFSET_X = 0;
const LAYER_OFFSET_Y = -4; // 适当往上偏移产生立体层叠高度，避免缝隙过大产生悬空感

// 基础网格起始 Y
const GRID_START_Y = screenHeight * 0.28;



// ================= 玩家数据与商城配置 =================
const defaultPlayerData: PlayerData = {
    coins: 200, // 初始送一些金币
    unlocked: { tiles: ['default'], emojis: ['default'], bgs: ['auto', 'bg6', 'bg7'], vfx: ['default'] },
    equipped: { tile: 'default', emoji: 'default', bg: 'auto', vfx: 'default' },
    props: { undo: 3, extract: 2, shuffle: 2 },
    level: 1,
    checkInDate: '',
    gameClubDate: '',
    checkInStreak: 0,
    dailyShareDate: '',
    adDate: '',
    adCount: 0,
    lastDailySharePopupDate: '',
    settings: { bgm: true, sfx: true, vibration: true },
    unlockedItems: [],
    lastUpdated: 0
};

let playerData: PlayerData = JSON.parse(JSON.stringify(defaultPlayerData));

try {
    let saved: any = null;
    if (typeof wx !== 'undefined') {
        saved = wx.getStorageSync('playerData');
    } else if (typeof localStorage !== 'undefined') {
        saved = localStorage.getItem('playerData');
    }

    if (saved) {
        let parsed: any = saved;
        // 如果存储的是 JSON 字符串，则进行解析；若原生已是 Object，则直接使用
        if (typeof saved === 'string') {
            try {
                parsed = JSON.parse(saved);
            } catch (err) {
                console.error('[Storage] JSON.parse playerData 异常:', err);
                parsed = null;
            }
        }

        if (parsed && typeof parsed === 'object') {
            // 安全深度合并，防止老版本存档缺失字段导致崩溃或数据丢失
            playerData = {
                ...defaultPlayerData,
                ...parsed,
                coins: typeof parsed.coins === 'number' && !isNaN(parsed.coins) ? parsed.coins : defaultPlayerData.coins,
                level: typeof parsed.level === 'number' && !isNaN(parsed.level) && parsed.level > 0 ? parsed.level : 1,
                unlocked: {
                    tiles: Array.isArray(parsed.unlocked?.tiles) ? parsed.unlocked.tiles : [...defaultPlayerData.unlocked.tiles],
                    emojis: Array.isArray(parsed.unlocked?.emojis) ? parsed.unlocked.emojis : [...defaultPlayerData.unlocked.emojis],
                    bgs: Array.isArray(parsed.unlocked?.bgs) ? parsed.unlocked.bgs : [...defaultPlayerData.unlocked.bgs],
                    vfx: Array.isArray(parsed.unlocked?.vfx) ? parsed.unlocked.vfx : [...defaultPlayerData.unlocked.vfx]
                },
                equipped: {
                    tile: parsed.equipped?.tile || defaultPlayerData.equipped.tile,
                    emoji: parsed.equipped?.emoji || defaultPlayerData.equipped.emoji,
                    bg: parsed.equipped?.bg || defaultPlayerData.equipped.bg,
                    vfx: parsed.equipped?.vfx || defaultPlayerData.equipped.vfx
                },
                props: {
                    undo: typeof parsed.props?.undo === 'number' ? parsed.props.undo : defaultPlayerData.props.undo,
                    extract: typeof parsed.props?.extract === 'number' ? parsed.props.extract : defaultPlayerData.props.extract,
                    shuffle: typeof parsed.props?.shuffle === 'number' ? parsed.props.shuffle : defaultPlayerData.props.shuffle
                },
                settings: {
                    ...defaultPlayerData.settings,
                    ...(parsed.settings || {})
                },
                unlockedItems: Array.isArray(parsed.unlockedItems) ? parsed.unlockedItems : []
            };

            // 兼容老版本 settings.dailyShareDate
            if (!playerData.dailyShareDate && parsed.settings?.dailyShareDate) {
                playerData.dailyShareDate = parsed.settings.dailyShareDate;
            }

            // 确保基础免费皮肤默认在已解锁列表中
            if (!playerData.unlocked.bgs.includes('auto')) playerData.unlocked.bgs.push('auto');
            if (!playerData.unlocked.bgs.includes('bg6')) playerData.unlocked.bgs.push('bg6');
            if (!playerData.unlocked.bgs.includes('bg7')) playerData.unlocked.bgs.push('bg7');
            if (!playerData.unlocked.tiles.includes('default')) playerData.unlocked.tiles.push('default');
            if (!playerData.unlocked.emojis.includes('default')) playerData.unlocked.emojis.push('default');
            if (!playerData.unlocked.vfx.includes('default')) playerData.unlocked.vfx.push('default');

            console.log(`[Storage] 成功载入老玩家存档: Level ${playerData.level}, Coins ${playerData.coins}`);
        }
    }
} catch (e) {
    console.error('[Storage] 读取玩家本地存档失败:', e);
}

let isUserDataLoaded = true;
if (typeof wx !== 'undefined') {
    // 开启微信右上角分享和转发功能
    if (wx.showShareMenu) {
        wx.showShareMenu({ withShareTicket: true, menus: ['shareAppMessage', 'shareTimeline'] });
    }
    if (wx.onShareAppMessage) {
        wx.onShareAppMessage(() => ({
            title: '奇趣果宝消太好玩了，快来和我一起挑战最强关卡！'
        }));
    }
    if (wx.onHide) {
        wx.onHide(() => {
            cloudSave.flushIfDirty(() => playerData);
        });
    }
}

// 启动后异步拉取并合并云存档（不阻塞本地秒开）
cloudSave.init(
    () => playerData,
    defaultPlayerData,
    (merged) => {
        playerData = merged;
        try {
            const dataStr = JSON.stringify(playerData);
            if (typeof wx !== 'undefined') {
                wx.setStorageSync('playerData', dataStr);
                if (playerData.settings?.nickname) {
                    wx.setStorageSync('playerNickname', playerData.settings.nickname);
                }
            } else if (typeof localStorage !== 'undefined') {
                localStorage.setItem('playerData', dataStr);
            }
        } catch (e) {
            console.error('[Storage] 云端合并后回写本地失败:', e);
        }
        if (typeof globalRankCache !== 'undefined') {
            globalRankCache = null;
        }

        // 刷新内存与 UI 状态
        if (typeof gameContainer === 'undefined' || !gameContainer || !gameContainer.visible) {
            if (typeof currentLevel !== 'undefined') {
                currentLevel = Math.max(currentLevel, playerData.level || 1);
            }
            if (typeof updateGlobalBackground === 'function') {
                updateGlobalBackground(false);
            }
        }
        if (coinTextObj) coinTextObj.text = playerData.coins.toString();
        if (btnUndoGlobal) btnUndoGlobal.updateCount(playerData.props.undo);
        if (btnExtractGlobal) btnExtractGlobal.updateCount(playerData.props.extract);
        if (btnShuffleGlobal) btnShuffleGlobal.updateCount(playerData.props.shuffle);
        if (typeof shopContainer !== 'undefined' && shopContainer && shopContainer.visible && typeof renderShopScreen === 'function') {
            renderShopScreen();
        }
        if (playerData.settings?.bgm === false) {
            stopBGM();
        }
        if (typeof refreshAllGameTiles === 'function') {
            refreshAllGameTiles();
        }
        console.log(`[CloudSave] 同步合并完成: Level ${playerData.level}, Coins ${playerData.coins}`);
    }
);

let coinTextObj: PIXI.Text;
let btnUndoGlobal: any;
let btnExtractGlobal: any;
let btnShuffleGlobal: any;
let currentGameMode: 'main' | 'daily' = 'main';
let lastGlobalBtnClickTime = 0;

// 计时器相关状态
let gameStartTime: number = 0;
let gameTimerInterval: any = null;
let gameTimeSeconds: number = 0;
let dailyTimerText: PIXI.Text | null = null;

// removed ad cooldown variables

// 提前初始化激励视频广告
let rewardedVideoAd: any = null;
let currentAdSuccessCallback: (() => void) | null = null;
let currentAdFailCallback: (() => void) | null = null;

if (typeof wx !== 'undefined' && wx.createRewardedVideoAd) {
    rewardedVideoAd = wx.createRewardedVideoAd({
        adUnitId: 'adunit-5ea1c9981a7482a2'
    });

    rewardedVideoAd.onError((err: any) => {
        console.error('激励视频广告内部错误', err);
    });

    rewardedVideoAd.onClose((res: any) => {
        // 用户点击了【关闭广告】按钮
        // 小于 2.1.0 的基础库版本，res 是一个 undefined
        if (res && res.isEnded || res === undefined) {
            // 正常播放结束，可以下发游戏奖励
            if (currentAdSuccessCallback) {
                currentAdSuccessCallback();
                currentAdSuccessCallback = null;
                currentAdFailCallback = null;
            }
        } else {
            // 播放中途退出，不下发游戏奖励
            wx.showToast({
                title: '观看完整视频才能获得奖励',
                icon: 'none'
            });
            if (currentAdFailCallback) {
                currentAdFailCallback();
            }
            currentAdSuccessCallback = null;
            currentAdFailCallback = null;
        }
    });
}

const checkAndWatchAd = (onSuccess: () => void, onFail?: () => void) => {
    // 移除时间和次数限制，让玩家可以畅快看广告复活
    const today = getTodayString();
    if (playerData.adDate !== today) {
        playerData.adDate = today;
        playerData.adCount = 0;
    }

    if (typeof wx !== 'undefined' && rewardedVideoAd) {
        currentAdSuccessCallback = () => {
            playerData.adCount!++;
            onSuccess();
        };
        currentAdFailCallback = onFail || null;

        // 用户触发广告后，显示激励视频广告
        rewardedVideoAd.show().catch(() => {
            // 失败重试
            rewardedVideoAd.load()
                .then(() => rewardedVideoAd.show())
                .catch((err: any) => {
                    console.error('激励视频 广告显示失败', err);
                    const sysInfo = wx.getSystemInfoSync();
                    if (sysInfo.platform === 'devtools' || sysInfo.platform === 'mac' || sysInfo.platform === 'windows') {
                        // 开发者工具中常常拉不到广告，为方便调试直接发放奖励
                        wx.showToast({ title: '开发环境直接发奖', icon: 'none' });
                        if (currentAdSuccessCallback) {
                            currentAdSuccessCallback();
                            currentAdSuccessCallback = null;
                            currentAdFailCallback = null;
                        }
                    } else {
                        wx.showToast({
                            title: '广告暂时未准备好，请稍后再试',
                            icon: 'none'
                        });
                        if (currentAdFailCallback) {
                            currentAdFailCallback();
                        }
                        currentAdSuccessCallback = null;
                        currentAdFailCallback = null;
                    }
                });
        });
    } else if (typeof wx !== 'undefined') {
        wx.showModal({
            title: '提示',
            content: '广告服务正在加载中，直接为您发放奖励！',
            showCancel: false,
            success: () => {
                playerData.adCount!++;
                onSuccess();
            }
        });
    } else {
        // web testing fallback
        playerData.adCount!++;
        onSuccess();
    }
};

let lastUploadedScore = -1;
const savePlayerData = (mode: 'main' | 'daily' = 'main', scoreValue?: number, immediate = false) => {
    playerData.lastUpdated = Date.now();
    try {
        const dataStr = JSON.stringify(playerData);
        if (typeof wx !== 'undefined') wx.setStorageSync('playerData', dataStr);
        else if (typeof localStorage !== 'undefined') localStorage.setItem('playerData', dataStr);
    } catch (e) {
        console.error('[Storage] 本地保存 playerData 失败:', e);
    }
    if (coinTextObj) coinTextObj.text = playerData.coins.toString();

    if (immediate) {
        cloudSave.flush(playerData);
    } else {
        cloudSave.schedulePush(() => playerData);
    }

    if (typeof wx !== 'undefined' && wx.setUserCloudStorage) {
        // 微信开放数据域存储（好友排行榜）
        if (mode === 'daily' && scoreValue !== undefined) {
            wx.setUserCloudStorage({
                KVDataList: [{ key: `daily_score_${getTodayString()}`, value: scoreValue.toString() }],
                fail: (err: any) => console.warn('[setUserCloudStorage] 上报每日擂台失败:', err)
            });
        } else if (playerData.level !== lastUploadedScore) {
            lastUploadedScore = playerData.level;
            wx.setUserCloudStorage({
                KVDataList: [{ key: 'score', value: playerData.level.toString() }],
                fail: (err: any) => console.warn('[setUserCloudStorage] 上报主线关卡失败:', err)
            });
        }
    }
};

const fruitBase = PIXI.BaseTexture.from(CORE_ASSETS + 'sprite_fruits.png');
fruitBase.setSize(512, 512);
const fruitBase2 = PIXI.BaseTexture.from(CORE_ASSETS + 'sprite_fruits_2.png');
fruitBase2.setSize(512, 512);

const shopIconBase = PIXI.BaseTexture.from(CORE_ASSETS + 'ui_icons_shop.png');
shopIconBase.setSize(576, 384);
const homeIconBase = PIXI.BaseTexture.from(CORE_ASSETS + 'ui_icons_home.png');
homeIconBase.setSize(576, 384);
const vfxIconBase = PIXI.BaseTexture.from(CORE_ASSETS + 'ui_icons_vfx.png');
vfxIconBase.setSize(576, 384);
const restartIconTex = PIXI.Texture.from(CORE_ASSETS + 'icon_restart.png');
const lockIconTex = PIXI.Texture.from(CORE_ASSETS + 'icon_lock.png');
const coinIconTex = PIXI.Texture.from(CORE_ASSETS + 'icon_coin.png');

function extract3x2Textures(baseTex: PIXI.BaseTexture): PIXI.Texture[] {
    const textures: PIXI.Texture[] = [];
    const cell = 192;
    for (let r = 0; r < 2; r++) {
        for (let c = 0; c < 3; c++) {
            textures.push(new PIXI.Texture(baseTex, new PIXI.Rectangle(c * cell, r * cell, cell, cell)));
        }
    }
    return textures;
}
const shopIconTextures = extract3x2Textures(shopIconBase);
const homeIconTextures = extract3x2Textures(homeIconBase);
const vfxIconTextures = extract3x2Textures(vfxIconBase);
const VFX_ICON_INDEX: Record<string, number> = {
    default: 0,
    star: 1,
    bubble: 2,
    confetti: 3,
    heart: 4,
    music: 5
};

function extractGridTextures(baseTex: PIXI.BaseTexture): PIXI.Texture[] {
    const textures: PIXI.Texture[] = [];
    const size = 170.5;
    for (let row = 0; row < 3; row++) {
        for (let col = 0; col < 3; col++) {
            // 切割时向内收缩 7.5 像素，防止切掉图案边缘
            const margin = 7.5;
            const frame = new PIXI.Rectangle(col * size + margin, row * size + margin, size - margin * 2, size - margin * 2);
            textures.push(new PIXI.Texture(baseTex, frame));
        }
    }
    return textures;
}

const fruitTextures = [...extractGridTextures(fruitBase), ...extractGridTextures(fruitBase2)];
const catTextures: PIXI.Texture[] = [];
const dessertTextures: PIXI.Texture[] = [];
const oceanTextures: PIXI.Texture[] = [];
const carTextures: PIXI.Texture[] = [];
const animalTextures: PIXI.Texture[] = [];
const succulentTextures: PIXI.Texture[] = [];
const spaceTextures: PIXI.Texture[] = [];
const sushiTextures: PIXI.Texture[] = [];
const gemsTextures: PIXI.Texture[] = [];

function loadThemeAssets() {
    function loadSet(path1: string, path2: string, targetArr: PIXI.Texture[]) {
        const b1 = PIXI.BaseTexture.from(THEME_ASSETS + path1);
        b1.setSize(512, 512);
        const b2 = PIXI.BaseTexture.from(THEME_ASSETS + path2);
        b2.setSize(512, 512);
        targetArr.length = 0;
        targetArr.push(...extractGridTextures(b1), ...extractGridTextures(b2));
    }
    loadSet('sprite_cats.png', 'sprite_cats_2.png', catTextures);
    loadSet('sprite_desserts.png', 'sprite_desserts_2.png', dessertTextures);
    loadSet('sprite_ocean.png', 'sprite_ocean_2.png', oceanTextures);
    loadSet('sprite_cars.png', 'sprite_cars_2.png', carTextures);
    loadSet('sprite_animals.png', 'sprite_animals_2.png', animalTextures);
    loadSet('sprite_succulents.png', 'sprite_succulents_2.png', succulentTextures);
    loadSet('sprite_space.png', 'sprite_space_2.png', spaceTextures);
    loadSet('sprite_sushi.png', 'sprite_sushi_2.png', sushiTextures);
    loadSet('sprite_gems.png', 'sprite_gems_2.png', gemsTextures);
    if (typeof refreshAllGameTiles === 'function') {
        refreshAllGameTiles();
    }
}
const SHOP_ITEMS = {
    tiles: [
        { id: 'default', name: '经典奶白', price: 0, color: 0xFFFDF8, base: 0xD7CCC8, patternOffsetY: 0 },
        { id: 'mahjong', name: '国粹麻将', price: 200, color: 0xFFFFFF, base: 0x4CAF50, patternOffsetY: 0 },
        { id: 'jelly', name: '半透果冻', price: 300, color: 0xB3E5FC, alpha: 0.85, base: 0x03A9F4, patternOffsetY: 0 },
        { id: 'wood', name: '原木雕刻', price: 300, color: 0xA1887F, base: 0x5D4037, patternOffsetY: 0 },
        { id: 'metal', name: '未来机甲', price: 400, color: 0xE0E0E0, base: 0x607D8B, patternOffsetY: 0 },
        { id: 'biscuit', name: '香甜饼干', price: 400, color: 0xFFE082, base: 0x8D6E63, patternOffsetY: 0 }
    ],
    emojis: [
        { id: 'default', name: '缤纷鲜果', price: 0, textures: fruitTextures },
        { id: 'cats', name: '喵星人集会', price: 200, textures: catTextures },
        { id: 'dessert', name: '甜点派对', price: 200, textures: dessertTextures },
        { id: 'ocean', name: '海洋世界', price: 200, textures: oceanTextures },
        { id: 'cars', name: '玩具赛车', price: 200, textures: carTextures },
        { id: 'animals', name: '动物森林', price: 200, textures: animalTextures },
        { id: 'succulents', name: '治愈盆栽', price: 200, textures: succulentTextures },
        { id: 'space', name: '宇宙星空', price: 200, textures: spaceTextures },
        { id: 'sushi', name: '日式寿司', price: 200, textures: sushiTextures },
        { id: 'gems', name: '闪耀宝石', price: 200, textures: gemsTextures }
    ],
    bgs: [
        { id: 'auto', name: '关卡自动轮换', price: 0 },
        { id: 'bg1', name: '永久清新草地', price: 100 },
        { id: 'bg2', name: '永久阳光沙滩', price: 100 },
        { id: 'bg3', name: '永久秋日森林', price: 100 },
        { id: 'bg4', name: '永久魔法星空', price: 100 },
        { id: 'bg5', name: '永久凛冬雪山', price: 100 },
        { id: 'bg8', name: '永久樱花庭院', price: 100 },
        { id: 'bg9', name: '永久梦幻海底', price: 100 },
        { id: 'bg10', name: '永久江南灯夜', price: 100 },
        { id: 'bg11', name: '永久精灵蘑菇林', price: 100 },
        { id: 'bg6', name: '护眼静绿(免费)', price: 0 },
        { id: 'bg7', name: '清爽浅蓝(免费)', price: 0 },
        { id: 'bg12', name: '蜜桃甜粉(渐变)', price: 50 },
        { id: 'bg13', name: '暖阳晚霞(渐变)', price: 50 },
        { id: 'bg14', name: '香芋微醺(渐变)', price: 50 },
        { id: 'bg15', name: '抹茶青柠(渐变)', price: 50 },
        { id: 'bg16', name: '深海静夜(渐变)', price: 100 }
    ],
    vfx: [
        { id: 'default', name: '经典白烟', price: 0 },
        { id: 'star', name: '星光爆碎', price: 400 },
        { id: 'bubble', name: '梦幻气泡', price: 500 },
        { id: 'confetti', name: '彩带欢呼', price: 500 },
        { id: 'heart', name: '粉红爱心', price: 500 },
        { id: 'music', name: '欢乐音符', price: 600 }
    ],
    props: [
        { id: 'undo', name: '撤回道具', price: 100, isConsumable: true, packSize: 3 },
        { id: 'extract', name: '移出道具', price: 150, isConsumable: true, packSize: 3 },
        { id: 'shuffle', name: '洗牌道具', price: 120, isConsumable: true, packSize: 3 },
        { id: 'bundle', name: '超值大礼包', price: 300, isConsumable: true, desc: '包含：各x3' }
    ],
    coins: [
        { id: 'ad', name: '观看视频广告', price: 0, isVideo: true },
        { id: 'share', name: '分享给好友', price: 0, isShare: true }
    ]
} as any;

// ================= 背景 =================
const homeBgTexture = PIXI.Texture.from(CORE_ASSETS + 'bg.png');
const BG_ID_LIST = ['bg1', 'bg2', 'bg3', 'bg4', 'bg5', 'bg6', 'bg7', 'bg8', 'bg9', 'bg10', 'bg11', 'bg12', 'bg13', 'bg14', 'bg15', 'bg16'];
const themeTextures: PIXI.Texture[] = [
    PIXI.Texture.from(CORE_ASSETS + 'game_board_bg.png'),        // bg1 清新草地 (默认 - 主包)
    PIXI.Texture.from(CORE_ASSETS + 'game_board_bg.png'),        // bg2 阳光沙滩 (待分包填充)
    PIXI.Texture.from(CORE_ASSETS + 'game_board_bg.png'),        // bg3 秋日森林 (待分包填充)
    PIXI.Texture.from(CORE_ASSETS + 'game_board_bg.png'),        // bg4 魔法星空 (待分包填充)
    PIXI.Texture.from(CORE_ASSETS + 'game_board_bg.png'),        // bg5 凛冬雪山 (待分包填充)
    getGradientTexture('#EDF7ED', '#CFE8D0', 1024, 1024),        // bg6 护眼静绿 (零体积微渐变)
    getGradientTexture('#EBF6FD', '#C2E2F8', 1024, 1024),        // bg7 清爽浅蓝 (零体积微渐变)
    PIXI.Texture.from(CORE_ASSETS + 'game_board_bg.png'),        // bg8 樱花庭院 (待分包填充)
    PIXI.Texture.from(CORE_ASSETS + 'game_board_bg.png'),        // bg9 梦幻海底 (待分包填充)
    PIXI.Texture.from(CORE_ASSETS + 'game_board_bg.png'),        // bg10 江南灯夜 (待分包填充)
    PIXI.Texture.from(CORE_ASSETS + 'game_board_bg.png'),        // bg11 精灵蘑菇林 (待分包填充)
    getGradientTexture('#FFF0F5', '#FFC1D3', 1024, 1024),        // bg12 蜜桃甜粉
    getGradientTexture('#FFF3E0', '#FFAB91', 1024, 1024),        // bg13 暖阳晚霞
    getGradientTexture('#F3E5F5', '#D1C4E9', 1024, 1024),        // bg14 香芋微醺
    getGradientTexture('#F1F8E9', '#C5E1A5', 1024, 1024),        // bg15 抹茶青柠
    getGradientTexture('#1E293B', '#0F172A', 1024, 1024)         // bg16 深海静夜
];

function loadMediaAssets() {
    themeTextures[1] = PIXI.Texture.from(MEDIA_ASSETS + 'game_board_bg_beach.png');
    themeTextures[2] = PIXI.Texture.from(MEDIA_ASSETS + 'game_board_bg_autumn.png');
    themeTextures[3] = PIXI.Texture.from(MEDIA_ASSETS + 'game_board_bg_night.png');
    themeTextures[4] = PIXI.Texture.from(MEDIA_ASSETS + 'game_board_bg_snow.png');
    if (bgmAudio) {
        bgmAudio.src = MEDIA_ASSETS + 'audio/bgm_new.mp3';
    }
    if (typeof updateGlobalBackground === 'function') {
        const isGame = typeof gameContainer !== 'undefined' && gameContainer && gameContainer.visible;
        const lvl = typeof currentLevel !== 'undefined' ? currentLevel : (playerData?.level || 1);
        updateGlobalBackground(isGame, lvl);
    }
}

function loadExtraMediaAssets() {
    themeTextures[7] = PIXI.Texture.from(EXTRA_MEDIA_ASSETS + 'game_board_bg_sakura.png');
    themeTextures[8] = PIXI.Texture.from(EXTRA_MEDIA_ASSETS + 'game_board_bg_underwater.png');
    themeTextures[9] = PIXI.Texture.from(EXTRA_MEDIA_ASSETS + 'game_board_bg_lantern.png');
    themeTextures[10] = PIXI.Texture.from(EXTRA_MEDIA_ASSETS + 'game_board_bg_mushroom.png');
    if (typeof updateGlobalBackground === 'function') {
        const isGame = typeof gameContainer !== 'undefined' && gameContainer && gameContainer.visible;
        const lvl = typeof currentLevel !== 'undefined' ? currentLevel : (playerData?.level || 1);
        updateGlobalBackground(isGame, lvl);
    }
}
const bgSprite = new PIXI.Sprite(homeBgTexture);
const scale = Math.max(screenWidth / 1024, screenHeight / 1024);
bgSprite.scale.set(scale);
bgSprite.x = screenWidth / 2;
bgSprite.y = screenHeight / 2;
bgSprite.anchor.set(0.5);
app.stage.addChild(bgSprite);

// ================= 更新全局背景 =================
function fitBgSpriteToScreen() {
    const texW = bgSprite.texture?.width || 1024;
    const texH = bgSprite.texture?.height || 1024;
    bgSprite.scale.set(Math.max(screenWidth / texW, screenHeight / texH));
}

function updateGlobalBackground(isGameActive = false, level = 1) {
    if (!isGameActive) {
        // 首页和商城界面，始终保持固定的主题背景
        bgSprite.texture = homeBgTexture;
        fitBgSpriteToScreen();
        if (bgmAudio) bgmAudio.volume = 0.5;
        playBGM(); // 播放首页背景音乐
        return;
    }
    if (bgmAudio) bgmAudio.volume = 0.25; // 局内降低背景音乐音量，避免盖过消除音效
    playBGM(); // 受设置页 bgm 开关控制

    // 进入游戏后，才会应用玩家在商城里装备的皮肤
    const equippedBg = SHOP_ITEMS.bgs.find((b: any) => b.id === playerData.equipped.bg) || SHOP_ITEMS.bgs[0];
    if (equippedBg.id === 'auto') {
        let index = 0;
        if (level > 0) {
            index = (level - 1) % themeTextures.length;
        } else {
            // 每日擂台：根据当天日期生成背景
            const d = new Date();
            const dateSeed = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
            index = dateSeed % themeTextures.length;
        }
        bgSprite.texture = themeTextures[index];
    } else {
        const bgIndex = BG_ID_LIST.indexOf(equippedBg.id);
        if (bgIndex !== -1 && themeTextures[bgIndex]) {
            bgSprite.texture = themeTextures[bgIndex];
        } else {
            bgSprite.texture = themeTextures[0];
        }
    }
    fitBgSpriteToScreen();
}

// ================= 场景容器 =================
const homeContainer = new PIXI.Container();
const gameContainer = new PIXI.Container();
const shopContainer = new PIXI.Container();
const helpContainer = new PIXI.Container();
const settingsContainer = new PIXI.Container();
const rankContainer = new PIXI.Container();

const checkInContainer = new PIXI.Container();
const gameClubContainer = new PIXI.Container();
const dailyShareContainer = new PIXI.Container();

// 半透明商城背景 (This overlay is static, but shop re-renders it dynamically, we leave this one as is or remove it. But better to keep it to avoid errors)
const shopOverlay = new PIXI.Graphics();
shopOverlay.beginFill(0x000000, 0.8);
shopOverlay.drawRect(0, 0, screenWidth, screenHeight);
shopOverlay.endFill();
shopOverlay.interactive = true;
shopContainer.addChild(shopOverlay);

// 半透明帮助背景
const helpOverlay = new PIXI.Graphics();
helpOverlay.beginFill(0x000000, 0.8);
helpOverlay.drawRect(0, 0, screenWidth, screenHeight);
helpOverlay.endFill();
helpOverlay.interactive = true;
helpOverlay.on('pointerdown', () => {
    helpContainer.visible = false;
    homeContainer.visible = true;
});
helpContainer.addChild(helpOverlay);

// 半透明设置背景
const settingsOverlay = new PIXI.Graphics();
settingsOverlay.beginFill(0x000000, 0.8);
settingsOverlay.drawRect(0, 0, screenWidth, screenHeight);
settingsOverlay.endFill();
settingsOverlay.interactive = true;
settingsOverlay.on('pointerdown', () => {
    settingsContainer.visible = false;
    homeContainer.visible = true;
});
settingsContainer.addChild(settingsOverlay);

// 半透明排行背景
const rankOverlay = new PIXI.Graphics();
rankOverlay.beginFill(0x000000, 0.8);
rankOverlay.drawRect(0, 0, screenWidth, screenHeight);
rankOverlay.endFill();
rankOverlay.interactive = true;
rankOverlay.on('pointerdown', () => {
    rankContainer.visible = false;
    homeContainer.visible = true;
    if (typeof wx !== 'undefined' && wx.getOpenDataContext) {
        wx.getOpenDataContext().postMessage({ type: 'hideLeaderboard' });
    }
});
rankContainer.addChild(rankOverlay);

const rankTopY = sysInfo.safeArea ? Math.max(sysInfo.safeArea.top + 50, 90) : 90;
const rankPanelW = Math.min(screenWidth * 0.92, 370);
const rankPanelH = screenHeight * 0.72;
const rankPanelX = (screenWidth - rankPanelW) / 2;
const rankPanelY = rankTopY + 12;

// 温暖田园奶油排行榜大面板 (置于 sharedSprite 下方)
const rankPanelBg = new PIXI.Graphics();
rankPanelBg.beginFill(0x4E342E, 0.25);
rankPanelBg.drawRoundedRect(rankPanelX + 2, rankPanelY + 6, rankPanelW, rankPanelH, 24);
rankPanelBg.endFill();
rankPanelBg.beginFill(0xFFFDF5);
rankPanelBg.lineStyle(4, 0x8D6E63);
rankPanelBg.drawRoundedRect(rankPanelX, rankPanelY, rankPanelW, rankPanelH, 24);
rankPanelBg.endFill();
rankPanelBg.lineStyle(2, 0xFFE0B2, 0.8);
rankPanelBg.drawRoundedRect(rankPanelX + 8, rankPanelY + 8, rankPanelW - 16, rankPanelH - 16, 18);
rankPanelBg.interactive = true; // 拦截面板点击不透穿遮罩
rankContainer.addChild(rankPanelBg);

// 顶部暖棕木牌标题
const rankHeaderBg = new PIXI.Graphics();
rankHeaderBg.beginFill(0x8D6E63);
rankHeaderBg.lineStyle(2.5, 0xFFFFFF, 0.95);
rankHeaderBg.drawRoundedRect(screenWidth / 2 - 96, rankPanelY - 20, 192, 40, 20);
rankHeaderBg.endFill();
rankContainer.addChild(rankHeaderBg);

const rankHeaderTitle = new PIXI.Text('🏆 好友排行榜', { fontFamily: '"PingFang SC"', fontSize: 18, fill: '#FFFFFF', fontWeight: 'bold' });
rankHeaderTitle.anchor.set(0.5);
rankHeaderTitle.position.set(screenWidth / 2, rankPanelY);
rankContainer.addChild(rankHeaderTitle);

let sharedTexture: PIXI.Texture | null = null;
if (typeof wx !== 'undefined' && wx.getOpenDataContext) {
    const openDataContext = wx.getOpenDataContext();
    const sharedCanvas = openDataContext.canvas;
    const pixelRatio = sysInfo.pixelRatio || 2;
    sharedCanvas.width = screenWidth * 0.9 * pixelRatio;
    sharedCanvas.height = screenHeight * 0.6 * pixelRatio;

    sharedTexture = PIXI.Texture.from(sharedCanvas as any);
    const sharedSprite = new PIXI.Sprite(sharedTexture);
    sharedSprite.width = screenWidth * 0.9;
    sharedSprite.height = screenHeight * 0.6;

    sharedSprite.position.set(screenWidth * 0.05, rankTopY + 95);
    sharedSprite.interactive = true; // 拦截点击排行榜区域
    rankContainer.addChild(sharedSprite);
}

// 排行榜控制状态
let currentRankMode: 'main' | 'daily' | 'global' = 'main';

const rankTabsContainer = new PIXI.Container();
rankTabsContainer.position.set(screenWidth / 2, rankPanelY + 46);
rankTabsContainer.interactive = true; // 拦截点击

// 模式选择 (主线好友 vs 每日擂台 vs 全服榜)
const modeSegmentContainer = new PIXI.Container();
modeSegmentContainer.position.set(0, 6);

const modeBg = new PIXI.Graphics();
modeBg.beginFill(0xEFEBE9);
modeBg.lineStyle(1.5, 0xD7CCC8);
modeBg.drawRoundedRect(-147, -18, 294, 36, 18);
modeBg.endFill();

const modeSlider = new PIXI.Graphics();
modeSegmentContainer.addChild(modeBg, modeSlider);

const modeMainTab = new PIXI.Container();
modeMainTab.position.set(-96, 0);
const modeMainText = new PIXI.Text('好友主线', { fontFamily: '"PingFang SC"', fontSize: 13, fill: '#FFFFFF', fontWeight: 'bold' });
modeMainText.anchor.set(0.5);
modeMainTab.addChild(modeMainText);
modeMainTab.interactive = true;
modeMainTab.buttonMode = true;

const modeDailyTab = new PIXI.Container();
modeDailyTab.position.set(0, 0);
const modeDailyText = new PIXI.Text('好友擂台', { fontFamily: '"PingFang SC"', fontSize: 13, fill: '#6D4C41', fontWeight: 'bold' });
modeDailyText.anchor.set(0.5);
modeDailyTab.addChild(modeDailyText);
modeDailyTab.interactive = true;
modeDailyTab.buttonMode = true;

const modeGlobalTab = new PIXI.Container();
modeGlobalTab.position.set(96, 0);
const modeGlobalText = new PIXI.Text('全服榜', { fontFamily: '"PingFang SC"', fontSize: 13, fill: '#6D4C41', fontWeight: 'bold' });
modeGlobalText.anchor.set(0.5);
modeGlobalTab.addChild(modeGlobalText);
modeGlobalTab.interactive = true;
modeGlobalTab.buttonMode = true;

modeSegmentContainer.addChild(modeMainTab, modeDailyTab, modeGlobalTab);
rankTabsContainer.addChild(modeSegmentContainer);
rankContainer.addChild(rankTabsContainer);

// ================ 全服榜原生 PIXI 容器 (与开放数据域互斥显示) ================
const globalRankContainer = new PIXI.Container();
globalRankContainer.visible = false;
rankContainer.addChild(globalRankContainer);

let globalRankCache: { data: GlobalRankResponse; fetchedAt: number } | null = null;
let globalRankLoading = false;

const GLOBAL_LIST_TOP = rankPanelY + 94;
const GLOBAL_FOOTER_H = 60;
const GLOBAL_LIST_X = rankPanelX + 16;
const GLOBAL_LIST_W = rankPanelW - 32;
const GLOBAL_LIST_H = Math.max(180, rankPanelY + rankPanelH - GLOBAL_FOOTER_H - GLOBAL_LIST_TOP - 18);

const globalListViewport = new PIXI.Container();
globalListViewport.position.set(GLOBAL_LIST_X, GLOBAL_LIST_TOP);
globalListViewport.interactive = true;

const globalListMask = new PIXI.Graphics();
globalListMask.beginFill(0xFFFFFF);
globalListMask.drawRoundedRect(0, 0, GLOBAL_LIST_W, GLOBAL_LIST_H, 12);
globalListMask.endFill();
globalListViewport.addChild(globalListMask);

const globalListScroll = new PIXI.Container();
globalListScroll.mask = globalListMask;
globalListViewport.addChild(globalListScroll);

const globalFooterContainer = new PIXI.Container();
globalFooterContainer.position.set(GLOBAL_LIST_X, rankPanelY + rankPanelH - GLOBAL_FOOTER_H - 12);

const globalSubTxt = new PIXI.Text('', {
    fontFamily: '"PingFang SC", sans-serif', fontSize: 11, fill: '#A1887F', fontWeight: 'bold'
});
globalSubTxt.anchor.set(0.5);
globalSubTxt.position.set(screenWidth / 2, GLOBAL_LIST_TOP - 12);

globalRankContainer.addChild(globalSubTxt, globalListViewport, globalFooterContainer);

// 全服榜上下拖拽滚动
let gScrollDragging = false;
let gScrollStartY = 0;
let gScrollStartOffset = 0;
let gScrollMax = 0;
const onGScrollDown = (e: any) => {
    gScrollDragging = true;
    gScrollStartY = e.data.global.y;
    gScrollStartOffset = globalListScroll.y;
};
const onGScrollMove = (e: any) => {
    if (!gScrollDragging || gScrollMax <= 0) return;
    const dy = e.data.global.y - gScrollStartY;
    globalListScroll.y = Math.max(-gScrollMax, Math.min(0, gScrollStartOffset + dy));
};
const onGScrollUp = () => { gScrollDragging = false; };
globalListViewport.on('pointerdown', onGScrollDown);
globalListViewport.on('pointermove', onGScrollMove);
globalListViewport.on('pointerup', onGScrollUp);
globalListViewport.on('pointerupoutside', onGScrollUp);

function hasCustomNickname(): boolean {
    let nick = playerData.settings.nickname || '';
    if (!nick) {
        try { nick = wx.getStorageSync('playerNickname') || ''; } catch { }
    }
    const trimmed = nick.trim();
    return Boolean(trimmed && trimmed !== '匿名玩家');
}

function renderGlobalRankStateMessage(msg: string, showRetry = false) {
    while (globalListScroll.children.length > 0) globalListScroll.removeChildAt(0);
    globalListScroll.y = 0;
    gScrollMax = 0;
    const txt = new PIXI.Text(msg, {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 14, fill: '#8D6E63', fontWeight: 'bold', align: 'center'
    });
    txt.anchor.set(0.5);
    txt.position.set(GLOBAL_LIST_W / 2, GLOBAL_LIST_H / 2 - (showRetry ? 18 : 0));
    globalListScroll.addChild(txt);

    if (showRetry) {
        const retryBtn = new PIXI.Container();
        retryBtn.position.set(GLOBAL_LIST_W / 2, GLOBAL_LIST_H / 2 + 24);
        const rBg = new PIXI.Graphics();
        rBg.beginFill(0x8D6E63);
        rBg.drawRoundedRect(-44, -15, 88, 30, 15);
        rBg.endFill();
        const rTxt = new PIXI.Text('重新加载', {
            fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#FFFFFF', fontWeight: 'bold'
        });
        rTxt.anchor.set(0.5);
        retryBtn.addChild(rBg, rTxt);
        retryBtn.interactive = true;
        retryBtn.buttonMode = true;
        retryBtn.on('pointerup', () => loadAndRenderGlobalRank(true));
        globalListScroll.addChild(retryBtn);
    }
}

function renderGlobalRankData(data: GlobalRankResponse) {
    while (globalListScroll.children.length > 0) globalListScroll.removeChildAt(0);
    while (globalFooterContainer.children.length > 0) globalFooterContainer.removeChildAt(0);

    const minLv = data.minLevel || 10;
    globalSubTxt.text = `满 ${minLv} 关即可上榜 · 实时更新`;

    const rowH = 44;
    const rowGap = 6;
    if (!data.list.length) {
        renderGlobalRankStateMessage('暂无排行数据，快去冲关吧！', false);
    } else {
        data.list.forEach((item, idx) => {
            const row = new PIXI.Container();
            row.position.set(0, idx * (rowH + rowGap));

            const bg = new PIXI.Graphics();
            bg.beginFill(item.isMe ? 0xFFF3E0 : 0xFFFFFF);
            bg.lineStyle(item.isMe ? 2 : 1, item.isMe ? 0xFF9800 : 0xE6D8CE);
            bg.drawRoundedRect(0, 0, GLOBAL_LIST_W, rowH, 12);
            bg.endFill();
            row.addChild(bg);

            // 前三名与好友榜统一使用 🥇 / 🥈 / 🥉 奖牌
            if (item.rank <= 3) {
                const medals = ['🥇', '🥈', '🥉'];
                const mTxt = new PIXI.Text(medals[item.rank - 1], {
                    fontSize: 22
                });
                mTxt.anchor.set(0.5);
                mTxt.position.set(24, rowH / 2 + 1);
                row.addChild(mTxt);
            } else {
                const rTxt = new PIXI.Text(String(item.rank), {
                    fontFamily: 'Arial, sans-serif', fontSize: 14, fill: '#8D6E63', fontWeight: 'bold'
                });
                rTxt.anchor.set(0.5);
                rTxt.position.set(24, rowH / 2);
                row.addChild(rTxt);
            }

            const dispName = item.nickname.length > 12 ? item.nickname.slice(0, 12) + '...' : item.nickname;
            const nTxt = new PIXI.Text(item.isMe ? `${dispName} (我)` : dispName, {
                fontFamily: '"PingFang SC", sans-serif',
                fontSize: 14,
                fill: item.isMe ? '#E65100' : '#4E342E',
                fontWeight: 'bold'
            });
            nTxt.anchor.set(0, 0.5);
            nTxt.position.set(48, rowH / 2);
            row.addChild(nTxt);

            // 轻盈极简的 AI 标识（保持透明可区分，同时不抢视觉焦点）
            if (item.isBot) {
                const tagTxt = new PIXI.Text('', {
                    fontFamily: 'Arial, sans-serif', fontSize: 10, fill: '#BDB0A4', fontWeight: 'bold'
                });
                tagTxt.anchor.set(0, 0.5);
                tagTxt.position.set(48 + nTxt.width + 6, rowH / 2 + 1);
                row.addChild(tagTxt);
            }

            const lvTxt = new PIXI.Text(`第 ${item.level} 关`, {
                fontFamily: '"PingFang SC", sans-serif',
                fontSize: 13,
                fill: '#5D4037',
                fontWeight: 'bold'
            });
            lvTxt.anchor.set(1, 0.5);
            lvTxt.position.set(GLOBAL_LIST_W - 14, rowH / 2);
            row.addChild(lvTxt);

            globalListScroll.addChild(row);
        });
        const totalH = data.list.length * (rowH + rowGap) - rowGap;
        gScrollMax = Math.max(0, totalH - GLOBAL_LIST_H);
        globalListScroll.y = 0;
    }

    // 底部固定「我的排名」栏（突出追赶差距）
    const fBg = new PIXI.Graphics();
    fBg.beginFill(0xF5EFE6);
    fBg.lineStyle(2, 0xFF9800, 0.85);
    fBg.drawRoundedRect(0, 0, GLOBAL_LIST_W, 52, 14);
    fBg.endFill();
    globalFooterContainer.addChild(fBg);

    const meName = data.me?.nickname || (playerData.settings.nickname || '我的名片');
    const meLv = data.me?.level || (playerData.level || 1);
    const shortMe = meName.length > 10 ? meName.slice(0, 10) + '...' : meName;

    let meStatusStr = '未上榜';
    if (data.me?.rank) {
        if (data.me.rank === 1) {
            meStatusStr = '第1名 · 当前全服榜首';
        } else if (typeof data.me.gapToPrev === 'number' && data.me.gapToPrev > 0) {
            meStatusStr = `第${data.me.rank}名 · 距上一名差 ${data.me.gapToPrev} 关`;
        } else {
            meStatusStr = `第${data.me.rank}名 · 与上一名并列`;
        }
    } else if (typeof data.me?.needToQualify === 'number' && data.me.needToQualify > 0) {
        meStatusStr = `再过 ${data.me.needToQualify} 关即可上榜`;
    }

    const myRankTxt = new PIXI.Text(meStatusStr, {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#E65100', fontWeight: 'bold'
    });
    myRankTxt.anchor.set(0, 0.5);
    myRankTxt.position.set(12, 17);

    const myInfoTxt = new PIXI.Text(`${shortMe} · 第 ${meLv} 关`, {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 13, fill: '#4E342E', fontWeight: 'bold'
    });
    myInfoTxt.anchor.set(0, 0.5);
    myInfoTxt.position.set(12, 36);
    globalFooterContainer.addChild(myRankTxt, myInfoTxt);

    // 仅未自定义昵称时展示「改名上榜」轻引导按钮
    const renameLabel = hasCustomNickname() ? '改名' : '改名上榜';
    const renameBtn = new PIXI.Container();
    const rbW = hasCustomNickname() ? 52 : 76;
    renameBtn.position.set(GLOBAL_LIST_W - rbW / 2 - 10, 26);
    const rbBg = new PIXI.Graphics();
    rbBg.beginFill(hasCustomNickname() ? 0xA1887F : 0xFF9800);
    rbBg.drawRoundedRect(-rbW / 2, -14, rbW, 28, 14);
    rbBg.endFill();
    const rbTxt = new PIXI.Text(renameLabel, {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 11, fill: '#FFFFFF', fontWeight: 'bold'
    });
    rbTxt.anchor.set(0.5);
    renameBtn.addChild(rbBg, rbTxt);
    renameBtn.interactive = true;
    renameBtn.buttonMode = true;
    renameBtn.on('pointerup', () => {
        if (typeof wx === 'undefined' || !wx.showModal) return;
        wx.showModal({
            title: '修改名片',
            content: '',
            editable: true,
            placeholderText: '起个响亮的名字...',
            success: async (res: any) => {
                if (res.confirm && res.content) {
                    const newName = String(res.content).trim().substring(0, 12);
                    if (!newName) return;
                    const sec = await cloudSave.checkMsgSec(newName, 1);
                    if (sec.ok && !sec.pass) {
                        wx.showToast({ title: '昵称含违规内容，请换一个', icon: 'none' });
                        return;
                    }
                    try { wx.setStorageSync('playerNickname', newName); } catch { }
                    playerData.settings.nickname = newName;
                    savePlayerData('main', undefined, true);
                    globalRankCache = null;
                    setTimeout(() => loadAndRenderGlobalRank(true), 400);
                }
            }
        });
    });
    globalFooterContainer.addChild(renameBtn);
}

async function loadAndRenderGlobalRank(force = false) {
    if (!force && globalRankCache && Date.now() - globalRankCache.fetchedAt < 30000) {
        renderGlobalRankData(globalRankCache.data);
        return;
    }
    if (globalRankLoading) return;
    globalRankLoading = true;
    globalSubTxt.text = '正在同步全服榜单...';
    renderGlobalRankStateMessage('正在加载全服榜单...', false);

    const data = await cloudSave.fetchGlobalLeaderboard(50);
    globalRankLoading = false;
    if (data) {
        globalRankCache = { data, fetchedAt: Date.now() };
        if (currentRankMode === 'global') renderGlobalRankData(data);
    } else {
        globalSubTxt.text = '暂时无法获取全服数据';
        if (currentRankMode === 'global') renderGlobalRankStateMessage('榜单暂不可用，请稍后重试', true);
    }
}

let sharedSpriteRef: PIXI.Sprite | null = null;
rankContainer.children.forEach(c => {
    if (c instanceof PIXI.Sprite && c.texture && c.texture.baseTexture) {
        sharedSpriteRef = c;
    }
});

const updateRankUI = () => {
    // 更新模式滑块
    modeSlider.clear();
    modeMainText.style.fill = '#6D4C41';
    modeDailyText.style.fill = '#6D4C41';
    modeGlobalText.style.fill = '#6D4C41';
    if (currentRankMode === 'main') {
        modeSlider.beginFill(0xF59E0B);
        modeSlider.drawRoundedRect(-143, -14, 94, 28, 14);
        modeMainText.style.fill = '#FFFFFF';
        rankHeaderTitle.text = '🏆 好友排行榜';
    } else if (currentRankMode === 'daily') {
        modeSlider.beginFill(0xEC4899);
        modeSlider.drawRoundedRect(-47, -14, 94, 28, 14);
        modeDailyText.style.fill = '#FFFFFF';
        rankHeaderTitle.text = '🏆 好友排行榜';
    } else {
        modeSlider.beginFill(0x8D6E63);
        modeSlider.drawRoundedRect(49, -14, 94, 28, 14);
        modeGlobalText.style.fill = '#FFFFFF';
        rankHeaderTitle.text = '🌍 全服排行榜';
    }
    modeSlider.endFill();

    if (currentRankMode === 'global') {
        if (sharedSpriteRef) sharedSpriteRef.visible = false;
        dateSelectorContainer.visible = false;
        globalRankContainer.visible = true;
        loadAndRenderGlobalRank(false);
        return;
    }

    globalRankContainer.visible = false;
    if (sharedSpriteRef) sharedSpriteRef.visible = true;

    if (typeof wx !== 'undefined' && typeof wx.getOpenDataContext === 'function') {
        if (currentRankMode === 'main') {
            dateSelectorContainer.visible = false;
            wx.getOpenDataContext().postMessage({
                type: 'showLeaderboard',
                scoreKey: 'score',
                formatType: 'level',
                title: '🏆 微信好友 · 主线榜',
                myLevel: playerData.level || 1
            });
        } else {
            dateSelectorContainer.visible = true;
            dailyRankOffset = 0;
            updateDateSelector();
        }
    }
};

modeMainTab.on('pointerdown', () => { currentRankMode = 'main'; updateRankUI(); });
modeMainTab.on('touchstart', () => { currentRankMode = 'main'; updateRankUI(); });
modeDailyTab.on('pointerdown', () => { currentRankMode = 'daily'; updateRankUI(); });
modeDailyTab.on('touchstart', () => { currentRankMode = 'daily'; updateRankUI(); });
modeGlobalTab.on('pointerdown', () => { currentRankMode = 'global'; updateRankUI(); });
modeGlobalTab.on('touchstart', () => { currentRankMode = 'global'; updateRankUI(); });

let dailyRankOffset = 0;
const dateSelectorContainer = new PIXI.Container();
dateSelectorContainer.position.set(screenWidth / 2, rankTopY + 100);

const prevBtn = new PIXI.Container();
prevBtn.position.set(-80, 0);
const prevBtnText = new PIXI.Text('<', { fontFamily: '"PingFang SC"', fontSize: 20, fill: '#8D6E63', fontWeight: 'bold' });
prevBtnText.anchor.set(0.5);
prevBtn.addChild(prevBtnText);
prevBtn.interactive = true;
prevBtn.buttonMode = true;
prevBtn.hitArea = new PIXI.Rectangle(-25, -25, 50, 50); // 扩大点击区域，防止点不到

const nextBtn = new PIXI.Container();
nextBtn.position.set(80, 0);
const nextBtnText = new PIXI.Text('>', { fontFamily: '"PingFang SC"', fontSize: 20, fill: '#8D6E63', fontWeight: 'bold' });
nextBtnText.anchor.set(0.5);
nextBtn.addChild(nextBtnText);
nextBtn.interactive = true;
nextBtn.buttonMode = true;
nextBtn.hitArea = new PIXI.Rectangle(-25, -25, 50, 50); // 扩大点击区域

const dateLabelBtn = new PIXI.Container();
const dateLabelBg = new PIXI.Graphics();
dateLabelBg.beginFill(0xFFF3CD);
dateLabelBg.lineStyle(1.5, 0xF59E0B, 0.7);
dateLabelBg.drawRoundedRect(-42, -15, 84, 30, 15);
dateLabelBg.endFill();
const dateLabelText = new PIXI.Text('今天', { fontFamily: '"PingFang SC"', fontSize: 15, fill: '#5D4037', fontWeight: 'bold' });
dateLabelText.anchor.set(0.5);
dateLabelBtn.addChild(dateLabelBg, dateLabelText);
dateLabelBtn.interactive = true;
dateLabelBtn.buttonMode = true;

dateSelectorContainer.addChild(prevBtn, dateLabelBtn, nextBtn);
rankContainer.addChild(dateSelectorContainer);
dateSelectorContainer.visible = false;

// --- 日期直选网格面板 ---
const datePickerContainer = new PIXI.Container();
datePickerContainer.visible = false;

const datePickerOverlay = new PIXI.Graphics();
datePickerOverlay.beginFill(0x000000, 0.7);
datePickerOverlay.drawRect(0, 0, screenWidth, screenHeight);
datePickerOverlay.endFill();
datePickerOverlay.interactive = true;
datePickerOverlay.on('pointerdown', () => { datePickerContainer.visible = false; });
datePickerContainer.addChild(datePickerOverlay);

const dpPanel = new PIXI.Container();
dpPanel.position.set(screenWidth / 2, screenHeight / 2);
dpPanel.interactive = true; // 拦截点击
const dpBg = new PIXI.Graphics();
dpBg.beginFill(0xFFFDF5);
dpBg.lineStyle(3, 0x8D6E63);
dpBg.drawRoundedRect(-160, -200, 320, 400, 20);
dpBg.endFill();
dpPanel.addChild(dpBg);

const dpTitle = new PIXI.Text('选择历史日期', { fontFamily: '"PingFang SC"', fontSize: 18, fill: '#5D4037', fontWeight: 'bold' });
dpTitle.anchor.set(0.5);
dpTitle.position.set(0, -170);
dpPanel.addChild(dpTitle);

const dpGrid = new PIXI.Container();
dpGrid.position.set(-135, -120);

for (let i = 0; i < 30; i++) {
    const offset = -i;
    const info = getOffsetDateInfo(offset);
    const col = i % 5;
    const row = Math.floor(i / 5);

    const cell = new PIXI.Container();
    cell.position.set(col * 55 + 25, row * 50 + 15);

    const cellBg = new PIXI.Graphics();
    cellBg.beginFill(0xFFF3CD);
    cellBg.lineStyle(1, 0xF59E0B, 0.5);
    cellBg.drawRoundedRect(-25, -15, 50, 30, 8);
    cellBg.endFill();

    const cellText = new PIXI.Text(info.label, { fontFamily: '"PingFang SC"', fontSize: 12, fill: '#5D4037', fontWeight: 'bold' });
    cellText.anchor.set(0.5);

    cell.addChild(cellBg, cellText);
    cell.interactive = true;
    cell.buttonMode = true;
    cell.on('pointerdown', () => {
        dailyRankOffset = offset;
        updateDateSelector();
        datePickerContainer.visible = false;
    });

    dpGrid.addChild(cell);
}

dpPanel.addChild(dpGrid);
datePickerContainer.addChild(dpPanel);
rankContainer.addChild(datePickerContainer);

dateLabelBtn.on('pointerdown', () => { datePickerContainer.visible = true; });

const updateDateSelector = () => {
    const info = getOffsetDateInfo(dailyRankOffset);
    dateLabelText.text = info.label;
    nextBtn.alpha = dailyRankOffset >= 0 ? 0.3 : 1.0;
    prevBtn.alpha = dailyRankOffset <= -29 ? 0.3 : 1.0;

    if (typeof wx !== 'undefined' && typeof wx.getOpenDataContext === 'function') {
        wx.getOpenDataContext().postMessage({
            type: 'showLeaderboard',
            scoreKey: info.key,
            formatType: 'time',
            title: `🏆 好友 · ${info.label}排行榜`,
            myLevel: playerData.level || 1
        });
    }
};

prevBtn.on('pointerdown', () => { if (dailyRankOffset > -29) { dailyRankOffset--; updateDateSelector(); } });

nextBtn.on('pointerdown', () => { if (dailyRankOffset < 0) { dailyRankOffset++; updateDateSelector(); } });

// 排行榜右上角统一圆形关闭按钮
const closeRankBtn = new PIXI.Container();
closeRankBtn.position.set(rankPanelX + rankPanelW - 6, rankPanelY + 6);

const crBg = new PIXI.Graphics();
crBg.beginFill(0xEF4444);
crBg.lineStyle(2.5, 0xFFFFFF, 1);
crBg.drawCircle(0, 0, 17);
crBg.endFill();

const crText = new PIXI.Text('×', {
    fontFamily: 'Arial', fontSize: 22, fill: '#FFFFFF', fontWeight: 'bold'
});
crText.anchor.set(0.5);
crText.y = -1;

closeRankBtn.addChild(crBg, crText);
closeRankBtn.interactive = true;
closeRankBtn.buttonMode = true;
const closeRank = () => {
    rankContainer.visible = false;
    homeContainer.visible = true;
    if (typeof wx !== 'undefined' && wx.getOpenDataContext) {
        wx.getOpenDataContext().postMessage({ type: 'hideLeaderboard' });
    }
};
closeRankBtn.on('pointerdown', closeRank);
closeRankBtn.on('touchstart', closeRank);
rankContainer.addChild(closeRankBtn);

// 修复层级关系：将需要始终在顶层的UI重新添加到最前面（PixiJS中后添加的在最上层）
rankContainer.addChild(dateSelectorContainer);
rankContainer.addChild(closeRankBtn);
rankContainer.addChild(datePickerContainer);

app.stage.addChild(homeContainer);
app.stage.addChild(gameContainer);
app.stage.addChild(shopContainer);
app.stage.addChild(helpContainer);
app.stage.addChild(settingsContainer);
app.stage.addChild(rankContainer);

app.stage.addChild(checkInContainer);
app.stage.addChild(gameClubContainer);
app.stage.addChild(dailyShareContainer);

homeContainer.visible = true;
gameContainer.visible = false;
shopContainer.visible = false;
helpContainer.visible = false;
settingsContainer.visible = false;
rankContainer.visible = false;
checkInContainer.visible = false;
gameClubContainer.visible = false;
dailyShareContainer.visible = false;

// ================= 0.5. 每日签到 (Daily Check-in) =================
const checkInOverlay = new PIXI.Graphics();
checkInOverlay.beginFill(0x000000, 0.8);
checkInOverlay.drawRect(0, 0, screenWidth, screenHeight);
checkInOverlay.endFill();
checkInOverlay.interactive = true;
checkInOverlay.on('pointerdown', () => { checkInContainer.visible = false; });
checkInContainer.addChild(checkInOverlay);

const checkInPanel = new PIXI.Container();
checkInPanel.position.set(screenWidth / 2, screenHeight / 2);
checkInPanel.interactive = true; // 拦截点击
checkInContainer.addChild(checkInPanel);

const checkInBg = new PIXI.Graphics();
// 外部柔光投影
checkInBg.beginFill(0x4E342E, 0.25);
checkInBg.drawRoundedRect(-162, -218, 328, 444, 24);
checkInBg.endFill();
// 奶油白主面板 + 暖棕/琥珀双层边框
checkInBg.beginFill(0xFFFDF5);
checkInBg.lineStyle(4, 0xD97706);
checkInBg.drawRoundedRect(-164, -224, 328, 444, 24);
checkInBg.endFill();
checkInBg.lineStyle(2, 0xFFE0B2, 0.8);
checkInBg.drawRoundedRect(-156, -216, 312, 428, 18);
checkInPanel.addChild(checkInBg);

// 顶部暖棕木牌标题条
const checkInHeaderBg = new PIXI.Graphics();
checkInHeaderBg.beginFill(0x8D6E63);
checkInHeaderBg.lineStyle(2.5, 0xFFFFFF, 0.95);
checkInHeaderBg.drawRoundedRect(-96, -242, 192, 40, 20);
checkInHeaderBg.endFill();
checkInPanel.addChild(checkInHeaderBg);

const checkInTitle = new PIXI.Text('每日签到', { fontFamily: '"PingFang SC"', fontSize: 20, fill: '#FFFFFF', fontWeight: 'bold' });
checkInTitle.anchor.set(0.5);
checkInTitle.position.set(0, -222);
checkInPanel.addChild(checkInTitle);

const checkInSubTitle = new PIXI.Text('连续签到 7 天赢取丰厚金币好礼', { fontFamily: '"PingFang SC"', fontSize: 12, fill: '#8D6E63' });
checkInSubTitle.anchor.set(0.5);
checkInSubTitle.position.set(0, -172);
checkInPanel.addChild(checkInSubTitle);

const checkInCloseBtn = new PIXI.Container();
checkInCloseBtn.position.set(160, -220);
const ciCloseBg = new PIXI.Graphics();
ciCloseBg.beginFill(0xEF4444);
ciCloseBg.lineStyle(2.5, 0xFFFFFF, 1);
ciCloseBg.drawCircle(0, 0, 17);
ciCloseBg.endFill();
const ciCloseText = new PIXI.Text('×', { fontFamily: 'Arial', fontSize: 22, fill: '#FFFFFF', fontWeight: 'bold' });
ciCloseText.anchor.set(0.5);
ciCloseText.y = -1;
checkInCloseBtn.addChild(ciCloseBg, ciCloseText);
checkInCloseBtn.interactive = true;
checkInCloseBtn.buttonMode = true;
checkInCloseBtn.on('pointerdown', () => {
    checkInContainer.visible = false;
});
checkInPanel.addChild(checkInCloseBtn);

const checkInRewards = [50, 100, 150, 200, 250, 300, 500];
const checkInCards: PIXI.Container[] = [];

for (let i = 0; i < 7; i++) {
    const card = new PIXI.Container();
    // 4列 + 3列 居中布局
    const row = i < 4 ? 0 : 1;
    const col = i < 4 ? i : i - 4;
    const startX = row === 0 ? -108 : -72;
    const spacingX = 72;
    card.position.set(startX + col * spacingX, -104 + row * 94);

    const cBg = new PIXI.Graphics();
    const dText = new PIXI.Text(`第${i + 1}天`, { fontFamily: '"PingFang SC"', fontSize: 11, fill: '#8D6E63', fontWeight: 'bold' });
    dText.anchor.set(0.5);
    dText.position.set(0, -24);

    const coinIcon = createGoldCoinIcon(12);
    coinIcon.position.set(0, -1);

    const amt = new PIXI.Text(`+${checkInRewards[i]}`, { fontFamily: '"PingFang SC"', fontSize: 13, fill: '#D97706', fontWeight: '900' });
    amt.anchor.set(0.5);
    amt.position.set(0, 23);

    const checkMark = new PIXI.Text('✔', { fontFamily: 'Arial', fontSize: 12, fill: '#10B981', fontWeight: 'bold' });
    checkMark.name = 'checkMark';
    checkMark.anchor.set(0.5);
    checkMark.position.set(22, -26);
    checkMark.visible = false;

    card.addChild(cBg, dText, coinIcon, amt, checkMark);
    checkInCards.push(card);
    checkInPanel.addChild(card);
}

// 3D 立体领取按钮
const claimBtnControl = create3DButton('点击签到', 168, 48, 0x10B981, 0x059669, 18);
const btnClaimCheckIn = claimBtnControl.container;
btnClaimCheckIn.position.set(0, 134);
checkInPanel.addChild(btnClaimCheckIn);

let canCheckInToday = false;
let currentStreak = 0;

const updateCheckInUI = () => {
    const today = getOffsetDateInfo(0).key.replace('daily_score_', '');
    const yesterday = getOffsetDateInfo(-1).key.replace('daily_score_', '');

    if (playerData.checkInDate === today) {
        canCheckInToday = false;
        currentStreak = playerData.checkInStreak;
    } else if (playerData.checkInDate === yesterday) {
        canCheckInToday = true;
        currentStreak = playerData.checkInStreak % 7;
    } else {
        canCheckInToday = true;
        currentStreak = 0;
    }

    checkInCards.forEach((card, i) => {
        const bg = card.children[0] as PIXI.Graphics;
        const dayTxt = card.children[1] as PIXI.Text;
        const amtTxt = card.children[3] as PIXI.Text;
        const checkMark = card.getChildByName('checkMark') as PIXI.Text;
        bg.clear();

        if (i < currentStreak) {
            // 已领取：柔和浅灰绿 + ✔
            bg.beginFill(0xE8F5E9);
            bg.lineStyle(1.5, 0xA5D6A7);
            bg.drawRoundedRect(-31, -38, 62, 76, 12);
            bg.endFill();
            dayTxt.style.fill = '#6B7280';
            amtTxt.style.fill = '#10B981';
            if (checkMark) checkMark.visible = true;
            card.alpha = 0.78;
        } else if (i === currentStreak && canCheckInToday) {
            // 今日可领取：琥珀金粗边框 + 暖鹅黄高亮底
            bg.beginFill(0xFFF3CD);
            bg.lineStyle(2.5, 0xF59E0B);
            bg.drawRoundedRect(-31, -38, 62, 76, 12);
            bg.endFill();
            dayTxt.style.fill = '#B45309';
            amtTxt.style.fill = '#D97706';
            if (checkMark) checkMark.visible = false;
            card.alpha = 1.0;
        } else {
            // 尚未解锁：浅奶油底
            bg.beginFill(0xFFF8E1);
            bg.lineStyle(1.5, 0xFFE0B2);
            bg.drawRoundedRect(-31, -38, 62, 76, 12);
            bg.endFill();
            dayTxt.style.fill = '#8D6E63';
            amtTxt.style.fill = '#D97706';
            if (checkMark) checkMark.visible = false;
            card.alpha = 1.0;
        }
    });

    if (!canCheckInToday) {
        claimBtnControl.updateStyle('今日已签到', 0x9CA3AF, 0x6B7280);
        btnClaimCheckIn.interactive = false;
        btnClaimCheckIn.buttonMode = false;
    } else {
        claimBtnControl.updateStyle('点击签到', 0x10B981, 0x059669);
        btnClaimCheckIn.interactive = true;
        btnClaimCheckIn.buttonMode = true;
    }
};

btnClaimCheckIn.on('pointerdown', () => {
    if (!canCheckInToday) return;

    const reward = checkInRewards[currentStreak];
    playerData.coins += reward;
    playerData.checkInStreak = currentStreak + 1;
    playerData.checkInDate = getOffsetDateInfo(0).key.replace('daily_score_', '');
    savePlayerData('main', undefined, true);
    if (coinTextObj) coinTextObj.text = playerData.coins.toString();
    wx.showToast({ title: `签到成功，金币+${reward}`, icon: 'none' });

    updateCheckInUI();
});

const openCheckInScreen = () => {
    updateCheckInUI();
    checkInContainer.visible = true;
};

// ================= 0.6. 游戏圈 (Game Circle) =================
const gameClubOverlay = new PIXI.Graphics();
gameClubOverlay.beginFill(0x000000, 0.8);
gameClubOverlay.drawRect(0, 0, screenWidth, screenHeight);
gameClubOverlay.endFill();
gameClubOverlay.interactive = true;
gameClubOverlay.on('pointerdown', () => { gameClubContainer.visible = false; });
gameClubContainer.addChild(gameClubOverlay);

const gameClubPanel = new PIXI.Container();
gameClubPanel.position.set(screenWidth / 2, screenHeight / 2);
gameClubPanel.interactive = true; // 拦截点击
gameClubContainer.addChild(gameClubPanel);

// 外层边框
const gcBg = new PIXI.Graphics();
gcBg.beginFill(0xFFFAF0);
gcBg.lineStyle(4, 0xF59E0B);
gcBg.drawRoundedRect(-160, -200, 320, 400, 20);
gcBg.endFill();
gameClubPanel.addChild(gcBg);

// 标题牌
const gcTitleText = new PIXI.Text('圈子好礼', { fontFamily: '"PingFang SC"', fontSize: 24, fill: '#D97706', fontWeight: 'bold' });
gcTitleText.anchor.set(0.5);
gcTitleText.position.set(0, -160);
gameClubPanel.addChild(gcTitleText);

// 中心大图标 (3D 粘土聊天气泡)
const gcIconText = new PIXI.Sprite(homeIconTextures[3]);
gcIconText.anchor.set(0.5);
gcIconText.width = 88;
gcIconText.height = 88;
gcIconText.position.set(0, -60);
gameClubPanel.addChild(gcIconText);
// 添加呼吸动画
let gcTime = 0;
app.ticker.add((delta) => {
    if (gameClubContainer.visible) {
        gcTime += delta * 0.05;
        gcIconText.y = -60 + Math.sin(gcTime) * 5;
    }
});

// 说明文字
const gcDesc = new PIXI.Text('加入游戏圈，并产生有效互动\n(发帖/点赞/评论)\n领取 50 金币奖励', {
    fontFamily: '"PingFang SC"', fontSize: 16, fill: '#92400E', align: 'center', lineHeight: 26, fontWeight: 'bold'
});
gcDesc.anchor.set(0.5);
gcDesc.y = 35;
gameClubPanel.addChild(gcDesc);

// 关闭按钮
const gcCloseBtn = new PIXI.Container();
gcCloseBtn.position.set(160, -200);
const gcCloseBg = new PIXI.Graphics();
gcCloseBg.beginFill(0xEF4444);
gcCloseBg.drawCircle(0, 0, 16);
gcCloseBg.endFill();
const gcCloseX = new PIXI.Text('×', { fontFamily: 'Arial', fontSize: 20, fill: '#FFFFFF', fontWeight: 'bold' });
gcCloseX.anchor.set(0.5);
gcCloseBtn.addChild(gcCloseBg, gcCloseX);
gcCloseBtn.interactive = true;
gcCloseBtn.buttonMode = true;
gcCloseBtn.on('pointerdown', () => {
    gameClubContainer.visible = false;
});
gameClubPanel.addChild(gcCloseBtn);

// 底部加入按钮
const btnJoinGc = new PIXI.Container();
btnJoinGc.position.set(0, 115);
const gcJoinBg = new PIXI.Graphics();
gcJoinBg.beginFill(0x3B82F6);
gcJoinBg.drawRoundedRect(-70, -25, 140, 50, 25);
gcJoinBg.endFill();
const gcJoinTxt = new PIXI.Text('加 入', { fontFamily: '"PingFang SC"', fontSize: 18, fill: '#FFFFFF', fontWeight: 'bold' });
gcJoinTxt.anchor.set(0.5);
btnJoinGc.addChild(gcJoinBg, gcJoinTxt);
btnJoinGc.interactive = true;
btnJoinGc.buttonMode = true;
gameClubPanel.addChild(btnJoinGc);

// 前往游戏圈链接文本
const gcLinkTxt = new PIXI.Text('前往游戏圈 >', { fontFamily: '"PingFang SC"', fontSize: 14, fill: '#3B82F6' });
gcLinkTxt.anchor.set(0.5);
gcLinkTxt.position.set(0, 165);
gcLinkTxt.interactive = true;
gcLinkTxt.buttonMode = true;
gameClubPanel.addChild(gcLinkTxt);

let gameCirclePageManager: any = null;
let pendingGameClubReward: (() => void) | null = null;

// 监听从游戏圈或后台返回时，发放积压的奖励
if (typeof wx !== 'undefined' && wx.onShow) {
    wx.onShow(() => {
        if (pendingGameClubReward) {
            setTimeout(() => {
                if (pendingGameClubReward) pendingGameClubReward();
                pendingGameClubReward = null;
            }, 500); // 稍微延迟一下，体验更好
        }
    });
}

const openGameClubFeature = (onSuccess?: () => void) => {
    if (typeof wx !== 'undefined') {
        if (wx.createPageManager) {
            const openlink = '-SSEykJvFV3pORt5kTNpS9Vql7BfqGfEBffsdkin54TRdWJUtpmtKsclGBBv1pgh8bSTVLd38SXwxzdbqhjEwuOL6w7FbM3wvZCAWz-QLHNzdgrR1KFO4QzsR17cPvZKMhG8LCVucMuST6Bx1gaajz6C7cj3AWC34zpRM3K775-utHf36Mw-95-tLf6CDmStpDqtugeA7FhBA2d9nsUbkI6AltDramvRK4slDqfd1Pnlq3MQE6bjvDMsCGz2Ui0JfzTHwEqzZrF7vEKAq-yD8gwhqfCmSb54M6XeLTY1e6hGjJTkNMFaCcncgEwm_K29ZFNHcBXpG_V7kFz3CfOmeA';
            if (!gameCirclePageManager) {
                gameCirclePageManager = wx.createPageManager();
            }
            gameCirclePageManager.load({ openlink }).then(() => {
                gameCirclePageManager.show();
                // 成功拉起后，将发奖逻辑挂载到“从后台返回”的回调中
                if (onSuccess) pendingGameClubReward = onSuccess;
            }).catch((err: any) => {
                console.error('游戏圈失败', err);
                wx.showToast({ title: '打开游戏圈失败', icon: 'none' });
            });
        } else {
            wx.showToast({ title: '请在微信真机上体验游戏圈', icon: 'none' });
        }
    } else {
        // 非微信环境直接发奖
        if (onSuccess) onSuccess();
    }
};

btnJoinGc.on('pointerdown', () => {
    const today = getOffsetDateInfo(0).key.replace('daily_score_', '');
    const hasRewardToday = playerData.gameClubDate === today;

    if (!hasRewardToday) {
        // 先拉起游戏圈，成功后再发奖励
        openGameClubFeature(() => {
            playerData.coins += 50;
            playerData.gameClubDate = today;
            savePlayerData();
            if (coinTextObj) coinTextObj.text = playerData.coins.toString();
            wx.showToast({ title: '获得 50 金币！', icon: 'none' });

            // 刷新按钮状态
            gcJoinBg.clear();
            gcJoinBg.beginFill(0x9CA3AF);
            gcJoinBg.drawRoundedRect(-70, -25, 140, 50, 25);
            gcJoinBg.endFill();
            gcJoinTxt.text = '已领取';
            btnJoinGc.interactive = false;
            btnJoinGc.buttonMode = false;
        });
    }
});

gcLinkTxt.on('pointerdown', () => {
    openGameClubFeature();
});

const openGameClubScreen = () => {
    const today = getOffsetDateInfo(0).key.replace('daily_score_', '');
    const hasRewardToday = playerData.gameClubDate === today;

    gcJoinBg.clear();
    if (hasRewardToday) {
        gcJoinBg.beginFill(0x9CA3AF);
        gcJoinBg.drawRoundedRect(-70, -25, 140, 50, 25);
        gcJoinBg.endFill();
        gcJoinTxt.text = '已领取';
        btnJoinGc.interactive = false;
        btnJoinGc.buttonMode = false;
    } else {
        gcJoinBg.beginFill(0x3B82F6);
        gcJoinBg.drawRoundedRect(-70, -25, 140, 50, 25);
        gcJoinBg.endFill();
        gcJoinTxt.text = '加 入';
        btnJoinGc.interactive = true;
        btnJoinGc.buttonMode = true;
    }

    gameClubContainer.visible = true;
};

// ================= 0.7. 每日首登分享 (Daily Share) =================
let pendingDailyShareReward = false;
const shareMessages = [
    "😱 只有 1% 的人能通关的智力挑战，你能挺过第 20 关吗？",
    "🔥 停不下来！这个果宝消除游戏太上头了，快来比比谁闯的关数多！",
    "🆘 我在这里卡了一整天，求求各路大神帮帮忙！"
];

const dailyShareOverlay = new PIXI.Graphics();
dailyShareOverlay.beginFill(0x000000, 0.8);
dailyShareOverlay.drawRect(0, 0, screenWidth, screenHeight);
dailyShareOverlay.endFill();
dailyShareOverlay.interactive = true;
dailyShareOverlay.on('pointerdown', () => { dailyShareContainer.visible = false; });
dailyShareContainer.addChild(dailyShareOverlay);

const dsPanel = new PIXI.Container();
dsPanel.position.set(screenWidth / 2, screenHeight / 2);
dsPanel.interactive = true;
dailyShareContainer.addChild(dsPanel);

// 动态背景板 (匹配游戏的暖色调)
const dsBg = new PIXI.Graphics();
dsBg.beginFill(0xFFFAF0);
dsBg.lineStyle(4, 0xF59E0B, 1);
dsBg.drawRoundedRect(-160, -220, 320, 440, 20);
dsBg.endFill();
dsPanel.addChild(dsBg);

// 核心标题 (2倍渲染，缩放0.5解决模糊)
const dsTitleText = new PIXI.Text('每日免费豪礼', { fontFamily: '"PingFang SC"', fontSize: 52, fill: '#D97706', fontWeight: 'bold' });
dsTitleText.anchor.set(0.5);
dsTitleText.position.set(0, -170);
dsTitleText.scale.set(0.5);
dsPanel.addChild(dsTitleText);

// 呼吸动画
let dsTime = 0;
app.ticker.add(() => {
    if (dailyShareContainer.visible) {
        dsTime += 0.05;
        dsTitleText.scale.set(0.5 + Math.sin(dsTime) * 0.025);
        dsCards.forEach((dc, i) => {
            dc.glow.alpha = 0.7 + Math.sin(dsTime * 2 + i) * 0.3;
        });
    }
});

// 诱惑力文案 (超清渲染)
const dsDesc = new PIXI.Text('动动手指，发到群里炫耀一下\n即刻到账价值 900 金币的通关神器！', {
    fontFamily: '"PingFang SC"', fontSize: 64, fill: '#78350F', align: 'center', lineHeight: 104, fontWeight: 'bold'
});
dsDesc.anchor.set(0.5);
dsDesc.scale.set(0.25);
dsDesc.y = -100;
dsPanel.addChild(dsDesc);

// 高光奖励展示
const dsRewardContainer = new PIXI.Container();
dsRewardContainer.y = -30; // Move up even more
const dsNames = ['撤回道具', '移出道具', '洗牌道具'];
const dsCards: { card: PIXI.Container, glow: PIXI.Graphics }[] = [];

for (let i = 0; i < 3; i++) {
    const card = new PIXI.Container();
    const cardW = 88;
    const cardH = 110;
    card.position.set(-138 + i * 94, -20); // Better centered, slightly wider gap

    // 1. Base & Border
    const base = new PIXI.Graphics();
    base.beginFill(0x000000, 0.08);
    base.drawRoundedRect(0, 4, cardW, cardH, 16);
    base.endFill();
    base.beginFill(0xFFFFFF);
    base.drawRoundedRect(0, 0, cardW, cardH, 16);
    base.endFill();
    card.addChild(base);

    // 2. Content & Mask
    const content = new PIXI.Container();
    const mask = new PIXI.Graphics();
    mask.beginFill(0xFFFFFF);
    mask.drawRoundedRect(3, 3, cardW - 6, cardH - 6, 13);
    mask.endFill();
    content.mask = mask;
    card.addChild(mask);
    card.addChild(content);

    // 3. BG Gradient
    const bgTex = getGradientTexture('#FFF8E1', '#FFECB3', cardW, cardH);
    const bg = new PIXI.Sprite(bgTex);
    content.addChild(bg);

    // 4. Inner Border
    const innerBorder = new PIXI.Graphics();
    innerBorder.lineStyle(2, 0xFFFFFF, 0.8);
    innerBorder.drawRoundedRect(3, 3, cardW - 6, cardH - 6, 13);
    content.addChild(innerBorder);

    // 5. Glow Pedestal
    const iconContainer = new PIXI.Container();
    iconContainer.position.set(cardW / 2, cardH / 2 + 6);
    const glow = new PIXI.Graphics();
    const baseColor = 0xFFCA28;
    glow.beginFill(baseColor, 0.15);
    glow.drawCircle(0, 0, 28);
    glow.beginFill(baseColor, 0.3);
    glow.drawCircle(0, 0, 20);
    glow.beginFill(0xFFFFFF, 0.8);
    glow.drawCircle(0, 0, 14);
    glow.endFill();
    iconContainer.addChild(glow);

    // 6. 3D 粘土道具图标
    const previewSprite = new PIXI.Sprite(shopIconTextures[i]);
    previewSprite.anchor.set(0.5);
    previewSprite.width = 44;
    previewSprite.height = 44;
    iconContainer.addChild(previewSprite);
    content.addChild(iconContainer);

    // 7. Top Badge (Name)
    const badge = new PIXI.Graphics();
    badge.beginFill(0x8D6E63);
    badge.lineStyle(2, 0xFFFFFF, 1);
    badge.drawRoundedRect(cardW / 2 - 40, -10, 80, 20, 10);
    badge.endFill();
    card.addChild(badge);

    const badgeText = new PIXI.Text(dsNames[i], { fontFamily: '"PingFang SC"', fontSize: 20, fill: '#FFFFFF', fontWeight: 'bold' });
    badgeText.anchor.set(0.5);
    badgeText.scale.set(0.5);
    badgeText.position.set(cardW / 2, 0);
    card.addChild(badgeText);

    // 8. Bottom Pill (+3)
    const actionBg = new PIXI.Graphics();
    actionBg.beginFill(0xFFCA28);
    actionBg.lineStyle(2, 0xFFFFFF, 0.8);
    actionBg.drawRoundedRect(cardW / 2 - 25, cardH - 26, 50, 22, 11);
    actionBg.endFill();
    card.addChild(actionBg);

    const actionText = new PIXI.Text('+3', { fontSize: 24, fill: '#FFFFFF', fontWeight: '900' });
    actionText.style.dropShadow = true;
    actionText.style.dropShadowDistance = 1;
    actionText.style.dropShadowAlpha = 0.2;
    actionText.anchor.set(0.5);
    actionText.scale.set(0.5);
    actionText.position.set(cardW / 2, cardH - 15);
    card.addChild(actionText);

    dsCards.push({ card, glow });
    dsRewardContainer.addChild(card);
}
dsPanel.addChild(dsRewardContainer);

// 按钮设计 (动态按钮)
const dsShareBtn = new PIXI.Container();
dsShareBtn.position.set(0, 130);
const dsShareBg = new PIXI.Graphics();
dsShareBg.beginFill(0x10B981);
dsShareBg.drawRoundedRect(-90, -30, 180, 60, 30);
dsShareBg.endFill();
const dsShareTxt = new PIXI.Text('⚡ 立即炫耀领奖', { fontFamily: '"PingFang SC"', fontSize: 40, fill: '#FFFFFF', fontWeight: 'bold' });
dsShareTxt.anchor.set(0.5);
dsShareTxt.scale.set(0.5);
dsShareBtn.addChild(dsShareBg, dsShareTxt);
dsShareBtn.interactive = true;
dsShareBtn.buttonMode = true;

app.ticker.add(() => {
    if (dailyShareContainer.visible) {
        dsShareBtn.scale.set(1 + Math.sin(dsTime * 1.5) * 0.05);
    }
});
dsPanel.addChild(dsShareBtn);

// 关闭按钮
const dsCloseBtn = new PIXI.Container();
dsCloseBtn.position.set(160, -220);
const dsCloseBg = new PIXI.Graphics();
dsCloseBg.beginFill(0xEF4444);
dsCloseBg.drawCircle(0, 0, 16);
dsCloseBg.endFill();
const dsCloseX = new PIXI.Text('×', { fontFamily: 'Arial', fontSize: 20, fill: '#FFFFFF', fontWeight: 'bold' });
dsCloseX.anchor.set(0.5);
dsCloseBtn.addChild(dsCloseBg, dsCloseX);
dsCloseBtn.interactive = true;
dsCloseBtn.buttonMode = true;
dsCloseBtn.on('pointerdown', () => { dailyShareContainer.visible = false; });
dsPanel.addChild(dsCloseBtn);

dsShareBtn.on('pointerdown', () => {
    pendingDailyShareReward = true;
    const msg = shareMessages[Math.floor(Math.random() * shareMessages.length)];
    if (typeof wx !== 'undefined' && wx.shareAppMessage) {
        wx.shareAppMessage({ title: msg });
    } else {
        // Fallback for non-wx environment to test logic
        if (typeof wx !== 'undefined' && wx.showToast) {
            wx.showToast({ title: '环境不支持分享，模拟成功', icon: 'none' });
        }
        triggerDailyShareReward();
    }
});

const triggerDailyShareReward = () => {
    const today = getOffsetDateInfo(0).key.replace('daily_score_', '');
    if (playerData.dailyShareDate !== today) {
        playerData.props.undo += 3;
        playerData.props.extract += 3;
        playerData.props.shuffle += 3;
        playerData.dailyShareDate = today;
        savePlayerData();

        if (btnUndoGlobal) btnUndoGlobal.updateCount(playerData.props.undo);
        if (btnExtractGlobal) btnExtractGlobal.updateCount(playerData.props.extract);
        if (btnShuffleGlobal) btnShuffleGlobal.updateCount(playerData.props.shuffle);

        if (typeof wx !== 'undefined' && wx.showToast) {
            wx.showToast({ title: '分享成功，道具各+3！', icon: 'none', duration: 2000 });
        }
        dailyShareContainer.visible = false;
    }
    pendingDailyShareReward = false;
};

if (typeof wx !== 'undefined' && wx.onShow) {
    wx.onShow(() => {
        if (pendingDailyShareReward) {
            setTimeout(() => {
                if (pendingDailyShareReward) triggerDailyShareReward();
            }, 500);
        }
    });
}


// ================= 1. 首页 (Home Screen) =================
function initHomeScreen() {
    // a. 顶部状态栏 (金币与设置)
    const topBar = new PIXI.Container();
    topBar.y = sysInfo.safeArea ? sysInfo.safeArea.top + 10 : 30;

    // 1. 设置按钮 (柔和的矢量风格)
    const settingsBtn = new PIXI.Container();
    settingsBtn.x = 35;
    settingsBtn.y = 22;

    const settingsBg = new PIXI.Graphics();
    settingsBg.beginFill(0xFFFFFF, 0.85); // 柔和的半透明白
    settingsBg.lineStyle(2, 0xBCAAA4, 1); // 浅灰棕色描边
    settingsBg.drawCircle(0, 0, 18);
    settingsBg.endFill();
    const settingsIcon = new PIXI.Graphics();
    settingsIcon.beginFill(0x8D6E63); // 与描边同色系的深棕
    settingsIcon.drawRoundedRect(-8, -6, 16, 2.5, 1);
    settingsIcon.drawRoundedRect(-8, -0.5, 16, 2.5, 1);
    settingsIcon.drawRoundedRect(-8, 5, 16, 2.5, 1);
    settingsIcon.endFill();
    settingsBtn.addChild(settingsBg, settingsIcon);
    settingsBtn.interactive = true;
    settingsBtn.buttonMode = true;

    settingsBtn.on('pointerdown', () => { settingsBtn.alpha = 0.7; });
    settingsBtn.on('pointerup', () => {
        settingsBtn.alpha = 1;
        renderSettingsScreen();
    });
    settingsBtn.on('pointerupoutside', () => { settingsBtn.alpha = 1; });

    topBar.addChild(settingsBtn);

    // 2. 金币栏 (精致的圆角胶囊，内嵌手绘金币)
    const coinBar = new PIXI.Container();
    coinBar.x = 75;
    coinBar.y = 4;

    const coinBg = new PIXI.Graphics();
    coinBg.beginFill(0xFFFFFF, 0.85);
    coinBg.lineStyle(2, 0xBCAAA4, 1);
    coinBg.drawRoundedRect(0, 0, 140, 36, 18);
    coinBg.endFill();
    coinBar.addChild(coinBg);

    // 金币图标 (手绘高光金币，带 $ 符号)
    const coinIcon = new PIXI.Container();
    coinIcon.position.set(20, 18);

    const cSprite = new PIXI.Sprite(PIXI.Texture.from(CORE_ASSETS + 'icon_coin.png'));
    cSprite.anchor.set(0.5);
    cSprite.width = 30;
    cSprite.height = 30;
    coinIcon.addChild(cSprite);
    coinBar.addChild(coinIcon);

    // 金币数值
    coinTextObj = new PIXI.Text(playerData.coins.toString(), {
        fontFamily: '"PingFang SC"',
        fontSize: 18,
        fill: '#5D4037',
        fontWeight: 'bold'
    });
    coinTextObj.anchor.set(0, 0.5);
    coinTextObj.position.set(40, 18);
    coinBar.addChild(coinTextObj);

    // 增加按钮
    const addBtn = new PIXI.Container();
    addBtn.position.set(122, 18);
    const addBg = new PIXI.Graphics();
    addBg.beginFill(0x81C784); // 柔和的绿
    addBg.drawCircle(0, 0, 12);
    addBg.endFill();
    const addIcon = new PIXI.Text('+', { fontSize: 18, fill: '#FFFFFF', fontWeight: 'bold' });
    addIcon.anchor.set(0.5);
    addIcon.position.set(0, -1);
    addBtn.addChild(addBg, addIcon);

    addBtn.interactive = true;
    addBtn.buttonMode = true;

    const pressAdd = () => { addBtn.alpha = 0.7; };
    const releaseAdd = () => {
        addBtn.alpha = 1;
        openShopScreen('props', 'coins');
    };

    addBtn.on('pointerdown', pressAdd);
    addBtn.on('touchstart', pressAdd);
    addBtn.on('pointerup', releaseAdd);
    addBtn.on('touchend', releaseAdd);
    addBtn.on('pointerupoutside', () => { addBtn.alpha = 1; });
    addBtn.on('touchendoutside', () => { addBtn.alpha = 1; });

    coinBar.addChild(addBtn);

    topBar.addChild(coinBar);

    homeContainer.addChild(topBar);

    // 3. 免费福利按钮 (Daily Share manual trigger)
    const dailyGiftBtn = new PIXI.Container();
    dailyGiftBtn.x = screenWidth - 38; // 右侧留足呼吸间距
    dailyGiftBtn.y = screenHeight * 0.865;

    const giftBg = new PIXI.Graphics();
    giftBg.beginFill(0xFF9800); // 活力橙
    giftBg.lineStyle(2, 0xFFFFFF, 1);
    giftBg.drawCircle(0, 0, 22);
    giftBg.endFill();

    const giftIcon = new PIXI.Sprite(shopIconTextures[3]);
    giftIcon.anchor.set(0.5);
    giftIcon.width = 28;
    giftIcon.height = 28;
    giftIcon.position.set(0, -6);

    const giftLabelBg = new PIXI.Graphics();
    giftLabelBg.beginFill(0xEF4444);
    giftLabelBg.drawRoundedRect(-20, 7, 40, 16, 8);
    giftLabelBg.endFill();

    const giftLabel = new PIXI.Text('免费福利', {
        fontFamily: '"PingFang SC"',
        fontSize: 9,
        fill: '#FFFFFF',
        fontWeight: 'bold'
    });
    giftLabel.anchor.set(0.5);
    giftLabel.position.set(0, 15);

    dailyGiftBtn.addChild(giftBg, giftIcon, giftLabelBg, giftLabel);
    dailyGiftBtn.interactive = true;
    dailyGiftBtn.buttonMode = true;
    dailyGiftBtn.on('pointerdown', () => { dailyGiftBtn.alpha = 0.7; });
    dailyGiftBtn.on('pointerup', () => {
        dailyGiftBtn.alpha = 1;
        dailyShareContainer.visible = true;
    });
    dailyGiftBtn.on('pointerupoutside', () => { dailyGiftBtn.alpha = 1; });

    // Animate the button to draw attention if reward not claimed
    let giftTime = 0;
    app.ticker.add(() => {
        if (!homeContainer.visible) return;
        const today = getOffsetDateInfo(0).key.replace('daily_score_', '');
        if (playerData.dailyShareDate !== today) {
            dailyGiftBtn.visible = true;
            giftTime += 0.05;
            dailyGiftBtn.scale.set(1 + Math.sin(giftTime) * 0.05);
            dailyGiftBtn.rotation = Math.sin(giftTime * 2.5) * 0.05;
        } else {
            dailyGiftBtn.visible = false;
        }
    });

    homeContainer.addChild(dailyGiftBtn);

    // b. 气泡字大标题
    const logoObjs = createPremiumLogoContainer();
    const titleContainer = logoObjs.titleContainer;
    titleContainer.x = screenWidth / 2;
    titleContainer.y = screenHeight * 0.22;

    const maxTitleWidth = screenWidth * 0.85;
    const currentTitleWidth = 130 * 2 + 70 + 24; // 预估当前宽度
    const targetTitleScale = currentTitleWidth > maxTitleWidth ? maxTitleWidth / currentTitleWidth : 1;
    titleContainer.scale.set(targetTitleScale);

    // Dynamic Animation Loop
    let titleAnimTime = 0;
    app.ticker.add(() => {
        if (!homeContainer.visible) return;
        titleAnimTime += 0.05;
        updatePremiumLogoAnimation(logoObjs, titleAnimTime, targetTitleScale);
    });

    // 排行榜贴图更新
    app.ticker.add(() => {
        if (rankContainer.visible && sharedTexture) {
            sharedTexture.update();
        }
    });

    homeContainer.addChild(titleContainer);

    // 玩法帮助弹窗
    const renderHelpScreen = () => {
        while (helpContainer.children.length > 1) {
            helpContainer.removeChildAt(1);
        }

        const panelW = screenWidth * 0.85;
        const panelH = screenHeight * 0.75;

        const panel = new PIXI.Container();
        panel.x = screenWidth / 2;
        panel.y = screenHeight / 2;
        panel.interactive = true; // 拦截点击，防止点到下方背景触发关闭

        // Background
        const bg = new PIXI.Graphics();
        bg.beginFill(0xFFF9E6); // Warm white
        bg.lineStyle(4, 0x8D6E63, 1); // Brown border
        bg.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 24);
        bg.endFill();

        // Inner border
        bg.lineStyle(2, 0xD7CCC8, 1);
        bg.drawRoundedRect(-panelW / 2 + 10, -panelH / 2 + 10, panelW - 20, panelH - 20, 16);
        panel.addChild(bg);

        // Title
        const title = new PIXI.Text('玩法帮助', {
            fontFamily: '"PingFang SC"', fontSize: 28, fill: '#5D4037', fontWeight: '900',
            stroke: '#FFFFFF', strokeThickness: 4
        });
        title.anchor.set(0.5);
        title.position.set(0, -panelH / 2 + 40);
        panel.addChild(title);

        // Content Text
        const rules = [
            '【基础规则】',
            '1. 点击上方图案放入底部的暂存槽，凑齐3个相同即可消除。',
            '2. 暂存槽最多放7个，满了则失败。注意下方被遮挡的图案，合理规划。',
            '【特殊方块】',
            '3. 🧊 冰冻：放入暂存槽后，需通过合成同类方块来消除外层冰块。',
            '4. 💣 炸弹：必须在倒计时（点击步数）结束前消除，否则失败。',
            '【游戏模式】',
            '5. 🏆 主线：逐级挑战，难度逐渐上升，过关不奖金币。',
            '6. 🥊 擂台：每天随机生成高难度关卡，挑战极限！',
            '【获取金币】',
            '7. 擂台奖励：挑战擂台成功可获得 100 金币。',
            '8. 每日签到：首页点击日历签到，连续签到奖励丰厚。',
            '9. 游戏社区：进入游戏圈交流，每日可获 50 金币。',
            '【道具支持】',
            '10. 遇到困难可使用下方道具（撤销、移出、洗牌）。'
        ];

        const textStyle = new PIXI.TextStyle({
            fontFamily: '"PingFang SC"',
            fontSize: 13,
            fill: '#4E342E',
            wordWrap: true,
            wordWrapWidth: panelW - 60,
            breakWords: true, // Fix for Chinese word wrapping
            lineHeight: 18
        });

        const scrollHeight = panelH - 140;
        const scrollY = -panelH / 2 + 70;

        const scrollMask = new PIXI.Graphics();
        scrollMask.beginFill(0xffffff);
        scrollMask.drawRect(-panelW / 2 + 10, scrollY, panelW - 20, scrollHeight);
        scrollMask.endFill();
        panel.addChild(scrollMask);

        const scrollContainer = new PIXI.Container();
        scrollContainer.mask = scrollMask;
        panel.addChild(scrollContainer);

        let startY = scrollY + 5;
        rules.forEach((rule) => {
            const t = new PIXI.Text(rule, textStyle);
            t.anchor.set(0, 0);
            t.position.set(-panelW / 2 + 30, startY);

            const isCategory = rule.startsWith('【');
            if (isCategory) {
                t.style.fontWeight = 'bold';
                t.style.fill = '#5D4037';
                if (rule !== '【基础规则】') startY += 6;
                t.y = startY;
            }

            scrollContainer.addChild(t);
            startY += t.height + (isCategory ? 2 : 6);
        });

        const totalContentHeight = startY - scrollY;

        const contentBg = new PIXI.Graphics();
        contentBg.beginFill(0xffffff, 0.001); // invisible
        contentBg.drawRect(-panelW / 2 + 10, scrollY, panelW - 20, totalContentHeight + 20);
        contentBg.endFill();
        scrollContainer.addChildAt(contentBg, 0);

        scrollContainer.interactive = true;
        let isDragging = false;
        let dragStartY = 0;
        let containerStartY = 0;

        scrollContainer.on('pointerdown', (e: any) => {
            isDragging = true;
            dragStartY = e.data.global.y;
            containerStartY = scrollContainer.y;
        });
        scrollContainer.on('pointermove', (e: any) => {
            if (!isDragging) return;
            let targetY = containerStartY + (e.data.global.y - dragStartY);
            const minScrollY = Math.min(0, scrollHeight - totalContentHeight - 20);
            if (targetY > 0) targetY = 0;
            if (targetY < minScrollY) targetY = minScrollY;
            scrollContainer.y = targetY;
        });
        const stopDrag = () => { isDragging = false; };
        scrollContainer.on('pointerup', stopDrag);
        scrollContainer.on('pointerupoutside', stopDrag);
        scrollContainer.on('touchend', stopDrag);
        scrollContainer.on('touchendoutside', stopDrag);

        // Close Button
        const closeBtn = new PIXI.Container();
        closeBtn.position.set(0, panelH / 2 - 40);

        const closeBg = new PIXI.Graphics();
        closeBg.beginFill(0x81C784); // Green
        closeBg.lineStyle(2, 0xFFFFFF, 0.8);
        closeBg.drawRoundedRect(-60, -20, 120, 40, 20);
        closeBg.endFill();

        const closeText = new PIXI.Text('我知道了', {
            fontFamily: '"PingFang SC"', fontSize: 16, fill: '#FFFFFF', fontWeight: 'bold'
        });
        closeText.anchor.set(0.5);

        closeBtn.addChild(closeBg, closeText);
        closeBtn.interactive = true;
        closeBtn.buttonMode = true;

        const press = () => { closeBtn.scale.set(0.9); };
        const release = () => {
            closeBtn.scale.set(1);
            helpContainer.visible = false;
            homeContainer.visible = true;
        };

        closeBtn.on('pointerdown', press);
        closeBtn.on('touchstart', press);
        closeBtn.on('pointerup', release);
        closeBtn.on('touchend', release);
        closeBtn.on('pointerupoutside', release);
        closeBtn.on('touchendoutside', release);

        panel.addChild(closeBtn);
        helpContainer.addChild(panel);

        homeContainer.visible = false;
        helpContainer.visible = true;
    };

    function renderSettingsScreen() {
        while (settingsContainer.children.length > 1) {
            settingsContainer.removeChildAt(1);
        }

        const panelW = Math.min(screenWidth * 0.86, 332);
        const panelH = 344;

        const panel = new PIXI.Container();
        panel.x = screenWidth / 2;
        panel.y = screenHeight / 2;
        panel.interactive = true; // 拦截点击，防止点到下方背景触发关闭

        // 统一田园奶油大弹窗外壳 + 内金线
        const panelBg = new PIXI.Graphics();
        panelBg.beginFill(0x4E342E, 0.28);
        panelBg.drawRoundedRect(-panelW / 2 + 2, -panelH / 2 + 6, panelW, panelH, 24);
        panelBg.endFill();
        panelBg.beginFill(0xFFFDF5);
        panelBg.lineStyle(4, 0x8D6E63);
        panelBg.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 24);
        panelBg.endFill();
        panelBg.lineStyle(2, 0xFFE0B2, 0.8);
        panelBg.drawRoundedRect(-panelW / 2 + 8, -panelH / 2 + 8, panelW - 16, panelH - 16, 18);
        panel.addChild(panelBg);

        // 顶部暖棕木牌标题
        const headerBg = new PIXI.Graphics();
        headerBg.beginFill(0x8D6E63);
        headerBg.lineStyle(2.5, 0xFFFFFF, 0.95);
        headerBg.drawRoundedRect(-76, -panelH / 2 - 20, 152, 40, 20);
        headerBg.endFill();
        const title = new PIXI.Text('系统设置', {
            fontFamily: '"PingFang SC", sans-serif', fontSize: 18, fill: '#FFFFFF', fontWeight: 'bold'
        });
        title.anchor.set(0.5);
        title.y = -panelH / 2;
        panel.addChild(headerBg, title);

        // 右上角统一圆形红叉关闭按钮
        const closeBtn = new PIXI.Container();
        closeBtn.position.set(panelW / 2 - 6, -panelH / 2 + 6);
        const closeBg = new PIXI.Graphics();
        closeBg.beginFill(0xFF5252);
        closeBg.lineStyle(2.5, 0xFFFFFF);
        closeBg.drawCircle(0, 0, 16);
        closeBg.endFill();
        const closeText = new PIXI.Text('×', {
            fontFamily: 'Arial, sans-serif', fontSize: 22, fill: '#FFFFFF', fontWeight: 'bold'
        });
        closeText.anchor.set(0.5);
        closeText.position.set(0, -1);
        closeBtn.addChild(closeBg, closeText);
        closeBtn.interactive = true;
        closeBtn.buttonMode = true;
        closeBtn.on('pointerup', () => {
            settingsContainer.visible = false;
            homeContainer.visible = true;
        });
        panel.addChild(closeBtn);

        // 获取当前昵称和头像（优先使用云端同步的 playerData.settings.nickname）
        let nickname = playerData.settings.nickname || '';
        if (!nickname) {
            try { nickname = wx.getStorageSync('playerNickname') || '匿名玩家'; } catch (e) { nickname = '匿名玩家'; }
        }

        const EMOJIS = ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐨', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔'];
        const getAvatarForName = (name: string) => {
            let hash = 0;
            for (let i = 0; i < name.length; i++) {
                hash = name.charCodeAt(i) + ((hash << 5) - hash);
            }
            return EMOJIS[Math.abs(hash) % EMOJIS.length];
        };

        const profileContainer = new PIXI.Container();
        profileContainer.y = -98;

        const profileBg = new PIXI.Graphics();
        profileBg.beginFill(0xF5EFE6); // 暖米色，与奶油弹窗统一
        profileBg.lineStyle(1.5, 0xE0D4C3);
        profileBg.drawRoundedRect(-panelW / 2 + 24, -26, panelW - 48, 52, 15);
        profileBg.endFill();

        const avatarText = new PIXI.Text(getAvatarForName(nickname), { fontSize: 24 });
        avatarText.anchor.set(0.5);
        avatarText.position.set(-panelW / 2 + 54, 0);

        let displayNickname = nickname;
        if (displayNickname.length > 12) {
            displayNickname = displayNickname.substring(0, 12) + '...';
        }

        const nameText = new PIXI.Text(displayNickname, {
            fontFamily: '"PingFang SC", sans-serif', fontSize: 17, fill: '#4E342E', fontWeight: 'bold'
        });
        nameText.anchor.set(0, 0.5);
        nameText.position.set(-panelW / 2 + 78, 0);

        const editIcon = new PIXI.Text('修改 >', {
            fontFamily: '"PingFang SC", sans-serif', fontSize: 13, fill: '#D87300', fontWeight: 'bold'
        });
        editIcon.anchor.set(1, 0.5);
        editIcon.position.set(panelW / 2 - 38, 0);

        profileContainer.addChild(profileBg, avatarText, nameText, editIcon);
        profileContainer.interactive = true;
        profileContainer.buttonMode = true;
        profileContainer.on('pointerdown', () => {
            if (typeof wx === 'undefined') return;
            wx.showModal({
                title: '修改名片',
                content: '',
                editable: true,
                placeholderText: '起个响亮的名字...',
                success: async (res) => {
                    if (res.confirm && res.content) {
                        const newName = String(res.content).trim().substring(0, 12);
                        if (!newName) return;
                        const sec = await cloudSave.checkMsgSec(newName, 1);
                        if (sec.ok && !sec.pass) {
                            wx.showToast({ title: '昵称含违规内容，请换一个', icon: 'none' });
                            return;
                        }
                        wx.setStorageSync('playerNickname', newName);
                        playerData.settings.nickname = newName;
                        globalRankCache = null;
                        savePlayerData('main', undefined, true);
                        wx.showToast({ title: '修改成功', icon: 'success' });
                        renderSettingsScreen(); // 重新渲染以更新名字和头像
                    }
                }
            });
        });
        panel.addChild(profileContainer);

        // 创建开关项
        const createToggle = (
            label: string,
            yOffset: number,
            key: 'bgm' | 'sfx' | 'vibration',
            onChange: (val: boolean) => void,
            iconTex?: PIXI.Texture,
            emojiIcon?: string
        ) => {
            const item = new PIXI.Container();
            item.y = yOffset;

            if (iconTex) {
                const iconSpr = new PIXI.Sprite(iconTex);
                iconSpr.anchor.set(0.5);
                iconSpr.width = 24;
                iconSpr.height = 24;
                iconSpr.position.set(-panelW / 2 + 44, 0);
                item.addChild(iconSpr);
            } else if (emojiIcon) {
                const emTxt = new PIXI.Text(emojiIcon, { fontSize: 19 });
                emTxt.anchor.set(0.5);
                emTxt.position.set(-panelW / 2 + 44, 0);
                item.addChild(emTxt);
            }

            const text = new PIXI.Text(label, {
                fontFamily: '"PingFang SC", sans-serif', fontSize: 18, fill: '#5D4037', fontWeight: 'bold'
            });
            text.anchor.set(0, 0.5);
            text.x = -panelW / 2 + 68;

            const switchContainer = new PIXI.Container();
            switchContainer.x = panelW / 2 - 48;
            switchContainer.interactive = true;
            switchContainer.buttonMode = true;

            const bg = new PIXI.Graphics();
            const knob = new PIXI.Graphics();

            const drawSwitch = (isOn: boolean) => {
                bg.clear();
                bg.beginFill(isOn ? 0x66BB6A : 0xC8BEB4);
                bg.drawRoundedRect(-25, -14, 50, 28, 14);
                bg.endFill();

                knob.clear();
                knob.beginFill(0xFFFFFF);
                knob.drawCircle(isOn ? 11 : -11, 0, 11);
                knob.endFill();
            };

            let currentVal = playerData.settings[key];
            drawSwitch(currentVal);

            switchContainer.addChild(bg, knob);

            switchContainer.on('pointerdown', () => {
                currentVal = !currentVal;
                playerData.settings[key] = currentVal;
                drawSwitch(currentVal);
                savePlayerData();
                onChange(currentVal);
            });

            item.addChild(text, switchContainer);
            panel.addChild(item);
        };

        createToggle('背景音乐', -22, 'bgm', (val) => {
            if (val) {
                if (bgmAudio) bgmAudio.play();
            } else {
                if (bgmAudio) bgmAudio.pause();
            }
        }, vfxIconTextures[5]);
        createToggle('游戏音效', 34, 'sfx', () => { }, undefined, '🔊');
        createToggle('震动反馈', 90, 'vibration', (val) => {
            if (val && typeof wx !== 'undefined' && (wx as any).vibrateShort) (wx as any).vibrateShort({ type: 'light' });
        }, undefined, '📳');

        const versionText = new PIXI.Text('版本 v1.1.16', {
            fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#A19991'
        });
        versionText.anchor.set(0.5);
        versionText.y = panelH / 2 - 26;
        panel.addChild(versionText);

        settingsContainer.addChild(panel);

        homeContainer.visible = false;
        settingsContainer.visible = true;
    };



    const baseY = screenHeight * 0.52;
    const gap = 90;

    const sideBtnConfig = [
        { text: '每日签到', tex: homeIconTextures[0], x: 50, y: baseY - gap },
        { text: '排行榜', tex: homeIconTextures[1], x: 50, y: baseY },
        { text: '玩法帮助', tex: homeIconTextures[2], x: 50, y: baseY + gap },
        { text: '游戏圈', tex: homeIconTextures[3], x: screenWidth - 50, y: baseY - gap },
        { text: '皮肤商店', tex: homeIconTextures[4], x: screenWidth - 50, y: baseY },
        { text: '道具商店', tex: homeIconTextures[5], x: screenWidth - 50, y: baseY + gap },
    ];

    sideBtnConfig.forEach(cfg => {
        const btn = createSideButton(cfg.text, cfg.tex);
        btn.x = cfg.x;
        btn.y = cfg.y;

        if (cfg.text === '皮肤商店') {
            btn.on('pointerdown', () => openShopScreen('skin'));
        } else if (cfg.text === '道具商店') {
            btn.on('pointerdown', () => openShopScreen('props'));
        } else if (cfg.text === '玩法帮助') {
            btn.on('pointerdown', renderHelpScreen);
        } else if (cfg.text === '每日签到') {
            btn.on('pointerdown', openCheckInScreen);
        } else if (cfg.text === '游戏圈') {
            btn.on('pointerdown', openGameClubScreen);
        } else if (cfg.text === '排行榜') {
            const showRank = () => {
                homeContainer.visible = false;
                rankContainer.visible = true;
                currentRankMode = 'main';
                updateRankUI(); // 默认切换到主线好友榜
            };
            btn.on('pointerdown', showRank);
            btn.on('touchstart', showRank);
        } else {
            btn.on('pointerdown', () => wx.showToast({ title: '暂未开放', icon: 'none' }));
            btn.on('touchstart', () => wx.showToast({ title: '暂未开放', icon: 'none' }));
        }

        homeContainer.addChild(btn);
    });

    // d. 底部双轨制核心玩法按钮（柔和暖棕描边 + 渐变糖果立体厚度）
    // 独立关卡选择胶囊：居中放在主线按钮上方留白区，不再挤在按钮肩膀上
    const mapBadge = new PIXI.Container();
    const mapW = 104;
    const mapH = 28;
    const mapBg = new PIXI.Graphics();
    mapBg.beginFill(0x4E342E, 0.18);
    mapBg.drawRoundedRect(-mapW / 2, -mapH / 2 + 3, mapW, mapH, mapH / 2);
    mapBg.endFill();
    mapBg.beginFill(0xFFFDF5, 0.96);
    mapBg.lineStyle(2, 0x8D6E63, 0.92);
    mapBg.drawRoundedRect(-mapW / 2, -mapH / 2, mapW, mapH, mapH / 2);
    mapBg.endFill();
    const mapText = new PIXI.Text('★ 关卡选择', {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#5D4037', fontWeight: 'bold'
    });
    mapText.anchor.set(0.5);
    mapBadge.addChild(mapBg, mapText);
    mapBadge.position.set(screenWidth / 2, screenHeight * 0.74 - 56);
    mapBadge.interactive = true;
    mapBadge.buttonMode = true;
    const openMapHandler = (e: any) => {
        if (e && e.stopPropagation) e.stopPropagation();
        openLevelSelectModal();
    };
    mapBadge.on('pointerup', openMapHandler);
    mapBadge.on('touchend', openMapHandler);
    homeContainer.addChild(mapBadge);

    // 主线闯关 (PVE) — 保留你喜欢的暖琥珀金橘配色
    const pveBtn = createMainButton('主线闯关', {
        topColor: '#FFC14D',
        bottomColor: '#F57C00',
        bevelColor: 0xC65D00,
        strokeColor: 0x6D4C41,
        strokeWidth: 3,
        textColor: '#FFFFFF',
        width: 242,
        height: 64,
        subtitle: `第 ${playerData.level} 关`,
        pulse: true
    });
    pveBtn.x = screenWidth / 2;
    pveBtn.y = screenHeight * 0.74;
    homeContainer.addChild(pveBtn);

    const pveSubText = (pveBtn as any).subtitleText as PIXI.Text | undefined;
    app.ticker.add(() => {
        if (pveSubText && pveSubText.text !== `第 ${playerData.level} 关`) {
            pveSubText.text = `第 ${playerData.level} 关`;
        }
    });

    pveBtn.on('pointerdown', () => {
        currentGameMode = 'main';
        currentLevel = Math.max(currentLevel, playerData.level || 1); // 确保读取最新进度
        homeContainer.visible = false;
        gameContainer.visible = true;
        updateGlobalBackground(true, currentLevel);
        loadLevel(currentLevel);
    });
    pveBtn.on('touchstart', () => {
        currentGameMode = 'main';
        currentLevel = Math.max(currentLevel, playerData.level || 1);
        homeContainer.visible = false;
        gameContainer.visible = true;
        updateGlobalBackground(true, currentLevel);
        loadLevel(currentLevel);
    });

    // 每日社交擂台 (PVP) — 温润奶油白底 + 暖棕字，与首页所有图标/弹窗完美统一
    const pvpBtn = createMainButton('每日擂台', {
        topColor: '#FFFDF5',
        bottomColor: '#F3E6D0',
        bevelColor: 0xC8B6A6,
        strokeColor: 0x8D6E63,
        strokeWidth: 2.5,
        textColor: '#5D4037',
        width: 214,
        height: 54,
        fontSize: 19,
        pulse: false
    });
    pvpBtn.x = screenWidth / 2;
    pvpBtn.y = screenHeight * 0.855;
    homeContainer.addChild(pvpBtn);

    const lockIcon = new PIXI.Text('🔒 通关第 2 关解锁', {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#FFFFFF', fontWeight: 'bold',
        stroke: '#5D4037', strokeThickness: 3
    });
    lockIcon.anchor.set(0.5);
    lockIcon.position.set(0, 38);
    const pvpInner = pvpBtn.getChildAt(0) as PIXI.Container;
    pvpInner.addChild(lockIcon);

    // 动态更新每日擂台的解锁状态
    app.ticker.add(() => {
        if (!pvpBtn.parent || !pvpBtn.parent.visible) return;
        const isLocked = (playerData.level || 1) <= 2;
        pvpBtn.alpha = isLocked ? 0.7 : 1;
        lockIcon.visible = isLocked;
    });

    const startDaily = () => {
        if ((playerData.level || 1) <= 2) {
            if (typeof wx !== 'undefined') {
                wx.showModal({ title: '擂台未解锁', content: '每日擂台难度极高，包含各种特殊机制！\\n\\n为了保证游戏体验，请先通关主线第 2 关（教学关卡）熟悉基础规则哦。', showCancel: false, confirmText: '去闯关' });
            } else {
                alert('每日擂台未解锁：请先通关主线第 2 关熟悉规则！');
            }
            return;
        }
        currentGameMode = 'daily';
        homeContainer.visible = false;
        gameContainer.visible = true;
        updateGlobalBackground(true, 999);
        loadLevel(-1);
    };
    pvpBtn.on('pointerdown', startDaily);
    pvpBtn.on('touchstart', startDaily);
}

function createSideButton(textStr: string, iconTex: PIXI.Texture) {
    const btn = new PIXI.Container();
    const bg = new PIXI.Graphics();

    // 阴影
    bg.lineStyle(0);
    bg.beginFill(0x000000, 0.2);
    bg.drawRoundedRect(-35, -35, 70, 75, 15);
    bg.endFill();

    // 主体白底褐边
    bg.beginFill(0xFFFFFF);
    bg.lineStyle(4, 0x8D6E63);
    bg.drawRoundedRect(-35, -35, 70, 70, 15);
    bg.endFill();

    const iconSprite = new PIXI.Sprite(iconTex);
    iconSprite.anchor.set(0.5);
    iconSprite.width = 40;
    iconSprite.height = 40;
    iconSprite.y = -10;

    const label = new PIXI.Text(textStr, {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#5D4037', fontWeight: 'bold'
    });
    label.anchor.set(0.5);
    label.y = 20;

    btn.addChild(bg, iconSprite, label);
    btn.interactive = true;
    btn.buttonMode = true;

    btn.on('pointerdown', () => btn.scale.set(0.9));
    btn.on('touchstart', () => btn.scale.set(0.9));
    btn.on('pointerup', () => btn.scale.set(1));
    btn.on('touchend', () => btn.scale.set(1));
    btn.on('pointerupoutside', () => btn.scale.set(1));
    btn.on('touchendoutside', () => btn.scale.set(1));
    return btn;
}

function createMainButton(
    textStr: string,
    opts: {
        topColor: string;
        bottomColor: string;
        bevelColor: number;
        strokeColor?: number;
        strokeWidth?: number;
        textColor?: string;
        width?: number;
        height?: number;
        fontSize?: number;
        subtitle?: string;
        pulse?: boolean;
    }
) {
    const w = opts.width ?? 236;
    const h = opts.height ?? 60;
    const r = h / 2;
    const strokeCol = opts.strokeColor ?? 0xFFFFFF;
    const strokeW = opts.strokeWidth ?? 2.5;

    const btn = new PIXI.Container() as any;
    const inner = new PIXI.Container();

    // 干净柔和的立体底厚度（无生硬黑边与双层厚描边）
    const base = new PIXI.Graphics();
    base.beginFill(0x263238, 0.22);
    base.drawRoundedRect(-w / 2, -h / 2 + 8, w, h, r);
    base.endFill();
    base.beginFill(opts.bevelColor);
    base.drawRoundedRect(-w / 2, -h / 2 + 4, w, h, r);
    base.endFill();
    inner.addChild(base);

    // 温润渐变主面（去掉塑料感大白条）
    const faceMask = new PIXI.Graphics();
    faceMask.beginFill(0xFFFFFF);
    faceMask.drawRoundedRect(-w / 2, -h / 2, w, h, r);
    faceMask.endFill();
    const faceSprite = new PIXI.Sprite(getGradientTexture(opts.topColor, opts.bottomColor, w, h));
    faceSprite.anchor.set(0.5);
    faceSprite.mask = faceMask;
    inner.addChild(faceMask, faceSprite);

    // 仅保留一圈干净清爽的白色描边（与「每日签到 / 道具商店」卡片边框完全统一）
    const rim = new PIXI.Graphics();
    rim.lineStyle(strokeW, strokeCol, 0.95);
    rim.drawRoundedRect(-w / 2, -h / 2, w, h, r);
    inner.addChild(rim);

    // 文字颜色支持深暖棕（奶油按钮）或纯白（彩色主按钮）
    const hasSub = Boolean(opts.subtitle);
    const tColor = opts.textColor ?? '#FFFFFF';
    const isLightText = tColor.toUpperCase() === '#FFFFFF';
    const text = new PIXI.Text(textStr, {
        fontFamily: '"PingFang SC", sans-serif',
        fontSize: opts.fontSize ?? 21,
        fill: tColor,
        fontWeight: 'bold',
        letterSpacing: 1.5,
        stroke: isLightText ? '#5D4037' : undefined,
        strokeThickness: isLightText ? 3 : 0,
        dropShadow: isLightText,
        dropShadowColor: '#4E342E',
        dropShadowAlpha: 0.25,
        dropShadowDistance: 1.5,
        dropShadowBlur: 1
    });
    text.anchor.set(0.5);
    text.y = hasSub ? -8 : 0;
    inner.addChild(text);

    if (hasSub) {
        const sub = new PIXI.Text(opts.subtitle!, {
            fontFamily: '"PingFang SC", sans-serif',
            fontSize: 12,
            fill: '#FFF8E1',
            fontWeight: 'bold'
        });
        sub.anchor.set(0.5);
        sub.y = 14;
        inner.addChild(sub);
        btn.subtitleText = sub;
    }

    btn.addChild(inner);
    btn.interactive = true;
    btn.buttonMode = true;

    const press = () => {
        btn.scale.set(0.95);
        inner.y = 3;
    };
    const release = () => {
        btn.scale.set(1);
        inner.y = 0;
    };
    btn.on('pointerdown', press);
    btn.on('touchstart', press);
    btn.on('pointerup', release);
    btn.on('touchend', release);
    btn.on('pointerupoutside', release);
    btn.on('touchendoutside', release);

    // 仅主按钮保留轻微呼吸动效，主次更分明
    if (opts.pulse) {
        let animTime = 0;
        app.ticker.add(() => {
            if (!btn.parent || !btn.parent.visible) return;
            animTime += 0.045;
            inner.scale.set(1 + Math.sin(animTime) * 0.02);
        });
    }

    return btn;
}

// ================= 2. 游戏页 (Game Screen) 设计 =================
interface GameTile extends PIXI.Container {
    tileType: number;
    tileState: 'grid' | 'moving' | 'slot' | 'eliminating';
    tileData: TileData;
}

const holdingArea: GameTile[] = [];
const eliminatingTiles: GameTile[] = [];
const DOCK_TILE_SCALE = 0.85;
const SLOT_STEP = TILE_SIZE * 1.25;
const SLOT_BG_WIDTH = TILE_SIZE * 1.15;
const SLOT_BG_HEIGHT = TILE_SIZE * 1.3;
const TILE_SLOT_OFFSET_Y = TILE_SIZE * -0.12;
const HOLDING_SLOTS = 7;
const HOLDING_START_X = (screenWidth - (HOLDING_SLOTS * SLOT_STEP)) / 2 + SLOT_STEP / 2;
const bottomSafe = sysInfo.safeArea ? sysInfo.safeArea.bottom : screenHeight;
const HOLDING_START_Y = bottomSafe - SLOT_BG_HEIGHT / 2 - 80;
const tileContainer = new PIXI.Container();
tileContainer.sortableChildren = true;

let currentLevel = playerData.level || 1;
let levelTopBarText: PIXI.Text;
let currentStartX = 0; // 用于记录当前关卡的动态居中起点

interface MoveRecord {
    tile: GameTile;
    source: 'grid' | 'extracted';
    slotIndex?: number;
}
const moveHistory: MoveRecord[] = [];
const extractedSlots: (GameTile | null)[] = [null, null, null];



// ================= 1.5. 盲盒商店 (Shop Screen) =================
let currentShopType: 'skin' | 'props' = 'skin';
let currentShopTab: string = 'tiles';

function openShopScreen(type: 'skin' | 'props' = 'skin', tab?: string) {
    currentShopType = type;
    currentShopTab = tab ? tab : (type === 'skin' ? 'bgs' : 'props');
    shopContainer.visible = true;
    renderShopScreen();
}

function createShopCard(item: any, category: string, isUnlocked: boolean, isEquipped: boolean, cardW: number, cardH: number): PIXI.Container {
    const card = new PIXI.Container();

    // 1. Base & Border (立体暖棕投影 + 净白圆角卡)
    const base = new PIXI.Graphics();
    base.beginFill(0x8D6E63, 0.22);
    base.drawRoundedRect(1, 5, cardW, cardH, 20);
    base.endFill();

    base.beginFill(0xFFFFFF);
    base.lineStyle(1.5, 0xE6D8CE, 0.9);
    base.drawRoundedRect(0, 0, cardW, cardH, 20);
    base.endFill();
    card.addChild(base);

    // 2. Content & Mask
    const content = new PIXI.Container();
    const mask = new PIXI.Graphics();
    mask.beginFill(0xFFFFFF);
    mask.drawRoundedRect(4, 4, cardW - 8, cardH - 8, 16);
    mask.endFill();
    content.mask = mask;
    card.addChild(mask);
    card.addChild(content);

    // -- Draw Category Specific Background --
    if (category === 'bgs') {
        const bgIdx = BG_ID_LIST.indexOf(item.id);
        const tex = (bgIdx !== -1 && themeTextures[bgIdx]) ? themeTextures[bgIdx] : homeBgTexture;

        const sprite = new PIXI.Sprite(tex);
        sprite.anchor.set(0.5);
        sprite.position.set(cardW / 2, cardH / 2);
        const scale = Math.max(cardW / sprite.texture.width, cardH / sprite.texture.height);
        sprite.scale.set(scale);
        content.addChild(sprite);

        const GRADIENT_BG_META: Record<string, { accent: number; badge: string; badgeColor: string; gridFill: number; gridAlpha: number }> = {
            bg6: { accent: 0x66BB6A, badge: '🌿 护眼', badgeColor: '#2E7D32', gridFill: 0xFFFFFF, gridAlpha: 0.48 },
            bg7: { accent: 0x42A5F5, badge: '💧 清爽', badgeColor: '#1565C0', gridFill: 0xFFFFFF, gridAlpha: 0.48 },
            bg12: { accent: 0xEC407A, badge: '🍑 甜粉', badgeColor: '#AD1457', gridFill: 0xFFFFFF, gridAlpha: 0.50 },
            bg13: { accent: 0xFF7043, badge: '🌅 晚霞', badgeColor: '#D84315', gridFill: 0xFFFFFF, gridAlpha: 0.50 },
            bg14: { accent: 0xAB47BC, badge: '🍇 香芋', badgeColor: '#6A1B9A', gridFill: 0xFFFFFF, gridAlpha: 0.50 },
            bg15: { accent: 0x8BC34A, badge: '🍵 抹茶', badgeColor: '#33691E', gridFill: 0xFFFFFF, gridAlpha: 0.50 },
            bg16: { accent: 0x38BDF8, badge: '🌙 静夜', badgeColor: '#BAE6FD', gridFill: 0xFFFFFF, gridAlpha: 0.16 }
        };

        if (item.id === 'auto') {
            const autoTag = new PIXI.Container();
            autoTag.position.set(cardW / 2, cardH / 2 - 12);
            const tagBg = new PIXI.Graphics();
            tagBg.beginFill(0x000000, 0.55);
            tagBg.lineStyle(1.5, 0xFFFFFF, 0.8);
            tagBg.drawRoundedRect(-44, -14, 88, 28, 14);
            tagBg.endFill();
            const tagText = new PIXI.Text('🎲 随机轮换', {
                fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#FFFFFF', fontWeight: 'bold'
            });
            tagText.anchor.set(0.5);
            autoTag.addChild(tagBg, tagText);
            content.addChild(autoTag);
        } else if (GRADIENT_BG_META[item.id]) {
            const meta = GRADIENT_BG_META[item.id];
            // 为纯色/渐变背景卡片增加迷你棋盘剪影与主题角标，消除空白感
            const deco = new PIXI.Graphics();
            deco.beginFill(meta.gridFill, meta.gridAlpha);
            deco.lineStyle(1.5, meta.accent, 0.4);
            for (let r = 0; r < 2; r++) {
                for (let c = 0; c < 2; c++) {
                    deco.drawRoundedRect(cardW / 2 - 34 + c * 36, cardH / 2 - 44 + r * 36, 32, 32, 8);
                }
            }
            deco.endFill();
            content.addChild(deco);

            const decoBadge = new PIXI.Text(meta.badge, {
                fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: meta.badgeColor, fontWeight: 'bold'
            });
            decoBadge.anchor.set(0.5);
            decoBadge.position.set(cardW / 2, cardH / 2 + 40);
            content.addChild(decoBadge);
        }
    } else {
        const gradients: any = {
            tiles: ['#F1F8E9', '#DCEDC8'],
            emojis: ['#FCE4EC', '#F8BBD0'],
            bgs: ['#E1F5FE', '#B3E5FC'],
            vfx: ['#F3E5F5', '#E1BEE7'],
            props: ['#FFF8E1', '#FFECB3'],
            coins: ['#FFF3E0', '#FFE082']
        };
        const VFX_CARD_GRADIENTS: Record<string, [string, string]> = {
            default: ['#EBF6FF', '#CFE8FF'],
            star: ['#FFF9E6', '#FFE6A3'],
            bubble: ['#E6FAFF', '#C4F0F9'],
            confetti: ['#F8ECFF', '#E8CEFF'],
            heart: ['#FFF0F5', '#FFD1E1'],
            music: ['#EEF2FF', '#D5DDFD']
        };
        const [c1, c2] = (category === 'vfx' && VFX_CARD_GRADIENTS[item.id])
            ? VFX_CARD_GRADIENTS[item.id]
            : (gradients[category] || ['#F5F5F5', '#E0E0E0']);
        const bgTex = getGradientTexture(c1, c2, cardW, cardH);
        const bg = new PIXI.Sprite(bgTex);
        content.addChild(bg);

        // Subtle inner shadow / border for depth
        const innerBorder = new PIXI.Graphics();
        innerBorder.lineStyle(2, 0xFFFFFF, 0.8);
        innerBorder.drawRoundedRect(4, 4, cardW - 8, cardH - 8, 16);
        content.addChild(innerBorder);

        // draw icon in center
        if (category === 'tiles') {
            // 渲染对应的砖块示例，传入 item 作为 themeOverride，isPreview = true 禁用局内点击事件
            const tilePreview = createTileGraphics({ id: 1, type: 1, z: 1, x: 0, y: 0, isLocked: false, isFrozen: false }, item, true);
            tilePreview.x = cardW / 2;
            tilePreview.y = cardH / 2 - 10;
            tilePreview.scale.set(1.8); // 放大预览
            content.addChild(tilePreview);
        } else if (category === 'emojis') {
            const previewContainer = new PIXI.Container();
            const texList = (item.textures && item.textures.length >= 9) ? item.textures : fruitTextures;
            // Show a 3x3 grid of the first 9 textures
            for (let i = 0; i < 9; i++) {
                const s = new PIXI.Sprite(texList[i]);
                s.anchor.set(0.5);
                s.width = 40; s.height = 40; // 调整为合适大小
                s.x = (i % 3) * 50 - 50; // 加大间距 (50px 间距，图标 40px，中间留 10px 缝隙)
                s.y = Math.floor(i / 3) * 50 - 50;
                s.blendMode = PIXI.BLEND_MODES.NORMAL;
                previewContainer.addChild(s);
            }
            previewContainer.position.set(cardW / 2, cardH / 2 - 10);
            content.addChild(previewContainer);
        } else if (category === 'vfx') {
            const vfxContainer = new PIXI.Container();
            vfxContainer.position.set(cardW / 2, cardH / 2 - 10);

            // 点缀几颗轻盈的白色星点，去除生硬的纯白圆底
            const sparkles = new PIXI.Graphics();
            sparkles.beginFill(0xFFFFFF, 0.72);
            sparkles.drawCircle(-40, -34, 3);
            sparkles.drawCircle(42, -26, 2.2);
            sparkles.drawCircle(-34, 32, 2);
            sparkles.drawCircle(38, 30, 3);
            sparkles.endFill();
            vfxContainer.addChild(sparkles);

            const vfxIdx = VFX_ICON_INDEX[item.id] ?? 1;
            const vfxSprite = new PIXI.Sprite(vfxIconTextures[vfxIdx]);
            vfxSprite.anchor.set(0.5);
            vfxSprite.width = 82;
            vfxSprite.height = 82;
            vfxContainer.addChild(vfxSprite);
            content.addChild(vfxContainer);
        } else if (category === 'props' || category === 'coins') {
            const iconContainer = new PIXI.Container();
            iconContainer.position.set(cardW / 2, cardH / 2 - 12);

            // Draw an elegant glowing pedestal
            const glow = new PIXI.Graphics();
            const isAd = item.id === 'ad';
            const baseColor = category === 'props' ? 0xFFCA28 : (isAd ? 0xFF8A65 : 0x29B6F6);

            glow.beginFill(baseColor, 0.15);
            glow.drawCircle(0, 0, 36);
            glow.beginFill(baseColor, 0.3);
            glow.drawCircle(0, 0, 26);
            glow.beginFill(0xFFFFFF, 0.8);
            glow.drawCircle(0, 0, 18);
            glow.endFill();
            iconContainer.addChild(glow);

            const shopIconIdxMap: Record<string, number> = {
                undo: 0,
                extract: 1,
                shuffle: 2,
                bundle: 3,
                ad: 4,
                share: 5
            };
            const iconIdx = shopIconIdxMap[item.id];
            if (iconIdx !== undefined) {
                const iconSprite = new PIXI.Sprite(shopIconTextures[iconIdx]);
                iconSprite.anchor.set(0.5);
                iconSprite.width = 50;
                iconSprite.height = 50;
                iconSprite.position.set(0, -2);
                iconContainer.addChild(iconSprite);
            }

            // Add packSize (+3) pill for consumables, matching Daily Share style
            if (item.packSize) {
                const actionBg = new PIXI.Graphics();
                actionBg.beginFill(0xFFCA28);
                actionBg.lineStyle(2, 0xFFFFFF, 0.8);
                actionBg.drawRoundedRect(-25, 20, 50, 22, 11); // Positioned at the bottom of the icon
                actionBg.endFill();
                iconContainer.addChild(actionBg);

                const actionText = new PIXI.Text(`+${item.packSize}`, { fontSize: 24, fill: '#FFFFFF', fontWeight: '900' });
                actionText.style.dropShadow = true;
                actionText.style.dropShadowDistance = 1;
                actionText.style.dropShadowAlpha = 0.2;
                actionText.anchor.set(0.5);
                actionText.scale.set(0.5);
                actionText.position.set(0, 31);
                iconContainer.addChild(actionText);
            }

            content.addChild(iconContainer);

            // 补充简洁副标题说明，消除卡片下半部分空洞感
            const subDescMap: Record<string, string> = {
                'undo': '撤回上一步操作',
                'extract': '移出前3张方块',
                'shuffle': '打乱重排棋盘',
                'bundle': '含3种道具 · 各x3',
                'ad': '看视频领100金币',
                'share': '每日分享领100金币'
            };
            const subDesc = subDescMap[item.id] || item.desc;
            if (subDesc) {
                const subText = new PIXI.Text(subDesc, {
                    fontFamily: '"PingFang SC", sans-serif',
                    fontSize: 11,
                    fill: '#8D6E63',
                    fontWeight: 'bold'
                });
                subText.anchor.set(0.5);
                subText.position.set(cardW / 2, cardH - 46);
                content.addChild(subText);
            }
        }
    }

    // 4. State Overlays
    const isConsumable = item.isConsumable || item.isVideo || item.isShare;

    if (item.isConsumable && item.id !== 'bundle' && (playerData.props as any)[item.id] !== undefined) {
        const count = (playerData.props as any)[item.id];
        const countContainer = new PIXI.Container();
        const countBg = new PIXI.Graphics();
        countBg.beginFill(0xFF7043);
        countBg.lineStyle(1.5, 0xFFFFFF, 0.9);
        countBg.drawRoundedRect(-20, -10, 40, 20, 10);
        countBg.endFill();
        countContainer.addChild(countBg);

        const countText = new PIXI.Text(`余 ${count}`, {
            fontFamily: '"PingFang SC", sans-serif', fontSize: 10, fill: '#FFFFFF', fontWeight: 'bold'
        });
        countText.anchor.set(0.5);
        countContainer.addChild(countText);

        // 放到卡片左上角，避免和顶部标题胶囊撞在一起
        countContainer.position.set(28, 22);
        content.addChild(countContainer);
    }

    if (isConsumable) {
        const actionContainer = new PIXI.Container();
        actionContainer.position.set(cardW / 2, cardH - 20);

        const actionBg = new PIXI.Graphics();
        const btnColor = item.isVideo ? 0xBA68C8 : (item.isShare ? 0x4FC3F7 : 0xFFCA28);
        const shadowColor = item.isVideo ? 0x8E24AA : (item.isShare ? 0x0288D1 : 0xF57F17);
        actionBg.beginFill(shadowColor);
        actionBg.drawRoundedRect(-48, -11, 96, 28, 14);
        actionBg.endFill();
        actionBg.beginFill(btnColor);
        actionBg.lineStyle(1.5, 0xFFFFFF, 0.85);
        actionBg.drawRoundedRect(-48, -14, 96, 28, 14);
        actionBg.endFill();
        actionContainer.addChild(actionBg);

        const text = item.isVideo ? '看视频' : (item.isShare ? '去分享' : `${item.price} 金币`);
        const actionText = new PIXI.Text(text, { fontSize: 13, fill: '#FFFFFF', fontWeight: '900' });
        actionText.style.dropShadow = true;
        actionText.style.dropShadowDistance = 1;
        actionText.style.dropShadowAlpha = 0.2;
        actionText.anchor.set(0.5);
        actionContainer.addChild(actionText);

        content.addChild(actionContainer);
    } else if (isEquipped) {
        const checkBg = new PIXI.Graphics();
        checkBg.beginFill(0x2E7D32);
        checkBg.drawRoundedRect(cardW / 2 - 36, cardH - 29, 72, 24, 12);
        checkBg.endFill();
        checkBg.beginFill(0x4CAF50);
        checkBg.drawRoundedRect(cardW / 2 - 36, cardH - 32, 72, 24, 12);
        checkBg.endFill();
        content.addChild(checkBg);

        const checkText = new PIXI.Text('✅ 使用中', { fontSize: 12, fill: '#FFFFFF', fontWeight: 'bold' });
        checkText.anchor.set(0.5);
        checkText.position.set(cardW / 2, cardH - 20);
        content.addChild(checkText);
    } else if (isUnlocked) {
        const useBg = new PIXI.Graphics();
        useBg.beginFill(0x1976D2);
        useBg.drawRoundedRect(cardW / 2 - 36, cardH - 29, 72, 24, 12);
        useBg.endFill();
        useBg.beginFill(0x42A5F5);
        useBg.drawRoundedRect(cardW / 2 - 36, cardH - 32, 72, 24, 12);
        useBg.endFill();
        content.addChild(useBg);

        const useText = new PIXI.Text('使用', { fontSize: 12, fill: '#FFFFFF', fontWeight: 'bold' });
        useText.anchor.set(0.5);
        useText.position.set(cardW / 2, cardH - 20);
        content.addChild(useText);
    } else if (!isUnlocked) {
        const darkOverlay = new PIXI.Graphics();
        darkOverlay.beginFill(0x000000, 0.15);
        darkOverlay.drawRect(0, 0, cardW, cardH);
        darkOverlay.endFill();
        content.addChild(darkOverlay);

        const lockContainer = new PIXI.Container();
        const lockBg = new PIXI.Graphics();
        lockBg.beginFill(0x455A64);
        lockBg.drawRoundedRect(-48, -11, 96, 28, 14);
        lockBg.endFill();
        lockBg.beginFill(0x607D8B);
        lockBg.lineStyle(1.5, 0xFFFFFF, 0.85);
        lockBg.drawRoundedRect(-48, -14, 96, 28, 14);
        lockBg.endFill();
        lockBg.position.set(cardW / 2, cardH - 20);
        lockContainer.addChild(lockBg);

        const priceText = new PIXI.Text(`🔒 ${item.price}`, { fontSize: 13, fill: '#FFFFFF', fontWeight: 'bold' });
        priceText.anchor.set(0.5);
        priceText.position.set(cardW / 2, cardH - 20);
        lockContainer.addChild(priceText);

        content.addChild(lockContainer);
    }

    // 5. Top Badge (Name)
    const badgeText = new PIXI.Text(item.name, { fontSize: 13, fill: '#FFFFFF', fontWeight: 'bold' });
    badgeText.anchor.set(0.5);
    badgeText.position.set(cardW / 2, 1);

    // Dynamically calculate width to prevent text overflow, with a smaller minimum to avoid overlap with top-right badges
    const badgeW = Math.max(72, badgeText.width + 24);

    const badge = new PIXI.Graphics();
    badge.beginFill(0x8D6E63); // Warm premium brown
    badge.lineStyle(2, 0xFFFFFF, 1); // Clean white border
    badge.drawRoundedRect(cardW / 2 - badgeW / 2, -10, badgeW, 22, 11);
    badge.endFill();
    card.addChild(badge);
    card.addChild(badgeText);

    return card;
}

function renderShopScreen() {
    shopContainer.removeChildren();

    // 实时同步刷新游戏内的道具按钮数量（保证半透明背景下能立刻看到数量变化）
    if (btnUndoGlobal) btnUndoGlobal.updateCount(playerData.props.undo);
    if (btnExtractGlobal) btnExtractGlobal.updateCount(playerData.props.extract);
    if (btnShuffleGlobal) btnShuffleGlobal.updateCount(playerData.props.shuffle);

    // 1. 半透明遮罩（保留四周田园背景边缘，点击遮罩关闭）
    const overlay = new PIXI.Graphics();
    overlay.beginFill(0x000000, 0.72);
    overlay.drawRect(0, 0, screenWidth, screenHeight);
    overlay.endFill();
    overlay.interactive = true;

    const closeHandler = () => {
        shopContainer.visible = false;
        if (btnUndoGlobal) btnUndoGlobal.updateCount(playerData.props.undo);
        if (btnExtractGlobal) btnExtractGlobal.updateCount(playerData.props.extract);
        if (btnShuffleGlobal) btnShuffleGlobal.updateCount(playerData.props.shuffle);
    };
    overlay.on('pointerdown', closeHandler);
    shopContainer.addChild(overlay);

    // 2. 居中田园奶油大弹窗面板 (道具商店统一保持 2 行高度，切换 Tab 不跳动)
    const panelW = Math.min(screenWidth * 0.92, 376);
    const cardW = (panelW - 44) / 2;
    const cardH = currentShopType === 'props' ? cardW * 1.18 : cardW * 1.28;
    const panelH = currentShopType === 'props'
        ? Math.min(screenHeight * 0.78, Math.round(132 + 2 * (cardH + 22)))
        : Math.min(screenHeight * 0.80, 680);
    const panelX = (screenWidth - panelW) / 2;
    const panelY = Math.max((sysInfo.safeArea?.top || 0) + 56, 72, (screenHeight - panelH) / 2 + 12);

    const panelBg = new PIXI.Graphics();
    panelBg.beginFill(0x4E342E, 0.28);
    panelBg.drawRoundedRect(panelX + 2, panelY + 6, panelW, panelH, 24);
    panelBg.endFill();
    panelBg.beginFill(0xFFFDF5);
    panelBg.lineStyle(4, 0x8D6E63);
    panelBg.drawRoundedRect(panelX, panelY, panelW, panelH, 24);
    panelBg.endFill();
    panelBg.lineStyle(2, 0xFFE0B2, 0.8);
    panelBg.drawRoundedRect(panelX + 8, panelY + 8, panelW - 16, panelH - 16, 18);
    panelBg.interactive = true; // 拦截面板点击不穿透到遮罩
    shopContainer.addChild(panelBg);

    // 顶部暖棕木牌标题
    const headerBg = new PIXI.Graphics();
    headerBg.beginFill(0x8D6E63);
    headerBg.lineStyle(2.5, 0xFFFFFF, 0.95);
    headerBg.drawRoundedRect(screenWidth / 2 - 88, panelY - 20, 176, 40, 20);
    headerBg.endFill();
    shopContainer.addChild(headerBg);

    const headerTitle = new PIXI.Text(currentShopType === 'skin' ? '装扮工坊' : '道具商店', {
        fontFamily: '"PingFang SC"', fontSize: 18, fill: '#FFFFFF', fontWeight: 'bold'
    });
    headerTitle.anchor.set(0.5);
    headerTitle.position.set(screenWidth / 2, panelY);
    shopContainer.addChild(headerTitle);

    // 右上角统一圆形红叉关闭按钮
    const backBtn = new PIXI.Container();
    backBtn.position.set(panelX + panelW - 6, panelY + 6);
    const backBg = new PIXI.Graphics();
    backBg.beginFill(0xEF4444);
    backBg.lineStyle(2.5, 0xFFFFFF, 1);
    backBg.drawCircle(0, 0, 17);
    backBg.endFill();
    const backText = new PIXI.Text('×', { fontFamily: 'Arial', fontSize: 22, fill: '#FFFFFF', fontWeight: 'bold' });
    backText.anchor.set(0.5);
    backText.y = -1;
    backBtn.addChild(backBg, backText);
    backBtn.interactive = true;
    backBtn.buttonMode = true;
    backBtn.on('pointerdown', () => { backBtn.scale.set(0.9); });
    backBtn.on('pointerup', () => { backBtn.scale.set(1); closeHandler(); });
    backBtn.on('pointerupoutside', () => { backBtn.scale.set(1); });
    shopContainer.addChild(backBtn);

    // TOP BAR (置于弹窗面板内部上方)
    const topBar = new PIXI.Container();
    topBar.position.set(panelX, panelY + 26);
    shopContainer.addChild(topBar);

    // 金币栏
    const coinBar = new PIXI.Container();
    coinBar.x = 16;
    coinBar.y = 0;

    const coinBg = new PIXI.Graphics();
    coinBg.beginFill(0xFFF8E1);
    coinBg.lineStyle(1.5, 0xD7CCC8, 1);
    coinBg.drawRoundedRect(0, 0, 140, 34, 17);
    coinBg.endFill();
    coinBar.addChild(coinBg);

    const coinIcon = createGoldCoinIcon(11);
    coinIcon.position.set(18, 17);
    coinBar.addChild(coinIcon);

    // 金币数值
    const coinAmt = new PIXI.Text(`${playerData.coins}`, {
        fontFamily: '"PingFang SC"',
        fontSize: 17,
        fill: '#5D4037',
        fontWeight: 'bold'
    });
    coinAmt.anchor.set(0, 0.5);
    coinAmt.position.set(36, 17);
    coinBar.addChild(coinAmt);

    // 增加按钮
    const addBtn = new PIXI.Container();
    addBtn.position.set(122, 17);
    const addBg = new PIXI.Graphics();
    addBg.beginFill(0x66BB6A);
    addBg.drawCircle(0, 0, 11);
    addBg.endFill();
    const addIcon = new PIXI.Text('+', { fontSize: 16, fill: '#FFFFFF', fontWeight: 'bold' });
    addIcon.anchor.set(0.5);
    addIcon.position.set(0, -1);
    addBtn.addChild(addBg, addIcon);

    addBtn.interactive = true;
    addBtn.buttonMode = true;

    const pressShopAdd = () => { addBtn.alpha = 0.7; };
    const releaseShopAdd = () => {
        addBtn.alpha = 1;
        currentShopType = 'props';
        currentShopTab = 'coins';
        renderShopScreen();
    };

    addBtn.on('pointerdown', pressShopAdd);
    addBtn.on('touchstart', pressShopAdd);
    addBtn.on('pointerup', releaseShopAdd);
    addBtn.on('touchend', releaseShopAdd);
    addBtn.on('pointerupoutside', () => { addBtn.alpha = 1; });
    addBtn.on('touchendoutside', () => { addBtn.alpha = 1; });

    coinBar.addChild(addBtn);
    topBar.addChild(coinBar);

    // TABS (Pills)
    const skinTabs = [
        { id: 'bgs', label: '背景' },
        { id: 'tiles', label: '材质' },
        { id: 'emojis', label: '图案' },
        { id: 'vfx', label: '特效' }
    ];
    const propsTabs = [
        { id: 'props', label: '道具' },
        { id: 'coins', label: '金币' }
    ];
    const tabs = currentShopType === 'skin' ? skinTabs : propsTabs;
    const tabBarW = panelW - 28;
    const tabBarBg = new PIXI.Graphics();
    tabBarBg.beginFill(0x8D6E63, 0.95);
    tabBarBg.lineStyle(1.5, 0xD7CCC8, 0.8);
    tabBarBg.drawRoundedRect(14, 44, tabBarW, 42, 21);
    tabBarBg.endFill();
    topBar.addChild(tabBarBg);

    const tabWidth = (tabBarW - 8) / tabs.length;
    tabs.forEach((tab, index) => {
        const tabBtn = new PIXI.Graphics();
        const isSelected = currentShopTab === tab.id;

        if (isSelected) {
            tabBtn.beginFill(0xFFFDF5, 1);
            tabBtn.lineStyle(1.5, 0xFFE0B2, 1);
        } else {
            tabBtn.beginFill(0xFFFFFF, 0.001);
        }
        tabBtn.drawRoundedRect(0, 0, tabWidth, 34, 17);
        tabBtn.endFill();
        tabBtn.x = 18 + index * tabWidth;
        tabBtn.y = 48;

        tabBtn.interactive = true;
        tabBtn.buttonMode = true;
        tabBtn.on('pointerdown', () => { currentShopTab = tab.id as any; renderShopScreen(); });
        tabBtn.on('touchstart', () => { currentShopTab = tab.id as any; renderShopScreen(); });

        const tabText = new PIXI.Text(tab.label, {
            fontSize: 14,
            fill: isSelected ? '#5D4037' : '#FFF8E1',
            fontWeight: isSelected ? '900' : 'bold'
        });
        tabText.anchor.set(0.5);
        tabText.position.set(tabWidth / 2, 17);
        tabBtn.addChild(tabText);
        topBar.addChild(tabBtn);
    });

    // SCROLLABLE AREA (限制在弹窗面板内部)
    const startY = panelY + 120;
    const scrollAreaHeight = panelH - 132;

    const scrollContainer = new PIXI.Container();
    scrollContainer.y = startY;

    const scrollMask = new PIXI.Graphics();
    scrollMask.beginFill(0xFFFFFF);
    scrollMask.drawRoundedRect(panelX + 6, startY, panelW - 12, scrollAreaHeight, 14);
    scrollMask.endFill();
    shopContainer.addChild(scrollMask);
    scrollContainer.mask = scrollMask;

    shopContainer.addChild(scrollContainer);

    // Scroll Logic variables
    let isDragging = false;
    let startTouchY = 0;
    let startScrollY = 0;
    let isClick = true;

    // Prevent accidental clicks bleeding through from screen transitions
    let canClick = false;
    setTimeout(() => { canClick = true; }, 300);

    let lastCardClickTime = 0;

    const items = SHOP_ITEMS[currentShopTab];

    const getEquipKey = (tab: string) => {
        if (tab === 'bgs') return 'bg';
        if (tab === 'tiles') return 'tile';
        if (tab === 'emojis') return 'emoji';
        return tab;
    };
    const equipKey = getEquipKey(currentShopTab);

    items.forEach((item: any, index: number) => {
        const col = index % 2;
        const row = Math.floor(index / 2);

        const isConsumable = item.isConsumable || item.isVideo || item.isShare;
        const isUnlocked = isConsumable || ((playerData.unlocked as any)[currentShopTab] && (playerData.unlocked as any)[currentShopTab].includes(item.id)) || item.price === 0;
        const isEquipped = !isConsumable && (playerData.equipped as any)[equipKey] === item.id;

        const card = createShopCard(item, currentShopTab, isUnlocked, isEquipped, cardW, cardH);
        card.x = panelX + 14 + col * (cardW + 16);
        card.y = 14 + row * (cardH + 20); // 14px top padding for badge

        card.interactive = true;
        card.buttonMode = true;
        const actionHandler = () => {
            const now = Date.now();
            if (now - lastCardClickTime < 500) return; // Prevent double firing from pointerup + touchend
            lastCardClickTime = now;

            if (!canClick) return; // Prevent transition bleed-through clicks
            if (!isClick) return; // Prevent action if user was dragging
            if (isEquipped) return;

            if (isConsumable) {
                if (item.isVideo) {
                    checkAndWatchAd(() => {
                        playerData.coins += 100;
                        savePlayerData();
                        renderShopScreen(); // refresh
                        if (typeof wx !== 'undefined') {
                            wx.showToast({ title: '获得金币 +100', icon: 'success' });
                        }
                    });
                } else if (item.isShare) {
                    const todayStr = getTodayString();
                    if (playerData.shareDate !== todayStr) {
                        playerData.shareDate = todayStr;
                        playerData.shareCount = 0;
                    }
                    if ((playerData.shareCount || 0) >= 3) {
                        if (typeof wx !== 'undefined') {
                            wx.showToast({ title: '今日分享奖励已达上限', icon: 'error' });
                        } else {
                            alert('今日分享奖励已达上限，请明天再来吧！');
                        }
                        return;
                    }

                    if (typeof wx !== 'undefined' && wx.shareAppMessage) {
                        wx.shareAppMessage({
                            title: '奇趣果宝消太好玩了，快来和我一起挑战最强关卡！'
                        });
                        // 微信取消了分享成功回调，小游戏通常在拉起面板后或延时发放奖励
                        setTimeout(() => {
                            playerData.shareCount = (playerData.shareCount || 0) + 1;
                            playerData.coins += 100;
                            savePlayerData();
                            renderShopScreen();
                            wx.showToast({ title: '分享成功！+100金币', icon: 'success' });
                        }, 2000);
                    } else {
                        // Web端/测试环境 fallback
                        playerData.shareCount = (playerData.shareCount || 0) + 1;
                        playerData.coins += 100;
                        savePlayerData();
                        renderShopScreen();
                        if (typeof wx !== 'undefined') wx.showToast({ title: '分享成功！+100金币', icon: 'success' });
                    }
                } else {
                    if (playerData.coins >= item.price) {
                        const confirmBuy = () => {
                            playerData.coins -= item.price;
                            if (item.id === 'undo') playerData.props.undo += 3;
                            if (item.id === 'extract') playerData.props.extract += 3;
                            if (item.id === 'shuffle') playerData.props.shuffle += 3;
                            if (item.id === 'bundle') {
                                playerData.props.undo += 3;
                                playerData.props.extract += 3;
                                playerData.props.shuffle += 3;
                            }
                            if (typeof wx !== 'undefined') wx.showToast({ title: '购买成功！' });
                            savePlayerData('main', undefined, true);
                            renderShopScreen();
                        };

                        if (typeof wx !== 'undefined') {
                            const descText = item.desc ? `\n(${item.desc})` : '';
                            wx.showModal({
                                title: '购买确认',
                                content: `确定花费 ${item.price} 金币购买「${item.name}」吗？${descText}`,
                                success: (res: any) => {
                                    if (res.confirm) confirmBuy();
                                }
                            });
                        } else {
                            confirmBuy();
                        }
                    } else {
                        if (typeof wx !== 'undefined') wx.showToast({ title: '金币不足！', icon: 'none' });
                    }
                }
                return;
            }

            if (isUnlocked) {
                (playerData.equipped as any)[equipKey] = item.id;
                savePlayerData();
                updateGlobalBackground(false); // 实时更新背景
                refreshAllGameTiles(); // 实时联动游戏内的所有砖块
                renderShopScreen(); // refresh
            } else {
                if (playerData.coins >= item.price) {
                    const confirmUnlock = () => {
                        playerData.coins -= item.price;
                        (playerData.unlocked as any)[currentShopTab].push(item.id);
                        (playerData.equipped as any)[equipKey] = item.id;
                        savePlayerData('main', undefined, true);
                        updateGlobalBackground(false); // 实时更新背景
                        refreshAllGameTiles(); // 实时联动游戏内的所有砖块
                        if (typeof wx !== 'undefined') wx.showToast({ title: '解锁成功！', icon: 'success' });
                        renderShopScreen();
                    };

                    if (typeof wx !== 'undefined') {
                        wx.showModal({
                            title: '解锁确认',
                            content: `确定花费 ${item.price} 金币解锁「${item.name}」吗？`,
                            success: (res: any) => {
                                if (res.confirm) confirmUnlock();
                            }
                        });
                    } else {
                        confirmUnlock();
                    }
                } else {
                    if (typeof wx !== 'undefined') wx.showToast({ title: '金币不足！', icon: 'none' });
                }
            }
        };
        // Bind to pointerup instead of pointerdown to allow dragging
        card.on('pointerup', actionHandler);
        card.on('touchend', actionHandler);

        scrollContainer.addChild(card);
    });

    const rows = Math.ceil(items.length / 2);
    const totalHeight = 15 + rows * (cardH + 25);
    const maxY = startY;
    const minY = Math.min(startY, startY + scrollAreaHeight - totalHeight - 20);

    // Interactive background to catch scroll events outside cards
    const hitArea = new PIXI.Graphics();
    hitArea.beginFill(0x000000, 0.001);
    hitArea.drawRect(0, 0, screenWidth, Math.max(totalHeight, scrollAreaHeight));
    hitArea.endFill();
    scrollContainer.addChildAt(hitArea, 0);

    scrollContainer.interactive = true;
    scrollContainer.on('pointerdown', (e: PIXI.InteractionEvent) => {
        isDragging = true;
        isClick = true;
        startTouchY = e.data.global.y;
        startScrollY = scrollContainer.y;
    });

    scrollContainer.on('pointermove', (e: PIXI.InteractionEvent) => {
        if (!isDragging) return;
        const currentY = e.data.global.y;
        const dy = currentY - startTouchY;
        if (Math.abs(dy) > 10) {
            isClick = false;
        }
        let targetY = startScrollY + dy;
        if (targetY > maxY) targetY = maxY + (targetY - maxY) * 0.3;
        if (targetY < minY) targetY = minY + (targetY - minY) * 0.3;
        scrollContainer.y = targetY;
    });

    const onDragEnd = () => {
        isDragging = false;
        if (scrollContainer.y > maxY) {
            scrollContainer.y = maxY;
        } else if (scrollContainer.y < minY) {
            scrollContainer.y = minY;
        }
    };

    scrollContainer.on('pointerup', onDragEnd);
    scrollContainer.on('pointerupoutside', onDragEnd);
}

let levelInitialTiles = 0;
let lastRemainingCount = -1;
let remainingBarFill: PIXI.Graphics | null = null;
let remainingBarText: PIXI.Text | null = null;
let remainingPillContainer: PIXI.Container | null = null;
let slotAlertBorder: PIXI.Graphics | null = null;
let slotAlertMode: 'none' | 'warn' | 'danger' = 'none';
let comboCount = 0;
let lastMatchTime = 0;
let levelMaxCombo = 0;
let levelRevived = false;
let levelStartTime = 0;
let resultModalContainer: PIXI.Container | null = null;

// 仅在开发版(develop)/体验版(trial)及本地 Web 环境开启调试菜单，正式版(release)完全隐藏
const isDebugEnv = (() => {
    try {
        if (typeof wx !== 'undefined' && typeof wx.getAccountInfoSync === 'function') {
            const env = wx.getAccountInfoSync()?.miniProgram?.envVersion;
            return env === 'develop' || env === 'trial';
        }
    } catch (_) { }
    return true;
})();

function initGameScreen() {
    const topY = sysInfo.safeArea ? Math.max(sysInfo.safeArea.top + 10, 40) : 40;

    const backBtn = new PIXI.Container();
    const backBg = new PIXI.Graphics();
    backBg.beginFill(0x000000, 0.4);
    backBg.drawRoundedRect(0, 0, 60, 32, 16);
    backBg.endFill();
    const backText = new PIXI.Text('< 返回', { fill: '#FFFFFF', fontSize: 13 });
    backText.position.set(12, 8);
    backBtn.addChild(backBg, backText);
    backBtn.x = 10;
    backBtn.y = topY;
    backBtn.interactive = true;
    backBtn.buttonMode = true;
    backBtn.on('pointerdown', () => {
        backBtn.alpha = 0.7;
    });
    backBtn.on('pointerup', () => {
        backBtn.alpha = 1;
        if (gameTimerInterval) clearInterval(gameTimerInterval);
        gameContainer.visible = false;
        homeContainer.visible = true;
        updateGlobalBackground(false);
    });
    backBtn.on('pointerupoutside', () => {
        backBtn.alpha = 1;
    });
    gameContainer.addChild(backBtn);

    const titleBg = new PIXI.Graphics();
    titleBg.beginFill(0x000000, 0.3);
    titleBg.drawRoundedRect(-70, -16, 140, 32, 16);
    titleBg.endFill();
    titleBg.x = screenWidth / 2;
    titleBg.y = topY + 16;
    gameContainer.addChild(titleBg);

    levelTopBarText = new PIXI.Text(`主线闯关 | 第 ${currentLevel} 关`, {
        fontFamily: '"PingFang SC"', fontSize: 14, fill: '#FFFFFF', fontWeight: 'bold'
    });
    levelTopBarText.anchor.set(0.5);
    levelTopBarText.position.set(screenWidth / 2, topY + 16);
    gameContainer.addChild(levelTopBarText);

    // 顶部剩余方块进度胶囊（与顶部深半透明风统一）
    remainingPillContainer = new PIXI.Container();
    const pillW = 148;
    const pillH = 20;
    const pillBg = new PIXI.Graphics();
    pillBg.beginFill(0x000000, 0.34);
    pillBg.lineStyle(1, 0xFFFFFF, 0.4);
    pillBg.drawRoundedRect(-pillW / 2, -pillH / 2, pillW, pillH, pillH / 2);
    pillBg.endFill();
    remainingBarFill = new PIXI.Graphics();
    remainingBarText = new PIXI.Text('剩 -- 块', {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 11, fill: '#FFFFFF', fontWeight: 'bold'
    });
    remainingBarText.anchor.set(0.5);
    remainingPillContainer.addChild(pillBg, remainingBarFill, remainingBarText);
    remainingPillContainer.position.set(screenWidth / 2, topY + 46);
    gameContainer.addChild(remainingPillContainer);

    dailyTimerText = new PIXI.Text('00:00', {
        fontFamily: '"Arial Rounded MT Bold", "PingFang SC", sans-serif',
        fontSize: 16,
        fill: '#FFFFFF',
        fontWeight: '900',
        stroke: '#4A6984', // 柔和的灰蓝色描边，与天空和半透明黑底座呼应
        strokeThickness: 3,
        dropShadow: true,
        dropShadowColor: '#000000',
        dropShadowAlpha: 0.2,
        dropShadowDistance: 2,
        dropShadowBlur: 2
    });
    dailyTimerText.anchor.set(0.5);
    dailyTimerText.position.set(screenWidth / 2 + pillW / 2 + 34, topY + 46);
    dailyTimerText.visible = false;
    gameContainer.addChild(dailyTimerText);

    // The top right is reserved for WeChat's capsule, so we only put the text here.
    // The restart button has been moved to the bottom.


    // 去掉多余的棋盘大白框，让插画背景完整通透呼吸

    // 移出区插槽底座 (通透磨砂玻璃风，放置提取出的方块)
    const extractBase = new PIXI.Graphics();
    const extractWidth = 3 * SLOT_STEP + 14;
    const extractBaseX = screenWidth / 2 - extractWidth / 2;
    const extractBaseY = screenHeight * 0.15 + 16 - 10;
    const extractBaseH = SLOT_BG_HEIGHT + 20;
    extractBase.beginFill(0xFFFFFF, 0.38);
    extractBase.drawRoundedRect(extractBaseX, extractBaseY, extractWidth, extractBaseH, 20);
    extractBase.endFill();
    extractBase.lineStyle(2, 0xFFFFFF, 0.78);
    extractBase.drawRoundedRect(extractBaseX + 2, extractBaseY + 2, extractWidth - 4, extractBaseH - 4, 18);
    gameContainer.addChild(extractBase);

    const extractStartX = extractBaseX + 7 + SLOT_STEP / 2;
    const extractStartY = screenHeight * 0.15 + 16 + SLOT_BG_HEIGHT / 2;

    for (let i = 0; i < 3; i++) {
        const slot = new PIXI.Graphics();
        slot.beginFill(0x000000, 0.16);
        slot.lineStyle(1.5, 0xFFFFFF, 0.35);
        slot.drawRoundedRect(-SLOT_BG_WIDTH / 2, -SLOT_BG_HEIGHT / 2, SLOT_BG_WIDTH, SLOT_BG_HEIGHT, 11);
        slot.endFill();

        slot.x = extractStartX + i * SLOT_STEP;
        slot.y = extractStartY;
        gameContainer.addChild(slot);
    }

    gameContainer.addChild(tileContainer);

    // 底部 7 格消除槽 (通透磨砂玻璃风 + 动态危急预警边框)
    const slotWidth = HOLDING_SLOTS * SLOT_STEP + 14;
    const slotBaseX = screenWidth / 2 - slotWidth / 2;
    const slotBaseTopY = HOLDING_START_Y - SLOT_BG_HEIGHT / 2 - 10;
    const slotBaseH = SLOT_BG_HEIGHT + 20;

    const slotBase = new PIXI.Graphics();
    slotBase.beginFill(0xFFFFFF, 0.42);
    slotBase.drawRoundedRect(slotBaseX, slotBaseTopY, slotWidth, slotBaseH, 20);
    slotBase.endFill();
    slotBase.lineStyle(2, 0xFFFFFF, 0.8);
    slotBase.drawRoundedRect(slotBaseX + 2, slotBaseTopY + 2, slotWidth - 4, slotBaseH - 4, 18);
    gameContainer.addChild(slotBase);

    for (let i = 0; i < HOLDING_SLOTS; i++) {
        const slot = new PIXI.Graphics();
        slot.beginFill(0x000000, 0.18);
        slot.lineStyle(1.5, 0xFFFFFF, 0.38);
        slot.drawRoundedRect(-SLOT_BG_WIDTH / 2, -SLOT_BG_HEIGHT / 2, SLOT_BG_WIDTH, SLOT_BG_HEIGHT, 11);
        slot.endFill();

        slot.x = HOLDING_START_X + i * SLOT_STEP;
        slot.y = HOLDING_START_Y;
        gameContainer.addChild(slot);
    }

    slotAlertBorder = new PIXI.Graphics();
    slotAlertBorder.visible = false;
    gameContainer.addChild(slotAlertBorder);

    // 道具栏 (重置、撤销、移出、洗牌，统一轻盈磨砂玻璃胶囊 + 3D 粘土图标 + 数量/+ 角标)
    const propsContainer = new PIXI.Container();
    propsContainer.y = HOLDING_START_Y + SLOT_BG_HEIGHT / 2 + 44;

    const btnWidth = 82;
    const btnSpacing = (screenWidth - btnWidth * 4) / 5;

    const btnRestart = createPropButton('重置', '', btnSpacing + btnWidth / 2, undefined, restartIconTex);
    btnUndoGlobal = createPropButton('撤销', '', btnSpacing * 2 + btnWidth * 1.5, playerData.props.undo, shopIconTextures[0]);
    btnExtractGlobal = createPropButton('移出', '', btnSpacing * 3 + btnWidth * 2.5, playerData.props.extract, shopIconTextures[1]);
    btnShuffleGlobal = createPropButton('洗牌', '', btnSpacing * 4 + btnWidth * 3.5, playerData.props.shuffle, shopIconTextures[2]);

    propsContainer.addChild(btnRestart, btnUndoGlobal, btnExtractGlobal, btnShuffleGlobal);
    gameContainer.addChild(propsContainer);

    // 调试浮层（仅 develop / trial 可见，正式线上版完全隐藏）
    if (isDebugEnv) {
        const debugToggleBtn = new PIXI.Container();
        const dtBg = new PIXI.Graphics();
        dtBg.beginFill(0x000000, 0.45);
        dtBg.lineStyle(1, 0xFFD54F, 0.75);
        dtBg.drawRoundedRect(0, 0, 52, 24, 12);
        dtBg.endFill();
        const dtText = new PIXI.Text('调试', {
            fontFamily: '"PingFang SC", sans-serif', fontSize: 11, fill: '#FFE082', fontWeight: 'bold'
        });
        dtText.anchor.set(0.5);
        dtText.position.set(26, 12);
        debugToggleBtn.addChild(dtBg, dtText);
        debugToggleBtn.position.set(10, topY + 40);
        debugToggleBtn.interactive = true;
        debugToggleBtn.buttonMode = true;

        const debugPanel = new PIXI.Container();
        debugPanel.position.set(10, topY + 68);
        debugPanel.visible = false;

        const panelW = 196;
        const panelH = 122;
        const dpBg = new PIXI.Graphics();
        dpBg.beginFill(0x1E1E1E, 0.9);
        dpBg.lineStyle(1.5, 0xFFD54F, 0.75);
        dpBg.drawRoundedRect(0, 0, panelW, panelH, 12);
        dpBg.endFill();
        dpBg.interactive = true; // 防止点击穿透到棋盘
        debugPanel.addChild(dpBg);

        const actions: Array<{ label: string; color: number; onTap: () => void }> = [
            {
                label: '一键通关',
                color: 0x43A047,
                onTap: () => {
                    debugPanel.visible = false;
                    handleLevelVictory();
                }
            },
            {
                label: '触发失败',
                color: 0xE53935,
                onTap: () => {
                    debugPanel.visible = false;
                    handleSlotFullFailure();
                }
            },
            {
                label: '上一关',
                color: 0x546E7A,
                onTap: () => {
                    debugPanel.visible = false;
                    currentGameMode = 'main';
                    currentLevel = Math.max(1, currentLevel - 1);
                    loadLevel(currentLevel);
                }
            },
            {
                label: '下一关',
                color: 0x1E88E5,
                onTap: () => {
                    debugPanel.visible = false;
                    currentGameMode = 'main';
                    currentLevel++;
                    loadLevel(currentLevel);
                }
            },
            {
                label: '+500金币',
                color: 0xFB8C00,
                onTap: () => {
                    playerData.coins += 500;
                    savePlayerData();
                    if (typeof wx !== 'undefined' && wx.showToast) {
                        wx.showToast({ title: `金币: ${playerData.coins}`, icon: 'none' });
                    }
                }
            },
            {
                label: '道具各+5',
                color: 0x8E24AA,
                onTap: () => {
                    playerData.props.undo += 5;
                    playerData.props.extract += 5;
                    playerData.props.shuffle += 5;
                    if (btnUndoGlobal) btnUndoGlobal.updateCount(playerData.props.undo);
                    if (btnExtractGlobal) btnExtractGlobal.updateCount(playerData.props.extract);
                    if (btnShuffleGlobal) btnShuffleGlobal.updateCount(playerData.props.shuffle);
                    savePlayerData();
                    if (typeof wx !== 'undefined' && wx.showToast) {
                        wx.showToast({ title: '道具各 +5', icon: 'none' });
                    }
                }
            }
        ];

        actions.forEach((act, idx) => {
            const col = idx % 2;
            const row = Math.floor(idx / 2);
            const ab = new PIXI.Container();
            const bw = 86;
            const bh = 30;
            const abBg = new PIXI.Graphics();
            abBg.beginFill(act.color, 0.92);
            abBg.drawRoundedRect(0, 0, bw, bh, 8);
            abBg.endFill();
            const abTxt = new PIXI.Text(act.label, {
                fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#FFFFFF', fontWeight: 'bold'
            });
            abTxt.anchor.set(0.5);
            abTxt.position.set(bw / 2, bh / 2);
            ab.addChild(abBg, abTxt);
            ab.position.set(8 + col * 94, 8 + row * 38);
            ab.interactive = true;
            ab.buttonMode = true;
            ab.on('pointerup', (e: any) => {
                if (e && e.stopPropagation) e.stopPropagation();
                act.onTap();
            });
            debugPanel.addChild(ab);
        });

        debugToggleBtn.on('pointerup', (e: any) => {
            if (e && e.stopPropagation) e.stopPropagation();
            debugPanel.visible = !debugPanel.visible;
            // 确保调试面板始终处于最顶层
            gameContainer.setChildIndex(debugPanel, gameContainer.children.length - 1);
            gameContainer.setChildIndex(debugToggleBtn, gameContainer.children.length - 1);
        });

        gameContainer.addChild(debugPanel, debugToggleBtn);
    }

    const restartHandler = () => {
        btnRestart.alpha = 1;
        const now = Date.now();
        if (now - lastGlobalBtnClickTime < 500) return;
        lastGlobalBtnClickTime = now;

        wx.showModal({
            title: '重新开始',
            content: '确定要重新开始本关吗？',
            success: (res: any) => {
                if (res.confirm) {
                    loadLevel(currentGameMode === 'daily' ? -1 : currentLevel);
                }
            }
        });
    };
    btnRestart.on('pointerup', restartHandler);
    btnRestart.on('touchend', restartHandler);
    btnUndoGlobal.on('pointerup', performUndo);
    btnUndoGlobal.on('touchend', performUndo);
    btnExtractGlobal.on('pointerup', performExtract);
    btnExtractGlobal.on('touchend', performExtract);
    btnShuffleGlobal.on('pointerup', performShuffle);
    btnShuffleGlobal.on('touchend', performShuffle);

    loadLevel(currentLevel);

    // 核心动画与匹配检测循环
    app.ticker.add(() => {
        [...holdingArea].forEach((tile) => {
            const index = holdingArea.indexOf(tile);
            if (index === -1 || tile.tileState === 'eliminating') return;

            const targetX = HOLDING_START_X + index * SLOT_STEP;
            const targetY = HOLDING_START_Y + TILE_SLOT_OFFSET_Y;

            if (Math.abs(tile.x - targetX) > 1 || Math.abs(tile.y - targetY) > 1 || Math.abs(tile.scale.x - DOCK_TILE_SCALE) > 0.05) {
                tile.x += (targetX - tile.x) * 0.3;
                tile.y += (targetY - tile.y) * 0.3;
                tile.scale.x += (DOCK_TILE_SCALE - tile.scale.x) * 0.3;
                tile.scale.y += (DOCK_TILE_SCALE - tile.scale.y) * 0.3;
                tile.tileState = 'moving';
            } else {
                tile.x = targetX;
                tile.y = targetY;
                tile.scale.set(DOCK_TILE_SCALE);
                if (tile.tileState === 'moving') {
                    tile.tileState = 'slot';
                    checkMatch();
                }
            }
        });

        // 集中处理消除动画，防止破坏主 Ticker
        for (let i = eliminatingTiles.length - 1; i >= 0; i--) {
            const t = eliminatingTiles[i];
            t.scale.x -= 0.15;
            t.scale.y -= 0.15;
            t.alpha -= 0.15;
            if (t.scale.x <= 0) {
                t.destroy();
                eliminatingTiles.splice(i, 1);
            }
        }

        // 更新顶部剩余方块进度条（仅数量变化时重绘）
        if (remainingBarFill && remainingBarText && levelInitialTiles > 0 && gameContainer.visible) {
            const remainingSet = new Set<any>([
                ...tileContainer.children,
                ...holdingArea,
                ...extractedSlots.filter(Boolean)
            ]);
            const remaining = remainingSet.size;
            if (remaining !== lastRemainingCount) {
                lastRemainingCount = remaining;
                const progress = Math.max(0, Math.min(1, 1 - remaining / levelInitialTiles));
                const fillW = Math.round(140 * progress);
                remainingBarFill.clear();
                if (fillW > 2) {
                    remainingBarFill.beginFill(0x66BB6A, 0.92);
                    remainingBarFill.drawRoundedRect(-70, -6, Math.max(12, fillW), 12, 6);
                    remainingBarFill.endFill();
                }
                remainingBarText.text = `剩 ${remaining} 块`;
            }
        }

        // 7 格卡槽危急预警边框呼吸效果（5/7 暖橙提醒，6/7 红光脉冲）
        if (slotAlertBorder && gameContainer.visible) {
            const occupied = holdingArea.length;
            const nextMode: 'none' | 'warn' | 'danger' = occupied >= 6 ? 'danger' : (occupied === 5 ? 'warn' : 'none');
            if (nextMode !== slotAlertMode) {
                slotAlertMode = nextMode;
                slotAlertBorder.clear();
                if (nextMode !== 'none') {
                    const alertColor = nextMode === 'danger' ? 0xFF3D00 : 0xFF9800;
                    slotAlertBorder.lineStyle(nextMode === 'danger' ? 4 : 3, alertColor, 0.95);
                    slotAlertBorder.drawRoundedRect(slotBaseX - 1, slotBaseTopY - 1, slotWidth + 2, slotBaseH + 2, 21);
                    slotAlertBorder.visible = true;
                } else {
                    slotAlertBorder.visible = false;
                }
            }
            if (slotAlertMode !== 'none') {
                const speed = slotAlertMode === 'danger' ? 0.011 : 0.0055;
                slotAlertBorder.alpha = 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(Date.now() * speed));
            }
        }

        // 「差 1 消」呼吸金光提示：主线前 10 关常驻；11 关以后及每日擂台仅在卡槽 ≥ 5 格（危急时刻）触发救命提示
        if (gameContainer.visible) {
            const allowHint = (currentGameMode === 'main' && currentLevel <= 10) || holdingArea.length >= 5;
            const slotCounts = new Map<number, number>();
            if (allowHint) {
                for (let i = 0; i < holdingArea.length; i++) {
                    const ht = holdingArea[i];
                    if (!ht.tileData.isFrozen && ht.tileState !== 'eliminating') {
                        slotCounts.set(ht.tileType, (slotCounts.get(ht.tileType) || 0) + 1);
                    }
                }
            }
            const match2Types = new Set<number>();
            slotCounts.forEach((cnt, tType) => {
                if (cnt === 2) match2Types.add(tType);
            });
            const pulseAlpha = 0.42 + 0.58 * (0.5 + 0.5 * Math.sin(Date.now() * 0.008));
            const boardTiles = tileContainer.children as GameTile[];
            for (let i = 0; i < boardTiles.length; i++) {
                const bt = boardTiles[i];
                const shouldHint =
                    match2Types.size > 0 &&
                    bt.tileState === 'grid' &&
                    !(bt as any).isCovered &&
                    !bt.tileData.isLocked &&
                    !bt.tileData.isBlind &&
                    !bt.tileData.isFrozen &&
                    match2Types.has(bt.tileType);
                let ring = bt.getChildByName('hintRing') as PIXI.Graphics | null;
                if (shouldHint) {
                    if (!ring) {
                        ring = new PIXI.Graphics();
                        ring.name = 'hintRing';
                        ring.lineStyle(3.2, 0xFFD54F, 1);
                        ring.drawRoundedRect(-TILE_SIZE / 2 - 1, -TILE_SIZE / 2 - 1, TILE_SIZE + 2, TILE_SIZE + 4, 11);
                        bt.addChild(ring);
                    }
                    ring.visible = true;
                    ring.alpha = pulseAlpha;
                } else if (ring) {
                    ring.visible = false;
                }
            }
        }
    });
}

function loadLevel(level: number) {
    if (gameContainer.visible) {
        updateGlobalBackground(true, level);
    }

    // 1. 清理旧数据
    if (gameTimerInterval) clearInterval(gameTimerInterval);
    gameTimeSeconds = 0;
    comboCount = 0;
    lastMatchTime = 0;
    levelMaxCombo = 0;
    levelRevived = false;
    levelStartTime = Date.now();
    closeResultModal();

    while (tileContainer.children.length > 0) {
        tileContainer.children[0].destroy();
    }
    holdingArea.forEach(t => t.destroy());
    holdingArea.length = 0;
    eliminatingTiles.forEach(t => t.destroy());
    eliminatingTiles.length = 0;
    moveHistory.length = 0;
    for (let i = 0; i < extractedSlots.length; i++) {
        extractedSlots[i] = null;
    }

    // 2. 更新标题
    if (levelTopBarText) {
        if (currentGameMode === 'daily') {
            const date = new Date();
            const dateStr = `${date.getMonth() + 1}月${date.getDate()}日`;
            levelTopBarText.text = `每日擂台 | ${dateStr}`;

            if (dailyTimerText) {
                dailyTimerText.text = '00:00';
                dailyTimerText.visible = true;
                gameStartTime = Date.now();
                gameTimerInterval = setInterval(() => {
                    gameTimeSeconds = Math.floor((Date.now() - gameStartTime) / 1000);
                    const m = Math.floor(gameTimeSeconds / 60).toString().padStart(2, '0');
                    const s = (gameTimeSeconds % 60).toString().padStart(2, '0');
                    dailyTimerText!.text = `${m}:${s}`;
                }, 1000);
            }
        } else {
            levelTopBarText.text = `主线闯关 | 第 ${level} 关`;
            if (dailyTimerText) dailyTimerText.visible = false;
        }
    }

    // 3. 计算难度：规划【波浪式】无尽难度曲线 (支持上千关)
    let totalTiles = 30; // 第一关极简
    let seed = level;

    if (currentGameMode === 'daily') {
        const date = new Date();
        seed = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
        totalTiles = 282; // 魔鬼难度，必须是 3 的倍数
    } else {
        if (level === 1) totalTiles = 30;
        else if (level === 2) totalTiles = 45;
        else if (level === 3) totalTiles = 60;
        else if (level === 4) totalTiles = 75;
        else if (level === 5) totalTiles = 90;
        else {
            // 第 6 关开始进入无尽模式，采用“波浪式循环”
            // 每 10 关为一个周期：难度会有小的波动，整体逐步上升
            const cycle = Math.floor((level - 6) / 10); // 周期数 (0, 1, 2...)
            const step = (level - 6) % 10;              // 周期内的第几关 (0 到 9)

            // 周期初基数随周期缓慢上升，最高基数不超过 240
            const base = Math.min(240, 90 + cycle * 12);
            // 周期内逐步上升，每关增加 6~9 块左右
            totalTiles = base + step * 9;
        }

        // 物理上限 300，到达 300 后靠打乱花色和负面方块的随机性来维持可玩性
        if (totalTiles > 300) totalTiles = 300;

        // 防御性编程：强制变为 3 的倍数
        totalTiles = Math.floor(totalTiles / 3) * 3;
    }

    // 重点：生成器内部会自动根据 totalTiles 强制分配图案种类
    // 每日擂台/主线闯关模式：固定关卡种子，确保全网一致
    const tilesData = LevelGenerator.generate(seed, totalTiles);
    levelInitialTiles = tilesData.length;
    lastRemainingCount = -1;

    tilesData.sort((a, b) => {
        if (a.z === b.z) return a.y - b.y;
        return a.z - b.z;
    });

    // 动态计算棋盘居中偏移量 (仅根据主棋盘数据计算，排除备用堆)
    let minX = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    tilesData.forEach(d => {
        if (!d.isReserve) {
            if (d.x < minX) minX = d.x;
            if (d.x > maxX) maxX = d.x;
            if (d.y > maxY) maxY = d.y;
        }
    });
    const actualGridWidth = (maxX - minX + 1) * TILE_STEP_X;
    currentStartX = (screenWidth - actualGridWidth) / 2 + TILE_STEP_X / 2 - minX * TILE_STEP_X;

    // 计算整体 Y 轴上下边界，用于绝对垂直居中
    let minVisualY = Infinity;
    let maxVisualY = -Infinity;

    tilesData.forEach(data => {
        // 备用堆间距略微拉开，不至于太远
        if (data.isReserve) {
            data.y = maxY + 1.2;
        }

        const vy = data.y * TILE_STEP_Y + data.z * LAYER_OFFSET_Y;
        if (vy < minVisualY) minVisualY = vy;
        if (vy > maxVisualY) maxVisualY = vy;
    });

    // 计算中心对齐
    // 顶部避让区：确保不与上方的 extractedSlots 产生重叠
    const topBoundary = screenHeight * 0.15 + 16 + SLOT_BG_HEIGHT + 25;
    // 底部避让区：严格贴合半透明磨砂底板的内部
    const slotBaseY = HOLDING_START_Y - SLOT_BG_HEIGHT / 2 - 10;
    const boardBgBottomY = slotBaseY - 15;
    const bottomBoundary = boardBgBottomY - 15;
    const playAreaHeight = bottomBoundary - topBoundary;
    const playAreaCenterY = (topBoundary + bottomBoundary) / 2;

    // 内容总高度 (需加上方块自身的高度)
    const contentHeight = (maxVisualY - minVisualY) + TILE_SIZE;
    const contentCenterY = (minVisualY + maxVisualY) / 2 + TILE_SIZE / 2;

    // 动态 Y 轴缩放，确保大阵列在魔鬼难度下不超出屏幕边界
    let scaleY = 1.0;
    if (contentHeight > playAreaHeight) {
        scaleY = playAreaHeight / contentHeight;
    }

    tilesData.forEach(data => {
        const tile = createTileGraphics(data);
        tile.x = currentStartX + data.x * TILE_STEP_X + data.z * LAYER_OFFSET_X;

        const baseVy = data.y * TILE_STEP_Y + data.z * LAYER_OFFSET_Y;
        let localY = baseVy - contentCenterY + TILE_SIZE / 2;
        localY *= scaleY;

        tile.y = playAreaCenterY + localY;

        // 记录计算后的最终渲染坐标，以便撤回时能精准回到原位
        tile.tileData.renderX = tile.x;
        tile.tileData.renderY = tile.y;

        tileContainer.addChild(tile);
    });

    updateTileStates();

    // 在主线模式下，根据关卡初次展示新机制弹窗
    if (currentGameMode === 'main') {
        if (level === 10 && !playerData.unlockedItems.includes('hint_lock')) {
            playerData.unlockedItems.push('hint_lock');
            savePlayerData();
            setTimeout(() => {
                if (typeof wx !== 'undefined') wx.showModal({ title: '新机制：🔒 锁链方块', content: '被锁住的方块无法点击。\n\n当你成功消除一组(3个)其他方块时，最顶层的一把锁将会被解开！', showCancel: false, confirmText: '知道了' });
            }, 300);
        } else if (level === 20 && !playerData.unlockedItems.includes('hint_ice')) {
            playerData.unlockedItems.push('hint_ice');
            savePlayerData();
            setTimeout(() => {
                if (typeof wx !== 'undefined') wx.showModal({ title: '新机制：🧊 冰冻方块', content: '带有冰块的方块可以放入暂存槽，但在冰化之前无法参与消除！\n\n你需要成功消除一组（3个）其他任何图案的方块，就能产生震动，震碎暂存区里所有的冰块！\n\n被冻结时它会白白占用空间，请谨慎操作！', showCancel: false, confirmText: '知道了' });
            }, 300);
        } else if (level === 30 && !playerData.unlockedItems.includes('hint_bomb')) {
            playerData.unlockedItems.push('hint_bomb');
            savePlayerData();
            setTimeout(() => {
                if (typeof wx !== 'undefined') wx.showModal({ title: '新机制：💣 定时炸弹', content: '带有倒计时的炸弹极其危险！\n\n你每点击一次方块，倒计时就会减1。必须在倒计时变为0之前消除它，否则游戏直接失败！', showCancel: false, confirmText: '知道了' });
            }, 300);
        }
    } else if (currentGameMode === 'daily') {
        // 如果玩家越级打擂台，给一个汇总生存指南（仅弹一次）
        if (!playerData.unlockedItems.includes('hint_daily_guide')) {
            playerData.unlockedItems.push('hint_daily_guide');
            savePlayerData();

            setTimeout(() => {
                if (typeof wx !== 'undefined') {
                    wx.showModal({
                        title: '☠️ 擂台生存指南',
                        content: '每日擂台融合了极其危险的特殊机制：\n\n🔒 锁链：需消除一组方块来解开表层。\n🧊 冰块：在暂存槽内无法消除，必须靠消除其他方块来震碎它。\n💣 炸弹：每次点击都会倒数，归零即死！\n\n准备好迎接真正的挑战了吗？',
                        showCancel: false,
                        confirmText: '准备好了'
                    });
                } else {
                    alert('擂台生存指南：包含锁链、冰块、定时炸弹，请千万小心！');
                }
            }, 300);
        }
    }
}

const tileSkinTextures: Record<string, PIXI.Texture> = {
    'default': PIXI.Texture.from(CORE_ASSETS + 'tile_default_v7.png'),
    'mahjong': PIXI.Texture.from(CORE_ASSETS + 'tile_mahjong_v7.png'),
    'jelly': PIXI.Texture.from(CORE_ASSETS + 'tile_jelly_v7.png'),
    'wood': PIXI.Texture.from(CORE_ASSETS + 'tile_wood_v7.png'),
    'metal': PIXI.Texture.from(CORE_ASSETS + 'tile_metal_v7.png'),
    'biscuit': PIXI.Texture.from(CORE_ASSETS + 'tile_biscuit_v7.png')
};

function drawTileBg(bg: PIXI.Sprite, tileId: string) {
    bg.texture = tileSkinTextures[tileId] || tileSkinTextures['default'];
    // Size is exactly proportional to the 168x190 Canvas we used in Node.js
    // Let's set height proportionally to the width so it doesn't squish.
    const targetFaceSize = TILE_SIZE * 1.06; // 紧凑留出 ~1.5px 细缝，既不粘连也不显松散
    const scale = targetFaceSize / 128; // 128 is the face size in our generated PNG

    bg.width = 168 * scale;
    bg.height = 190 * scale;

    // Anchor X perfectly in the middle
    // Anchor Y at the face center (Y=84 out of 190 total height)
    bg.anchor.set(0.5, 84 / 190);
    bg.y = 0; // 不再需要 y 偏移，anchor 已经完美对齐了顶面
}

function getTilePatternOffsetY(tileId: string): number {
    const tileCfg = SHOP_ITEMS.tiles.find((t: any) => t.id === tileId);
    return tileCfg?.patternOffsetY ?? 0;
}

function createBlindQuestionNode(offsetY: number): PIXI.Text {
    const node = new PIXI.Text('?', new PIXI.TextStyle({
        fontFamily: '"Arial Rounded MT Bold", "PingFang SC", sans-serif',
        fontSize: TILE_SIZE * 0.62,
        fontWeight: 'bold',
        fill: '#8D6E63',
        align: 'center'
    }));
    node.name = 'patternNode';
    node.anchor.set(0.5);
    node.y = offsetY;
    return node;
}

function refreshAllGameTiles() {
    const allTiles = [...(tileContainer.children as GameTile[]), ...holdingArea, ...extractedSlots.filter(t => t)];
    if (allTiles.length === 0) return;

    const equippedTile = SHOP_ITEMS.tiles.find((t: any) => t.id === playerData.equipped.tile) || SHOP_ITEMS.tiles[0];
    const equippedEmoji = SHOP_ITEMS.emojis.find((e: any) => e.id === playerData.equipped.emoji) || SHOP_ITEMS.emojis[0];
    const offsetY = getTilePatternOffsetY(equippedTile.id);

    allTiles.forEach(tile => {
        if (!tile) return;
        const bg = tile.getChildByName('bg') as PIXI.Sprite;
        if (bg) drawTileBg(bg, equippedTile.id);

        const patternNode = tile.getChildByName('patternNode') as PIXI.Sprite | PIXI.Text;
        if (patternNode) {
            patternNode.y = offsetY;
            if (!tile.tileData.isBlind && patternNode instanceof PIXI.Sprite) {
                const texList = (equippedEmoji.textures && equippedEmoji.textures.length > 0) ? equippedEmoji.textures : fruitTextures;
                const tex = texList[tile.tileType % texList.length];
                patternNode.texture = tex;
                const maxDimension = Math.max(tex.width, tex.height);
                if (maxDimension > 0) {
                    patternNode.scale.set((TILE_SIZE * 0.78) / maxDimension);
                }
            }
        }
    });
}

function createTileGraphics(data: TileData, themeOverride?: any, isPreview = false): GameTile {
    const tile = new PIXI.Container() as unknown as GameTile;
    tile.tileType = data.type;
    tile.tileState = 'grid';
    tile.tileData = data;
    tile.zIndex = data.z * 10000 + data.y * 100 + data.x;

    const bg = new PIXI.Sprite();
    bg.name = 'bg';

    // 应用商城皮肤配置
    const equippedTile = themeOverride || SHOP_ITEMS.tiles.find((t: any) => t.id === playerData.equipped.tile) || SHOP_ITEMS.tiles[0];
    drawTileBg(bg, equippedTile.id);

    tile.addChild(bg);

    // 4. 图案 (使用 Sprite 支持多主题切图，兼顾盲盒的 Text)
    const equippedEmoji = SHOP_ITEMS.emojis.find((e: any) => e.id === playerData.equipped.emoji) || SHOP_ITEMS.emojis[0];
    const patternY = getTilePatternOffsetY(equippedTile.id);

    let patternNode: PIXI.Sprite | PIXI.Text;
    if (data.isBlind) {
        patternNode = createBlindQuestionNode(patternY);
    } else {
        const texList = (equippedEmoji.textures && equippedEmoji.textures.length > 0) ? equippedEmoji.textures : fruitTextures;
        const tex = texList[data.type % texList.length];
        patternNode = new PIXI.Sprite(tex);

        // 根据背景白色区域的大小，等比例自适应缩放（保持水果不规则的原始宽高比）
        const maxDimension = Math.max(tex.width, tex.height);
        const targetPatternSize = TILE_SIZE * 0.78; // 设定目标包围盒的最大边长
        patternNode.scale.set(targetPatternSize / maxDimension);

        patternNode.blendMode = PIXI.BLEND_MODES.NORMAL;
        patternNode.name = 'patternNode';
        patternNode.anchor.set(0.5);
        patternNode.y = patternY;
    }

    tile.addChild(patternNode);

    // 5. 遮挡阴影层使用 tint 代替 Graphics，避免边缘白边露出

    const emojiFontFamily = '"Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", "PingFang SC", "Microsoft YaHei", sans-serif';

    if (data.isLocked) {
        // 柔和压暗底罩 + 3D 糖果金色立体挂锁图标
        const lockBg = new PIXI.Graphics();
        lockBg.beginFill(0x1F1612, 0.34);
        lockBg.drawRoundedRect(-TILE_SIZE / 2, -TILE_SIZE / 2, TILE_SIZE, TILE_SIZE + 4, 10);
        lockBg.endFill();
        lockBg.name = 'lockBg';

        const lockIcon = new PIXI.Sprite(lockIconTex);
        lockIcon.name = 'lockIcon';
        lockIcon.anchor.set(0.5);
        const lockSize = Math.round(TILE_SIZE * 0.72);
        lockIcon.width = lockSize;
        lockIcon.height = lockSize;
        lockIcon.y = patternY;

        tile.addChild(lockBg, lockIcon);
    }

    if (data.isFrozen) {
        const iceOverlay = new PIXI.Graphics();
        const half = TILE_SIZE / 2;
        iceOverlay.beginFill(0x4FC3F7, 0.28);
        iceOverlay.lineStyle(2.5, 0x29B6F6, 0.92);
        iceOverlay.drawRoundedRect(-half + 1, -half + 1, TILE_SIZE - 2, TILE_SIZE - 2, 10);
        iceOverlay.endFill();
        // 两道斜向冰晶高光条，一眼区分冰冻状态
        iceOverlay.lineStyle(0);
        iceOverlay.beginFill(0xFFFFFF, 0.45);
        iceOverlay.drawPolygon([-half + 6, half - 14, half - 14, -half + 6, half - 8, -half + 6, -half + 6, half - 8]);
        iceOverlay.drawPolygon([-half + 14, half - 5, half - 5, -half + 14, half - 2, -half + 14, -half + 14, half - 2]);
        iceOverlay.endFill();
        iceOverlay.name = 'iceOverlay';

        const iceIcon = new PIXI.Text('❄', {
            fontFamily: '"PingFang SC", Arial, sans-serif',
            fontSize: 13,
            fill: '#FFFFFF',
            fontWeight: 'bold',
            stroke: '#0288D1',
            strokeThickness: 2.5
        });
        iceIcon.name = 'iceIcon';
        iceIcon.alpha = 0.95;
        iceIcon.anchor.set(0.5);
        iceIcon.position.set(half - 9, -half + 9);

        tile.addChild(iceOverlay, iceIcon);
    }

    if (data.bombTimer !== undefined) {
        const bombContainer = new PIXI.Container();
        bombContainer.name = 'bombBadge';

        const bombEmoji = new PIXI.Text('💣', { fontFamily: emojiFontFamily, fontSize: 13 });
        bombEmoji.anchor.set(0.5);
        bombEmoji.x = 0;

        const bombNum = new PIXI.Text(`${data.bombTimer}`, {
            fontFamily: '"Arial Rounded MT Bold", "PingFang SC", sans-serif',
            fontSize: 12,
            fill: '#E53935',
            fontWeight: '900',
            stroke: '#FFFFFF',
            strokeThickness: 3
        });
        bombNum.name = 'bombNumText';
        bombNum.anchor.set(0.5);
        bombNum.x = 14;

        bombContainer.addChild(bombEmoji, bombNum);

        // 放置在方块左上角
        bombContainer.position.set(-TILE_SIZE / 2 + 10, -TILE_SIZE / 2 + 10);
        tile.addChild(bombContainer);
    }

    // 默认按照 0 计算 x，在 loadLevel 渲染时会被动态居中逻辑覆盖
    tile.x = data.x * TILE_SIZE + data.z * LAYER_OFFSET_X;
    tile.y = GRID_START_Y + data.y * TILE_SIZE + data.z * LAYER_OFFSET_Y;

    if (!isPreview) {
        tile.interactive = true;
        tile.buttonMode = true;
        tile.on('pointerdown', () => onTileClicked(tile));
        tile.on('touchstart', () => onTileClicked(tile));
    } else {
        tile.interactive = false;
        tile.interactiveChildren = false;
        tile.buttonMode = false;
    }

    return tile;
}

function updateTileStates() {
    const activeTiles = tileContainer.children as GameTile[];

    activeTiles.forEach(t1 => {
        if (extractedSlots.includes(t1)) return;

        let isCovered = false;
        // 检查是否有任何层级更高的方块压在它上面
        for (let i = 0; i < activeTiles.length; i++) {
            const t2 = activeTiles[i];
            if (t2 === t1) continue;
            if (extractedSlots.includes(t2)) continue;

            if (t2.tileData.z > t1.tileData.z) {
                const dx = Math.abs(t2.tileData.x - t1.tileData.x);
                const dy = Math.abs(t2.tileData.y - t1.tileData.y);
                // 距离小于 1.0 (考虑浮点误差用 0.95) 则代表有重叠
                if (dx < 0.95 && dy < 0.95) {
                    isCovered = true;
                    break;
                }
            }
        }

        const bg = t1.getChildByName('bg') as PIXI.Sprite;
        const pattern = t1.getChildByName('patternNode') as PIXI.Sprite | PIXI.Text;
        const lockBg = t1.getChildByName('lockBg');
        const lockIcon = t1.getChildByName('lockIcon');
        const iceOverlay = t1.getChildByName('iceOverlay');
        const iceIcon = t1.getChildByName('iceIcon');
        const bombBadge = t1.getChildByName('bombBadge');

        (t1 as any).isCovered = isCovered;

        if (isCovered) {
            if (bg) bg.tint = 0x888888;
            if (pattern) {
                if (t1.tileData.isBlind) pattern.alpha = 0.5;
                else (pattern as PIXI.Sprite).tint = 0x888888;
            }
            if (lockBg) lockBg.alpha = 0.5;
            if (lockIcon) lockIcon.alpha = 0.5;
            if (iceOverlay) iceOverlay.alpha = 0.45;
            if (iceIcon) iceIcon.alpha = 0.4;
            if (bombBadge) bombBadge.alpha = 0.55;
            t1.interactive = false;
        } else {
            if (bg) bg.tint = 0xFFFFFF;
            if (pattern) {
                if (t1.tileData.isBlind) pattern.alpha = 1.0;
                else (pattern as PIXI.Sprite).tint = 0xFFFFFF;
            }
            if (lockBg) lockBg.alpha = 1.0;
            if (lockIcon) lockIcon.alpha = 1.0;
            if (iceOverlay) iceOverlay.alpha = 1.0;
            if (iceIcon) iceIcon.alpha = 0.8;
            if (bombBadge) bombBadge.alpha = 1.0;
            // 未被遮挡时，如果被锁住，依然不可点击
            t1.interactive = !t1.tileData.isLocked;
        }
    });

    // 更新底部盲盒叠堆顶部的剩余张数角标 (×N)
    const blindStacks = new Map<string, { topTile: GameTile; count: number }>();
    activeTiles.forEach(t => {
        const existing = t.getChildByName('blindCountBadge');
        if (existing) existing.visible = false;
        if (t.tileState === 'grid' && t.tileData.isBlind && !extractedSlots.includes(t) && !holdingArea.includes(t)) {
            const key = `${Math.round(t.tileData.x * 10)}_${Math.round(t.tileData.y * 10)}`;
            const entry = blindStacks.get(key);
            if (!entry) {
                blindStacks.set(key, { topTile: t, count: 1 });
            } else {
                entry.count++;
                if (t.tileData.z > entry.topTile.tileData.z) {
                    entry.topTile = t;
                }
            }
        }
    });
    blindStacks.forEach(({ topTile, count }) => {
        if (count <= 1) return;
        let badge = topTile.getChildByName('blindCountBadge') as PIXI.Container | null;
        if (!badge) {
            badge = new PIXI.Container();
            badge.name = 'blindCountBadge';
            const badgeBg = new PIXI.Graphics();
            badgeBg.name = 'bg';
            const badgeText = new PIXI.Text('', {
                fontFamily: 'Arial, sans-serif', fontSize: 10, fill: '#FFFFFF', fontWeight: 'bold'
            });
            badgeText.name = 'txt';
            badgeText.anchor.set(0.5);
            badge.addChild(badgeBg, badgeText);
            badge.position.set(TILE_SIZE / 2 - 11, -TILE_SIZE / 2 + 8);
            topTile.addChild(badge);
        }
        const txt = badge.getChildByName('txt') as PIXI.Text;
        const bg = badge.getChildByName('bg') as PIXI.Graphics;
        txt.text = `×${count}`;
        const bw = Math.max(20, txt.width + 8);
        bg.clear();
        bg.beginFill(0x4E342E, 0.88);
        bg.lineStyle(1, 0xFFFFFF, 0.85);
        bg.drawRoundedRect(-bw / 2, -7.5, bw, 15, 7.5);
        bg.endFill();
        badge.visible = true;
    });
}

function onTileClicked(tile: GameTile) {
    // 修复连点Bug: 如果方块已经被点击过，直接忽略
    if (tile.tileState !== 'grid') return;

    if (holdingArea.length >= HOLDING_SLOTS) {
        wx.showToast({ title: '暂存区已满', icon: 'none' });
        return;
    }

    // 立即隐藏被点击盲盒的堆叠角标，防止跟着飞进卡槽
    const clickedBlindBadge = tile.getChildByName('blindCountBadge');
    if (clickedBlindBadge) clickedBlindBadge.visible = false;

    // 如果是从移出区点击的，清空对应的插槽
    const extIdx = extractedSlots.indexOf(tile);
    let source: 'grid' | 'extracted' = 'grid';
    let slotIndex = -1;
    if (extIdx !== -1) {
        extractedSlots[extIdx] = null;
        source = 'extracted';
        slotIndex = extIdx;
    }

    tile.interactive = false;
    tileContainer.removeChild(tile);

    moveHistory.push({ tile, source, slotIndex });

    // 播放放入暂存区的音效
    playClickSFX();

    // 如果是盲牌，拿到手里才揭晓答案！
    if (tile.tileData.isBlind) {
        const patternNode = tile.getChildByName('patternNode');
        const equippedEmoji = SHOP_ITEMS.emojis.find((e: any) => e.id === playerData.equipped.emoji) || SHOP_ITEMS.emojis[0];
        let insertIndex = 1;
        if (patternNode) {
            insertIndex = tile.getChildIndex(patternNode);
            tile.removeChild(patternNode);
        }
        const texList = (equippedEmoji.textures && equippedEmoji.textures.length > 0) ? equippedEmoji.textures : fruitTextures;
        const tex = texList[tile.tileData.type % texList.length];
        const newPattern = new PIXI.Sprite(tex);
        newPattern.name = 'patternNode';
        newPattern.anchor.set(0.5);

        // 等比例自适应缩放（保持水果不规则的原始宽高比）
        const maxDimension = Math.max(tex.width, tex.height);
        const targetPatternSize = TILE_SIZE * 0.78;
        newPattern.scale.set(targetPatternSize / maxDimension);

        newPattern.blendMode = PIXI.BLEND_MODES.NORMAL;
        newPattern.y = getTilePatternOffsetY(playerData.equipped.tile);
        tile.addChildAt(newPattern, insertIndex);
        (tile.tileData as any).wasBlind = true;
        tile.tileData.isBlind = false;
    }

    // 方块被取走后，更新下方可能被解开的方块状态
    updateTileStates();

    // 炸弹倒数 (排除被完全遮挡的炸弹)
    const allTiles = [...(tileContainer.children as GameTile[]), ...holdingArea];
    allTiles.forEach(t => {
        if (t.tileData.bombTimer !== undefined) {
            // 被遮挡的炸弹不计时
            if ((t as any).isCovered) return;

            t.tileData.bombTimer--;
            const bombBadge = t.getChildByName('bombBadge') as PIXI.Container;
            if (bombBadge) {
                const bombNumText = bombBadge.getChildByName('bombNumText') as PIXI.Text;
                if (bombNumText) {
                    bombNumText.text = `${t.tileData.bombTimer}`;
                    if (t.tileData.bombTimer <= 3) {
                        bombNumText.style.fill = '#FFEB3B';
                        bombNumText.style.stroke = '#B71C1C';
                        bombNumText.style.strokeThickness = 4;
                        bombBadge.scale.set(1.25);
                    }
                }
            }
        }
    });

    gameContainer.addChild(tile);

    // 自动排序：插入到同类方块的最后
    let insertIndex = holdingArea.length;
    for (let i = 0; i < holdingArea.length; i++) {
        if (holdingArea[i].tileType === tile.tileType) {
            let lastOccurence = i;
            while (lastOccurence + 1 < holdingArea.length && holdingArea[lastOccurence + 1].tileType === tile.tileType) {
                lastOccurence++;
            }
            insertIndex = lastOccurence + 1;
            break;
        }
    }

    holdingArea.splice(insertIndex, 0, tile);
    tile.tileState = 'moving';
}

function playVfx(type: string, x: number, y: number) {
    const container = new PIXI.Container();
    container.position.set(x, y);
    gameContainer.addChild(container);

    const particles: any[] = [];

    const spawnVfxSprites = (texIdx: number, count: number, opts: {
        baseScale: number;
        scaleJitter: number;
        speedMin: number;
        speedRange: number;
        angleBase: number;
        angleSpread: number;
        decayBase: number;
        scaleSpeed: number;
        gravity?: number;
        vrSpread?: number;
    }) => {
        for (let i = 0; i < count; i++) {
            const p = new PIXI.Sprite(vfxIconTextures[texIdx]);
            p.anchor.set(0.5);
            const s = opts.baseScale + Math.random() * opts.scaleJitter;
            p.scale.set(s);
            const angle = opts.angleBase + (Math.random() - 0.5) * opts.angleSpread;
            const speed = opts.speedMin + Math.random() * opts.speedRange;
            if (opts.vrSpread) p.rotation = (Math.random() - 0.5) * 0.6;
            particles.push({
                sprite: p,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                vr: opts.vrSpread ? (Math.random() - 0.5) * opts.vrSpread : 0,
                life: 1.0,
                decay: opts.decayBase + Math.random() * 0.015,
                scaleSpeed: opts.scaleSpeed,
                gravity: opts.gravity || 0
            });
            container.addChild(p);
        }
    };

    if (type === 'default') {
        spawnVfxSprites(0, 6, {
            baseScale: 0.14, scaleJitter: 0.08, speedMin: 1.2, speedRange: 3.2,
            angleBase: 0, angleSpread: Math.PI * 2, decayBase: 0.025, scaleSpeed: 0.004, vrSpread: 0.08
        });
    } else if (type === 'star') {
        spawnVfxSprites(1, 7, {
            baseScale: 0.13, scaleJitter: 0.09, speedMin: 2.5, speedRange: 4.5,
            angleBase: 0, angleSpread: Math.PI * 2, decayBase: 0.022, scaleSpeed: -0.002, vrSpread: 0.2
        });
    } else if (type === 'bubble') {
        spawnVfxSprites(2, 7, {
            baseScale: 0.13, scaleJitter: 0.1, speedMin: 1.5, speedRange: 3.0,
            angleBase: -Math.PI / 2, angleSpread: Math.PI * 0.7, decayBase: 0.018, scaleSpeed: 0.003, gravity: -0.04
        });
    } else if (type === 'confetti') {
        spawnVfxSprites(3, 2, {
            baseScale: 0.18, scaleJitter: 0.04, speedMin: 1.5, speedRange: 2.0,
            angleBase: -Math.PI / 2, angleSpread: Math.PI * 0.5, decayBase: 0.022, scaleSpeed: 0.002, vrSpread: 0.12
        });
        const colors = [0xFF5252, 0x4CAF50, 0x2196F3, 0xFFEB3B, 0x9C27B0];
        for (let i = 0; i < 12; i++) {
            const p = new PIXI.Graphics();
            p.beginFill(colors[Math.floor(Math.random() * colors.length)]);
            p.drawRect(-4, -6, 8, 12);
            p.endFill();
            const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI;
            const speed = 5 + Math.random() * 7;
            particles.push({
                sprite: p,
                vx: Math.cos(angle) * speed,
                vy: Math.sin(angle) * speed,
                vr: (Math.random() - 0.5) * 0.5,
                life: 1.0,
                decay: 0.015 + Math.random() * 0.01,
                scaleSpeed: 0,
                gravity: 0.2
            });
            container.addChild(p);
        }
    } else if (type === 'heart') {
        spawnVfxSprites(4, 6, {
            baseScale: 0.13, scaleJitter: 0.07, speedMin: 1.8, speedRange: 2.8,
            angleBase: -Math.PI / 2, angleSpread: Math.PI * 0.9, decayBase: 0.02, scaleSpeed: 0.0025, gravity: -0.05, vrSpread: 0.08
        });
    } else if (type === 'music') {
        spawnVfxSprites(5, 6, {
            baseScale: 0.13, scaleJitter: 0.07, speedMin: 2.2, speedRange: 3.5,
            angleBase: -Math.PI / 2, angleSpread: Math.PI * 0.9, decayBase: 0.018, scaleSpeed: 0, gravity: 0.08, vrSpread: 0.15
        });
    }

    const animate = (delta: number) => {
        let allDead = true;
        particles.forEach(p => {
            if (p.life > 0) {
                allDead = false;
                p.sprite.x += p.vx * delta;
                p.sprite.y += p.vy * delta;
                if (p.gravity) p.vy += p.gravity * delta;

                if (p.vr) p.sprite.rotation += p.vr * delta;
                if (p.scaleSpeed) {
                    p.sprite.scale.x += p.scaleSpeed * delta;
                    p.sprite.scale.y += p.scaleSpeed * delta;
                    if (p.sprite.scale.x < 0) p.sprite.scale.x = 0;
                    if (p.sprite.scale.y < 0) p.sprite.scale.y = 0;
                }
                p.life -= p.decay * delta;
                p.sprite.alpha = p.life;
            }
        });

        if (allDead) {
            container.destroy({ children: true });
            app.ticker.remove(animate);
        }
    };
    app.ticker.add(animate);
}

function spawnFloatingTip(x: number, y: number, textStr: string, color = '#FFFFFF') {
    const popup = new PIXI.Container();
    popup.position.set(x, y);

    const txt = new PIXI.Text(textStr, {
        fontFamily: '"PingFang SC", Arial, sans-serif',
        fontSize: 13,
        fill: color,
        fontWeight: 'bold',
        stroke: '#3E2723',
        strokeThickness: 3,
        dropShadow: true,
        dropShadowColor: '#000000',
        dropShadowAlpha: 0.25,
        dropShadowDistance: 1,
        dropShadowBlur: 2
    });
    txt.anchor.set(0.5);
    popup.addChild(txt);
    popup.scale.set(0.6);
    gameContainer.addChild(popup);

    let life = 1.0;
    let age = 0;
    const animate = (delta: number) => {
        age += delta;
        popup.y -= 0.9 * delta;
        if (age < 6) {
            const t = age / 6;
            popup.scale.set(0.6 + 0.48 * Math.sin(t * Math.PI * 0.5));
        } else if (age < 10) {
            popup.scale.set(1.08 - 0.08 * ((age - 6) / 4));
        }
        life -= 0.024 * delta;
        popup.alpha = Math.max(0, Math.min(1, life * 1.5));
        if (life <= 0) {
            app.ticker.remove(animate);
            popup.destroy({ children: true });
        }
    };
    app.ticker.add(animate);
}

function spawnComboPopup(x: number, y: number, combo: number, bonusCoins: number) {
    const popup = new PIXI.Container();
    popup.position.set(x, y);

    const textStr = bonusCoins > 0 ? `Combo ×${combo}! +${bonusCoins}金币` : `Combo ×${combo}!`;
    const color = combo >= 4 ? '#FF7043' : (combo === 3 ? '#FFD54F' : '#FFFFFF');
    const txt = new PIXI.Text(textStr, {
        fontFamily: '"Arial Rounded MT Bold", "PingFang SC", sans-serif',
        fontSize: combo >= 4 ? 22 : 19,
        fill: color,
        fontWeight: '900',
        stroke: '#4E342E',
        strokeThickness: 4,
        dropShadow: true,
        dropShadowColor: '#000000',
        dropShadowAlpha: 0.28,
        dropShadowDistance: 2,
        dropShadowBlur: 3
    });
    txt.anchor.set(0.5);
    popup.addChild(txt);
    popup.scale.set(0.45);
    gameContainer.addChild(popup);

    let life = 1.0;
    let age = 0;
    const animate = (delta: number) => {
        age += delta;
        popup.y -= 1.35 * delta;
        if (age < 7) {
            const t = age / 7;
            const s = 0.45 + 0.72 * Math.sin(t * Math.PI * 0.5);
            popup.scale.set(s);
        } else if (age < 13) {
            const t = (age - 7) / 6;
            popup.scale.set(1.17 - 0.17 * t);
        }
        life -= 0.022 * delta;
        popup.alpha = Math.max(0, Math.min(1, life * 1.4));
        if (life <= 0) {
            app.ticker.remove(animate);
            popup.destroy({ children: true });
        }
    };
    app.ticker.add(animate);
}

function checkMatch() {
    let matchedType = -1;
    let tilesToRemove: GameTile[] = [];

    const typeGroups = new Map<number, GameTile[]>();
    for (let i = 0; i < holdingArea.length; i++) {
        const t = holdingArea[i];
        // 冰冻方块无法参与合成
        if (!t.tileData.isFrozen) {
            if (!typeGroups.has(t.tileType)) typeGroups.set(t.tileType, []);
            typeGroups.get(t.tileType)!.push(t);

            if (typeGroups.get(t.tileType)!.length === 3) {
                matchedType = t.tileType;
                tilesToRemove = typeGroups.get(t.tileType)!;
                break;
            }
        }
    }

    if (matchedType !== -1) {
        moveHistory.length = 0; // 消除发生后无法撤销

        // 连消 Combo 计算与金币奖励（4.5s 内连续消除累加；≥3 连击每次额外奖 5~15 金币）
        const nowMatch = Date.now();
        if (nowMatch - lastMatchTime <= 4500) {
            comboCount++;
        } else {
            comboCount = 1;
        }
        lastMatchTime = nowMatch;
        if (comboCount > levelMaxCombo) levelMaxCombo = comboCount;
        const midTileForCombo = tilesToRemove[1];
        if (comboCount >= 2 && midTileForCombo) {
            const bonusCoins = comboCount >= 3 ? Math.min(15, (comboCount - 2) * 5) : 0;
            if (bonusCoins > 0) {
                playerData.coins += bonusCoins;
                savePlayerData();
            }
            spawnComboPopup(midTileForCombo.x, midTileForCombo.y - 38, comboCount, bonusCoins);
        }

        // 播放消除音效与震动
        playClearSFX();
        if (typeof wx !== 'undefined' && typeof wx.vibrateShort === 'function' && playerData?.settings?.vibration !== false) {
            try {
                (wx as any).vibrateShort({ type: 'heavy' });
            } catch (e) {
                (wx as any).vibrateShort({});
            }
        }

        // 从暂存区移除这三个方块
        tilesToRemove.forEach(t => {
            const index = holdingArea.indexOf(t);
            if (index !== -1) holdingArea.splice(index, 1);
        });

        tilesToRemove.forEach((t, i) => {
            t.tileState = 'eliminating';
            eliminatingTiles.push(t);

            // 应用商城特效皮肤
            if (i === 1) { // 选中间一个播放特效
                const equippedVfx = SHOP_ITEMS.vfx.find((v: any) => v.id === playerData.equipped.vfx) || SHOP_ITEMS.vfx[0];
                playVfx(equippedVfx.id, t.x, t.y);
            }
        });



        // 核心机制深化：成功消除一次，只能随机/最高层解锁【1个】锁链方块！
        const activeTiles = tileContainer.children as GameTile[];
        const lockedTiles = activeTiles.filter(t => t.tileData.isLocked);

        if (lockedTiles.length > 0) {
            // 找到最顶层（或者随机）的一个锁链方块进行解锁，防止一次性全部解开降低难度
            lockedTiles.sort((a, b) => b.tileData.z - a.tileData.z);
            const target = lockedTiles[0];
            target.tileData.isLocked = false;
            const lockIcon = target.getChildByName('lockIcon');
            const lockBg = target.getChildByName('lockBg');
            if (lockIcon) target.removeChild(lockIcon);
            if (lockBg) target.removeChild(lockBg);

            const remLocked = lockedTiles.length - 1;
            spawnFloatingTip(target.x, target.y - 26, remLocked > 0 ? `解锁! 剩${remLocked}` : '全部解锁!', '#FFD54F');
            updateTileStates(); // 立即让解开的方块变得可点击
        }

        // 核心机制深化：成功消除一次，立刻融化暂存区里所有的冰冻方块！
        let unfreezedAny = false;
        holdingArea.forEach(t => {
            if (t.tileData.isFrozen) {
                t.tileData.isFrozen = false;
                const iceOverlay = t.getChildByName('iceOverlay');
                const iceIcon = t.getChildByName('iceIcon');
                if (iceOverlay) t.removeChild(iceOverlay);
                if (iceIcon) t.removeChild(iceIcon);
                spawnFloatingTip(t.x, t.y - 26, '破冰!', '#81D4FA');
                unfreezedAny = true;
            }
        });
        if (unfreezedAny) {
            // 冰块融化后，可能会立刻触发新的连环消除（因为之前因为被冻住没能消除）
            setTimeout(() => checkMatch(), 300);
        }

        if (tileContainer.children.length === 0 && holdingArea.length === 0 && extractedSlots.filter(t => t).length === 0) {
            handleLevelVictory();
        }
    } else {
        const allSettled = holdingArea.every(t => t.tileState === 'slot');
        if (allSettled) {
            const allTiles = [...(tileContainer.children as GameTile[]), ...holdingArea];
            const exploded = allTiles.some(t => t.tileData.bombTimer !== undefined && t.tileData.bombTimer <= 0 && t.tileState !== 'eliminating');

            if (exploded) {
                if (gameTimerInterval) clearInterval(gameTimerInterval);
                if (wx.vibrateLong) wx.vibrateLong();
                showResultModal({
                    type: 'fail',
                    title: '炸弹爆炸',
                    subtitle: '未能在规定步数内拆除炸弹',
                    primaryText: '重新挑战',
                    onPrimary: () => loadLevel(currentGameMode === 'daily' ? -1 : currentLevel)
                });
            } else if (holdingArea.length >= HOLDING_SLOTS) {
                handleSlotFullFailure();
            }
        }
    }
}

function closeResultModal() {
    if (resultModalContainer) {
        if (resultModalContainer.parent) {
            resultModalContainer.parent.removeChild(resultModalContainer);
        }
        resultModalContainer.destroy({ children: true });
        resultModalContainer = null;
    }
}

function getCurrentRemainingTiles(): number {
    const remainingSet = new Set<any>([
        ...tileContainer.children,
        ...holdingArea,
        ...extractedSlots.filter(Boolean)
    ]);
    return remainingSet.size;
}

function showResultModal(opts: {
    type: 'victory' | 'fail';
    title: string;
    subtitle?: string;
    stars?: number;
    stats?: Array<{ label: string; value: string }>;
    primaryText: string;
    primaryColor?: number;
    secondaryText?: string;
    onPrimary: () => void;
    onSecondary?: () => void;
}) {
    closeResultModal();

    const modal = new PIXI.Container();
    resultModalContainer = modal;

    // 半透明遮罩（拦截下层点击）
    const overlay = new PIXI.Graphics();
    overlay.beginFill(0x000000, 0.56);
    overlay.drawRect(0, 0, screenWidth, screenHeight);
    overlay.endFill();
    overlay.interactive = true;
    modal.addChild(overlay);

    const card = new PIXI.Container();
    card.position.set(screenWidth / 2, screenHeight / 2);
    modal.addChild(card);

    const panelW = Math.min(screenWidth * 0.84, 316);
    const hasStats = opts.stats && opts.stats.length > 0;
    const hasStars = opts.type === 'victory' && (opts.stars ?? 0) > 0;
    const hasSecondary = Boolean(opts.secondaryText && opts.onSecondary);
    const panelH =
        (hasStars ? 64 : 18) +
        (opts.subtitle ? 36 : 0) +
        (hasStats ? 86 : 0) +
        (hasSecondary ? 104 : 66) +
        38;

    // 立体暖棕阴影 + 奶油主面板
    const panelBg = new PIXI.Graphics();
    panelBg.beginFill(0x4E342E, 0.34);
    panelBg.drawRoundedRect(-panelW / 2 + 2, -panelH / 2 + 6, panelW, panelH, 24);
    panelBg.endFill();
    panelBg.beginFill(0xFFFDF5);
    panelBg.lineStyle(4, opts.type === 'victory' ? 0x8D6E63 : 0xA1887F);
    panelBg.drawRoundedRect(-panelW / 2, -panelH / 2, panelW, panelH, 24);
    panelBg.endFill();
    panelBg.lineStyle(2, 0xFFE0B2, 0.85);
    panelBg.drawRoundedRect(-panelW / 2 + 7, -panelH / 2 + 7, panelW - 14, panelH - 14, 18);
    card.addChild(panelBg);

    // 顶部木牌标题
    const headerW = 166;
    const headerH = 40;
    const headerBg = new PIXI.Graphics();
    headerBg.beginFill(opts.type === 'victory' ? 0xFF9800 : 0xE57373);
    headerBg.lineStyle(2.5, 0xFFFFFF, 0.96);
    headerBg.drawRoundedRect(-headerW / 2, -panelH / 2 - headerH / 2, headerW, headerH, headerH / 2);
    headerBg.endFill();
    const headerTxt = new PIXI.Text(opts.title, {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 18, fill: '#FFFFFF', fontWeight: 'bold'
    });
    headerTxt.anchor.set(0.5);
    headerTxt.position.set(0, -panelH / 2);
    card.addChild(headerBg, headerTxt);

    let cursorY = -panelH / 2 + 34;

    // 胜利 3 颗 Q 弹金星
    if (hasStars) {
        const starCount = opts.stars || 3;
        const starNodes: PIXI.Text[] = [];
        for (let i = 0; i < 3; i++) {
            const lit = i < starCount;
            const s = new PIXI.Text('★', {
                fontFamily: 'Arial, sans-serif',
                fontSize: i === 1 ? 42 : 34,
                fill: lit ? '#FFD54F' : '#E0D6CC',
                stroke: lit ? '#8D6E63' : '#C8BEB4',
                strokeThickness: 3
            });
            s.anchor.set(0.5);
            s.position.set((i - 1) * 52, cursorY + (i === 1 ? 14 : 20));
            s.scale.set(0.2);
            card.addChild(s);
            starNodes.push(s);
        }
        // 依次弹入
        let elapsed = 0;
        const starAnim = (delta: number) => {
            if (!modal.parent) {
                app.ticker.remove(starAnim);
                return;
            }
            elapsed += delta;
            let done = true;
            starNodes.forEach((node, idx) => {
                const local = elapsed - idx * 5;
                if (local <= 0) {
                    done = false;
                    return;
                }
                if (local < 10) {
                    done = false;
                    const t = local / 10;
                    node.scale.set(0.2 + 0.98 * Math.sin(t * Math.PI * 0.5));
                } else if (local < 15) {
                    done = false;
                    node.scale.set(1.18 - 0.18 * ((local - 10) / 5));
                } else {
                    node.scale.set(1);
                }
            });
            if (done) app.ticker.remove(starAnim);
        };
        app.ticker.add(starAnim);
        cursorY += 56;
    }

    if (opts.subtitle) {
        const subTxt = new PIXI.Text(opts.subtitle, {
            fontFamily: '"PingFang SC", sans-serif',
            fontSize: 15,
            fill: opts.type === 'victory' ? '#5D4037' : '#6D4C41',
            fontWeight: 'bold',
            align: 'center'
        });
        subTxt.anchor.set(0.5);
        subTxt.position.set(0, cursorY + 12);
        card.addChild(subTxt);
        cursorY += 36;
    }

    // 结算数据卡片
    if (hasStats && opts.stats) {
        const statW = panelW - 44;
        const statH = 68;
        const statBg = new PIXI.Graphics();
        statBg.beginFill(0xF5EFE6);
        statBg.lineStyle(1.5, 0xE0D4C3);
        statBg.drawRoundedRect(-statW / 2, cursorY + 4, statW, statH, 14);
        statBg.endFill();
        card.addChild(statBg);

        const colW = statW / opts.stats.length;
        opts.stats.forEach((st, idx) => {
            const cx = -statW / 2 + colW * (idx + 0.5);
            const lbl = new PIXI.Text(st.label, {
                fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#8D6E63', fontWeight: 'bold'
            });
            lbl.anchor.set(0.5);
            lbl.position.set(cx, cursorY + 24);
            const val = new PIXI.Text(st.value, {
                fontFamily: '"Arial Rounded MT Bold", "PingFang SC", sans-serif',
                fontSize: 17,
                fill: '#4E342E',
                fontWeight: '900'
            });
            val.anchor.set(0.5);
            val.position.set(cx, cursorY + 49);
            card.addChild(lbl, val);
        });
        cursorY += 86;
    }

    const createModalBtn = (label: string, color: number, y: number, w: number, h: number, onTap: () => void) => {
        const b = new PIXI.Container();
        b.position.set(0, y);
        const bg = new PIXI.Graphics();
        bg.beginFill(0x000000, 0.16);
        bg.drawRoundedRect(-w / 2, -h / 2 + 4, w, h, h / 2);
        bg.endFill();
        bg.beginFill(color);
        bg.lineStyle(2, 0xFFFFFF, 0.92);
        bg.drawRoundedRect(-w / 2, -h / 2, w, h, h / 2);
        bg.endFill();
        const t = new PIXI.Text(label, {
            fontFamily: '"PingFang SC", sans-serif', fontSize: 16, fill: '#FFFFFF', fontWeight: 'bold'
        });
        t.anchor.set(0.5);
        b.addChild(bg, t);
        b.interactive = true;
        b.buttonMode = true;
        b.on('pointerdown', () => b.scale.set(0.95));
        b.on('pointerupoutside', () => b.scale.set(1));
        b.on('pointerup', (e: any) => {
            if (e && e.stopPropagation) e.stopPropagation();
            b.scale.set(1);
            closeResultModal();
            onTap();
        });
        return b;
    };

    const btnW = panelW - 56;
    const primaryBtn = createModalBtn(
        opts.primaryText,
        opts.primaryColor ?? (opts.type === 'victory' ? 0x66BB6A : 0xFF9800),
        cursorY + 28,
        btnW,
        44,
        opts.onPrimary
    );
    card.addChild(primaryBtn);

    if (hasSecondary && opts.secondaryText && opts.onSecondary) {
        const secBtn = createModalBtn(opts.secondaryText, 0xB0A295, cursorY + 80, btnW, 38, opts.onSecondary);
        card.addChild(secBtn);
    }

    // 卡片整体 Q 弹入场
    card.scale.set(0.7);
    let openAge = 0;
    const openAnim = (delta: number) => {
        if (!modal.parent) {
            app.ticker.remove(openAnim);
            return;
        }
        openAge += delta;
        if (openAge < 9) {
            const t = openAge / 9;
            card.scale.set(0.7 + 0.34 * Math.sin(t * Math.PI * 0.5));
        } else {
            card.scale.set(1);
            app.ticker.remove(openAnim);
        }
    };
    app.ticker.add(openAnim);

    gameContainer.addChild(modal);
}

function getLevelStarCount(lv: number): number {
    if (lv >= (playerData.level || 1)) return 0;
    const saved = playerData.levelStars?.[String(lv)];
    if (typeof saved === 'number' && saved > 0) return Math.min(3, saved);
    return 3; // 兼容老玩家历史已通关关卡默认 3 星
}

function getTotalEarnedStars(): number {
    const maxCleared = Math.max(0, (playerData.level || 1) - 1);
    let total = 0;
    for (let lv = 1; lv <= maxCleared; lv++) {
        total += getLevelStarCount(lv);
    }
    return total;
}

let levelSelectContainer: PIXI.Container | null = null;
function closeLevelSelectModal() {
    if (levelSelectContainer) {
        if (levelSelectContainer.parent) levelSelectContainer.parent.removeChild(levelSelectContainer);
        levelSelectContainer.destroy({ children: true });
        levelSelectContainer = null;
    }
}

function openLevelSelectModal(page?: number) {
    closeLevelSelectModal();
    const PER_PAGE = 20;
    const maxLevel = Math.max(1, playerData.level || 1);
    let currentPage = page ?? Math.floor((maxLevel - 1) / PER_PAGE);

    const modal = new PIXI.Container();
    levelSelectContainer = modal;

    const overlay = new PIXI.Graphics();
    overlay.beginFill(0x000000, 0.55);
    overlay.drawRect(0, 0, screenWidth, screenHeight);
    overlay.endFill();
    overlay.interactive = true;
    overlay.on('pointerup', closeLevelSelectModal);
    modal.addChild(overlay);

    const panelW = Math.min(screenWidth * 0.92, 360);
    const panelH = 496;
    const panelX = (screenWidth - panelW) / 2;
    const panelY = Math.max((sysInfo.safeArea?.top || 0) + 46, (screenHeight - panelH) / 2);

    const panelBg = new PIXI.Graphics();
    panelBg.beginFill(0x4E342E, 0.3);
    panelBg.drawRoundedRect(panelX + 2, panelY + 6, panelW, panelH, 24);
    panelBg.endFill();
    panelBg.beginFill(0xFFFDF5);
    panelBg.lineStyle(4, 0x8D6E63);
    panelBg.drawRoundedRect(panelX, panelY, panelW, panelH, 24);
    panelBg.endFill();
    panelBg.lineStyle(2, 0xFFE0B2, 0.8);
    panelBg.drawRoundedRect(panelX + 8, panelY + 8, panelW - 16, panelH - 16, 18);
    panelBg.interactive = true;
    modal.addChild(panelBg);

    // 顶部标题木牌
    const headerBg = new PIXI.Graphics();
    headerBg.beginFill(0x8D6E63);
    headerBg.lineStyle(2.5, 0xFFFFFF, 0.95);
    headerBg.drawRoundedRect(screenWidth / 2 - 78, panelY - 20, 156, 40, 20);
    headerBg.endFill();
    const headerTxt = new PIXI.Text('关卡选择', {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 18, fill: '#FFFFFF', fontWeight: 'bold'
    });
    headerTxt.anchor.set(0.5);
    headerTxt.position.set(screenWidth / 2, panelY);
    modal.addChild(headerBg, headerTxt);

    // 右上角关闭按钮
    const closeBtn = new PIXI.Container();
    closeBtn.position.set(panelX + panelW - 8, panelY + 8);
    const closeBg = new PIXI.Graphics();
    closeBg.beginFill(0xFF5252);
    closeBg.lineStyle(2.5, 0xFFFFFF);
    closeBg.drawCircle(0, 0, 16);
    closeBg.endFill();
    const closeTxt = new PIXI.Text('×', {
        fontFamily: 'Arial, sans-serif', fontSize: 22, fill: '#FFFFFF', fontWeight: 'bold'
    });
    closeTxt.anchor.set(0.5);
    closeTxt.position.set(0, -1);
    closeBtn.addChild(closeBg, closeTxt);
    closeBtn.interactive = true;
    closeBtn.buttonMode = true;
    closeBtn.on('pointerup', closeLevelSelectModal);
    modal.addChild(closeBtn);

    // 星级宝箱进度条（每 60 星可领取一次奖励，刚好对应 1 整页 20 关满星）
    const STARS_PER_CHEST = 60;
    const chestCard = new PIXI.Container();
    const chestW = panelW - 36;
    const chestH = 54;
    chestCard.position.set(panelX + 18, panelY + 34);
    const chestBg = new PIXI.Graphics();
    chestBg.beginFill(0xF5EFE6);
    chestBg.lineStyle(1.5, 0xE0D4C3);
    chestBg.drawRoundedRect(0, 0, chestW, chestH, 14);
    chestBg.endFill();
    chestCard.addChild(chestBg);

    const totalStars = getTotalEarnedStars();
    const claimed = playerData.starChestClaimed || 0;
    const nextGoal = (claimed + 1) * STARS_PER_CHEST;
    const canClaim = totalStars >= nextGoal;

    const starInfoTxt = new PIXI.Text(`★ 总星数: ${totalStars}   宝箱进度: ${Math.min(totalStars, nextGoal)}/${nextGoal}`, {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#5D4037', fontWeight: 'bold'
    });
    starInfoTxt.position.set(12, 9);
    chestCard.addChild(starInfoTxt);

    const barW = chestW - 110;
    const barTrack = new PIXI.Graphics();
    barTrack.beginFill(0xE0D6CC);
    barTrack.drawRoundedRect(12, 33, barW, 10, 5);
    barTrack.endFill();
    const ratio = Math.min(1, (totalStars - claimed * STARS_PER_CHEST) / STARS_PER_CHEST);
    if (ratio > 0) {
        barTrack.beginFill(canClaim ? 0xFF9800 : 0xFFD54F);
        barTrack.drawRoundedRect(12, 33, Math.max(10, barW * ratio), 10, 5);
        barTrack.endFill();
    }
    chestCard.addChild(barTrack);

    const claimBtn = new PIXI.Container();
    claimBtn.position.set(chestW - 48, chestH / 2);
    const cbBg = new PIXI.Graphics();
    cbBg.beginFill(canClaim ? 0xFF9800 : 0xC8BEB4);
    cbBg.lineStyle(1.5, 0xFFFFFF, 0.9);
    cbBg.drawRoundedRect(-38, -16, 76, 32, 16);
    cbBg.endFill();
    const cbTxt = new PIXI.Text(canClaim ? '领宝箱' : '待解锁', {
        fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#FFFFFF', fontWeight: 'bold'
    });
    cbTxt.anchor.set(0.5);
    claimBtn.addChild(cbBg, cbTxt);
    if (canClaim) {
        claimBtn.interactive = true;
        claimBtn.buttonMode = true;
        claimBtn.on('pointerup', () => {
            playerData.starChestClaimed = (playerData.starChestClaimed || 0) + 1;
            playerData.coins += 80;
            const randIdx = Math.floor(Math.random() * 3);
            const propNames = ['撤回', '移出', '洗牌'];
            if (randIdx === 0) playerData.props.undo++;
            else if (randIdx === 1) playerData.props.extract++;
            else playerData.props.shuffle++;
            savePlayerData('main', undefined, true);
            if (btnUndoGlobal) btnUndoGlobal.updateCount(playerData.props.undo);
            if (btnExtractGlobal) btnExtractGlobal.updateCount(playerData.props.extract);
            if (btnShuffleGlobal) btnShuffleGlobal.updateCount(playerData.props.shuffle);
            if (typeof wx !== 'undefined' && wx.showToast) {
                wx.showToast({ title: `获得 80金币 + ${propNames[randIdx]}×1`, icon: 'none' });
            }
            openLevelSelectModal(currentPage);
        });
    }
    chestCard.addChild(claimBtn);
    modal.addChild(chestCard);

    // 4×5 关卡网格 (每页 20 关)
    const gridStartX = panelX + 20;
    const gridStartY = panelY + 104;
    const cols = 4;
    const gap = 10;
    const cellW = (panelW - 40 - gap * (cols - 1)) / cols;
    const cellH = 58;
    const startLv = currentPage * PER_PAGE + 1;

    for (let i = 0; i < PER_PAGE; i++) {
        const lv = startLv + i;
        const col = i % cols;
        const row = Math.floor(i / cols);
        const cx = gridStartX + col * (cellW + gap);
        const cy = gridStartY + row * (cellH + 10);

        const isCleared = lv < maxLevel;
        const isCurrent = lv === maxLevel;
        const isLocked = lv > maxLevel;

        const cell = new PIXI.Container();
        cell.position.set(cx, cy);

        const bg = new PIXI.Graphics();
        if (isCurrent) {
            bg.beginFill(0xFFF3E0);
            bg.lineStyle(2.5, 0xFF9800);
        } else if (isCleared) {
            bg.beginFill(0xFFFFFF);
            bg.lineStyle(1.5, 0xD7CCC8);
        } else {
            bg.beginFill(0xEDE7DF);
            bg.lineStyle(1.5, 0xD6CEC5);
        }
        bg.drawRoundedRect(0, 0, cellW, cellH, 12);
        bg.endFill();
        cell.addChild(bg);

        const numTxt = new PIXI.Text(`${lv}`, {
            fontFamily: '"Arial Rounded MT Bold", "PingFang SC", sans-serif',
            fontSize: 18,
            fill: isLocked ? '#A19991' : (isCurrent ? '#E65100' : '#4E342E'),
            fontWeight: 'bold'
        });
        numTxt.anchor.set(0.5);
        numTxt.position.set(cellW / 2, isCleared ? 22 : 29);
        cell.addChild(numTxt);

        if (isCleared) {
            const stars = getLevelStarCount(lv);
            const starStr = '★'.repeat(stars) + '☆'.repeat(3 - stars);
            const stTxt = new PIXI.Text(starStr, {
                fontFamily: 'Arial, sans-serif', fontSize: 12, fill: '#FFB300'
            });
            stTxt.anchor.set(0.5);
            stTxt.position.set(cellW / 2, 43);
            cell.addChild(stTxt);
        } else if (isCurrent) {
            const curTag = new PIXI.Text('当前', {
                fontFamily: '"PingFang SC", sans-serif', fontSize: 10, fill: '#FF9800', fontWeight: 'bold'
            });
            curTag.anchor.set(0.5);
            curTag.position.set(cellW / 2, 45);
            cell.addChild(curTag);
        }

        if (!isLocked) {
            cell.interactive = true;
            cell.buttonMode = true;
            cell.on('pointerup', () => {
                closeLevelSelectModal();
                currentGameMode = 'main';
                currentLevel = lv;
                homeContainer.visible = false;
                gameContainer.visible = true;
                updateGlobalBackground(true, currentLevel);
                loadLevel(currentLevel);
            });
        }
        modal.addChild(cell);
    }

    // 底部翻页栏
    const navY = panelY + panelH - 36;
    const makeNavBtn = (label: string, x: number, enabled: boolean, onTap: () => void) => {
        const b = new PIXI.Container();
        b.position.set(x, navY);
        const bg = new PIXI.Graphics();
        bg.beginFill(enabled ? 0x8D6E63 : 0xD6CEC5);
        bg.drawRoundedRect(-38, -15, 76, 30, 15);
        bg.endFill();
        const t = new PIXI.Text(label, {
            fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#FFFFFF', fontWeight: 'bold'
        });
        t.anchor.set(0.5);
        b.addChild(bg, t);
        if (enabled) {
            b.interactive = true;
            b.buttonMode = true;
            b.on('pointerup', onTap);
        }
        return b;
    };

    const pageRangeTxt = new PIXI.Text(`第 ${startLv} - ${startLv + PER_PAGE - 1} 关`, {
        fontFamily: '"PingFang SC", sans-serif',
        fontSize: 13,
        fill: '#5D4037',
        fontWeight: 'bold'
    });
    pageRangeTxt.anchor.set(0.5);
    pageRangeTxt.position.set(screenWidth / 2, navY);

    modal.addChild(
        makeNavBtn('上一页', panelX + 62, currentPage > 0, () => openLevelSelectModal(currentPage - 1)),
        pageRangeTxt,
        makeNavBtn('下一页', panelX + panelW - 62, true, () => openLevelSelectModal(currentPage + 1))
    );

    homeContainer.addChild(modal);
}

function handleLevelVictory() {
    if (gameTimerInterval) clearInterval(gameTimerInterval);

    setTimeout(() => {
        if (currentGameMode === 'main') {
            const clearedLevel = currentLevel;
            const earnedStars = levelRevived ? 2 : 3;
            const isFirstClear = clearedLevel >= (playerData.level || 1);
            if (!playerData.levelStars) playerData.levelStars = {};
            playerData.levelStars[String(clearedLevel)] = Math.max(playerData.levelStars[String(clearedLevel)] || 0, earnedStars);
            const bonusCoins = isFirstClear ? 20 : 0;
            if (bonusCoins > 0) playerData.coins += bonusCoins;
            currentLevel++;
            playerData.level = Math.max(playerData.level || 1, currentLevel);
            savePlayerData('main', undefined, true);
            const elapsedSec = Math.max(0, Math.floor((Date.now() - levelStartTime) / 1000));
            const mm = Math.floor(elapsedSec / 60).toString().padStart(2, '0');
            const ss = (elapsedSec % 60).toString().padStart(2, '0');
            showResultModal({
                type: 'victory',
                title: `第 ${clearedLevel} 关通关`,
                stars: earnedStars,
                stats: [
                    { label: '通关用时', value: `${mm}:${ss}` },
                    { label: '最高连击', value: levelMaxCombo >= 2 ? `×${levelMaxCombo}` : '×1' },
                    { label: '奖励', value: bonusCoins > 0 ? `+${bonusCoins}` : '已领' }
                ],
                primaryText: `进入第 ${currentLevel} 关`,
                primaryColor: 0x66BB6A,
                secondaryText: earnedStars < 3 ? '重玩本关' : undefined,
                onPrimary: () => loadLevel(currentLevel),
                onSecondary: earnedStars < 3 ? () => {
                    currentLevel = clearedLevel;
                    loadLevel(clearedLevel);
                } : undefined
            });
        } else {
            playerData.coins += 100;
            savePlayerData('daily', gameTimeSeconds, true);

            if (typeof wx !== 'undefined' && wx.setUserCloudStorage) {
                wx.setUserCloudStorage({
                    KVDataList: [{ key: `daily_score_${getTodayString()}`, value: gameTimeSeconds.toString() }]
                });
            }

            const m = Math.floor(gameTimeSeconds / 60).toString().padStart(2, '0');
            const s = (gameTimeSeconds % 60).toString().padStart(2, '0');
            showResultModal({
                type: 'victory',
                title: '擂台通关！',
                stars: 3,
                stats: [
                    { label: '通关用时', value: `${m}:${s}` },
                    { label: '最高连击', value: levelMaxCombo >= 2 ? `×${levelMaxCombo}` : '×1' },
                    { label: '奖励', value: '+100' }
                ],
                primaryText: '炫耀一下',
                primaryColor: 0xFFA726,
                secondaryText: '返回首页',
                onPrimary: () => {
                    if (typeof wx !== 'undefined' && wx.shareAppMessage) {
                        wx.shareAppMessage({
                            title: `我用时${m}分${s}秒通关了今天的魔鬼擂台，不服来战！`
                        });
                    }
                    gameContainer.visible = false;
                    homeContainer.visible = true;
                    updateGlobalBackground(false);
                },
                onSecondary: () => {
                    gameContainer.visible = false;
                    homeContainer.visible = true;
                    updateGlobalBackground(false);
                }
            });
        }
    }, 320);
}

function handleSlotFullFailure() {
    const pauseTime = Date.now();
    if (gameTimerInterval) clearInterval(gameTimerInterval);
    if (wx.vibrateLong) wx.vibrateLong();

    const emptySlotIndices: number[] = [];
    for (let i = 0; i < extractedSlots.length; i++) {
        if (!extractedSlots[i]) emptySlotIndices.push(i);
    }
    const rem = getCurrentRemainingTiles();
    const failSubtitle =
        rem > 0 && rem <= 15
            ? `只差 ${rem} 块就过关啦！`
            : rem > 15 && rem <= 45
                ? `还剩 ${rem} 块，再坚持一下！`
                : '暂存区已满，移出3张继续？';

    if (emptySlotIndices.length > 0) {
        showResultModal({
            type: 'fail',
            title: '挑战失败',
            subtitle: failSubtitle,
            primaryText: '看视频复活 (移出3张)',
            primaryColor: 0x66BB6A,
            secondaryText: '重新挑战',
            onPrimary: () => {
                checkAndWatchAd(() => {
                    levelRevived = true;
                    playerData.props.extract++;
                    performExtract();

                    if (currentGameMode === 'daily') {
                        gameStartTime += (Date.now() - pauseTime);
                        gameTimerInterval = setInterval(() => {
                            gameTimeSeconds = Math.floor((Date.now() - gameStartTime) / 1000);
                            const m = Math.floor(gameTimeSeconds / 60).toString().padStart(2, '0');
                            const s = (gameTimeSeconds % 60).toString().padStart(2, '0');
                            if (dailyTimerText) dailyTimerText.text = `${m}:${s}`;
                        }, 1000);
                    }

                    if (typeof wx !== 'undefined') {
                        wx.showToast({ title: '复活成功！', icon: 'success' });
                    }
                }, () => {
                    setTimeout(() => checkMatch(), 500);
                });
            },
            onSecondary: () => loadLevel(currentGameMode === 'daily' ? -1 : currentLevel)
        });
    } else {
        showResultModal({
            type: 'fail',
            title: '挑战失败',
            subtitle: rem > 0 ? `仅剩 ${rem} 块，移出区也已满` : '暂存区已满',
            primaryText: '重新挑战',
            primaryColor: 0xFF9800,
            onPrimary: () => loadLevel(currentGameMode === 'daily' ? -1 : currentLevel)
        });
    }
}

function createPropButton(name: string, icon: string, x: number, count?: number, iconTex?: PIXI.Texture) {
    const btn = new PIXI.Container() as any;
    btn.x = x;
    const w = 82;
    const h = 42;

    const bg = new PIXI.Graphics();
    // 轻盈磨砂玻璃胶囊（与原版棋盘风格完全统一）
    bg.beginFill(0xFFFFFF, 0.46);
    bg.lineStyle(2, 0xFFFFFF, 0.88);
    bg.drawRoundedRect(-w / 2, -h / 2, w, h, h / 2);
    bg.endFill();
    btn.addChild(bg);

    if (iconTex) {
        const iconSprite = new PIXI.Sprite(iconTex);
        iconSprite.anchor.set(0.5);
        iconSprite.width = 24;
        iconSprite.height = 24;
        iconSprite.position.set(-18, 0);
        btn.addChild(iconSprite);

        const label = new PIXI.Text(name, {
            fontFamily: '"PingFang SC", sans-serif', fontSize: 12, fill: '#3E2723', fontWeight: 'bold'
        });
        label.anchor.set(0.5);
        label.position.set(13, 0);
        btn.addChild(label);
    } else {
        const iconText = new PIXI.Text(icon, { fontSize: 16 });
        iconText.anchor.set(0.5);
        iconText.position.set(-16, 0);

        const label = new PIXI.Text(name, {
            fontFamily: '"PingFang SC", sans-serif', fontSize: 13, fill: '#3E2723', fontWeight: 'bold'
        });
        label.anchor.set(0.5);
        label.position.set(icon ? 12 : 0, 0);
        btn.addChild(iconText, label);
    }

    if (count !== undefined) {
        const badgeBg = new PIXI.Graphics();
        const badgeX = w / 2 - 4;
        const badgeY = -h / 2 + 2;
        badgeBg.position.set(badgeX, badgeY);

        const countText = new PIXI.Text('', {
            fontFamily: 'Arial, sans-serif', fontSize: 10, fill: '#FFFFFF', fontWeight: 'bold'
        });
        countText.anchor.set(0.5);
        countText.position.set(badgeX, badgeY);

        btn.addChild(badgeBg, countText);

        btn.updateCount = (newCount: number) => {
            badgeBg.clear();
            const isEmpty = newCount <= 0;
            badgeBg.beginFill(isEmpty ? 0x66BB6A : 0xFF7043);
            badgeBg.lineStyle(1.8, 0xFFFFFF, 0.95);
            badgeBg.drawCircle(0, 0, 10);
            badgeBg.endFill();
            countText.text = isEmpty ? '+' : (newCount > 99 ? '99+' : newCount.toString());
            badgeBg.visible = true;
            countText.visible = true;
        };
        btn.updateCount(count);
    }

    btn.interactive = true;
    btn.buttonMode = true;

    const press = () => btn.scale.set(0.9);
    const release = () => btn.scale.set(1);

    btn.on('pointerdown', press);
    btn.on('touchstart', press);
    btn.on('pointerup', release);
    btn.on('touchend', release);
    btn.on('pointerupoutside', release);
    btn.on('touchendoutside', release);

    return btn;
}

function watchAdToGetProp(propKey: 'undo' | 'extract' | 'shuffle') {
    wx.showModal({
        title: '道具不足',
        content: '观看视频广告，免费获取 1 个道具？',
        confirmText: '看广告',
        cancelText: '取消',
        success: (res: any) => {
            if (res.confirm) {
                checkAndWatchAd(() => {
                    playerData.props[propKey]++;
                    savePlayerData();

                    if (propKey === 'undo' && btnUndoGlobal) btnUndoGlobal.updateCount(playerData.props.undo);
                    if (propKey === 'extract' && btnExtractGlobal) btnExtractGlobal.updateCount(playerData.props.extract);
                    if (propKey === 'shuffle' && btnShuffleGlobal) btnShuffleGlobal.updateCount(playerData.props.shuffle);

                    const propNames = { undo: '撤回', extract: '移出', shuffle: '洗牌' };
                    if (typeof wx !== 'undefined') {
                        wx.showToast({ title: `获得${propNames[propKey]}道具 x1`, icon: 'success' });
                    }
                });
            } else {
                wx.showModal({
                    title: '不想看广告？',
                    content: '前往商店用金币购买？',
                    success: (res2: any) => {
                        if (res2.confirm) {
                            openShopScreen('props', 'coins');
                        }
                    }
                });
            }
        }
    });
}

function performUndo() {
    const now = Date.now();
    if (now - lastGlobalBtnClickTime < 500) return;
    lastGlobalBtnClickTime = now;

    if (moveHistory.length > 0) {
        if (playerData.props.undo <= 0) {
            watchAdToGetProp('undo');
            return;
        }
        playerData.props.undo--;
        savePlayerData();
        if (btnUndoGlobal) btnUndoGlobal.updateCount(playerData.props.undo);

        const record = moveHistory.pop()!;
        const tile = record.tile;
        const index = holdingArea.indexOf(tile);
        if (index !== -1) {
            holdingArea.splice(index, 1);

            if (record.source === 'extracted') {
                extractedSlots[record.slotIndex!] = tile;
                tileContainer.addChild(tile);
                tile.tileState = 'grid';

                const extractWidth = 3 * SLOT_STEP + 12;
                const extractStartX = screenWidth / 2 - extractWidth / 2 + 6 + SLOT_STEP / 2;
                const extractStartY = screenHeight * 0.15 + 16 + SLOT_BG_HEIGHT / 2;

                tile.x = extractStartX + record.slotIndex! * SLOT_STEP;
                tile.y = extractStartY + TILE_SLOT_OFFSET_Y;
                tile.zIndex = 999999;
            } else {
                // 恢复盲盒状态
                if ((tile.tileData as any).wasBlind) {
                    tile.tileData.isBlind = true;
                    (tile.tileData as any).wasBlind = false;
                    const patternNode = tile.getChildByName('patternNode');
                    if (patternNode) tile.removeChild(patternNode);
                    const qSprite = createBlindQuestionNode(getTilePatternOffsetY(playerData.equipped.tile));

                    // 将 qSprite 插入到 bg 之后，darkOverlay 之前
                    const bgNode = tile.getChildByName('bg');
                    const bgIndex = bgNode ? tile.getChildIndex(bgNode) : 0;
                    tile.addChildAt(qSprite, bgIndex + 1);
                }

                tileContainer.addChild(tile);
                tile.tileState = 'grid';
                tile.scale.set(1); // 恢复原大小
                tile.x = tile.tileData.renderX!;
                tile.y = tile.tileData.renderY!;
                tile.zIndex = tile.tileData.z * 10000 + tile.tileData.y * 100 + tile.tileData.x;
            }
            updateTileStates();
        }
    } else {
        wx.showToast({ title: '无法撤销', icon: 'none' });
    }
}

function performExtract() {
    const now = Date.now();
    if (now - lastGlobalBtnClickTime < 500) return;
    lastGlobalBtnClickTime = now;

    if (holdingArea.length === 0) {
        wx.showToast({ title: '暂存区为空', icon: 'none' });
        return;
    }

    if (playerData.props.extract <= 0) {
        watchAdToGetProp('extract');
        return;
    }

    const emptySlotIndices: number[] = [];
    for (let i = 0; i < extractedSlots.length; i++) {
        if (!extractedSlots[i]) emptySlotIndices.push(i);
    }

    if (emptySlotIndices.length === 0) {
        wx.showToast({ title: '移出区已满，请先消耗', icon: 'none' });
        return;
    }

    playerData.props.extract--;
    savePlayerData();
    if (btnExtractGlobal) btnExtractGlobal.updateCount(playerData.props.extract);

    const countToExtract = Math.min(3, holdingArea.length, emptySlotIndices.length);
    const toExtract = holdingArea.splice(0, countToExtract);

    const extractWidth = 3 * SLOT_STEP + 12;
    const extractStartX = screenWidth / 2 - extractWidth / 2 + 6 + SLOT_STEP / 2;
    const extractStartY = screenHeight * 0.15 + 16 + SLOT_BG_HEIGHT / 2;

    toExtract.forEach((t, idx) => {
        const slotIndex = emptySlotIndices[idx];
        extractedSlots[slotIndex] = t;

        tileContainer.addChild(t);
        t.tileState = 'grid';

        // 提取到移出区时，保持原有的 tileData 不变，以便撤回时能恢复位置
        t.x = extractStartX + slotIndex * SLOT_STEP;
        t.y = extractStartY + TILE_SLOT_OFFSET_Y;
        t.scale.set(DOCK_TILE_SCALE);
        t.zIndex = 999999;

        t.interactive = true;
    });
    updateTileStates();
    moveHistory.length = 0; // 提取后重置历史
}

function performShuffle() {
    const now = Date.now();
    if (now - lastGlobalBtnClickTime < 500) return;
    lastGlobalBtnClickTime = now;

    if (playerData.props.shuffle <= 0) {
        watchAdToGetProp('shuffle');
        return;
    }

    const activeTiles = (tileContainer.children as GameTile[]).filter(t => !extractedSlots.includes(t));
    if (activeTiles.length === 0) {
        wx.showToast({ title: '棋盘上没有可洗牌的方块', icon: 'none' });
        return;
    }

    playerData.props.shuffle--;
    savePlayerData();
    if (btnShuffleGlobal) btnShuffleGlobal.updateCount(playerData.props.shuffle);

    const types = activeTiles.map(t => t.tileType);
    for (let i = types.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [types[i], types[j]] = [types[j], types[i]];
    }

    const equippedEmoji = SHOP_ITEMS.emojis.find((e: any) => e.id === playerData.equipped.emoji) || SHOP_ITEMS.emojis[0];
    const texList = (equippedEmoji.textures && equippedEmoji.textures.length > 0) ? equippedEmoji.textures : fruitTextures;

    activeTiles.forEach((t, idx) => {
        t.tileType = types[idx];
        t.tileData.type = types[idx]; // 必须同步更新 tileData 里的 type，否则盲盒翻开时会显示错误的图案
        if (t.tileData.isBlind) return;
        const tex = texList[t.tileType % texList.length];
        const patternNode = t.getChildByName('patternNode') as PIXI.Sprite;
        if (patternNode && patternNode instanceof PIXI.Sprite) {
            patternNode.texture = tex;
            const maxDimension = Math.max(tex.width, tex.height);
            if (maxDimension > 0) {
                patternNode.scale.set((TILE_SIZE * 0.78) / maxDimension);
            }
        }
    });

    wx.showToast({ title: '洗牌成功', icon: 'none' });
}

// ================= 启动逻辑 =================
const loadingContainer = new PIXI.Container();
app.stage.addChild(loadingContainer);

const loadingBg = new PIXI.Graphics();
// Draw a soft vertical gradient from sky blue to light cyan
const steps = 40;
for (let i = 0; i < steps; i++) {
    const ratio = i / steps;
    const r = Math.round(0x87 + (0xE0 - 0x87) * ratio);
    const g = Math.round(0xCE + (0xFF - 0xCE) * ratio);
    const b = Math.round(0xFA + (0xFF - 0xFA) * ratio);
    const color = (r << 16) | (g << 8) | b;
    loadingBg.beginFill(color);
    loadingBg.drawRect(0, (i / steps) * screenHeight, screenWidth, (screenHeight / steps) + 2);
    loadingBg.endFill();
}
loadingContainer.addChild(loadingBg);

// Add some soft decorative floating clouds (circles)
const decorContainer = new PIXI.Container();
const decorCircles: { sprite: PIXI.Graphics, phase: number, speed: number }[] = [];
for (let i = 0; i < 6; i++) {
    const circle = new PIXI.Graphics();
    circle.beginFill(0xFFFFFF, 0.3 + Math.random() * 0.3); // Semi-transparent white
    circle.drawCircle(0, 0, 40 + Math.random() * 60);
    circle.endFill();
    circle.x = Math.random() * screenWidth;
    circle.y = Math.random() * screenHeight;
    decorContainer.addChild(circle);
    decorCircles.push({ sprite: circle, phase: Math.random() * Math.PI * 2, speed: 0.005 + Math.random() * 0.01 });
}
loadingContainer.addChild(decorContainer);

// Premium Multi-Layered Candy Logo (Imported from home screen logic)
const logoObjs = createPremiumLogoContainer();
const logoContainer = logoObjs.titleContainer;
logoContainer.position.set(screenWidth / 2, screenHeight * 0.2);

const maxLogoWidth = screenWidth * 0.85;
const currentLogoWidth = 130 * 2 + 70 + 24;
const targetLogoScale = currentLogoWidth > maxLogoWidth ? maxLogoWidth / currentLogoWidth : 1;
logoContainer.scale.set(targetLogoScale);

loadingContainer.addChild(logoContainer);

// Center illustration
const loadingArtTexture = PIXI.Texture.from(loadingArtBase64);
const loadingArtSprite = new PIXI.Sprite(loadingArtTexture);
loadingArtSprite.anchor.set(0.5);
// Scale logic will wait for texture to load
loadingArtSprite.position.set(screenWidth / 2, screenHeight * 0.45);
loadingContainer.addChild(loadingArtSprite);

// Dynamic animation for the loading art
let baseScale = 0;
if (loadingArtTexture.valid) {
    baseScale = (screenWidth * 0.6) / loadingArtTexture.frame.width;
    loadingArtSprite.scale.set(baseScale);
} else {
    loadingArtSprite.visible = false;
    loadingArtTexture.baseTexture.once('loaded', () => {
        baseScale = (screenWidth * 0.6) / loadingArtTexture.frame.width;
        loadingArtSprite.scale.set(baseScale);
        loadingArtSprite.visible = true;
    });
}
const baseY = screenHeight * 0.45;
let animTime = 0;
const floatAnimation = (delta: number) => {
    animTime += delta * 0.05;

    // Animate illustration (subtle breathing bounce)
    loadingArtSprite.y = baseY + Math.sin(animTime) * 6;
    const currentScale = baseScale * (1 + Math.cos(animTime * 1.5) * 0.03);
    loadingArtSprite.scale.set(currentScale);

    // Animate premium logo (reusing home screen logic)
    updatePremiumLogoAnimation(logoObjs, animTime * 1.5, targetLogoScale);

    // Animate background clouds
    decorCircles.forEach(cloud => {
        cloud.sprite.x += Math.cos(animTime * 0.2 + cloud.phase) * 0.5;
        cloud.sprite.y += Math.sin(animTime * 0.3 + cloud.phase) * 0.3;
        cloud.sprite.alpha = 0.5 + Math.sin(animTime * 0.5 + cloud.phase) * 0.2;
    });
};
app.ticker.add(floatAnimation);

// Progress Bar
const barWidth = screenWidth * 0.7; // Slightly shorter for elegance
const barHeight = 24;

const progressBg = new PIXI.Graphics();
// Clean semi-transparent dark pill background
progressBg.beginFill(0x000000, 0.2);
progressBg.drawRoundedRect(-barWidth / 2, 0, barWidth, barHeight, barHeight / 2);
progressBg.endFill();
// Subtle outer white stroke for premium feel
progressBg.lineStyle(3, 0xFFFFFF, 0.9);
progressBg.drawRoundedRect(-barWidth / 2, 0, barWidth, barHeight, barHeight / 2);
progressBg.position.set(screenWidth / 2, screenHeight * 0.75);

const progressBar = new PIXI.Graphics();
progressBar.position.set(screenWidth / 2, screenHeight * 0.75);

loadingContainer.addChild(progressBg, progressBar);

const loadingSubText = new PIXI.Text('正在准备精彩关卡...', {
    fontFamily: '"PingFang SC", "Microsoft YaHei", sans-serif',
    fontSize: 16,
    fill: '#FFFFFF', // Clean white
    fontWeight: 'bold',
    dropShadow: true,
    dropShadowColor: '#000000',
    dropShadowDistance: 2,
    dropShadowBlur: 4,
    dropShadowAlpha: 0.3
});
loadingSubText.anchor.set(0.5);
loadingSubText.position.set(screenWidth / 2, screenHeight * 0.75 + 40);
loadingContainer.addChild(loadingSubText);

const advisoryText = new PIXI.Text('《健康游戏忠告》\n抵制不良游戏，拒绝盗版游戏。注意自我保护，谨防受骗上当。\n适度游戏益脑，沉迷游戏伤身。合理安排时间，享受健康生活。', {
    fontFamily: '"PingFang SC"',
    fontSize: 10,
    fill: '#999999',
    align: 'center',
    lineHeight: 16
});
advisoryText.anchor.set(0.5, 1);
advisoryText.position.set(screenWidth / 2, screenHeight - 40);
loadingContainer.addChild(advisoryText);

const basesToLoad = [
    loadingArtTexture.baseTexture,
    homeBgTexture.baseTexture,
    themeTextures[0].baseTexture,
    ...Object.values(tileSkinTextures).map(t => t.baseTexture),
    fruitBase,
    fruitBase2,
    shopIconBase,
    homeIconBase,
    vfxIconBase,
    restartIconTex.baseTexture,
    lockIconTex.baseTexture,
    coinIconTex.baseTexture
];

const uniqueBases = Array.from(new Set(basesToLoad));
// 总加载项 = 主包核心素材项 + 3 个扩展分包 (subThemeAssets, subMediaAssets, subMediaExtra)
const totalLoadingSteps = uniqueBases.length + 3;
let loadedCount = 0;
let subThemeLoaded = false;
let subMediaLoaded = false;
let subExtraMediaLoaded = false;
const MIN_LOADING_TIME = 0; // No artificial delay
const loadingStartTime = Date.now();

function updateProgressBar() {
    let assetsProgress = loadedCount / totalLoadingSteps;
    let dataProgress = isUserDataLoaded ? 1.0 : 0.0;
    const progressRatio = (assetsProgress * 0.9) + (dataProgress * 0.1);

    progressBar.clear();
    if (progressRatio > 0.02) {
        const padding = 3;
        let innerW = Math.max(barHeight - padding * 2, (barWidth - padding * 2) * progressRatio);
        const innerH = barHeight - padding * 2;
        const startX = -barWidth / 2 + padding;
        const startY = padding;

        // Single vibrant, beautiful amber pill
        progressBar.beginFill(0xFFC107); // Vibrant bright amber/yellow
        progressBar.drawRoundedRect(startX, startY, innerW, innerH, innerH / 2);
        progressBar.endFill();
    }
}

function checkLoadingComplete() {
    loadedCount++;
    updateProgressBar();

    if (loadedCount >= totalLoadingSteps) {
        assetsLoaded = true;
    }
    if (typeof checkAllReady === 'function') {
        checkAllReady();
    }
}

let assetsLoaded = false;
let isGameInitialized = false;
function checkAllReady() {
    updateProgressBar();
    if (assetsLoaded && subThemeLoaded && subMediaLoaded && subExtraMediaLoaded) {
        if (isGameInitialized) return;
        isGameInitialized = true;
        loadingSubText.text = '准备进入游戏...';
        const timeElapsed = Date.now() - loadingStartTime;
        const delay = Math.max(0, MIN_LOADING_TIME - timeElapsed);

        setTimeout(() => {
            app.ticker.remove(floatAnimation);
            app.stage.removeChild(loadingContainer);
            loadingContainer.destroy({ children: true });

            initHomeScreen();
            initGameScreen();
            updateGlobalBackground(false);

            const today = getOffsetDateInfo(0).key.replace('daily_score_', '');
            if (playerData.dailyShareDate !== today && playerData.lastDailySharePopupDate !== today) {
                playerData.lastDailySharePopupDate = today;
                savePlayerData();

                // 加一个 500ms 的延迟，让玩家先看清主界面，弹窗显得没那么突兀
                setTimeout(() => {
                    dailyShareContainer.visible = true;
                }, 500);
            }
        }, delay);
    }
}

uniqueBases.forEach(base => {
    if (base.valid) {
        checkLoadingComplete();
    } else {
        base.once('loaded', checkLoadingComplete);
        base.once('error', checkLoadingComplete);
    }
});

// 兜底保护：即使极端网络或切后台导致分包/材质回调异常中断，4秒后强制唤醒游戏，保障秒开体验
setTimeout(() => {
    if (!isGameInitialized) {
        console.warn('[Loading] 触发加载保护超时，强制进入游戏');
        assetsLoaded = true;
        subThemeLoaded = true;
        subMediaLoaded = true;
        subExtraMediaLoaded = true;
        checkAllReady();
    }
}, 4000);

// 异步加载分包资源，并在就绪后注入对应材质
if (typeof wx !== 'undefined' && wx.loadSubpackage) {
    wx.loadSubpackage({
        name: 'subThemeAssets',
        success: () => {
            console.log('[Subpackage] subThemeAssets 就绪');
            loadThemeAssets();
            subThemeLoaded = true;
            checkLoadingComplete();
        },
        fail: (err: any) => {
            console.error('[Subpackage] subThemeAssets 加载失败:', err);
            subThemeLoaded = true;
            checkLoadingComplete();
        },
        complete: () => { }
    });

    wx.loadSubpackage({
        name: 'subMediaAssets',
        success: () => {
            console.log('[Subpackage] subMediaAssets 就绪');
            loadMediaAssets();
            subMediaLoaded = true;
            checkLoadingComplete();
        },
        fail: (err: any) => {
            console.error('[Subpackage] subMediaAssets 加载失败:', err);
            subMediaLoaded = true;
            checkLoadingComplete();
        },
        complete: () => { }
    });

    wx.loadSubpackage({
        name: 'subMediaExtra',
        success: () => {
            console.log('[Subpackage] subMediaExtra 就绪');
            loadExtraMediaAssets();
            subExtraMediaLoaded = true;
            checkLoadingComplete();
        },
        fail: (err: any) => {
            console.error('[Subpackage] subMediaExtra 加载失败:', err);
            subExtraMediaLoaded = true;
            checkLoadingComplete();
        },
        complete: () => { }
    });
} else {
    loadThemeAssets();
    loadMediaAssets();
    loadExtraMediaAssets();
    subThemeLoaded = true;
    subMediaLoaded = true;
    subExtraMediaLoaded = true;
    checkLoadingComplete();
    checkLoadingComplete();
    checkLoadingComplete();
}
