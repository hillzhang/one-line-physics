let sharedCanvas = wx.getSharedCanvas();
let context = sharedCanvas.getContext('2d');

let currentScoreKey = 'score';
let currentFormat = 'level';
let currentTitle = '';
let currentMyLevel = 1;
let selfUserInfo = null;
let selfInfoRequested = false;

function ensureSelfUserInfo() {
  if (selfInfoRequested || typeof wx.getUserInfo !== 'function') return;
  selfInfoRequested = true;
  wx.getUserInfo({
    openIdList: ['selfOpenId'],
    success: (res) => {
      if (res && res.data && res.data.length > 0) {
        selfUserInfo = res.data[0];
        if (cachedDataLists[currentScoreKey]) {
          drawLeaderboard(cachedDataLists[currentScoreKey]);
        }
      }
    },
    fail: () => {}
  });
}

let scrollY = 0;
let maxScrollY = 0;
let startY = 0;
let lastY = 0;

wx.onTouchStart((e) => {
  if (e.touches.length > 0) {
    startY = e.touches[0].clientY;
    lastY = startY;
  }
});

wx.onTouchMove((e) => {
  if (e.touches.length > 0) {
    let currentY = e.touches[0].clientY;
    let deltaY = currentY - lastY;
    scrollY += deltaY;
    if (scrollY > 0) scrollY = 0;
    if (scrollY < -maxScrollY) scrollY = -maxScrollY;
    lastY = currentY;
    if (cachedDataLists[currentScoreKey]) {
      drawLeaderboard(cachedDataLists[currentScoreKey]);
    }
  }
});

function drawLeaderboard(dataList) {
  let sysInfo = wx.getSystemInfoSync();
  let pixelRatio = sysInfo.pixelRatio || 2;
  
  // 清除画布 (使用物理像素大小)
  context.clearRect(0, 0, sharedCanvas.width, sharedCanvas.height);
  
  context.save();
  context.scale(pixelRatio, pixelRatio);

  context.fillRoundRect = function (x, y, w, h, r) {
    this.beginPath();
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
    this.fill();
  };

  context.strokeRoundRect = function (x, y, w, h, r) {
    this.beginPath();
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
    this.stroke();
  };

  let logicalWidth = sharedCanvas.width / pixelRatio;
  let logicalHeight = sharedCanvas.height / pixelRatio;
  let centerX = logicalWidth / 2;

  if (!dataList || dataList.length === 0) {
    context.fillStyle = '#8D6E63';
    context.font = 'bold 20px system-ui';
    context.textAlign = 'center';
    context.fillText('暂无好友游玩记录', centerX, logicalHeight / 2);
    context.restore();
    return;
  }


  let cardWidth = 300;
  let cardLeft = centerX - cardWidth / 2;
  let footerHeight = 62;
  let listAreaHeight = logicalHeight - footerHeight;

  let startY = (currentFormat === 'time') ? 40 : 10;
  let totalHeight = dataList.length * 56 + startY + 10;
  maxScrollY = Math.max(0, totalHeight - listAreaHeight);

  // 裁剪上方列表滚动区，不覆盖底部「我的排名」栏
  context.save();
  context.beginPath();
  context.rect(0, 0, logicalWidth, listAreaHeight);
  context.clip();
  context.translate(0, scrollY);

  // 画好友列表
  dataList.forEach((item, index) => {
    let cardHeight = 48;
    let y = index * 56 + startY; 

    // 背景卡片 (温暖田园奶油交替底)
    if (index % 2 === 0) {
      context.fillStyle = '#FFFFFF';
    } else {
      context.fillStyle = '#FFF8E1';
    }
    context.fillRoundRect(cardLeft, y, cardWidth, cardHeight, 12);
    context.strokeStyle = 'rgba(141, 110, 99, 0.18)';
    context.lineWidth = 1;
    context.strokeRoundRect(cardLeft, y, cardWidth, cardHeight, 12);

    // 排名文字 (前三名奖牌，其余深棕数字)
    let rankX = cardLeft + 28;
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    if (index === 0) {
      context.font = '18px system-ui';
      context.fillText('🥇', rankX, y + cardHeight / 2 + 1);
    } else if (index === 1) {
      context.font = '18px system-ui';
      context.fillText('🥈', rankX, y + cardHeight / 2 + 1);
    } else if (index === 2) {
      context.font = '18px system-ui';
      context.fillText('🥉', rankX, y + cardHeight / 2 + 1);
    } else {
      context.fillStyle = '#8D6E63';
      context.font = 'bold 15px system-ui';
      context.fillText(`${index + 1}`, rankX, y + cardHeight / 2 + 1);
    }

    // 头像
    let avatarX = cardLeft + 65;
    if (!item._cachedAvatarImg) {
      let avatarImg = wx.createImage();
      avatarImg.src = item.avatarUrl;
      item._cachedAvatarImg = avatarImg;
      avatarImg.onload = () => {
        item._avatarLoaded = true;
        if (cachedDataLists[currentScoreKey]) {
          drawLeaderboard(cachedDataLists[currentScoreKey]);
        }
      };
    }

    if (item._avatarLoaded) {
      context.save();
      
      context.beginPath();
      context.arc(avatarX, y + cardHeight / 2, 14, 0, Math.PI * 2, false);
      context.clip();
      context.drawImage(item._cachedAvatarImg, avatarX - 14, y + cardHeight / 2 - 14, 28, 28);
      
      context.restore();
    }

    // 昵称
    context.fillStyle = '#4E342E';
    context.font = 'bold 14px system-ui';
    context.textAlign = 'left';
    context.textBaseline = 'middle';
    let nickname = item.nickname || '神秘玩家';
    if (nickname.length > 7) nickname = nickname.substring(0, 6) + '...';
    context.fillText(nickname, cardLeft + 90, y + cardHeight / 2 + 1);

    // 分数文字
    let score = 0;
    let scoreKV = item.KVDataList.find(kv => kv.key === currentScoreKey);
    if (scoreKV) score = parseInt(scoreKV.value, 10);

    let displayStr = '';
    if (currentFormat === 'time') {
      let m = Math.floor(score / 60).toString().padStart(2, '0');
      let s = (score % 60).toString().padStart(2, '0');
      displayStr = `${m}:${s}`;
    } else {
      displayStr = `${score} 关`;
    }

    // 胶囊底 + 翠绿/暖橙分数文字
    context.fillStyle = currentFormat === 'time' ? '#FEF3C7' : '#D1FAE5';
    context.fillRoundRect(cardLeft + cardWidth - 76, y + cardHeight / 2 - 12, 64, 24, 12);
    context.fillStyle = currentFormat === 'time' ? '#D97706' : '#059669';
    context.font = 'bold 13px system-ui';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText(displayStr, cardLeft + cardWidth - 44, y + cardHeight / 2 + 1);
  });
  
  context.restore(); // restore clip + translate

  // ================= 底部固定「我的排名」卡片 =================
  let myIndex = -1;
  let myItem = null;
  if (selfUserInfo) {
    myIndex = dataList.findIndex(item =>
      (selfUserInfo.avatarUrl && item.avatarUrl === selfUserInfo.avatarUrl) ||
      (selfUserInfo.nickName && item.nickname === selfUserInfo.nickName)
    );
    if (myIndex !== -1) myItem = dataList[myIndex];
  }

  let footerY = logicalHeight - 54;
  let footerH = 48;

  // 顶部分割线
  context.strokeStyle = 'rgba(141, 110, 99, 0.25)';
  context.lineWidth = 1;
  context.beginPath();
  context.moveTo(cardLeft, footerY - 7);
  context.lineTo(cardLeft + cardWidth, footerY - 7);
  context.stroke();

  // 暖鹅黄高亮底 + 琥珀金粗边框
  context.fillStyle = '#FFF3CD';
  context.fillRoundRect(cardLeft, footerY, cardWidth, footerH, 12);
  context.strokeStyle = '#F59E0B';
  context.lineWidth = 2;
  context.strokeRoundRect(cardLeft, footerY, cardWidth, footerH, 12);

  // 我的名次
  let myRankX = cardLeft + 28;
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  if (myIndex === 0) {
    context.font = '18px system-ui';
    context.fillText('🥇', myRankX, footerY + footerH / 2 + 1);
  } else if (myIndex === 1) {
    context.font = '18px system-ui';
    context.fillText('🥈', myRankX, footerY + footerH / 2 + 1);
  } else if (myIndex === 2) {
    context.font = '18px system-ui';
    context.fillText('🥉', myRankX, footerY + footerH / 2 + 1);
  } else {
    context.fillStyle = '#B45309';
    context.font = 'bold 14px system-ui';
    context.fillText(myIndex !== -1 ? `${myIndex + 1}` : '-', myRankX, footerY + footerH / 2 + 1);
  }

  // 我的头像
  let myAvatarX = cardLeft + 65;
  let avatarSource = myItem || selfUserInfo;
  if (avatarSource && avatarSource.avatarUrl) {
    if (!avatarSource._cachedAvatarImg) {
      let avatarImg = wx.createImage();
      avatarImg.src = avatarSource.avatarUrl;
      avatarSource._cachedAvatarImg = avatarImg;
      avatarImg.onload = () => {
        avatarSource._avatarLoaded = true;
        if (cachedDataLists[currentScoreKey]) {
          drawLeaderboard(cachedDataLists[currentScoreKey]);
        }
      };
    }
    if (avatarSource._avatarLoaded && avatarSource._cachedAvatarImg) {
      context.save();
      context.beginPath();
      context.arc(myAvatarX, footerY + footerH / 2, 14, 0, Math.PI * 2, false);
      context.clip();
      context.drawImage(avatarSource._cachedAvatarImg, myAvatarX - 14, footerY + footerH / 2 - 14, 28, 28);
      context.restore();
    }
  }

  // 我的昵称标注
  context.fillStyle = '#5D4037';
  context.font = 'bold 14px system-ui';
  context.textAlign = 'left';
  context.textBaseline = 'middle';
  let myNick = (selfUserInfo && selfUserInfo.nickName) ? selfUserInfo.nickName : (myItem && myItem.nickname) || '我';
  if (myNick.length > 5) myNick = myNick.substring(0, 5) + '..';
  context.fillText(`我 (${myNick})`, cardLeft + 90, footerY + footerH / 2 + 1);

  // 我的成绩胶囊
  let myDisplayStr = '';
  if (myItem) {
    let myScore = 0;
    let kv = myItem.KVDataList.find(k => k.key === currentScoreKey);
    if (kv) myScore = parseInt(kv.value, 10);
    if (currentFormat === 'time') {
      let m = Math.floor(myScore / 60).toString().padStart(2, '0');
      let s = (myScore % 60).toString().padStart(2, '0');
      myDisplayStr = `${m}:${s}`;
    } else {
      myDisplayStr = `${myScore} 关`;
    }
  } else {
    myDisplayStr = currentFormat === 'time' ? '未挑战' : `${currentMyLevel} 关`;
  }

  context.fillStyle = '#FDE68A';
  context.fillRoundRect(cardLeft + cardWidth - 76, footerY + footerH / 2 - 12, 64, 24, 12);
  context.fillStyle = '#B45309';
  context.font = 'bold 13px system-ui';
  context.textAlign = 'center';
  context.textBaseline = 'middle';
  context.fillText(myDisplayStr, cardLeft + cardWidth - 44, footerY + footerH / 2 + 1);

  context.restore(); // restore initial scale
}

let cachedDataLists = {};
let fetchTimestamps = {};
let fetchTimer = null;

wx.onMessage(data => {
  if (data.type === 'showLeaderboard') {
    currentScoreKey = data.scoreKey || 'score';
    currentFormat = data.formatType || 'level';
    currentTitle = data.title || '';
    if (data.myLevel) currentMyLevel = data.myLevel;
    ensureSelfUserInfo();

    let sysInfo = wx.getSystemInfoSync();
    let pixelRatio = sysInfo.pixelRatio || 2;
    let logicalWidth = sharedCanvas.width / pixelRatio;
    let logicalHeight = sharedCanvas.height / pixelRatio;

    // 检查是否有有效的缓存（60秒内不再重复拉取）
    let now = Date.now();
    if (cachedDataLists[currentScoreKey] && fetchTimestamps[currentScoreKey] && (now - fetchTimestamps[currentScoreKey] < 60000)) {
        scrollY = 0;
        drawLeaderboard(cachedDataLists[currentScoreKey]);
        return;
    }

    // 强制先清理并显示正在加载
    context.clearRect(0, 0, sharedCanvas.width, sharedCanvas.height);
    context.save();
    context.scale(pixelRatio, pixelRatio);
    context.fillStyle = '#8D6E63';
    context.font = 'bold 24px system-ui';
    context.textAlign = 'center';
    context.fillText('加载中...', logicalWidth / 2, logicalHeight / 2);
    context.restore();

    // 防抖：延迟300ms再发起真实请求，避免快速点击日期导致微信接口限流报错
    if (fetchTimer) clearTimeout(fetchTimer);
    let targetKey = currentScoreKey;

    fetchTimer = setTimeout(() => {
        wx.getFriendCloudStorage({
          keyList: [targetKey],
          success: res => {
            let dataList = res.data || [];
            // 过滤掉没有当前分数的记录
            dataList = dataList.filter(item => item.KVDataList.some(kv => kv.key === targetKey));

            // 按分数排序
            dataList.sort((a, b) => {
              let scoreA = currentFormat === 'time' ? 999999 : 0;
              let kvA = a.KVDataList.find(kv => kv.key === targetKey);
              if (kvA) scoreA = parseInt(kvA.value, 10);

              let scoreB = currentFormat === 'time' ? 999999 : 0;
              let kvB = b.KVDataList.find(kv => kv.key === targetKey);
              if (kvB) scoreB = parseInt(kvB.value, 10);

              return currentFormat === 'time' ? scoreA - scoreB : scoreB - scoreA;
            });
            cachedDataLists[targetKey] = dataList; // 缓存当前键的数据
            fetchTimestamps[targetKey] = Date.now(); // 记录拉取时间

            // 只有当回调回来时，当前UI仍停留在该榜单才渲染，避免异步错乱
            if (currentScoreKey === targetKey) {
                scrollY = 0; // 重置滚动
                drawLeaderboard(dataList);
            }
          },
          fail: err => {
            console.error('获取好友数据失败', err);

            // 如果有对应key的老缓存，则使用缓存数据进行渲染
            if (cachedDataLists[targetKey]) {
              console.warn('接口拉取失败，使用老缓存的排行榜数据');
              if (currentScoreKey === targetKey) {
                  scrollY = 0;
                  drawLeaderboard(cachedDataLists[targetKey]);
              }
              return;
            }

            if (currentScoreKey !== targetKey) return;

            context.clearRect(0, 0, sharedCanvas.width, sharedCanvas.height);
            context.save();
            context.scale(pixelRatio, pixelRatio);

            context.fillStyle = '#EF4444';
            context.font = '16px system-ui';
            context.textAlign = 'center';

            let errStr = err.errMsg || JSON.stringify(err);
            let displayErr = errStr.includes('frequency limit') ? '获取数据过快，请稍后再试' : '加载失败';
            context.fillText(displayErr, logicalWidth / 2, logicalHeight / 2);

            context.fillStyle = '#666666';
            context.fillText('请检查AppID是否合法及隐私协议是否配置', logicalWidth / 2, logicalHeight / 2 + 30);
            context.restore();
          }
        });
    }, 300);
  } else if (data.type === 'hideLeaderboard') {
    context.clearRect(0, 0, sharedCanvas.width, sharedCanvas.height);
  } else if (data.type === 'clear') {
    context.clearRect(0, 0, sharedCanvas.width, sharedCanvas.height);
    cachedDataLists = {}; // 清空缓存，以便下次强制拉取
    fetchTimestamps = {};
  }
});
