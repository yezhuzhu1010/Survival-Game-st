const GACHA_MACHINE_IMG = 'https://img.baibai.cv/f/DzN8he/1000159879.png';
const GACHA_BTN_1_IMG = 'https://img.baibai.cv/f/m274IK/1000159907.png';
const GACHA_BTN_10_IMG = 'https://img.baibai.cv/f/gPZXcG/1000159909.png';

const COST_SINGLE = 50;
const COST_TEN = 490;
const PITY_STORAGE_KEY = 'xiandao_gacha_pity_chat_v1';
const PENDING_STORAGE_KEY = 'xiandao_gacha_pending_chat_v1';

// 爆率与隐藏保底参数表（以后想微调爆率，直接改这里的数字即可）
const GACHA_RATES = {
  topBase: 2,        // 顶级基础爆率（%）
  topSoftStart: 30,  // 连续多少抽没出顶级后，开始加概率
  topSoftStep: 5,    // 超过上面抽数后，每抽顶级爆率增加（%）
  topHardPity: 50,   // 第多少抽 100% 必出顶级

  highBase: 10,      // 高级基础爆率（%）
  highStep: 1,       // 每抽没出高级，下一抽高级爆率增加（%）
  highMax: 100       // 高级爆率上限（%）
};


function normalizeStrictUnit(rawUnit) {
  const u = String(rawUnit ?? '').trim();
  const low = u.toLowerCase();
  if (low === 'l' || u === '升') return 'L';
  if (low === 'kg' || u === '公斤' || u === '千克') return 'kg';
  return '个';
}

export function createGachaModule({
  $container,
  $parent,
  parentWin,
  $modalOverlay,
  escapeHtml,
  notify,
  INVENTORY_CATEGORIES,
  roundQty,
  formatQty,
  cloneInventoryState,
  extractBlueprintInfo,
  formatBlueprintRecipe,
  getCurrentInventoryState,
  getCurrentChatId,
  loadInventoryFromWorldbook,
  saveInventoryToWorldbook,
  buildGachaMessages,
  callAIMessages,
  parseGachaResult,
  stApiConfig,
  getActiveModalState,
  setActiveModalState,
  closeXdModal,
  onGachaClaimed
}) {
  let isGachaRunning = false;
  let gachaAbortController = null;
  let touchStartX = 0;
  let touchStartY = 0;

  // 按当前对话 ID 隔离存档：开启新对话自动重置保底与暂存
  function getChatStorageKey() {
    const cid = String(getCurrentChatId?.() || '').trim();
    return cid || '__default_chat__';
  }

  function loadJsonStorage(key) {
    try {
      const raw = (parentWin.localStorage || localStorage).getItem(key);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveJsonStorage(key, obj) {
    try {
      (parentWin.localStorage || localStorage).setItem(key, JSON.stringify(obj));
    } catch (_) {}
  }

  // 后台隐藏保底计数（分别记录顶级与高级未出抽数，兼容旧存档，新对话默认为 0）
  function getHiddenPityCount() {
    const map = loadJsonStorage(PITY_STORAGE_KEY);
    const raw = map[getChatStorageKey()];
    const maxTop = Math.max(0, GACHA_RATES.topHardPity - 1);
    if (typeof raw === 'number') {
      return { top: Number.isFinite(raw) && raw >= 0 ? Math.min(maxTop, Math.floor(raw)) : 0, high: 0 };
    }
    if (raw && typeof raw === 'object') {
      const top = Number(raw.top);
      const high = Number(raw.high);
      return {
        top: Number.isFinite(top) && top >= 0 ? Math.min(maxTop, Math.floor(top)) : 0,
        high: Number.isFinite(high) && high >= 0 ? Math.min(100, Math.floor(high)) : 0
      };
    }
    return { top: 0, high: 0 };
  }

  function setHiddenPityCount(nextState) {
    const map = loadJsonStorage(PITY_STORAGE_KEY);
    const maxTop = Math.max(0, GACHA_RATES.topHardPity - 1);
    const top = Number(nextState?.top);
    const high = Number(nextState?.high);
    map[getChatStorageKey()] = {
      top: Number.isFinite(top) && top >= 0 ? Math.min(maxTop, Math.floor(top)) : 0,
      high: Number.isFinite(high) && high >= 0 ? Math.min(100, Math.floor(high)) : 0
    };
    saveJsonStorage(PITY_STORAGE_KEY, map);
  }

  // 已扣币但尚未点击确认入库的卡片暂存（按对话隔离）
  function getPendingCards() {
    const map = loadJsonStorage(PENDING_STORAGE_KEY);
    const list = map[getChatStorageKey()];
    return Array.isArray(list) && list.length > 0 ? list : [];
  }

  function setPendingCards(cards) {
    const map = loadJsonStorage(PENDING_STORAGE_KEY);
    const key = getChatStorageKey();
    if (Array.isArray(cards) && cards.length > 0) map[key] = cards;
    else delete map[key];
    saveJsonStorage(PENDING_STORAGE_KEY, map);
  }

    // 核心概率计算（顶级与高级双轨隐藏保底）
  function rollGachaSlots(pullCount) {
    const state = getHiddenPityCount();
    let topPity = state.top;
    let highPity = state.high;
    const slots = [];

    for (let i = 0; i < pullCount; i++) {
      const currentTopDraw = topPity + 1;
      let topRate;
      if (currentTopDraw >= GACHA_RATES.topHardPity) {
        topRate = 100;
      } else if (currentTopDraw <= GACHA_RATES.topSoftStart) {
        topRate = GACHA_RATES.topBase;
      } else {
        topRate = Math.min(100, GACHA_RATES.topBase + (currentTopDraw - GACHA_RATES.topSoftStart) * GACHA_RATES.topSoftStep);
      }

      const rawHighRate = Math.min(GACHA_RATES.highMax, GACHA_RATES.highBase + highPity * GACHA_RATES.highStep);
      const highRate = Math.min(rawHighRate, Math.max(0, 100 - topRate));

      const roll = Math.random() * 100;
      let rarity = '普通';
      if (roll < topRate) {
        rarity = '顶级';
        topPity = 0;
        highPity += 1;
      } else if (roll < topRate + highRate) {
        rarity = '高级';
        topPity = currentTopDraw;
        highPity = 0;
      } else {
        rarity = '普通';
        topPity = currentTopDraw;
        highPity += 1;
      }
      slots.push({ index: i + 1, rarity });
    }
    return { slots, nextPity: { top: topPity, high: highPity } };
  }


  function getRarityMeta(rarity) {
    if (rarity === '顶级') return { cls: 'rarity-top', badge: '★ 顶级' };
    if (rarity === '高级') return { cls: 'rarity-high', badge: '✦ 高级' };
    return { cls: 'rarity-common', badge: '普通' };
  }

  function getCategoryDisplay(catKey) {
    if (catKey === 'Coins') return { icon: '🪙', label: '求生币' };
    const found = INVENTORY_CATEGORIES.find(c => c.key === catKey);
    return found ? { icon: found.icon, label: found.label } : { icon: '✨', label: '特殊物品' };
  }

  function renderGachaView() {
    const $view = $container.find('#xd-view-gacha');
    if (!$view.length) return;

    const inv = getCurrentInventoryState();
    const coins = roundQty(inv?.Coins || 0);
    const pending = getPendingCards();

    $view.find('#xd-gacha-coins-val').text(formatQty(coins));

    const $pendingBar = $view.find('#xd-gacha-pending-bar');
    if (pending.length > 0) {
      $pendingBar.addClass('visible').find('#xd-gacha-pending-text').text(`🎁 有 ${pending.length} 件待确认入库的扭蛋结果，点击继续领取`);
    } else {
      $pendingBar.removeClass('visible');
    }

    const $machineImg = $view.find('#xd-gacha-machine-img');
    const $runningBar = $view.find('#xd-gacha-running-bar');
    $machineImg.attr('src', GACHA_MACHINE_IMG).toggleClass('shaking', isGachaRunning);
    $runningBar.toggleClass('visible', isGachaRunning);

    const $btn1 = $view.find('#xd-gacha-pull-1');
    const $btn10 = $view.find('#xd-gacha-pull-10');
    $btn1.find('img').attr('src', GACHA_BTN_1_IMG);
    $btn10.find('img').attr('src', GACHA_BTN_10_IMG);

    const disableAll = isGachaRunning || pending.length > 0;
    $btn1.prop('disabled', disableAll || coins < COST_SINGLE).toggleClass('is-disabled', disableAll || coins < COST_SINGLE);
    $btn10.prop('disabled', disableAll || coins < COST_TEN).toggleClass('is-disabled', disableAll || coins < COST_TEN);
  }

  function renderGachaResultModal() {
    const state = getActiveModalState();
    if (!state || state.type !== 'gacha_result') return;
    const cards = state.cards || [];
    if (cards.length === 0) {
      closeXdModal();
      return;
    }

    const total = cards.length;
    const isMulti = total > 1;
    const idx = Math.max(0, Math.min(state.currentIndex || 0, total - 1));
    state.currentIndex = idx;
    const viewMode = isMulti ? (state.viewMode || 'carousel') : 'carousel';

    let bodyHtml = '';
    if (viewMode === 'grid' && isMulti) {
      const gridCards = cards.map((c, i) => {
        const rm = getRarityMeta(c.rarity);
        const cat = getCategoryDisplay(c.catKey);
        const unit = c.catKey === 'Coins' ? '' : normalizeStrictUnit(c.unit);
        const qtyStr = c.catKey === 'Coins' ? `+${formatQty(c.qty)}` : `×${formatQty(c.qty)}${unit}`;
        return `
          <div class="xd-gacha-mini-card ${rm.cls}" data-idx="${i}">
            <div class="xd-gacha-mini-top">
              <span class="xd-gacha-rarity-pill ${rm.cls}">${rm.badge}</span>
              <span class="xd-gacha-cat-pill">${cat.icon} ${escapeHtml(cat.label)}</span>
            </div>
            <div class="xd-gacha-mini-name">${escapeHtml(c.name)} <span class="xd-gacha-mini-qty">${escapeHtml(qtyStr)}</span></div>
            ${c.desc ? `<div class="xd-gacha-mini-desc">${escapeHtml(c.desc)}</div>` : ''}
          </div>
        `;
      }).join('');
      bodyHtml = `<div class="xd-gacha-grid-list">${gridCards}</div>`;
    } else {
      const cur = cards[idx];
      const rm = getRarityMeta(cur.rarity);
      const cat = getCategoryDisplay(cur.catKey);
      const unit = cur.catKey === 'Coins' ? '' : normalizeStrictUnit(cur.unit);
      const qtyStr = cur.catKey === 'Coins' ? `+${formatQty(cur.qty)} 求生币` : `×${formatQty(cur.qty)}${unit}`;
      const recipeText = (cur.catKey === 'Blueprints' && Array.isArray(cur.recipe) && cur.recipe.length > 0)
        ? formatBlueprintRecipe(cur.recipe)
        : '';

      const dotsHtml = isMulti ? `
        <div class="xd-gacha-dots">
          ${cards.map((c, i) => {
            const drm = getRarityMeta(c.rarity);
            return `<button type="button" class="xd-gacha-dot ${drm.cls} ${i === idx ? 'active' : ''}" data-idx="${i}" title="第 ${i + 1} 张"></button>`;
          }).join('')}
        </div>
      ` : '';

      bodyHtml = `
        <div class="xd-gacha-carousel-wrap ${rm.cls}" id="xd-gacha-swipe-area">
          ${isMulti ? `<button type="button" class="xd-gacha-nav-arrow left" id="xd-gacha-prev-btn" ${idx === 0 ? 'disabled' : ''}>‹</button>` : ''}
          <div class="xd-gacha-card ${rm.cls}">
            <div class="xd-gacha-card-top">
              <span class="xd-gacha-rarity-pill ${rm.cls}">${rm.badge}</span>
              <span class="xd-gacha-cat-pill">存入：${cat.icon} ${escapeHtml(cat.label)}</span>
            </div>
            <div class="xd-gacha-card-center">
              <div class="xd-gacha-card-icon">${cat.icon}</div>
              <div class="xd-gacha-card-name">${escapeHtml(cur.name)}</div>
              <div class="xd-gacha-card-qty">${escapeHtml(qtyStr)}</div>
            </div>
            ${recipeText ? `
              <div class="xd-gacha-card-recipe">
                <span class="xd-gacha-recipe-lbl">📐 配方：</span>
                <span>${escapeHtml(recipeText)}</span>
              </div>
            ` : ''}
            ${cur.desc ? `<div class="xd-gacha-card-desc">${escapeHtml(cur.desc)}</div>` : ''}
            ${isMulti ? `<div class="xd-gacha-card-counter">${idx + 1} / ${total} · 左右滑动翻看</div>` : ''}
          </div>
          ${isMulti ? `<button type="button" class="xd-gacha-nav-arrow right" id="xd-gacha-next-btn" ${idx === total - 1 ? 'disabled' : ''}>›</button>` : ''}
        </div>
        ${dotsHtml}
      `;
    }

    const modeSwitchHtml = isMulti
      ? `<button type="button" class="nb-back-btn xd-gacha-mode-btn" id="xd-gacha-toggle-mode-btn">${viewMode === 'grid' ? '🃏 卡片翻看' : '📋 全部总览'}</button>`
      : '';

    $modalOverlay.html(`
      <div class="xd-craft-dialog xd-gacha-result-dialog">
        <div class="xd-craft-header">
          <span class="xd-craft-spark">✦·</span>
          <span class="xd-craft-title">扭蛋收获${isMulti ? ` (${total})` : ''}</span>
          <span class="xd-craft-spark">·✦</span>
        </div>
        <div class="xd-gacha-res-subbar">
          <span style="font-size:11px; color:#7c5e50;">已扣除求生币，确认后填入对应物资框</span>
          ${modeSwitchHtml}
        </div>
        <div class="xd-craft-body" style="overflow-y:auto;">${bodyHtml}</div>
        <button type="button" class="xd-craft-action-btn" id="xd-gacha-claim-btn" style="letter-spacing:1px;">✨ 确认收下 (${total})</button>
      </div>
    `);
    $modalOverlay.addClass('open');
  }

  function openPendingCardsModal() {
    const pending = getPendingCards();
    if (pending.length === 0) return;
    setActiveModalState({ type: 'gacha_result', cards: pending, currentIndex: 0, viewMode: 'carousel' });
    renderGachaResultModal();
  }

  async function runGachaDraw(pullCount) {
    if (isGachaRunning) return;

    const existingPending = getPendingCards();
    if (existingPending.length > 0) {
      notify('info', '请先确认收下上次未入库的扭蛋结果', '末日 · 扭蛋机');
      openPendingCardsModal();
      return;
    }

    const cost = pullCount === 10 ? COST_TEN : COST_SINGLE;
    const loadedBefore = await loadInventoryFromWorldbook();
    const currentCoins = roundQty(loadedBefore.state?.Coins || 0);
    if (currentCoins < cost) {
      notify('warning', `求生币不足！需要 ${cost} 枚，当前仅剩 ${formatQty(currentCoins)} 枚`, '末日 · 扭蛋机');
      renderGachaView();
      return;
    }

    const { slots, nextPity } = rollGachaSlots(pullCount);

    isGachaRunning = true;
    gachaAbortController = new AbortController();
    renderGachaView();

    try {
      const messages = await buildGachaMessages(slots);
      const rawOut = await callAIMessages(
        messages,
        'xiandao_gacha',
        gachaAbortController.signal,
        stApiConfig,
        '末日 · 扭蛋机'
      );
      if (!rawOut || !isGachaRunning) return;

      const parsedCards = parseGachaResult(rawOut, slots);
      if (!parsedCards || parsedCards.length === 0) {
        notify('warning', '未能从 AI 回复中解析出有效的扭蛋卡片，本次未扣除求生币，请检查预设或重试', '末日 · 扭蛋机');
        return;
      }

      // 出卡成功瞬间：立刻扣除求生币 + 保存当前对话暗保底 + 暂存待领卡片
      const latestLoaded = await loadInventoryFromWorldbook();
      const deductedState = cloneInventoryState(latestLoaded.state);
      if (roundQty(deductedState.Coins || 0) < cost) {
        notify('warning', '求生币余额已变动且不足以支付本次抽奖，已取消本次出卡', '末日 · 扭蛋机');
        return;
      }
      deductedState.Coins = Math.max(0, roundQty(deductedState.Coins - cost));
      await saveInventoryToWorldbook(deductedState, latestLoaded.bookName);

      setHiddenPityCount(nextPity);
      setPendingCards(parsedCards);

      isGachaRunning = false;
      gachaAbortController = null;
      renderGachaView();

      setActiveModalState({ type: 'gacha_result', cards: parsedCards, currentIndex: 0, viewMode: 'carousel' });
      renderGachaResultModal();
    } catch (err) {
      console.error('[末日 · 扭蛋机] 抽奖失败:', err);
      notify('error', `扭蛋失败（未扣币）：${err?.message || err}`, '末日 · 扭蛋机');
    } finally {
      if (isGachaRunning) {
        isGachaRunning = false;
        gachaAbortController = null;
        renderGachaView();
      }
    }
  }

  // 页面按钮事件
  $container.on('click', '#xd-gacha-pull-1', () => runGachaDraw(1));
  $container.on('click', '#xd-gacha-pull-10', () => runGachaDraw(10));
  $container.on('click', '#xd-gacha-pending-bar', () => openPendingCardsModal());

  $container.on('click', '#xd-gacha-abort-btn', () => {
    if (!isGachaRunning) return;
    isGachaRunning = false;
    if (gachaAbortController) {
      try { gachaAbortController.abort(); } catch (_) {}
      gachaAbortController = null;
    }
    renderGachaView();
    notify('warning', '已中断本次扭蛋（未扣除求生币）', '末日 · 扭蛋机');
  });

  $container.on('click', '#xd-gacha-refresh-btn', async function () {
    const $btn = $parent(this);
    $btn.prop('disabled', true).text('刷新中...');
    try {
      await loadInventoryFromWorldbook();
      renderGachaView();
      notify('success', '已同步最新求生币余额', '末日 · 扭蛋机');
    } finally {
      $btn.prop('disabled', false).text('刷新余额');
    }
  });

  // 弹窗交互事件
  $modalOverlay.on('click', '#xd-gacha-prev-btn', () => {
    const st = getActiveModalState();
    if (!st || st.type !== 'gacha_result') return;
    if (st.currentIndex > 0) {
      st.currentIndex--;
      renderGachaResultModal();
    }
  });

  $modalOverlay.on('click', '#xd-gacha-next-btn', () => {
    const st = getActiveModalState();
    if (!st || st.type !== 'gacha_result') return;
    if (st.currentIndex < (st.cards?.length || 1) - 1) {
      st.currentIndex++;
      renderGachaResultModal();
    }
  });

  $modalOverlay.on('click', '.xd-gacha-dot', function () {
    const st = getActiveModalState();
    if (!st || st.type !== 'gacha_result') return;
    st.currentIndex = Number($parent(this).attr('data-idx')) || 0;
    renderGachaResultModal();
  });

  $modalOverlay.on('click', '#xd-gacha-toggle-mode-btn', () => {
    const st = getActiveModalState();
    if (!st || st.type !== 'gacha_result') return;
    st.viewMode = st.viewMode === 'grid' ? 'carousel' : 'grid';
    renderGachaResultModal();
  });

  $modalOverlay.on('click', '.xd-gacha-mini-card', function () {
    const st = getActiveModalState();
    if (!st || st.type !== 'gacha_result') return;
    st.currentIndex = Number($parent(this).attr('data-idx')) || 0;
    st.viewMode = 'carousel';
    renderGachaResultModal();
  });

  // 卡片左右滑动手势
  $modalOverlay.on('touchstart', '#xd-gacha-swipe-area', function (e) {
    const t = e.originalEvent?.touches?.[0];
    if (!t) return;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
  });

  $modalOverlay.on('touchend', '#xd-gacha-swipe-area', function (e) {
    const st = getActiveModalState();
    if (!st || st.type !== 'gacha_result' || (st.cards?.length || 0) <= 1) return;
    const t = e.originalEvent?.changedTouches?.[0];
    if (!t) return;
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (Math.abs(dx) < 36 || Math.abs(dx) < Math.abs(dy)) return;
    if (dx < 0 && st.currentIndex < st.cards.length - 1) {
      st.currentIndex++;
      renderGachaResultModal();
    } else if (dx > 0 && st.currentIndex > 0) {
      st.currentIndex--;
      renderGachaResultModal();
    }
  });

  // 确认收下并写入对应物资框（强制对齐 L / kg / 个）
  $modalOverlay.on('click', '#xd-gacha-claim-btn', async function () {
    const st = getActiveModalState();
    if (!st || st.type !== 'gacha_result') return;
    const cards = st.cards || [];
    if (cards.length === 0) {
      setPendingCards([]);
      closeXdModal();
      return;
    }

    const $btn = $parent(this);
    $btn.prop('disabled', true).text('存入物资中...');
    try {
      const loaded = await loadInventoryFromWorldbook();
      const nextState = cloneInventoryState(loaded.state);

      cards.forEach(c => {
        let qty = roundQty(c.qty);
        if (qty <= 0) return;

        if (c.catKey === 'Coins') {
          nextState.Coins = roundQty((nextState.Coins || 0) + qty);
          return;
        }

        const catKey = INVENTORY_CATEGORIES.some(cat => cat.key === c.catKey) ? c.catKey : 'SpecialItems';
        const isBp = catKey === 'Blueprints';
        const strictUnit = isBp ? '个' : normalizeStrictUnit(c.unit);
        if (strictUnit === '个') qty = Math.max(1, Math.round(qty));

        let finalName = String(c.name || '').trim();
        let recipe = Array.isArray(c.recipe) ? c.recipe : [];
        if (isBp) {
          const bpInfo = extractBlueprintInfo(finalName);
          if (bpInfo.name) finalName = bpInfo.name;
          if (recipe.length === 0 && bpInfo.recipe.length > 0) recipe = bpInfo.recipe;
          recipe = recipe
            .map(r => {
              const ru = normalizeStrictUnit(r.unit);
              const rq = ru === '个' ? Math.max(1, Math.round(roundQty(r.qty))) : roundQty(r.qty);
              return { name: String(r.name || '').trim(), qty: rq, unit: ru };
            })
            .filter(r => r.name && r.qty > 0);
        }
        if (!finalName) return;

        const exist = nextState[catKey][finalName];
        if (exist) {
          exist.qty = roundQty(exist.qty + qty);
          exist.unit = exist.unit ? normalizeStrictUnit(exist.unit) : strictUnit;
          if (isBp && recipe.length > 0 && (!exist.recipe || exist.recipe.length === 0)) {
            exist.recipe = recipe;
          }
        } else {
          nextState[catKey][finalName] = isBp
            ? { qty, unit: '个', recipe }
            : { qty, unit: strictUnit };
        }
      });

      const savedBook = await saveInventoryToWorldbook(nextState, loaded.bookName);
      setPendingCards([]);
      closeXdModal();
      renderGachaView();
      onGachaClaimed?.();
      notify('success', `已将 ${cards.length} 件扭蛋收获存入世界书「${savedBook}」`, '末日 · 扭蛋机');
    } catch (err) {
      notify('error', `存入物资失败：${err?.message || err}`, '末日 · 扭蛋机');
      $btn.prop('disabled', false).text(`✨ 确认收下 (${cards.length})`);
    }
  });

  return {
    renderGachaView
  };
}