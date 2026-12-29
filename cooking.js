export function createCookingModule({
  $container,
  $parent,
  $modalOverlay,
  escapeHtml,
  notify,
  INVENTORY_CATEGORIES,
  roundQty,
  formatQty,
  getCurrentInventoryState,
  getActiveModalState,
  setActiveModalState,
  closeXdModal
}) {
  const INGREDIENT_GROUPS = [
    { key: '肉类', icon: '🥩', label: '肉类' },
    { key: '蔬菜', icon: '🥬', label: '蔬菜' },
    { key: '主食', icon: '🌾', label: '主食' },
    { key: '调料', icon: '🧂', label: '调料' },
    { key: '液体', icon: '💧', label: '液体' }
  ];

  // 去掉末尾的 (肉类)/(蔬菜)/(主食)/(调料)/(液体) 标签
  function stripIngredientAttr(name) {
    return String(name ?? '').replace(/\s*[（(](?:肉类|蔬菜|主食|调料|液体)[)）]\s*$/, '').trim();
  }

  // 判断食谱材料项是否为通用大类，如 "[液体]" 或 "【蔬菜】"
  function extractCategoryReq(reqName) {
    const m = String(reqName ?? '').trim().match(/^[\[【](肉类|蔬菜|主食|调料|液体)[\]】]$/);
    return m ? m[1] : null;
  }

  // 识别 Food 栏中物品的烹饪食材分类（优先认 (属性) 标签，其次兼容旧版饮品/生鲜）
  function detectIngredientCategory(rawName) {
    const str = String(rawName ?? '').trim();
    const explicit = str.match(/[（(](肉类|蔬菜|主食|调料|液体)[)）]\s*$/);
    if (explicit) return explicit[1];

    // 成品食物/零食不归入生鲜食材格子
    if (/(压缩|饼干|罐头|自热|方便面|泡面|口粮|肉干|牛肉条|冰棒|坚果|窝头|面包|蛋糕|糖渍|浓羹)/.test(str)) {
      return null;
    }

    // 兼容 [Water] 合并进来的饮品以及旧版未带标签的食材
    if (/(水|饮|汁|汽水|可乐|雪碧|苏打|高汤|料酒|奶|乳)/.test(str) && !/(粉|干|罐)/.test(str)) return '液体';
    if (/(盐|油|辣椒|酱|醋|胡椒|花椒|香料|孜然|味精|调料)/.test(str)) return '调料';
    if (/(肉|鱼|虾|蟹|贝|蛇|兔|牛|猪|羊|鸡|鸭|蛋|排骨)/.test(str)) return '肉类';
    if (/(菜|菇|菌|笋|瓜|豆|萝卜|土豆|洋葱|蒜|葱|姜|芹|蔬)/.test(str)) return '蔬菜';
    if (/(大米|小米|糯米|面粉|挂面|面条|淀粉|玉米面)/.test(str)) return '主食';
    return null;
  }

  function getCookingItemIcon(name, catReq = null) {
    if (catReq === '肉类') return '🥩';
    if (catReq === '蔬菜') return '🥬';
    if (catReq === '主食') return '🌾';
    if (catReq === '调料') return '🧂';
    if (catReq === '液体') return '💧';
    const detected = detectIngredientCategory(name);
    if (detected === '肉类') return '🥩';
    if (detected === '蔬菜') return '🥬';
    if (detected === '主食') return '🌾';
    if (detected === '调料') return '🧂';
    if (detected === '液体') return '💧';
    return '🍲';
  }

  // 获取所有可用于烹饪的背包池（优先 Food 栏，也兼容特殊材料）
  function getCookingPoolItems() {
    const inv = getCurrentInventoryState();
    const pool = [];
    INVENTORY_CATEGORIES.forEach(cat => {
      if (cat.key === 'Blueprints' || cat.key === 'Recipes') return;
      const obj = inv[cat.key] || {};
      Object.entries(obj).forEach(([name, item]) => {
        if (!item || item.qty <= 0) return;
        const cleanName = cat.key === 'Food' ? stripIngredientAttr(name) : name;
        const ingCat = cat.key === 'Food' ? detectIngredientCategory(name) : null;
        pool.push({
          uid: `${cat.key}::${name}`,
          catKey: cat.key,
          catLabel: ingCat || cat.label,
          name,
          cleanName,
          ingCat,
          qty: item.qty,
          unit: item.unit || ''
        });
      });
    });
    return pool;
  }

  function isSimilarName(reqName, cleanName) {
    const a = String(reqName ?? '').trim().toLowerCase();
    const b = String(cleanName ?? '').trim().toLowerCase();
    if (!a || !b) return false;
    if (a === b || a.includes(b) || b.includes(a)) return true;
    if (a.length >= 2 && b.length >= 2) {
      for (let i = 0; i <= a.length - 2; i++) {
        if (b.includes(a.slice(i, i + 2))) return true;
      }
    }
    return false;
  }

  // 评估某张食谱当前是否满足烹饪条件
  function evaluateCookingRecipeStatus(recipe) {
    if (!Array.isArray(recipe) || recipe.length === 0) return 'empty';
    const pool = getCookingPoolItems();
    const remain = {};
    pool.forEach(p => { remain[p.uid] = p.qty; });

    for (const req of recipe) {
      let need = req.qty;
      const catReq = extractCategoryReq(req.name);
      const candidates = catReq
        ? pool.filter(p => p.ingCat === catReq)
        : pool.filter(p => p.cleanName === req.name || p.name === req.name);

      for (const p of candidates) {
        if (remain[p.uid] > 0) {
          const take = Math.min(need, remain[p.uid]);
          remain[p.uid] = roundQty(remain[p.uid] - take);
          need = roundQty(need - take);
          if (need <= 0) break;
        }
      }
      if (need > 0) return 'missing';
    }
    return 'ready';
  }

  // ============================================================================
  // 【料理台主视图渲染：上区食谱 + 下区食材分类】
  // ============================================================================
  function renderCookingPane() {
    const $pane = $container.find('#xd-wb-cooking-pane');
    if (!$pane.length) return;

    const inv = getCurrentInventoryState();
    const badgeTextMap = {
      ready: '可烹饪',
      missing: '缺食材',
      empty: '无配方'
    };

    // 上半区：可烹饪食谱列表
    const recipeEntries = Object.entries(inv.Recipes || {});
    const recipesHtml = recipeEntries.length > 0
      ? recipeEntries.map(([name, item]) => {
          const st = evaluateCookingRecipeStatus(item.recipe);
          return `
            <span class="xd-inv-item-chip clickable xd-cook-recipe-chip" data-name="${escapeHtml(name)}" title="点击查看所需食材并开始烹饪">
              <span>${escapeHtml(name)}</span>
              <span class="xd-bp-badge ${st}">${badgeTextMap[st]}</span>
            </span>
          `;
        }).join('')
      : `<span class="xd-inv-empty-tip">暂未获得任何食谱</span>`;

    let htmlStr = `
      <div class="xd-inv-cat-card">
        <div class="xd-inv-cat-head">
          <span class="xd-inv-cat-title"><span>📖</span><span>可烹饪食谱</span></span>
          <span class="xd-inv-cat-count">${recipeEntries.length} 张</span>
        </div>
        <div class="xd-inv-items-wrap">${recipesHtml}</div>
      </div>
    `;

    // 下半区：按 5 大类归纳食材库存
    const grouped = {};
    INGREDIENT_GROUPS.forEach(g => { grouped[g.key] = []; });

    Object.entries(inv.Food || {}).forEach(([rawName, item]) => {
      if (!item || item.qty <= 0) return;
      const groupKey = detectIngredientCategory(rawName);
      if (groupKey && grouped[groupKey]) {
        grouped[groupKey].push({
          rawName,
          displayName: stripIngredientAttr(rawName),
          qty: item.qty,
          unit: item.unit || ''
        });
      }
    });

    INGREDIENT_GROUPS.forEach(g => {
      const list = grouped[g.key];
      const itemsHtml = list.length > 0
        ? list.map(it => {
            const qtyLabel = `×${formatQty(it.qty)}${it.unit}`;
            return `
              <span class="xd-inv-item-chip">
                <span>${escapeHtml(it.displayName)}</span>
                <span class="xd-inv-item-qty">${escapeHtml(qtyLabel)}</span>
              </span>
            `;
          }).join('')
        : `<span class="xd-inv-empty-tip">暂无${g.label}</span>`;

      htmlStr += `
        <div class="xd-inv-cat-card">
          <div class="xd-inv-cat-head">
            <span class="xd-inv-cat-title"><span>${g.icon}</span><span>${escapeHtml(g.label)}</span></span>
            <span class="xd-inv-cat-count">${list.length} 种</span>
          </div>
          <div class="xd-inv-items-wrap">${itemsHtml}</div>
        </div>
      `;
    });

    $pane.html(htmlStr);
  }

  // ============================================================================
  // 【食谱烹饪选材弹窗】
  // ============================================================================
  function openCookingModal(recipeName) {
    const recItem = getCurrentInventoryState().Recipes?.[recipeName];
    if (!recItem) return;

    const safeRecipe = Array.isArray(recItem.recipe) ? recItem.recipe : [];
    const pool = getCookingPoolItems();
    const usedRemain = {};
    pool.forEach(p => { usedRemain[p.uid] = p.qty; });

    // 自动预选匹配的食材（指定食材按名称，通用 [大类] 按同类顺序自动填满，用户可点击切换）
    const selections = safeRecipe.map(req => {
      const catReq = extractCategoryReq(req.name);
      const candidates = catReq
        ? pool.filter(p => p.ingCat === catReq)
        : pool.filter(p => p.cleanName === req.name || p.name === req.name);

      const picked = [];
      let need = req.qty;
      for (const p of candidates) {
        if (usedRemain[p.uid] > 0 && need > 0) {
          picked.push(p.uid);
          const take = Math.min(need, usedRemain[p.uid]);
          usedRemain[p.uid] = roundQty(usedRemain[p.uid] - take);
          need = roundQty(need - take);
        }
      }
      return picked;
    });

    const dishName = recipeName.replace(/(食谱|菜谱|配方)$/, '').trim() || recipeName;
    setActiveModalState({
      type: 'cooking',
      recipeName,
      dishName,
      recipe: safeRecipe,
      selections,
      expandedRowIdx: -1,
      subSearch: ''
    });

    renderCookingModal();
    $modalOverlay.addClass('open');
  }

  function computeCookingPlan(state) {
    const pool = getCookingPoolItems();
    const poolMap = new Map(pool.map(p => [p.uid, p]));
    const remainMap = {};
    pool.forEach(p => { remainMap[p.uid] = p.qty; });

    const rowResults = state.recipe.map((req, rowIdx) => {
      const catReq = extractCategoryReq(req.name);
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
          deductions.push({
            uid,
            catKey: item.catKey,
            name: item.cleanName,
            amount: take,
            unit: item.unit
          });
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
        catReq,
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

  function renderCookingModal() {
    const st = getActiveModalState();
    if (!st || st.type !== 'cooking') return;
    const plan = computeCookingPlan(st);

    let rowsHtml = '';
    if (st.recipe.length === 0) {
      rowsHtml = `<div style="text-align:center; padding:26px 12px; color:#8d6e60; font-size:12px;">该食谱未包含有效食材配方，无法烹饪</div>`;
    } else {
      rowsHtml = plan.rowResults.map((res, rowIdx) => {
        const isExpanded = st.expandedRowIdx === rowIdx;
        const icon = getCookingItemIcon(res.req.name, res.catReq);
        const needText = `${formatQty(res.req.qty)}${res.req.unit || ''}`;

        let subHint = '';
        if (res.deductions.length > 0) {
          const pickedSummary = res.deductions.map(d => `${d.name}×${formatQty(d.amount)}${d.unit}`).join(' + ');
          subHint = res.catReq
            ? `已选${res.catReq}：${pickedSummary}（点此更换）`
            : `已选：${pickedSummary}（点此调整）`;
        } else if (res.catReq) {
          subHint = `点击选择任意「${res.catReq}」食材放入`;
        } else {
          subHint = '背包中缺少该食材，点击可手动指定替代';
        }

        let drawerHtml = '';
        if (isExpanded) {
          const kw = st.subSearch.trim().toLowerCase();
          const recommendedItems = res.catReq
            ? plan.pool.filter(p => p.ingCat === res.catReq)
            : plan.pool.filter(p => isSimilarName(res.req.name, p.cleanName));
          const recUidSet = new Set(recommendedItems.map(p => p.uid));
          const otherItems = plan.pool.filter(p =>
            !recUidSet.has(p.uid) && (!kw || p.cleanName.toLowerCase().includes(kw) || p.name.toLowerCase().includes(kw))
          );

          const renderOpt = (p) => {
            const orderIdx = res.selectedUids.indexOf(p.uid);
            const checked = orderIdx >= 0;
            return `
              <div class="xd-craft-sub-opt xd-cook-sub-opt ${checked ? 'checked' : ''}" data-row="${rowIdx}" data-uid="${escapeHtml(p.uid)}">
                <div class="xd-craft-sub-opt-left">
                  ${checked ? `<span class="xd-craft-order-badge">${orderIdx + 1}</span>` : `<span style="width:16px;text-align:center;color:#b89c8d;">○</span>`}
                  <span>${escapeHtml(p.cleanName)}</span>
                  <span style="font-size:10px;color:#9a7b6c;">[${escapeHtml(p.catLabel)}]</span>
                </div>
                <span style="font-family:monospace;font-weight:800;color:#8c543e;">×${formatQty(p.qty)}${escapeHtml(p.unit)}</span>
              </div>
            `;
          };

          const recTitle = res.catReq
            ? `✨ 可选的【${res.catReq}】食材（可多选凑足分量）`
            : `✨ 匹配的食材（可多选混合凑数）`;

          drawerHtml = `
            <div class="xd-craft-sub-drawer">
              <div class="xd-craft-sub-sec-title">${recTitle}</div>
              <div class="xd-craft-sub-list">
                ${recommendedItems.length > 0
                  ? recommendedItems.map(renderOpt).join('')
                  : `<div style="font-size:11px; color:#9a7d6f; padding:4px;">暂无匹配的食材</div>`}
              </div>
              <div class="xd-craft-sub-sec-title" style="margin-top:2px;">📦 全部物资手动指定</div>
              <input type="text" class="set-input xd-cook-sub-search" data-row="${rowIdx}" value="${escapeHtml(st.subSearch)}" placeholder="搜索背包内其他食物/食材..." style="padding:4px 8px; font-size:11px;" />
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
            <div class="xd-craft-mat-row xd-cook-mat-row" data-row="${rowIdx}">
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
          <span class="xd-craft-title">🍳 ${escapeHtml(st.recipeName)}</span>
          <span class="xd-craft-spark">·✦</span>
        </div>
        <div class="xd-craft-body">${rowsHtml}</div>
        <button type="button" class="xd-craft-action-btn" id="xd-cook-exec-btn" ${plan.allSatisfied ? '' : 'disabled'}>
          ${plan.allSatisfied ? '开始烹饪' : '食材不足'}
        </button>
      </div>
    `);
  }

  // ============================================================================
  // 【事件绑定】
  // ============================================================================
  $container.on('click', '.xd-cook-recipe-chip', function () {
    const name = String($parent(this).attr('data-name') || '');
    if (name) openCookingModal(name);
  });

  $modalOverlay.on('click', '.xd-cook-mat-row', function () {
    const st = getActiveModalState();
    if (!st || st.type !== 'cooking') return;
    const rowIdx = Number($parent(this).attr('data-row'));
    st.expandedRowIdx = st.expandedRowIdx === rowIdx ? -1 : rowIdx;
    st.subSearch = '';
    renderCookingModal();
  });

  $modalOverlay.on('click', '.xd-cook-sub-opt', function (e) {
    e.stopPropagation();
    const st = getActiveModalState();
    if (!st || st.type !== 'cooking') return;
    const rowIdx = Number($parent(this).attr('data-row'));
    const uid = String($parent(this).attr('data-uid') || '');
    const list = st.selections[rowIdx] || [];
    const pos = list.indexOf(uid);
    if (pos >= 0) list.splice(pos, 1);
    else list.push(uid);
    st.selections[rowIdx] = list;
    renderCookingModal();
  });

  $modalOverlay.on('input', '.xd-cook-sub-search', function (e) {
    e.stopPropagation();
    const st = getActiveModalState();
    if (!st || st.type !== 'cooking') return;
    st.subSearch = $parent(this).val() || '';
    const caret = this.selectionStart;
    renderCookingModal();
    const $input = $modalOverlay.find('.xd-cook-sub-search');
    if ($input.length) {
      $input[0].focus();
      try { $input[0].setSelectionRange(caret, caret); } catch (_) {}
    }
  });

  $modalOverlay.on('click', '#xd-cook-exec-btn', () => {
    const st = getActiveModalState();
    if (!st || st.type !== 'cooking') return;
    const plan = computeCookingPlan(st);
    if (!plan.allSatisfied) {
      notify('error', '食材库存不足，无法烹饪', '末日 · 料理台');
      return;
    }

    const $ta = $parent('#send_textarea');
    if (!$ta.length) {
      notify('warning', '未找到酒馆聊天输入框 (#send_textarea)', '末日 · 料理台');
      return;
    }

    const usedMap = new Map();
    plan.rowResults.forEach(r => {
      r.deductions.forEach(d => {
        const key = `${d.name}::${d.unit || ''}`;
        const prev = usedMap.get(key);
        if (prev) prev.amount = roundQty(prev.amount + d.amount);
        else usedMap.set(key, { name: d.name, amount: d.amount, unit: d.unit || '' });
      });
    });

    const usedText = Array.from(usedMap.values())
      .map(d => `${d.name}×${formatQty(d.amount)}${d.unit}`)
      .join('、');

    const cookPrompt = `使用「${st.recipeName}」在料理台烹饪「${st.dishName}」（消耗食材：${usedText}）`;
    const el = $ta[0];
    const currentVal = String($ta.val() ?? '');
    const separator = currentVal.trim().length > 0
      ? (currentVal.endsWith('\n') ? '' : '\n')
      : '';
    const nextVal = currentVal + separator + cookPrompt;

    $ta.val(nextVal);
    el.focus();
    try { el.setSelectionRange(nextVal.length, nextVal.length); } catch (_) {}
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));

    closeXdModal();
    notify('success', `已将「${st.dishName}」烹饪信息填入输入框`, '末日 · 料理台');
  });

  return {
    renderCookingPane,
    openCookingModal
  };
}
