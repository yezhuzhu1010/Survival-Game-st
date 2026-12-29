export function createInventoryUtils({ INVENTORY_CATEGORIES }) {
  function roundQty(num) {
    const n = Number(num);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 1000) / 1000;
  }

  function formatQty(num) {
    const r = roundQty(num);
    return String(r);
  }

  function isRecipeCategory(catKey) {
    return catKey === 'Blueprints' || catKey === 'Recipes';
  }

  // 去掉食材末尾的 (肉类)/(蔬菜)/(主食)/(调料)/(液体) 标签，用于展示或同名匹配
  function stripIngredientAttr(name) {
    return String(name ?? '').replace(/\s*[（(](?:肉类|蔬菜|主食|调料|液体)[)）]\s*$/, '').trim();
  }

  function normalizeRecipeArray(recipe) {
    if (!Array.isArray(recipe)) return [];
    return recipe
      .map(r => ({
        name: String(r?.name ?? '').trim(),
        qty: roundQty(r?.qty),
        unit: String(r?.unit ?? '').trim()
      }))
      .filter(r => r.name && r.qty > 0);
  }

  function normalizeInventoryItemObj(raw, isBp = false) {
    if (typeof raw === 'number') {
      const qty = roundQty(raw);
      return qty > 0 ? { qty, unit: '', ...(isBp ? { recipe: [] } : {}) } : null;
    }
    if (raw && typeof raw === 'object') {
      const qty = roundQty(raw.qty);
      if (qty <= 0) return null;
      const obj = { qty, unit: String(raw.unit ?? '').trim() };
      if (isBp) obj.recipe = normalizeRecipeArray(raw.recipe);
      return obj;
    }
    return null;
  }

  function createEmptyInventoryState() {
    const state = { Coins: 0 };
    INVENTORY_CATEGORIES.forEach(c => { state[c.key] = {}; });
    return state;
  }

  function cloneInventoryState(state) {
    const out = { Coins: Math.max(0, roundQty(state?.Coins ?? 0)) };
    INVENTORY_CATEGORIES.forEach(c => { out[c.key] = {}; });

    const mergeCat = (srcObj, targetKey) => {
      if (!srcObj || typeof srcObj !== 'object') return;
      const isBp = isRecipeCategory(targetKey);
      Object.keys(srcObj).forEach(itemName => {
        const norm = normalizeInventoryItemObj(srcObj[itemName], isBp);
        if (!norm) return;
        const exist = out[targetKey][itemName];
        if (exist) {
          exist.qty = roundQty(exist.qty + norm.qty);
          if (!exist.unit && norm.unit) exist.unit = norm.unit;
          if (isBp && norm.recipe?.length) exist.recipe = norm.recipe;
        } else {
          out[targetKey][itemName] = norm;
        }
      });
    };

    INVENTORY_CATEGORIES.forEach(c => mergeCat(state?.[c.key], c.key));
    // Water 与 Ingredients 统一归入 Food，Keys 归入 SpecialItems
    mergeCat(state?.Water, 'Food');
    mergeCat(state?.Ingredients, 'Food');
    mergeCat(state?.Keys, 'SpecialItems');
    return out;
  }

  function isEmptyValueText(raw) {
    const s = String(raw ?? '').trim();
    if (!s) return true;
    return /^(无|无变化|没有|暂无|空|空置|0|0\.0+|—|-|--|none|null)$/i.test(s);
  }

  // 按逗号/顿号/分号/换行拆分物品，但自动跳过括号 () / （） / 【】 / [] / {} 内部的分隔符
  function splitInventoryTokens(rawVal) {
    const str = String(rawVal ?? '');
    const tokens = [];
    let current = '';
    let depth = 0;
    const openChars = new Set(['(', '（', '【', '[', '{']);
    const closeChars = new Set([')', '）', '】', ']', '}']);
    const sepRegex = /[、,，;；\n]/;

    for (let i = 0; i < str.length; i++) {
      const ch = str[i];
      if (openChars.has(ch)) {
        depth++;
        current += ch;
      } else if (closeChars.has(ch)) {
        depth = Math.max(0, depth - 1);
        current += ch;
      } else if (depth === 0 && sepRegex.test(ch)) {
        const trimmed = current.trim();
        if (trimmed) tokens.push(trimmed);
        current = '';
      } else {
        current += ch;
      }
    }
    const last = current.trim();
    if (last) tokens.push(last);
    return tokens;
  }

  // 解析图纸/食谱括号内的配方，如 "玻璃×5个,精密零件×2个" 或 "荧光菌王×1个,[液体]×0.5L"
  function parseBlueprintRecipeString(recipeStr) {
    const recipe = [];
    const tokens = splitInventoryTokens(recipeStr);
    tokens.forEach(tok => {
      if (isEmptyValueText(tok)) return;
      const m = tok.match(/^(.+?)\s*(?:[×xX*])\s*(\d+(?:\.\d+)?)\s*([^\d\s()（）\[\]【】+×xX*,，、;；]*)$/);
      if (m) {
        const name = m[1].trim();
        const qty = roundQty(parseFloat(m[2]));
        const unit = (m[3] || '').trim();
        if (name && qty > 0) recipe.push({ name, qty, unit });
        return;
      }
      const m2 = tok.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*([^\d\s()（）\[\]【】+×xX*,，、;；]*)$/);
      if (m2) {
        const name = m2[1].trim();
        const qty = roundQty(parseFloat(m2[2]));
        const unit = (m2[3] || '').trim();
        if (name && qty > 0) recipe.push({ name, qty, unit });
      }
    });
    return recipe;
  }

  // 拆解图纸/食谱名称与配方
  function extractBlueprintInfo(rawName) {
    const str = String(rawName ?? '').trim();
    const m = str.match(/^(.+?)\s*[（(]([^()（）]+)[)）]\s*$/);
    if (!m) return { name: str, recipe: [] };
    const pureName = m[1].trim();
    const parsedRecipe = parseBlueprintRecipeString(m[2]);
    if (parsedRecipe.length === 0) return { name: str, recipe: [] };
    return { name: pureName, recipe: parsedRecipe };
  }

  function formatBlueprintRecipe(recipe) {
    if (!Array.isArray(recipe) || recipe.length === 0) return '';
    return recipe.map(r => `${r.name}×${formatQty(r.qty)}${r.unit || ''}`).join(',');
  }

  // 将内存中的总库存序列化为 <inventory_status> 格式写入世界书
  function formatInventoryToWorldbookText(state) {
    const safe = cloneInventoryState(state);
    const lines = [
      '<inventory_status>',
      `[Coins|${formatQty(safe.Coins)}]`
    ];
    INVENTORY_CATEGORIES.forEach(cat => {
      const entries = Object.entries(safe[cat.key] || {});
      const isBp = isRecipeCategory(cat.key);
      const valStr = entries.length > 0
        ? entries.map(([name, item]) => {
            const unitStr = item.unit || '';
            if (isBp && item.recipe && item.recipe.length > 0) {
              return `${name}(${formatBlueprintRecipe(item.recipe)})×${formatQty(item.qty)}${unitStr}`;
            }
            return `${name}×${formatQty(item.qty)}${unitStr}`;
          }).join('、')
        : '无';
      lines.push(`[${cat.key}|${valStr}]`);
    });
    lines.push('</inventory_status>');
    return lines.join('\n');
  }

  // 解析世界书中存放的总库存文本 -> 库存对象
  function parseWorldbookInventoryText(text) {
    const state = createEmptyInventoryState();
    const str = String(text ?? '');
    if (!str.trim()) return state;

    const coinsMatch = str.match(/\[Coins\|([^\r\n]*)\]/i);
    if (coinsMatch) {
      const numMatch = coinsMatch[1].match(/-?\d+(?:\.\d+)?/);
      if (numMatch) state.Coins = Math.max(0, roundQty(parseFloat(numMatch[0])));
    }

    const parseTagIntoCategory = (tagKey, targetCatKey) => {
      // 使用 [^\r\n]* 贪婪匹配到行尾最后一个 ]，防止食谱内的 [液体] 等中括号提前截断
      const reg = new RegExp(`\\[${tagKey}\\|([^\\r\\n]*)\\]`, 'i');
      const m = str.match(reg);
      if (!m) return;
      const rawVal = m[1].trim();
      if (isEmptyValueText(rawVal)) return;

      const isBp = isRecipeCategory(targetCatKey);
      const tokens = splitInventoryTokens(rawVal);
      tokens.forEach(token => {
        if (isEmptyValueText(token)) return;
        let rawName = token;
        let qty = 1;
        let unit = '';

        const mulMatch = token.match(/^(.+?)\s*(?:[×xX*]|(?:\+))\s*(\d+(?:\.\d+)?)\s*([^\d\s()（）\[\]【】+×xX*,，、;；]*)$/);
        if (mulMatch) {
          rawName = mulMatch[1].trim();
          qty = roundQty(parseFloat(mulMatch[2]));
          unit = (mulMatch[3] || '').trim();
        } else {
          const spaceNumMatch = token.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*([^\d\s()（）\[\]【】+×xX*,，、;；]*)$/);
          if (spaceNumMatch) {
            rawName = spaceNumMatch[1].trim();
            qty = roundQty(parseFloat(spaceNumMatch[2]));
            unit = (spaceNumMatch[3] || '').trim();
          }
        }

        if (!rawName || qty <= 0) return;

        let finalName = rawName;
        let recipe = [];
        if (isBp) {
          const bpInfo = extractBlueprintInfo(rawName);
          finalName = bpInfo.name;
          recipe = bpInfo.recipe;
        }

        const exist = state[targetCatKey][finalName];
        if (exist) {
          exist.qty = roundQty(exist.qty + qty);
          if (!exist.unit && unit) exist.unit = unit;
          if (isBp && recipe.length > 0) exist.recipe = recipe;
        } else {
          state[targetCatKey][finalName] = isBp ? { qty, unit, recipe } : { qty, unit };
        }
      });
    };

    INVENTORY_CATEGORIES.forEach(cat => parseTagIntoCategory(cat.key, cat.key));
    parseTagIntoCategory('Water', 'Food');
    parseTagIntoCategory('Ingredients', 'Food');
    parseTagIntoCategory('Keys', 'SpecialItems');

    return state;
  }

  // 解析 AI 状态栏输出中的增量 <inventory_status> 块
  function parseInventoryDeltaFromStatus(statusText) {
    const str = String(statusText ?? '');
    const blockMatch = str.match(/<inventory_status>([\s\S]*?)<\/inventory_status>/i);
    if (!blockMatch) return null;

    const block = blockMatch[1];
    const delta = {
      hasAnyChange: false,
      Coins: 0,
      items: {}
    };
    INVENTORY_CATEGORIES.forEach(c => { delta.items[c.key] = []; });

    const coinsMatch = block.match(/\[Coins\|([^\r\n]*)\]/i);
    if (coinsMatch) {
      const rawCoins = coinsMatch[1].trim();
      if (!isEmptyValueText(rawCoins)) {
        const matches = rawCoins.match(/[+-]?\s*\d+(?:\.\d+)?/g);
        if (matches && matches.length > 0) {
          let sum = 0;
          matches.forEach(seg => {
            const val = parseFloat(seg.replace(/\s+/g, ''));
            if (Number.isFinite(val)) sum = roundQty(sum + val);
          });
          if (sum !== 0) {
            delta.Coins = sum;
            delta.hasAnyChange = true;
          }
        }
      }
    }

    const parseDeltaTag = (tagKey, targetCatKey) => {
      const reg = new RegExp(`\\[${tagKey}\\|([^\\r\\n]*)\\]`, 'i');
      const m = block.match(reg);
      if (!m) return;
      const rawVal = m[1].trim();
      if (isEmptyValueText(rawVal)) return;

      const isBp = isRecipeCategory(targetCatKey);
      const tokens = splitInventoryTokens(rawVal);
      tokens.forEach(token => {
        if (isEmptyValueText(token)) return;

        let rawName = '';
        let diff = 0;
        let unit = '';

        const signedMatch = token.match(/^(.+?)\s*([+-])\s*(\d+(?:\.\d+)?)\s*([^\d\s()（）\[\]【】+×xX*,，、;；]*)$/);
        if (signedMatch) {
          rawName = signedMatch[1].trim();
          const sign = signedMatch[2] === '-' ? -1 : 1;
          diff = roundQty(sign * parseFloat(signedMatch[3]));
          unit = (signedMatch[4] || '').trim();
        } else {
          const mulMatch = token.match(/^(.+?)\s*[×xX*]\s*(\d+(?:\.\d+)?)\s*([^\d\s()（）\[\]【】+×xX*,，、;；]*)$/);
          if (mulMatch) {
            rawName = mulMatch[1].trim();
            diff = roundQty(parseFloat(mulMatch[2]));
            unit = (mulMatch[3] || '').trim();
          } else if (isBp) {
            const bpCheck = extractBlueprintInfo(token);
            if (bpCheck.recipe.length > 0) {
              rawName = token;
              diff = 1;
              unit = '个';
            }
          }
        }

        if (!rawName || !Number.isFinite(diff) || diff === 0) return;

        if (isBp) {
          const bpInfo = extractBlueprintInfo(rawName);
          if (bpInfo.name) {
            delta.items[targetCatKey].push({
              name: bpInfo.name,
              delta: diff,
              unit: unit || '个',
              recipe: bpInfo.recipe
            });
            delta.hasAnyChange = true;
          }
        } else {
          delta.items[targetCatKey].push({ name: rawName, delta: diff, unit });
          delta.hasAnyChange = true;
        }
      });
    };

    INVENTORY_CATEGORIES.forEach(cat => parseDeltaTag(cat.key, cat.key));
    parseDeltaTag('Water', 'Food');
    parseDeltaTag('Ingredients', 'Food');
    parseDeltaTag('Keys', 'SpecialItems');

    return delta;
  }

  // 将增量应用到基础库存上
  function applyInventoryDelta(baseState, delta) {
    const next = cloneInventoryState(baseState);
    if (!delta) return next;

    if (Number.isFinite(delta.Coins) && delta.Coins !== 0) {
      next.Coins = Math.max(0, roundQty(next.Coins + delta.Coins));
    }

    INVENTORY_CATEGORIES.forEach(cat => {
      const isBp = isRecipeCategory(cat.key);
      const isFood = cat.key === 'Food';
      const changes = delta.items?.[cat.key] || [];
      changes.forEach(({ name, delta: diff, unit, recipe }) => {
        if (!name || !Number.isFinite(diff) || diff === 0) return;

        // 食物/食材兼容：如果本次增减漏写了 (属性)，自动匹配库存里同名的带属性条目
        let targetKey = name;
        if (isFood && !next[cat.key][targetKey]) {
          const baseName = stripIngredientAttr(name);
          const matchedKey = Object.keys(next[cat.key]).find(k => stripIngredientAttr(k) === baseName);
          if (matchedKey) {
            const incomingHasAttr = baseName !== name;
            const existHasAttr = stripIngredientAttr(matchedKey) !== matchedKey;
            if (incomingHasAttr && !existHasAttr) {
              next[cat.key][name] = next[cat.key][matchedKey];
              delete next[cat.key][matchedKey];
              targetKey = name;
            } else {
              targetKey = matchedKey;
            }
          }
        }

        const exist = next[cat.key][targetKey];
        const currentQty = exist ? exist.qty : 0;
        const updatedQty = roundQty(currentQty + diff);
        if (updatedQty > 0) {
          const resolvedUnit = (exist?.unit) || unit || '';
          if (isBp) {
            const resolvedRecipe = (recipe && recipe.length > 0) ? recipe : (exist?.recipe || []);
            next[cat.key][targetKey] = { qty: updatedQty, unit: resolvedUnit, recipe: resolvedRecipe };
          } else {
            next[cat.key][targetKey] = { qty: updatedQty, unit: resolvedUnit };
          }
        } else {
          delete next[cat.key][targetKey];
        }
      });
    });

    return next;
  }

  return {
    roundQty,
    formatQty,
    isRecipeCategory,
    stripIngredientAttr,
    normalizeRecipeArray,
    normalizeInventoryItemObj,
    createEmptyInventoryState,
    cloneInventoryState,
    isEmptyValueText,
    splitInventoryTokens,
    parseBlueprintRecipeString,
    extractBlueprintInfo,
    formatBlueprintRecipe,
    formatInventoryToWorldbookText,
    parseWorldbookInventoryText,
    parseInventoryDeltaFromStatus,
    applyInventoryDelta
  };
}
