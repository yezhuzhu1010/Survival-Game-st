export function createInventoryUIModule({
  $container,
  $parent,
  parentDoc,
  $modalOverlay,
  escapeHtml,
  notify,
  INVENTORY_CATEGORIES,
  WORKBENCH_LEVELS,
  VEHICLE_ITEMS_ENTRY_NAME,
  roundQty,
  formatQty,
  cloneInventoryState,
  getCurrentInventoryState,
  getCurrentInventoryBookName,
  getPlacedVehicleItems,
  loadInventoryFromWorldbook,
  saveInventoryToWorldbook,
  savePlacedVehicleItemsToWorldbook,
  getActiveModalState,
  setActiveModalState,
  closeXdModal,
  onInventoryRendered
}) {
  let inventorySearchQuery = '';
  let inventoryMode = 'normal'; // 'normal' | 'merge' | 'use'
  let mergeSelectedItems = []; // [{ catKey, name }]
  let lastUseInjectEndPos = null;

  // ============================================================================
  // 【图纸材料匹配与自动图标辅助】
  // ============================================================================
  function getMaterialIcon(name) {
    const s = String(name ?? '');
    if (/(玻璃|镜|晶|玉|水晶|宝石)/.test(s)) return '🪟';
    if (/(塑料|矿泉水瓶|胶瓶|塑胶|橡胶|管)/.test(s)) return '🧴';
    if (/(汽油|柴油|机油|燃油|润滑油|燃料)/.test(s)) return '⛽';
    if (/(水|液|饮|汁|酒精|酸)/.test(s)) return '💧';
    if (/(铁|钢|铝|铜|金属|零件|齿轮|螺|钉|合金|线材|弹簧|机械)/.test(s)) return '🔩';
    if (/(木|板|柴|竹|炭|树)/.test(s)) return '🪵';
    if (/(电|芯|电池|电路|芯片|传感|灯)/.test(s)) return '🔋';
    if (/(布|皮|毛|纤维|绳|线|棉|麻)/.test(s)) return '🧵';
    if (/(药|草|绷带|纱布|针|医疗)/.test(s)) return '💊';
    if (/(肉|骨|兽|牙|爪|鳞|皮毛|食材|米|面)/.test(s)) return '🍖';
    if (/(火药|弹|硫|磷|炭粉|炸|煤)/.test(s)) return '🔥';
    if (/(石|砖|水泥|砂|土|矿)/.test(s)) return '🪨';
    return '📦';
  }

  function getAllCraftablePoolItems() {
    const inv = getCurrentInventoryState();
    const pool = [];
    INVENTORY_CATEGORIES.forEach(cat => {
      if (cat.key === 'Blueprints') return;
      const obj = inv[cat.key] || {};
      Object.entries(obj).forEach(([name, item]) => {
        if (!item || item.qty <= 0) return;
        pool.push({
          uid: `${cat.key}::${name}`,
          catKey: cat.key,
          catLabel: cat.label,
          catIcon: cat.icon,
          name,
          qty: item.qty,
          unit: item.unit || ''
        });
      });
    });
    return pool;
  }

  function isSimilarMaterialName(reqName, itemName) {
    const a = String(reqName ?? '').trim().toLowerCase();
    const b = String(itemName ?? '').trim().toLowerCase();
    if (!a || !b) return false;
    if (a === b) return true;
    if (a.includes(b) || b.includes(a)) return true;
    if (a.length >= 2 && b.length >= 2) {
      for (let i = 0; i <= a.length - 2; i++) {
        if (b.includes(a.slice(i, i + 2))) return true;
      }
    }
    return false;
  }

  function evaluateBlueprintStatus(recipe) {
    if (!Array.isArray(recipe) || recipe.length === 0) return 'empty';
    const pool = getAllCraftablePoolItems();

    const exactRemain = {};
    pool.forEach(p => { exactRemain[p.uid] = p.qty; });
    let allExactOk = true;
    for (const req of recipe) {
      let need = req.qty;
      for (const p of pool) {
        if (p.name === req.name && exactRemain[p.uid] > 0) {
          const take = Math.min(need, exactRemain[p.uid]);
          exactRemain[p.uid] = roundQty(exactRemain[p.uid] - take);
          need = roundQty(need - take);
          if (need <= 0) break;
        }
      }
      if (need > 0) { allExactOk = false; break; }
    }
    if (allExactOk) return 'ready';

    const subRemain = {};
    pool.forEach(p => { subRemain[p.uid] = p.qty; });
    let allSubOk = true;
    for (const req of recipe) {
      let need = req.qty;
      const reqLower = req.name.toLowerCase();
      const candidates = pool
        .filter(p => p.name.toLowerCase() === reqLower || p.name.toLowerCase().includes(reqLower))
        .sort((a, b) => (a.name.toLowerCase() === reqLower ? -1 : 1));
      for (const p of candidates) {
        if (subRemain[p.uid] > 0) {
          const take = Math.min(need, subRemain[p.uid]);
          subRemain[p.uid] = roundQty(subRemain[p.uid] - take);
          need = roundQty(need - take);
          if (need <= 0) break;
        }
      }
      if (need > 0) { allSubOk = false; break; }
    }
    return allSubOk ? 'substitute' : 'missing';
  }

  // ============================================================================
  // 【物资储备页面渲染与交互】
  // ============================================================================
  function setInventoryMode(nextMode) {
    inventoryMode = nextMode;
    if (nextMode !== 'merge') mergeSelectedItems = [];
    if (nextMode !== 'use') lastUseInjectEndPos = null;
    renderInventoryView();
  }

  function injectItemNameToChatInput(itemName) {
    const $ta = $parent('#send_textarea');
    if (!$ta.length) {
      notify('warning', '未找到酒馆聊天输入框 (#send_textarea)', '末日 · 物资储备');
      return;
    }
    const el = $ta[0];
    const currentVal = String($ta.val() ?? '');
    const isFocused = parentDoc.activeElement === el;
    let start = typeof el.selectionStart === 'number' ? el.selectionStart : currentVal.length;
    let end = typeof el.selectionEnd === 'number' ? el.selectionEnd : currentVal.length;
    if (!isFocused && start === 0 && end === 0 && currentVal.length > 0) {
      start = currentVal.length;
      end = currentVal.length;
    }

    const before = currentVal.slice(0, start);
    const after = currentVal.slice(end);
    const isConsecutive = lastUseInjectEndPos !== null && start === lastUseInjectEndPos && start === end;
    const needSep = isConsecutive && before.length > 0 && !/[、,，;；\s:：]$/.test(before);
    const insertText = (needSep ? '、' : '') + itemName;

    const nextVal = before + insertText + after;
    const nextPos = before.length + insertText.length;

    $ta.val(nextVal);
    el.focus();
    try { el.setSelectionRange(nextPos, nextPos); } catch (_) {}
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));

    lastUseInjectEndPos = nextPos;
    notify('info', `已填入输入框：${itemName}`, '末日 · 使用物资');
  }

  function updateInventoryModeToolbar() {
    const $mergeBtn = $container.find('#xd-inv-merge-btn');
    const $useBtn = $container.find('#xd-inv-use-btn');
    const $bar = $container.find('#xd-inv-mode-bar');
    const $hint = $container.find('#xd-inv-mode-hint');
    const $actions = $container.find('#xd-inv-mode-actions');

    $mergeBtn.toggleClass('mode-active', inventoryMode === 'merge');
    $useBtn.toggleClass('mode-active', inventoryMode === 'use');

    if (inventoryMode === 'merge') {
      $bar.addClass('visible');
      $hint.text(`合并/整理模式：已选 ${mergeSelectedItems.length} 项（单选可改名/换类）`);
      $actions.html(`
        <button type="button" class="nb-back-btn mode-active" id="xd-merge-confirm-open" ${mergeSelectedItems.length === 0 ? 'disabled' : ''}>确认(${mergeSelectedItems.length})</button>
        <button type="button" class="nb-back-btn" id="xd-mode-exit-btn">取消</button>
      `);
    } else if (inventoryMode === 'use') {
      $bar.addClass('visible');
      $hint.text('使用模式：点击任意物品即刻填入输入框');
      $actions.html(`<button type="button" class="nb-back-btn" id="xd-mode-exit-btn">完成</button>`);
    } else {
      $bar.removeClass('visible');
    }
  }

  function renderInventoryView() {
    const $coins = $container.find('#xd-inv-coins-val');
    const $bookLbl = $container.find('#xd-inv-book-label');
    const $grid = $container.find('#xd-inv-grid');
    if (!$grid.length) return;

    const inv = getCurrentInventoryState();
    const placedVehicleItems = getPlacedVehicleItems();

    $coins.text(formatQty(inv.Coins ?? 0));
    $bookLbl.text(`同步世界书：${getCurrentInventoryBookName() || '未检测'}`);
    updateInventoryModeToolbar();

    const kw = String(inventorySearchQuery || '').trim().toLowerCase();
    $container.find('#xd-inv-search-clear').toggleClass('visible', kw.length > 0);

    const mergeKeySet = new Set(mergeSelectedItems.map(x => `${x.catKey}::${x.name}`));
    let htmlStr = '';
    let matchedAny = false;

    INVENTORY_CATEGORIES.forEach(cat => {
      if (cat.key === 'Blueprints') return;
      const itemsObj = inv[cat.key] || {};
      let entries = Object.entries(itemsObj);

      if (kw) {
        entries = entries.filter(([name, item]) => {
          if (name.toLowerCase().includes(kw)) return true;
          if (cat.key === 'Blueprints' && Array.isArray(item.recipe)) {
            return item.recipe.some(r => r.name.toLowerCase().includes(kw));
          }
          return false;
        });
        if (entries.length === 0) return;
      }

      matchedAny = true;
      const totalTypes = entries.length;
      let itemsHtml = '';

      if (totalTypes > 0) {
        itemsHtml = entries.map(([name, item]) => {
          const isBp = cat.key === 'Blueprints';
          const isTool = cat.key === 'Tools';
          const itemUid = `${cat.key}::${name}`;
          const isSelectedMerge = inventoryMode === 'merge' && mergeKeySet.has(itemUid);
          const isDimmedMerge = inventoryMode === 'merge' && isBp;
          const isClickable =
            (inventoryMode === 'use') ||
            (inventoryMode === 'merge' && !isBp) ||
            (inventoryMode === 'normal' && isBp);

          const chipClasses = [
            'xd-inv-item-chip',
            isClickable ? 'clickable' : '',
            isSelectedMerge ? 'selected-chip' : '',
            isDimmedMerge ? 'dimmed-chip' : ''
          ].filter(Boolean).join(' ');

          if (isBp) {
            const st = evaluateBlueprintStatus(item.recipe);
            const badgeTextMap = {
              ready: '可制作',
              substitute: '有替代',
              missing: '缺材料',
              empty: '无配方'
            };
            return `
              <span class="${chipClasses}" data-cat="${escapeHtml(cat.key)}" data-name="${escapeHtml(name)}" title="${inventoryMode === 'use' ? '点击填入输入框' : '点击查看所需材料并制作'}">
                <span>${escapeHtml(name)}</span>
                <span class="xd-bp-badge ${st}">${badgeTextMap[st]}</span>
              </span>
            `;
          }

          const qtyLabel = `×${formatQty(item.qty)}${item.unit || ''}`;
          let extraBtnHtml = '';
          if (isTool && inventoryMode === 'normal') {
            const isPlaced = placedVehicleItems.has(name);
            extraBtnHtml = `<button type="button" class="xd-place-btn ${isPlaced ? 'placed' : ''}" data-name="${escapeHtml(name)}" title="点击切换是否放置于载具上">${isPlaced ? '已放置' : '未放置'}</button>`;
          }

          return `
            <span class="${chipClasses}" data-cat="${escapeHtml(cat.key)}" data-name="${escapeHtml(name)}">
              ${isSelectedMerge ? '<span>✓</span>' : ''}
              <span>${escapeHtml(name)}</span>
              <span class="xd-inv-item-qty">${escapeHtml(qtyLabel)}</span>
              ${extraBtnHtml}
            </span>
          `;
        }).join('');
      } else {
        itemsHtml = `<span class="xd-inv-empty-tip">暂无此类物资</span>`;
      }

      htmlStr += `
        <div class="xd-inv-cat-card">
          <div class="xd-inv-cat-head">
            <span class="xd-inv-cat-title"><span>${cat.icon}</span><span>${escapeHtml(cat.label)}</span></span>
            <span class="xd-inv-cat-count">${totalTypes} 种</span>
          </div>
          <div class="xd-inv-items-wrap">${itemsHtml}</div>
        </div>
      `;
    });

    if (kw && !matchedAny) {
      htmlStr = `<div class="xd-inv-cat-card" style="text-align:center; padding:24px 10px; color:#8d6e60; font-size:12px;">未找到包含「${escapeHtml(inventorySearchQuery)}」的物资</div>`;
    }

    $grid.html(htmlStr);
    if (typeof onInventoryRendered === 'function') onInventoryRendered();
  }

  $container.find('#xd-inv-search-input').on('input', function () {
    inventorySearchQuery = $parent(this).val() || '';
    renderInventoryView();
  });

  $container.find('#xd-inv-search-clear').on('click', () => {
    inventorySearchQuery = '';
    $container.find('#xd-inv-search-input').val('').focus();
    renderInventoryView();
  });

  $container.find('#xd-inv-refresh-btn').on('click', async function () {
    const $btn = $parent(this);
    const oldText = $btn.text();
    $btn.prop('disabled', true).text('读取中...');
    try {
      await loadInventoryFromWorldbook();
      notify('success', '已从世界书同步最新物资与载具用品', '末日 · 物资储备');
    } finally {
      $btn.prop('disabled', false).text(oldText);
    }
  });

  $container.find('#xd-inv-merge-btn').on('click', () => {
    setInventoryMode(inventoryMode === 'merge' ? 'normal' : 'merge');
  });

  $container.find('#xd-inv-use-btn').on('click', () => {
    setInventoryMode(inventoryMode === 'use' ? 'normal' : 'use');
  });

  $container.on('click', '#xd-mode-exit-btn', () => {
    setInventoryMode('normal');
  });

  $container.on('click', '.xd-place-btn', async function (e) {
    e.stopPropagation();
    const $btn = $parent(this);
    const itemName = String($btn.attr('data-name') || '').trim();
    if (!itemName) return;

    const placedVehicleItems = getPlacedVehicleItems();
    const wasPlaced = placedVehicleItems.has(itemName);
    if (wasPlaced) placedVehicleItems.delete(itemName);
    else placedVehicleItems.add(itemName);

    renderInventoryView();
    try {
      await savePlacedVehicleItemsToWorldbook();
      notify('success', `${itemName} 已设为【${wasPlaced ? '未放置' : '已放置'}】，已同步世界书「${VEHICLE_ITEMS_ENTRY_NAME}」`, '末日 · 载具用品');
    } catch (err) {
      if (wasPlaced) placedVehicleItems.add(itemName);
      else placedVehicleItems.delete(itemName);
      renderInventoryView();
      notify('error', `同步载具用品失败：${err?.message || err}`, '末日 · 载具用品');
    }
  });

  $container.on('click', '.xd-inv-item-chip', function (e) {
    if ($parent(e.target).closest('.xd-place-btn').length > 0) return;
    const catKey = String($parent(this).attr('data-cat') || '');
    const itemName = String($parent(this).attr('data-name') || '');
    if (!catKey || !itemName) return;

    if (inventoryMode === 'use') {
      injectItemNameToChatInput(itemName);
      return;
    }

    if (inventoryMode === 'merge') {
      if (catKey === 'Blueprints') {
        notify('info', '图纸不支持与其他物品合并', '末日 · 物资整理');
        return;
      }
      const idx = mergeSelectedItems.findIndex(x => x.catKey === catKey && x.name === itemName);
      if (idx >= 0) mergeSelectedItems.splice(idx, 1);
      else mergeSelectedItems.push({ catKey, name: itemName });
      renderInventoryView();
      return;
    }

    if (inventoryMode === 'normal' && catKey === 'Blueprints') {
      openBlueprintCraftModal(itemName);
    }
  });

  // ============================================================================
  // 【物资合并 / 改名 / 换分类 弹窗】
  // ============================================================================
  $container.on('click', '#xd-merge-confirm-open', () => {
    if (mergeSelectedItems.length === 0) return;
    const inv = getCurrentInventoryState();
    const picked = [];
    let totalQty = 0;
    let firstUnit = '';
    mergeSelectedItems.forEach(({ catKey, name }) => {
      const item = inv[catKey]?.[name];
      if (!item || item.qty <= 0) return;
      picked.push({ catKey, name, qty: item.qty, unit: item.unit || '' });
      totalQty = roundQty(totalQty + item.qty);
      if (!firstUnit && item.unit) firstUnit = item.unit;
    });
    if (picked.length === 0) return;

    const first = picked[0];
    const nonBpCats = INVENTORY_CATEGORIES.filter(c => c.key !== 'Blueprints');
    const summaryText = picked.map(p => `${p.name}×${formatQty(p.qty)}${p.unit}`).join(' + ');

    setActiveModalState({ type: 'merge', picked, totalQty, targetCat: first.catKey });

    $modalOverlay.html(`
      <div class="xd-craft-dialog">
        <button type="button" class="xd-craft-close" id="xd-modal-close-btn">×</button>
        <div class="xd-craft-header">
          <span class="xd-craft-spark">✦·</span>
          <span class="xd-craft-title">${picked.length > 1 ? '合并同类物资' : '编辑 / 移动物资'}</span>
          <span class="xd-craft-spark">·✦</span>
        </div>
        <div class="xd-craft-body">
          <div class="xd-card">
            <div class="xd-label">已选条目（合并后总数：${escapeHtml(formatQty(totalQty))}）</div>
            <div style="font-size:11px; color:#7d5e50; line-height:1.5; word-break:break-all;">${escapeHtml(summaryText)}</div>
          </div>
          <div class="xd-card">
            <label class="xd-label">新物品名称</label>
            <input type="text" class="set-input" id="xd-merge-new-name" value="${escapeHtml(first.name)}" placeholder="输入统一后的物品名称..." />
          </div>
          <div style="display:flex; gap:8px;">
            <div class="xd-card" style="flex:1;">
              <label class="xd-label">合并后数量</label>
              <input type="text" class="set-input" value="${escapeHtml(formatQty(totalQty))}" readonly style="background:#efe4da; font-weight:800;" />
            </div>
            <div class="xd-card" style="flex:1;">
              <label class="xd-label">单位（L / kg / 个）</label>
              <input type="text" class="set-input" id="xd-merge-new-unit" value="${escapeHtml(firstUnit || '个')}" />
            </div>
          </div>
          <div class="xd-card">
            <label class="xd-label">归属分类</label>
            <div class="xd-craft-cat-grid" id="xd-merge-cat-grid">
              ${nonBpCats.map(c => `
                <button type="button" class="xd-craft-cat-btn ${c.key === first.catKey ? 'active' : ''}" data-cat="${escapeHtml(c.key)}">${c.icon} ${escapeHtml(c.label)}</button>
              `).join('')}
            </div>
          </div>
        </div>
        <button type="button" class="xd-craft-action-btn" id="xd-merge-exec-btn">确认保存</button>
      </div>
    `).addClass('open');
  });

  $modalOverlay.on('click', '#xd-modal-close-btn', closeXdModal);

  $modalOverlay.on('click', '#xd-merge-cat-grid .xd-craft-cat-btn', function () {
    const activeModalState = getActiveModalState();
    if (!activeModalState || activeModalState.type !== 'merge') return;
    activeModalState.targetCat = String($parent(this).attr('data-cat') || '');
    $modalOverlay.find('#xd-merge-cat-grid .xd-craft-cat-btn').removeClass('active');
    $parent(this).addClass('active');
  });

  $modalOverlay.on('click', '#xd-merge-exec-btn', async function () {
    const activeModalState = getActiveModalState();
    if (!activeModalState || activeModalState.type !== 'merge') return;
    const newName = String($modalOverlay.find('#xd-merge-new-name').val() || '').trim();
    const newUnit = String($modalOverlay.find('#xd-merge-new-unit').val() || '').trim();
    const targetCat = activeModalState.targetCat;
    if (!newName) {
      notify('warning', '物品名称不能为空', '末日 · 物资整理');
      return;
    }

    const $btn = $parent(this);
    $btn.prop('disabled', true).text('保存中...');
    try {
      const nextState = cloneInventoryState(getCurrentInventoryState());
      const placedVehicleItems = getPlacedVehicleItems();
      let hadPlacedVehicle = false;

      activeModalState.picked.forEach(p => {
        if (p.catKey === 'Tools' && placedVehicleItems.has(p.name)) {
          hadPlacedVehicle = true;
          placedVehicleItems.delete(p.name);
        }
        delete nextState[p.catKey][p.name];
      });

      const existTarget = nextState[targetCat][newName];
      if (existTarget) {
        existTarget.qty = roundQty(existTarget.qty + activeModalState.totalQty);
        if (newUnit) existTarget.unit = newUnit;
      } else {
        nextState[targetCat][newName] = { qty: activeModalState.totalQty, unit: newUnit };
      }

      if (hadPlacedVehicle && targetCat === 'Tools') {
        placedVehicleItems.add(newName);
      }

      const savedBook = await saveInventoryToWorldbook(nextState);
      if (hadPlacedVehicle) {
        await savePlacedVehicleItemsToWorldbook(savedBook);
      }

      closeXdModal();
      setInventoryMode('normal');
      notify('success', `已整理为「${newName}×${formatQty(activeModalState.totalQty)}${newUnit}」并同步世界书`, '末日 · 物资整理');
    } catch (err) {
      notify('error', `合并保存失败：${err?.message || err}`, '末日 · 物资整理');
      $btn.prop('disabled', false).text('确认保存');
    }
  });

  // ============================================================================
  // 【图纸与工作台制作弹窗】
  // ============================================================================
  function openCraftModalCommon({ sourceType, titleName, outputName, recipe }) {
    const safeRecipe = Array.isArray(recipe) ? recipe : [];
    const pool = getAllCraftablePoolItems();
    const selections = safeRecipe.map(req =>
      pool.filter(p => p.name === req.name).map(p => p.uid)
    );

    setActiveModalState({
      type: 'craft',
      sourceType,
      bpName: titleName,
      recipe: safeRecipe,
      selections,
      expandedRowIdx: -1,
      subSearch: '',
      step: 'materials',
      outputName: outputName || titleName
    });

    renderCraftModal();
    $modalOverlay.addClass('open');
  }

  function openBlueprintCraftModal(bpName) {
    const bpItem = getCurrentInventoryState().Blueprints?.[bpName];
    if (!bpItem) return;
    const defaultOutputName = bpName.replace(/(制作图纸|设计图纸|设计图|图纸|蓝图)$/, '').trim() || bpName;
    openCraftModalCommon({
      sourceType: 'blueprint',
      titleName: bpName,
      outputName: defaultOutputName,
      recipe: bpItem.recipe
    });
  }

  function openWorkbenchRecipeModal(level, itemName) {
    const lvObj = WORKBENCH_LEVELS.find(w => w.level === level);
    const target = lvObj?.items?.find(it => it.name === itemName);
    if (!target) return;
    openCraftModalCommon({
      sourceType: 'workbench',
      titleName: target.name,
      outputName: target.name,
      recipe: target.recipe
    });
  }

  function computeCraftPlan(state) {
    const pool = getAllCraftablePoolItems();
    const poolMap = new Map(pool.map(p => [p.uid, p]));
    const remainMap = {};
    pool.forEach(p => { remainMap[p.uid] = p.qty; });

    const rowResults = state.recipe.map((req, rowIdx) => {
      const selectedUids = (state.selections[rowIdx] || []).filter(uid => poolMap.has(uid));
      let needLeft = req.qty;
      let covered = 0;
      const deductions = [];

      selectedUids.forEach(uid => {
        const item = poolMap.get(uid);
        const avail = remainMap[uid] || 0;
        if (avail <= 0 || needLeft <= 0) return;
        const take = roundQty(Math.min(needLeft, avail));
        if (take > 0) {
          remainMap[uid] = roundQty(avail - take);
          covered = roundQty(covered + take);
          needLeft = roundQty(needLeft - take);
          deductions.push({ uid, catKey: item.catKey, name: item.name, amount: take, unit: item.unit });
        }
      });

      let totalSelectedAvail = 0;
      const tempStartRemain = {};
      deductions.forEach(d => { tempStartRemain[d.uid] = d.amount; });
      selectedUids.forEach(uid => {
        totalSelectedAvail = roundQty(totalSelectedAvail + (tempStartRemain[uid] || 0) + (remainMap[uid] || 0));
      });

      return {
        req,
        selectedUids,
        covered,
        displayHave: totalSelectedAvail,
        satisfied: needLeft <= 0,
        deductions
      };
    });

    const allSatisfied = state.recipe.length > 0 && rowResults.every(r => r.satisfied);
    return { pool, poolMap, rowResults, allSatisfied };
  }

  function renderCraftModal() {
    const st = getActiveModalState();
    if (!st || st.type !== 'craft') return;
    const plan = computeCraftPlan(st);

    let rowsHtml = '';
    if (st.recipe.length === 0) {
      rowsHtml = `<div style="text-align:center; padding:26px 12px; color:#8d6e60; font-size:12px;">该图纸未包含有效材料配方，无法自动制作</div>`;
    } else {
      rowsHtml = plan.rowResults.map((res, rowIdx) => {
        const isExpanded = st.expandedRowIdx === rowIdx;
        const icon = getMaterialIcon(res.req.name);
        const needText = `${formatQty(res.req.qty)}${res.req.unit || ''}`;

        let subHint = '';
        if (res.deductions.length > 0 && (res.deductions.length > 1 || res.deductions[0].name !== res.req.name)) {
          subHint = `扣减顺序：${res.deductions.map(d => `${d.name}×${formatQty(d.amount)}${d.unit}`).join(' → ')}`;
        } else if (!res.satisfied) {
          const hasSimilar = plan.pool.some(p => p.name !== res.req.name && isSimilarMaterialName(res.req.name, p.name));
          subHint = hasSimilar ? '💡 有相似材料可点此混合凑数' : '点击可手动指定替代材料';
        } else {
          subHint = '点击可调整或混合其他材料';
        }

        let drawerHtml = '';
        if (isExpanded) {
          const kw = st.subSearch.trim().toLowerCase();
          const similarItems = plan.pool.filter(p => isSimilarMaterialName(res.req.name, p.name));
          const similarUidSet = new Set(similarItems.map(p => p.uid));
          const otherItems = plan.pool.filter(p => !similarUidSet.has(p.uid) && (!kw || p.name.toLowerCase().includes(kw)));

          const renderOpt = (p) => {
            const orderIdx = res.selectedUids.indexOf(p.uid);
            const checked = orderIdx >= 0;
            return `
              <div class="xd-craft-sub-opt ${checked ? 'checked' : ''}" data-row="${rowIdx}" data-uid="${escapeHtml(p.uid)}">
                <div class="xd-craft-sub-opt-left">
                  ${checked ? `<span class="xd-craft-order-badge">${orderIdx + 1}</span>` : `<span style="width:16px;text-align:center;color:#b89c8d;">○</span>`}
                  <span>${escapeHtml(p.name)}</span>
                  <span style="font-size:10px;color:#9a7b6c;">[${escapeHtml(p.catLabel)}]</span>
                </div>
                <span style="font-family:monospace;font-weight:800;color:#8c543e;">×${formatQty(p.qty)}${escapeHtml(p.unit)}</span>
              </div>
            `;
          };

          drawerHtml = `
            <div class="xd-craft-sub-drawer">
              <div class="xd-craft-sub-sec-title">✨ 疑似可用（可多选混合凑数，按勾选数字顺序扣除）</div>
              <div class="xd-craft-sub-list">
                ${similarItems.length > 0
                  ? similarItems.map(renderOpt).join('')
                  : `<div style="font-size:11px; color:#9a7d6f; padding:4px;">背包中暂无名称相似的物品</div>`}
              </div>
              <div class="xd-craft-sub-sec-title" style="margin-top:2px;">📦 全部物资手动指定</div>
              <input type="text" class="set-input xd-craft-sub-search" data-row="${rowIdx}" value="${escapeHtml(st.subSearch)}" placeholder="搜索背包内其他物品..." style="padding:4px 8px; font-size:11px;" />
              <div class="xd-craft-sub-list">
                ${otherItems.length > 0
                  ? otherItems.map(renderOpt).join('')
                  : `<div style="font-size:11px; color:#9a7d6f; padding:4px;">无更多匹配物资</div>`}
              </div>
            </div>
          `;
        }

        return `
          <div class="xd-craft-mat-card ${isExpanded ? 'expanded' : ''}">
            <div class="xd-craft-mat-row" data-row="${rowIdx}">
              <div class="xd-craft-mat-left">
                <div class="xd-craft-mat-icon">${icon}</div>
                <div class="xd-craft-mat-info">
                  <div class="xd-craft-mat-name">${escapeHtml(res.req.name)}</div>
                  <div class="xd-craft-mat-sub">${escapeHtml(subHint)}</div>
                </div>
              </div>
              <div class="xd-craft-mat-progress">
                <span class="have ${res.satisfied ? 'ok' : 'short'}">${formatQty(res.displayHave)}</span>
                <span class="need"> / ${escapeHtml(needText)}</span>
              </div>
            </div>
            ${drawerHtml}
          </div>
        `;
      }).join('');
    }

    $modalOverlay.html(`
      <div class="xd-craft-dialog">
        <button type="button" class="xd-craft-close" id="xd-modal-close-btn">×</button>
        <div class="xd-craft-header">
          <span class="xd-craft-spark">✦·</span>
          <span class="xd-craft-title">${escapeHtml(st.bpName)}</span>
          <span class="xd-craft-spark">·✦</span>
        </div>
        <div class="xd-craft-body">${rowsHtml}</div>
        <button type="button" class="xd-craft-action-btn" id="xd-craft-next-btn" ${plan.allSatisfied ? '' : 'disabled'}>
          ${plan.allSatisfied ? '制作' : '材料不足'}
        </button>
      </div>
    `);
  }

  $modalOverlay.on('click', '.xd-craft-mat-row', function () {
    const activeModalState = getActiveModalState();
    if (!activeModalState || activeModalState.type !== 'craft') return;
    const rowIdx = Number($parent(this).attr('data-row'));
    activeModalState.expandedRowIdx = activeModalState.expandedRowIdx === rowIdx ? -1 : rowIdx;
    activeModalState.subSearch = '';
    renderCraftModal();
  });

  $modalOverlay.on('click', '.xd-craft-sub-opt', function (e) {
    e.stopPropagation();
    const activeModalState = getActiveModalState();
    if (!activeModalState || activeModalState.type !== 'craft') return;
    const rowIdx = Number($parent(this).attr('data-row'));
    const uid = String($parent(this).attr('data-uid') || '');
    const list = activeModalState.selections[rowIdx] || [];
    const pos = list.indexOf(uid);
    if (pos >= 0) list.splice(pos, 1);
    else list.push(uid);
    activeModalState.selections[rowIdx] = list;
    renderCraftModal();
  });

  $modalOverlay.on('input', '.xd-craft-sub-search', function (e) {
    e.stopPropagation();
    const activeModalState = getActiveModalState();
    if (!activeModalState || activeModalState.type !== 'craft') return;
    activeModalState.subSearch = $parent(this).val() || '';
    const caret = this.selectionStart;
    renderCraftModal();
    const $input = $modalOverlay.find('.xd-craft-sub-search');
    if ($input.length) {
      $input[0].focus();
      try { $input[0].setSelectionRange(caret, caret); } catch (_) {}
    }
  });

  $modalOverlay.on('click', '#xd-craft-next-btn', () => {
    const activeModalState = getActiveModalState();
    if (!activeModalState || activeModalState.type !== 'craft') return;
    const plan = computeCraftPlan(activeModalState);
    if (!plan.allSatisfied) {
      notify('error', '材料库存不足，无法制作', '末日 · 图纸制作');
      return;
    }

    const $ta = $parent('#send_textarea');
    if (!$ta.length) {
      notify('warning', '未找到酒馆聊天输入框 (#send_textarea)', '末日 · 图纸制作');
      return;
    }

    const usedMap = new Map();
    plan.rowResults.forEach(r => {
      r.deductions.forEach(d => {
        const key = `${d.name}::${d.unit || ''}`;
        const prev = usedMap.get(key);
        if (prev) {
          prev.amount = roundQty(prev.amount + d.amount);
        } else {
          usedMap.set(key, { name: d.name, amount: d.amount, unit: d.unit || '' });
        }
      });
    });

    const usedText = Array.from(usedMap.values())
      .map(d => `${d.name}×${formatQty(d.amount)}${d.unit}`)
      .join('、');

    const craftName = activeModalState.outputName || activeModalState.bpName;
    const craftPrompt = activeModalState.sourceType === 'workbench'
      ? `使用工作台制作「${craftName}」（消耗材料：${usedText}）`
      : `使用「${activeModalState.bpName}」制作「${craftName}」（消耗材料：${usedText}）`;

    const el = $ta[0];
    const currentVal = String($ta.val() ?? '');
    const separator = currentVal.trim().length > 0
      ? (currentVal.endsWith('\n') ? '' : '\n')
      : '';
    const nextVal = currentVal + separator + craftPrompt;

    $ta.val(nextVal);
    el.focus();
    try { el.setSelectionRange(nextVal.length, nextVal.length); } catch (_) {}
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));

    closeXdModal();
    notify('success', `已将「${craftName}」制作信息填入输入框`, '末日 · 图纸制作');
  });

  return {
    renderInventoryView,
    evaluateBlueprintStatus,
    openBlueprintCraftModal,
    openWorkbenchRecipeModal
  };
}
