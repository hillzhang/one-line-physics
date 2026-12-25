declare const wx: any;

export interface PlayerData {
    coins: number;
    unlocked: { tiles: string[]; emojis: string[]; bgs: string[]; vfx: string[]; };
    equipped: { tile: string; emoji: string; bg: string; vfx: string; };
    props: { undo: number; extract: number; shuffle: number; };
    level: number;
    checkInDate: string; // "YYYY-MM-DD"
    gameClubDate: string; // "YYYY-MM-DD"
    checkInStreak: number;
    dailyShareDate?: string;
    adDate?: string;
    adCount?: number;
    shareDate?: string;
    shareCount?: number;
    lastDailySharePopupDate?: string;
    settings: { bgm: boolean; sfx: boolean; vibration: boolean; nickname?: string; dailyShareDate?: string; };
    unlockedItems: string[];
    levelStars?: Record<string, number>;
    starChestClaimed?: number;
    lastUpdated: number;
}

export interface GlobalRankEntry {
    rank: number;
    nickname: string;
    level: number;
    isMe: boolean;
    isBot?: boolean;
}

export interface GlobalRankResponse {
    ok: boolean;
    minLevel?: number;
    totalPlayers: number;
    list: GlobalRankEntry[];
    me: {
        rank: number | null;
        nickname: string;
        level: number;
        gapToPrev?: number | null;
        needToQualify?: number;
    } | null;
}

const CLOUD_API_BASE = 'https://game.infunkids.cn';
const GAME_ID = 'one-line-physics';
const TOKEN_KEY = 'one_line_physics_cloud_token';

function unionArrays(a: any, b: any): string[] {
    const arrA = Array.isArray(a) ? a : [];
    const arrB = Array.isArray(b) ? b : [];
    return Array.from(new Set([...arrA, ...arrB]));
}

function ensureDefaultUnlocked(data: PlayerData): void {
    if (!data.unlocked.bgs.includes('auto')) data.unlocked.bgs.push('auto');
    if (!data.unlocked.bgs.includes('bg6')) data.unlocked.bgs.push('bg6');
    if (!data.unlocked.bgs.includes('bg7')) data.unlocked.bgs.push('bg7');
    if (!data.unlocked.tiles.includes('default')) data.unlocked.tiles.push('default');
    if (!data.unlocked.emojis.includes('default')) data.unlocked.emojis.push('default');
    if (!data.unlocked.vfx.includes('default')) data.unlocked.vfx.push('default');
}

function normalizePlayerData(raw: any, defaultData: PlayerData): PlayerData {
    const src = raw && typeof raw === 'object' ? raw : {};
    const normalized: PlayerData = {
        ...defaultData,
        ...src,
        coins: typeof src.coins === 'number' && !isNaN(src.coins) ? src.coins : defaultData.coins,
        level: typeof src.level === 'number' && !isNaN(src.level) && src.level > 0 ? src.level : 1,
        unlocked: {
            tiles: Array.isArray(src.unlocked?.tiles) ? [...src.unlocked.tiles] : [...defaultData.unlocked.tiles],
            emojis: Array.isArray(src.unlocked?.emojis) ? [...src.unlocked.emojis] : [...defaultData.unlocked.emojis],
            bgs: Array.isArray(src.unlocked?.bgs) ? [...src.unlocked.bgs] : [...defaultData.unlocked.bgs],
            vfx: Array.isArray(src.unlocked?.vfx) ? [...src.unlocked.vfx] : [...defaultData.unlocked.vfx],
        },
        equipped: {
            tile: src.equipped?.tile || defaultData.equipped.tile,
            emoji: src.equipped?.emoji || defaultData.equipped.emoji,
            bg: src.equipped?.bg || defaultData.equipped.bg,
            vfx: src.equipped?.vfx || defaultData.equipped.vfx,
        },
        props: {
            undo: typeof src.props?.undo === 'number' ? src.props.undo : defaultData.props.undo,
            extract: typeof src.props?.extract === 'number' ? src.props.extract : defaultData.props.extract,
            shuffle: typeof src.props?.shuffle === 'number' ? src.props.shuffle : defaultData.props.shuffle,
        },
        settings: {
            ...defaultData.settings,
            ...(src.settings || {}),
        },
        unlockedItems: Array.isArray(src.unlockedItems) ? [...src.unlockedItems] : [],
        levelStars: src.levelStars && typeof src.levelStars === 'object' ? { ...src.levelStars } : {},
        starChestClaimed: typeof src.starChestClaimed === 'number' && !isNaN(src.starChestClaimed) && src.starChestClaimed >= 0 ? Math.floor(src.starChestClaimed) : 0,
        lastUpdated: typeof src.lastUpdated === 'number' && !isNaN(src.lastUpdated) ? src.lastUpdated : 0,
    };
    if (!normalized.dailyShareDate && src.settings?.dailyShareDate) {
        normalized.dailyShareDate = src.settings.dailyShareDate;
    }
    ensureDefaultUnlocked(normalized);
    return normalized;
}

class CloudSaveManager {
    private token: string | null = null;
    private pushTimer: any = null;
    private isSyncing = false;
    private pendingFlush = false;
    private dirty = false;
    private snapshotGetter: (() => PlayerData) | null = null;

    public async init(
        getLocalSnapshot: () => PlayerData,
        defaultData: PlayerData,
        onMerged: (merged: PlayerData) => void
    ): Promise<void> {
        this.snapshotGetter = getLocalSnapshot;
        if (typeof wx === 'undefined' || !wx.request) return;

        try {
            try {
                this.token = wx.getStorageSync(TOKEN_KEY) || null;
            } catch {
                this.token = null;
            }

            if (!this.token) {
                this.token = await this.loginWithWx();
                if (this.token) {
                    try { wx.setStorageSync(TOKEN_KEY, this.token); } catch { }
                }
            }
            if (!this.token) {
                this.dirty = true;
                return;
            }

            let res = await this.request('GET', '/api/save');
            if (res.statusCode === 401) {
                this.token = await this.loginWithWx();
                if (this.token) {
                    try { wx.setStorageSync(TOKEN_KEY, this.token); } catch { }
                    res = await this.request('GET', '/api/save');
                }
            }

            if (res.statusCode === 200 && res.data?.ok) {
                const cloudRaw = res.data.data;
                const cloudUpdatedAt = Number(res.data.updatedAt || 0);
                const localSnapshot = getLocalSnapshot();
                const localUpdatedAt = localSnapshot.lastUpdated || 0;

                if (cloudRaw && typeof cloudRaw === 'object') {
                    const { merged, localChanged, needPushCloud } = this.mergeCloudIntoLocal(
                        localSnapshot,
                        cloudRaw,
                        cloudUpdatedAt,
                        localUpdatedAt,
                        defaultData
                    );

                    if (localChanged) {
                        onMerged(merged);
                    }
                    if (needPushCloud || this.dirty) {
                        await this.flush(merged);
                    }
                } else {
                    // 云端暂无存档，立即将本地存档备份上去
                    await this.flush(localSnapshot);
                }
            } else {
                this.dirty = true;
            }
        } catch (err) {
            this.dirty = true;
            console.warn('[CloudSave] 启动同步跳过(离线或服务暂不可用):', err);
        }
    }

    public schedulePush(getSnapshot: () => PlayerData): void {
        this.snapshotGetter = getSnapshot;
        this.dirty = true;
        if (typeof wx === 'undefined' || !wx.request) return;
        if (this.pushTimer) clearTimeout(this.pushTimer);
        this.pushTimer = setTimeout(() => {
            this.pushTimer = null;
            this.flush();
        }, 3000);
    }

    public async flush(explicitSnapshot?: PlayerData): Promise<void> {
        if (typeof wx === 'undefined' || !wx.request) return;
        if (this.pushTimer) {
            clearTimeout(this.pushTimer);
            this.pushTimer = null;
        }
        if (this.isSyncing) {
            this.pendingFlush = true;
            return;
        }

        const snapshot = explicitSnapshot || (this.snapshotGetter ? this.snapshotGetter() : null);
        if (!snapshot) return;

        this.isSyncing = true;
        this.dirty = false;

        try {
            if (!this.token) {
                this.token = await this.loginWithWx();
                if (this.token) {
                    try { wx.setStorageSync(TOKEN_KEY, this.token); } catch { }
                } else {
                    this.dirty = true;
                    return;
                }
            }

            const payload = {
                gameId: GAME_ID,
                data: snapshot,
                updatedAt: snapshot.lastUpdated || Date.now(),
            };
            let res = await this.request('POST', '/api/save', payload);
            if (res.statusCode === 401) {
                this.token = await this.loginWithWx();
                if (this.token) {
                    try { wx.setStorageSync(TOKEN_KEY, this.token); } catch { }
                    res = await this.request('POST', '/api/save', payload);
                }
            }
            if (res.statusCode !== 200 || !res.data?.ok) {
                this.dirty = true;
            } else if (!snapshot.lastUpdated) {
                snapshot.lastUpdated = Number(res.data.updatedAt || payload.updatedAt);
                try { wx.setStorageSync('playerData', JSON.stringify(snapshot)); } catch { }
            }
        } catch {
            this.dirty = true;
        } finally {
            this.isSyncing = false;
            if (this.pendingFlush) {
                this.pendingFlush = false;
                this.flush();
            }
        }
    }

    public flushIfDirty(getSnapshot: () => PlayerData): void {
        this.snapshotGetter = getSnapshot;
        if (this.dirty || this.pushTimer) {
            this.flush();
        }
    }

    public async fetchGlobalLeaderboard(limit = 50): Promise<GlobalRankResponse | null> {
        if (typeof wx === 'undefined' || !wx.request) return null;
        try {
            if (!this.token) {
                this.token = await this.loginWithWx();
                if (this.token) {
                    try { wx.setStorageSync(TOKEN_KEY, this.token); } catch { }
                } else {
                    return null;
                }
            }
            const path = `/api/rank?gameId=${encodeURIComponent(GAME_ID)}&limit=${limit}`;
            let res = await this.request('GET', path);
            if (res.statusCode === 401) {
                this.token = await this.loginWithWx();
                if (this.token) {
                    try { wx.setStorageSync(TOKEN_KEY, this.token); } catch { }
                    res = await this.request('GET', path);
                }
            }
            if (res.statusCode === 200 && res.data?.ok && Array.isArray(res.data.list)) {
                return res.data as GlobalRankResponse;
            }
            return null;
        } catch {
            return null;
        }
    }

    /** 复用云服务 POST /api/msg-sec-check（与 sudoku 同接口）进行微信文本安全校验 */
    public async checkMsgSec(content: string, scene = 1): Promise<{ ok: boolean; pass: boolean; suggest?: string }> {
        const text = (content || '').trim();
        if (!text) return { ok: false, pass: false };
        if (typeof wx === 'undefined' || !wx.request) return { ok: true, pass: true };
        try {
            if (!this.token) {
                this.token = await this.loginWithWx();
                if (this.token) {
                    try { wx.setStorageSync(TOKEN_KEY, this.token); } catch { }
                } else {
                    return { ok: false, pass: true };
                }
            }
            const payload = { content: text, scene };
            let res = await this.request('POST', '/api/msg-sec-check', payload);
            if (res.statusCode === 401) {
                this.token = await this.loginWithWx();
                if (this.token) {
                    try { wx.setStorageSync(TOKEN_KEY, this.token); } catch { }
                    res = await this.request('POST', '/api/msg-sec-check', payload);
                }
            }
            if (res.statusCode === 200 && res.data?.ok) {
                return { ok: true, pass: res.data.pass !== false, suggest: res.data.suggest };
            }
            return { ok: false, pass: true };
        } catch {
            return { ok: false, pass: true };
        }
    }

    private mergeCloudIntoLocal(
        local: PlayerData,
        cloudRaw: any,
        cloudUpdatedAt: number,
        localUpdatedAt: number,
        defaultData: PlayerData
    ): { merged: PlayerData; localChanged: boolean; needPushCloud: boolean } {
        const cloud = normalizePlayerData(cloudRaw, defaultData);
        const cloudIsNewer = cloudUpdatedAt > localUpdatedAt;

        const base = cloudIsNewer ? cloud : local;
        const merged: PlayerData = {
            ...base,
            // 1. 关卡只增不减
            level: Math.max(local.level || 1, cloud.level || 1),
            // 2. 解锁集合取并集
            unlocked: {
                tiles: unionArrays(local.unlocked?.tiles, cloud.unlocked?.tiles),
                emojis: unionArrays(local.unlocked?.emojis, cloud.unlocked?.emojis),
                bgs: unionArrays(local.unlocked?.bgs, cloud.unlocked?.bgs),
                vfx: unionArrays(local.unlocked?.vfx, cloud.unlocked?.vfx),
            },
            unlockedItems: unionArrays(local.unlockedItems, cloud.unlockedItems),
            levelStars: (() => {
                const res: Record<string, number> = { ...(cloud.levelStars || {}) };
                const localStars = local.levelStars || {};
                for (const k of Object.keys(localStars)) {
                    res[k] = Math.max(res[k] || 0, localStars[k] || 0);
                }
                return res;
            })(),
            starChestClaimed: Math.max(local.starChestClaimed || 0, cloud.starChestClaimed || 0),
            // 3. 深拷贝对象避免引用污染
            equipped: { ...base.equipped },
            props: { ...base.props },
            settings: { ...base.settings },
            lastUpdated: Math.max(localUpdatedAt, cloudUpdatedAt),
        };

        if (local.checkInDate && local.checkInDate === cloud.checkInDate) {
            merged.checkInStreak = Math.max(local.checkInStreak || 0, cloud.checkInStreak || 0);
        }

        ensureDefaultUnlocked(merged);

        const localChanged = JSON.stringify({ ...local, lastUpdated: 0 }) !== JSON.stringify({ ...merged, lastUpdated: 0 })
            || merged.lastUpdated !== local.lastUpdated;
        const needPushCloud = localUpdatedAt > cloudUpdatedAt
            || JSON.stringify({ ...cloud, lastUpdated: 0 }) !== JSON.stringify({ ...merged, lastUpdated: 0 });

        return { merged, localChanged, needPushCloud };
    }

    private loginWithWx(): Promise<string | null> {
        return new Promise((resolve) => {
            if (typeof wx === 'undefined' || !wx.login) {
                resolve(null);
                return;
            }
            wx.login({
                success: (loginRes: any) => {
                    if (!loginRes?.code) {
                        resolve(null);
                        return;
                    }
                    wx.request({
                        url: `${CLOUD_API_BASE}/api/login`,
                        method: 'POST',
                        header: { 'content-type': 'application/json' },
                        data: { gameId: GAME_ID, code: loginRes.code },
                        success: (res: any) => {
                            if (res.statusCode === 200 && res.data?.ok && res.data?.token) {
                                resolve(res.data.token);
                            } else {
                                resolve(null);
                            }
                        },
                        fail: () => resolve(null),
                    });
                },
                fail: () => resolve(null),
            });
        });
    }

    private request(method: 'GET' | 'POST', path: string, data?: any): Promise<any> {
        return new Promise((resolve, reject) => {
            wx.request({
                url: `${CLOUD_API_BASE}${path}`,
                method,
                header: {
                    'content-type': 'application/json',
                    'Authorization': `Bearer ${this.token}`,
                },
                data,
                success: (res: any) => resolve(res),
                fail: (err: any) => reject(err),
            });
        });
    }
}

export const cloudSave = new CloudSaveManager();

