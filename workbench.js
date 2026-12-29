export function createWorkbenchModule({
  $container,
  $parent,
  $modalOverlay,
  escapeHtml,
  notify,
  WORKBENCH_LEVELS,
  INVENTORY_CATEGORIES,
  roundQty,
  formatQty,
  cloneInventoryState,
  getCurrentInventoryState,
  evaluateBlueprintStatus,
  detectCurrentVehicleLevel,
  openBlueprintCraftModal,
  openWorkbenchRecipeModal,
  renderCookingPane,
  loadInventoryFromWorldbook,
  saveInventoryToWorldbook,
  pruneAndSyncPlacedVehicleItems,
  buildDisassembleMessages,
  callAIMessages,
  parseDisassembleResult,
  stApiConfig,
  getActiveModalState,
  setActiveModalState,
  closeXdModal
}) {
  let workbenchSubTab = 'craft'; // 'craft' | 'disassemble'
  let disassembleSelected = {}; // { [uid]: { catKey, name, qty, maxQty, unit } }
  let isDisassembleRunning = false;
  let disassembleAbortController = null;

  function pruneDisassembleSelection() {
    const inv = getCurrentInventoryState();
    Object.keys(disassembleSelected).forEach(uid => {
      const sel = disassembleSelected[uid];
      const real = inv[sel.catKey]?.[sel.name];
      if (!real || real.qty <= 0) {
        delete disassembleSelected[uid];
      } else {
        sel.maxQty = real.qty;
        sel.unit = real.unit || '';
        if (sel.qty > real.qty) sel.qty = real.qty;
      }
    });
  }

  function updateDisassembleFooterUI() {
    const count = Object.keys(disassembleSelected).length;
    const $runBtn = $container.find('#xd-dis-run-btn');
    if (isDisassembleRunning) {
      $runBtn.prop('disabled', false).text('⏹ 中断分解').addClass('running');
    } else {
      $runBtn.prop('disabled', count === 0).text(`♻️ 分解所选 (${count})`).removeClass('running');
    }
  }

  function renderWorkbenchCraftPane(vehicleLv) {
    const $pane = $container.find('#xd-wb-craft-pane');
    if (!$pane.length) return;

    const inv = getCurrentInventoryState();
    const badgeTextMap = {
      ready: '可制作',
      substitute: '有替代',
      missing: '缺材料',
      empty: '无配方'
    };

    // 1. 已收集图纸区块
    const bpEntries = Object.entries(inv.Blueprints || {});
    const bpItemsHtml = bpEntries.length > 0
      ? bpEntries.map(([name, item]) => {
          const st = evaluateBlueprintStatus(item.recipe);
          return `
            <span class="xd-inv-item-chip clickable xd-wb-bp-chip" data-name="${escapeHtml(name)}" title="点击查看所需材料并制作">
              <span>${escapeHtml(name)}</span>
              <span class="xd-bp-badge ${st}">${badgeTextMap[st]}</span>
            </span>
          `;
        }).join('')
      : `<span class="xd-inv-empty-tip">暂未收集到图纸</span>`;

    let htmlStr = `
      <div class="xd-inv-cat-card">
        <div class="xd-inv-cat-head">
          <span class="xd-inv-cat-title"><span>📐</span><span>已收集图纸</span></span>
          <span class="xd-inv-cat-count">${bpEntries.length} 张</span>
        </div>
        <div class="xd-inv-items-wrap">${bpItemsHtml}</div>
      </div>
    `;

    // 2. 已解锁的系统图纸（合并 1 ～ vehicleLv）
    const unlockedSystemItems = [];
    WORKBENCH_LEVELS.filter(w => w.level <= vehicleLv).forEach(w => {
      w.items.forEach(it => {
        unlockedSystemItems.push({ level: w.level, ...it });
      });
    });

    const sysItemsHtml = unlockedSystemItems.length > 0
      ? unlockedSystemItems.map(it => {
          const st = evaluateBlueprintStatus(it.recipe);
          return `
            <span class="xd-inv-item-chip clickable xd-wb-recipe-chip" data-level="${it.level}" data-name="${escapeHtml(it.name)}" title="点击查看所需材料并制作">
              <span>${escapeHtml(it.name)}</span>
              <span class="xd-bp-badge ${st}">${badgeTextMap[st]}</span>
            </span>
          `;
        }).join('')
      : `<span class="xd-inv-empty-tip">暂无已解锁的系统图纸</span>`;

    htmlStr += `
      <div class="xd-inv-cat-card">
        <div class="xd-inv-cat-head">
          <span class="xd-inv-cat-title"><span>🔨</span><span>系统图纸</span></span>
          <span class="xd-inv-cat-count">${unlockedSystemItems.length} 项</span>
        </div>
        <div class="xd-inv-items-wrap">${sysItemsHtml}</div>
      </div>
    `;

    $pane.html(htmlStr);
  }

  function renderWorkbenchDisassemblePane() {
    const $grid = $container.find('#xd-wb-disassemble-grid');
    if (!$grid.length) return;
    pruneDisassembleSelection();

    const inv = getCurrentInventoryState();
    let htmlStr = '';
    INVENTORY_CATEGORIES.forEach(cat => {
      if (cat.key === 'Blueprints' || cat.key === 'Recipes') return;
      const entries = Object.entries(inv[cat.key] || {});
      const itemsHtml = entries.length > 0
        ? entries.map(([name, item]) => {
            const uid = `${cat.key}::${name}`;
            const sel = disassembleSelected[uid];
            const isSelected = Boolean(sel);
            const qtyLabel = `×${formatQty(item.qty)}${item.unit || ''}`;

            const stepperHtml = isSelected ? `
              <span class="xd-qty-stepper">
                <button type="button" class="xd-qty-step-btn xd-dis-step-dec" data-uid="${escapeHtml(uid)}">-</button>
                <span class="xd-qty-step-val">${escapeHtml(formatQty(sel.qty))}</span>
                <button type="button" class="xd-qty-step-btn xd-dis-step-inc" data-uid="${escapeHtml(uid)}">+</button>
              </span>
            ` : '';

            return `
              <span class="xd-inv-item-chip clickable xd-dis-item-chip ${isSelected ? 'selected-chip' : ''}" data-cat="${escapeHtml(cat.key)}" data-name="${escapeHtml(name)}">
                ${isSelected ? '<span>✓</span>' : ''}
                <span>${escapeHtml(name)}</span>
                <span class="xd-inv-item-qty">${escapeHtml(qtyLabel)}</span>
                ${stepperHtml}
              </span>
            `;
          }).join('')
        : `<span class="xd-inv-empty-tip">暂无此类物资</span>`;

      htmlStr += `
        <div class="xd-inv-cat-card">
          <div class="xd-inv-cat-head">
            <span class="xd-inv-cat-title"><span>${cat.icon}</span><span>${escapeHtml(cat.label)}</span></span>
            <span class="xd-inv-cat-count">${entries.length} 种</span>
          </div>
          <div class="xd-inv-items-wrap">${itemsHtml}</div>
        </div>
      `;
    });

    $grid.html(htmlStr);
    updateDisassembleFooterUI();
  }

  function renderWorkbenchView() {
    const vehicleLv = detectCurrentVehicleLevel();
    const lvMeta = WORKBENCH_LEVELS.find(w => w.level === vehicleLv) || WORKBENCH_LEVELS[0];
    $container.find('#xd-wb-level-title').text(`Lv.${vehicleLv} · ${lvMeta.title}`);
    $container.find('#xd-wb-level-badge').text(`载具 Lv.${vehicleLv}`);

    $container.find('#xd-wb-subtabs .xd-seg-tab-btn').each(function () {
      const t = $parent(this).attr('data-subtab');
      $parent(this).toggleClass('active', t === workbenchSubTab);
    });

     $container.find('#xd-wb-craft-pane').css('display', workbenchSubTab === 'craft' ? 'flex' : 'none');
 $container.find('#xd-wb-cooking-pane').css('display', workbenchSubTab === 'cooking' ? 'flex' : 'none');
 $container.find('#xd-wb-disassemble-pane').css('display', workbenchSubTab === 'disassemble' ? 'flex' : 'none');

 renderWorkbenchCraftPane(vehicleLv);
 renderCookingPane?.();
 renderWorkbenchDisassemblePane();
  }

  $container.on('click', '#xd-wb-subtabs .xd-seg-tab-btn', function () {
    workbenchSubTab = String($parent(this).attr('data-subtab') || 'craft');
    renderWorkbenchView();
  });

  $container.find('#xd-wb-refresh-btn').on('click', async function () {
    const $btn = $parent(this);
    const oldText = $btn.text();
    $btn.prop('disabled', true).text('同步中...');
    try {
      await loadInventoryFromWorldbook();
      renderWorkbenchView();
      notify('success', `已同步物资，当前载具等级：Lv.${detectCurrentVehicleLevel()}`, '末日 · 工作台');
    } finally {
      $btn.prop('disabled', false).text(oldText);
    }
  });

  // 制作台点击：图纸 or 工作台内置配方
  $container.on('click', '.xd-wb-bp-chip', function () {
    const name = String($parent(this).attr('data-name') || '');
    if (name) openBlueprintCraftModal(name);
  });

  $container.on('click', '.xd-wb-recipe-chip', function () {
    const lv = Number($parent(this).attr('data-level') || 1);
    const name = String($parent(this).attr('data-name') || '');
    if (name) openWorkbenchRecipeModal(lv, name);
  });

  // 分解台勾选与数量 - 1 +
  $container.on('click', '.xd-dis-item-chip', function (e) {
    if ($parent(e.target).closest('.xd-qty-stepper').length > 0) return;
    const catKey = String($parent(this).attr('data-cat') || '');
    const name = String($parent(this).attr('data-name') || '');
    const real = getCurrentInventoryState()[catKey]?.[name];
    if (!real || real.qty <= 0) return;
    const uid = `${catKey}::${name}`;
    if (disassembleSelected[uid]) {
      delete disassembleSelected[uid];
    } else {
      disassembleSelected[uid] = {
        catKey,
        name,
        qty: real.qty >= 1 ? 1 : real.qty,
        maxQty: real.qty,
        unit: real.unit || ''
      };
    }
    renderWorkbenchDisassemblePane();
  });

  $container.on('click', '.xd-dis-step-dec', function (e) {
    e.stopPropagation();
    const uid = String($parent(this).attr('data-uid') || '');
    const sel = disassembleSelected[uid];
    if (!sel) return;
    const next = roundQty(sel.qty - 1);
    if (next <= 0) delete disassembleSelected[uid];
    else sel.qty = next;
    renderWorkbenchDisassemblePane();
  });

  $container.on('click', '.xd-dis-step-inc', function (e) {
    e.stopPropagation();
    const uid = String($parent(this).attr('data-uid') || '');
    const sel = disassembleSelected[uid];
    if (!sel) return;
    sel.qty = Math.min(sel.maxQty, roundQty(sel.qty + 1));
    renderWorkbenchDisassemblePane();
  });

  $container.find('#xd-dis-clear-btn').on('click', () => {
    disassembleSelected = {};
    renderWorkbenchDisassemblePane();
  });

  // 渲染分解结果确认弹窗
  function renderDisassembleConfirmModal() {
    const activeModalState = getActiveModalState();
    if (!activeModalState || activeModalState.type !== 'disassemble_confirm') return;
    const items = activeModalState.results || [];
    const validItems = items.filter(it => it.canDisassemble);
    const checkedItems = validItems.filter(it => it.checked);
    const allChecked = validItems.length > 0 && checkedItems.length === validItems.length;

    const cardsHtml = items.map((it, idx) => {
      const srcQtyStr = `${it.sourceName}×${formatQty(it.sourceQty)}${it.sourceUnit}`;
      let yieldsHtml = '';
      if (it.canDisassemble) {
        const tags = [];
        if (it.coins > 0) {
          tags.push(`<span class="xd-dis-yield-tag"><span class="xd-dis-yield-cat">求生币</span>+${formatQty(it.coins)}</span>`);
        }
        it.yields.forEach(y => {
          tags.push(`<span class="xd-dis-yield-tag"><span class="xd-dis-yield-cat">${escapeHtml(y.catLabel)}</span>${escapeHtml(y.name)}×${formatQty(y.qty)}${escapeHtml(y.unit)}</span>`);
        });
        yieldsHtml = `<div class="xd-dis-yield-wrap">${tags.join('')}</div>`;
      } else {
        yieldsHtml = `<div class="xd-dis-yield-wrap"><span class="xd-bp-badge missing">无法分解</span></div>`;
      }

      return `
        <div class="xd-dis-res-card ${it.canDisassemble ? (it.checked ? 'checked' : '') : 'disabled'}" data-idx="${idx}">
          <div class="xd-dis-res-head">
            <div class="xd-dis-res-src">
              <input type="checkbox" class="xd-dis-res-chk" data-idx="${idx}" ${it.checked ? 'checked' : ''} ${it.canDisassemble ? '' : 'disabled'} />
              <span>${escapeHtml(srcQtyStr)}</span>
            </div>
            <span style="font-size:10.5px; color:#8c6a5b;">${it.canDisassemble ? '可分解' : '无产出'}</span>
          </div>
          ${yieldsHtml}
          ${it.note ? `<div class="xd-dis-note">${escapeHtml(it.note)}</div>` : ''}
        </div>
      `;
    }).join('');

    $modalOverlay.html(`
      <div class="xd-craft-dialog">
        <button type="button" class="xd-craft-close" id="xd-modal-close-btn">×</button>
        <div class="xd-craft-header">
          <span class="xd-craft-spark">✦·</span>
          <span class="xd-craft-title">分解产物确认</span>
          <span class="xd-craft-spark">·✦</span>
        </div>
        <div style="display:flex; justify-content:space-between; align-items:center; padding:0 2px; flex-shrink:0;">
          <label style="display:inline-flex; align-items:center; gap:5px; font-size:12px; font-weight:700; color:#5b3f34; cursor:pointer;">
            <input type="checkbox" id="xd-dis-select-all" ${allChecked ? 'checked' : ''} ${validItems.length === 0 ? 'disabled' : ''} />
            <span>全选 (${checkedItems.length}/${validItems.length})</span>
          </label>
          <span style="font-size:10.5px; color:#846557;">确定后将直接更新世界书</span>
        </div>
        <div class="xd-craft-body">${cardsHtml}</div>
        <div style="display:flex; gap:8px; flex-shrink:0;">
          <button type="button" class="xd-craft-secondary-btn" id="xd-dis-cancel-btn" style="flex:1;">取消</button>
          <button type="button" class="xd-craft-action-btn" id="xd-dis-confirm-btn" style="flex:2; letter-spacing:1px;" ${checkedItems.length === 0 ? 'disabled' : ''}>确定 (${checkedItems.length})</button>
        </div>
      </div>
    `);
  }

  $modalOverlay.on('click', '.xd-dis-res-card', function (e) {
    const activeModalState = getActiveModalState();
    if (!activeModalState || activeModalState.type !== 'disassemble_confirm') return;
    if ($parent(e.target).is('input')) return;
    const idx = Number($parent(this).attr('data-idx'));
    const it = activeModalState.results?.[idx];
    if (!it || !it.canDisassemble) return;
    it.checked = !it.checked;
    renderDisassembleConfirmModal();
  });

  $modalOverlay.on('change', '.xd-dis-res-chk', function () {
    const activeModalState = getActiveModalState();
    if (!activeModalState || activeModalState.type !== 'disassemble_confirm') return;
    const idx = Number($parent(this).attr('data-idx'));
    const it = activeModalState.results?.[idx];
    if (!it || !it.canDisassemble) return;
    it.checked = $parent(this).is(':checked');
    renderDisassembleConfirmModal();
  });

  $modalOverlay.on('change', '#xd-dis-select-all', function () {
    const activeModalState = getActiveModalState();
    if (!activeModalState || activeModalState.type !== 'disassemble_confirm') return;
    const checked = $parent(this).is(':checked');
    activeModalState.results.forEach(it => {
      if (it.canDisassemble) it.checked = checked;
    });
    renderDisassembleConfirmModal();
  });

  $modalOverlay.on('click', '#xd-dis-cancel-btn', closeXdModal);

  $modalOverlay.on('click', '#xd-dis-confirm-btn', async function () {
    const activeModalState = getActiveModalState();
    if (!activeModalState || activeModalState.type !== 'disassemble_confirm') return;
    const toApply = (activeModalState.results || []).filter(it => it.canDisassemble && it.checked);
    if (toApply.length === 0) return;

    const $btn = $parent(this);
    $btn.prop('disabled', true).text('结算中...');
    try {
      const loaded = await loadInventoryFromWorldbook();
      const nextState = cloneInventoryState(loaded.state);

      toApply.forEach(it => {
        const srcObj = nextState[it.sourceCatKey]?.[it.sourceName];
        if (srcObj) {
          const left = roundQty(srcObj.qty - it.sourceQty);
          if (left > 0) srcObj.qty = left;
          else delete nextState[it.sourceCatKey][it.sourceName];
        }
        if (it.coins > 0) {
          nextState.Coins = roundQty((nextState.Coins || 0) + it.coins);
        }
        it.yields.forEach(y => {
          const exist = nextState[y.catKey]?.[y.name];
          if (exist) {
            exist.qty = roundQty(exist.qty + y.qty);
            if (!exist.unit && y.unit) exist.unit = y.unit;
          } else {
            nextState[y.catKey][y.name] = { qty: y.qty, unit: y.unit || '' };
          }
        });
      });

      const savedBook = await saveInventoryToWorldbook(nextState, loaded.bookName);
      await pruneAndSyncPlacedVehicleItems(savedBook);

      disassembleSelected = {};
      closeXdModal();
      renderWorkbenchView();
      notify('success', `已完成 ${toApply.length} 项物品分解，物资已同步至世界书「${savedBook}」`, '末日 · 分解台');
    } catch (err) {
      notify('error', `分解写入世界书失败：${err?.message || err}`, '末日 · 分解台');
      $btn.prop('disabled', false).text(`确定 (${toApply.length})`);
    }
  });

  // 点击分解台底部「分解所选」按钮
  $container.find('#xd-dis-run-btn').on('click', async () => {
    if (isDisassembleRunning) {
      isDisassembleRunning = false;
      if (disassembleAbortController) {
        try { disassembleAbortController.abort(); } catch (_) {}
        disassembleAbortController = null;
      }
      updateDisassembleFooterUI();
      notify('warning', '已中断分解评估', '末日 · 分解台');
      return;
    }

    pruneDisassembleSelection();
    const selectedList = Object.values(disassembleSelected);
    if (selectedList.length === 0) return;

    isDisassembleRunning = true;
    disassembleAbortController = new AbortController();
    updateDisassembleFooterUI();

    try {
      const messages = await buildDisassembleMessages(selectedList);
      const rawOut = await callAIMessages(
        messages,
        'xiandao_disassemble',
        disassembleAbortController.signal,
        stApiConfig,
        '末日 · 分解台'
      );
      if (!rawOut || !isDisassembleRunning) return;

      const parsed = parseDisassembleResult(rawOut, selectedList);
      if (parsed.length === 0) {
        notify('warning', '未能从 AI 回复中解析出有效的 <item> 分解块，请检查分解台预设或重试', '末日 · 分解台');
        return;
      }

      setActiveModalState({ type: 'disassemble_confirm', results: parsed });
      renderDisassembleConfirmModal();
      $modalOverlay.addClass('open');
    } catch (err) {
      console.error('[末日 · 分解台] 评估失败:', err);
      notify('error', `分解评估失败：${err?.message || err}`, '末日 · 分解台');
    } finally {
      isDisassembleRunning = false;
      disassembleAbortController = null;
      updateDisassembleFooterUI();
    }
  });

  return {
    renderWorkbenchView
  };
}
