import { WORKBENCH_LEVELS } from './recipes.js';
import {
  ACTIVATION_KEYWORD,
  BLOCK_KEYWORD,
  DISASSEMBLE_ACTIVATION_KEYWORD,
  DISASSEMBLE_BLOCK_KEYWORD,
  NATIVE_MARKER_META,
  DEFAULT_USER_REQUEST_TEXT,
  createNativeMarkerItem,
  DEFAULT_PROMPTS_PRESETS
} from './presets.js';

(function () {
  const parentWin = window.parent;
  const parentDoc = window.parent.document;
  const $parent = window.parent.$;

  const CONTAINER_ID = 'xiandao-widget';
  const STYLE_ID = 'xiandao-style';
    const BG_IMG_URL = 'https://img.baibai.cv/f/dVDwfQ/file_00000000e110920e81a07672b9b6a8a1.png';
  const LOGO_IMG_URL = 'https://img.baibai.cv/f/jbdnSX/1000159778.png';
  const GLOBAL_STORAGE_KEY = 'xiandao_global_v1';
  const EXT_STORAGE_KEY = 'xiandao_ext_v1';
  const PLOT_PRESETS_STORAGE_KEY = 'xiandao_plot_presets_v2';
  const INVENTORY_SNAPSHOT_KEY = 'xiandao_inv_snapshots_v1';


  // 自动维护的物资与载具用品世界书条目名称
  const INVENTORY_ENTRY_NAME = 'XD物资储备';
  const VEHICLE_ITEMS_ENTRY_NAME = '载具用品';

  const STATUS_START_TAG = '<!--XD_STATUS_START-->';
  const STATUS_END_TAG = '<!--XD_STATUS_END-->';

  // 物资类别配置（食物与饮用水合并为食物，新增图纸栏，原钥匙归入特殊物品）
  const INVENTORY_CATEGORIES = [
    { key: 'Food', label: '食物', icon: '🍞' },
    { key: 'Medicine', label: '药品', icon: '💊' },
    { key: 'Materials', label: '材料', icon: '🧱' },
    { key: 'Tools', label: '车载', icon: '🚗' },
    { key: 'Equipment', label: '武器防具', icon: '⚔️' },
    { key: 'Blueprints', label: '图纸', icon: '📐' },
    { key: 'SpecialItems', label: '特殊物品', icon: '✨' }
  ];


  function notify(type, msg, title = '末日') {
    const t = typeof toastr !== 'undefined' ? toastr : parentWin.toastr;
    if (t && typeof t[type] === 'function') {
      t[type](msg, title);
    } else {
      console.log(`[${title}][${type}]`, msg);
    }
  }

  function getSTContext() {
    try {
      if (typeof parentWin.SillyTavern?.getContext === 'function') return parentWin.SillyTavern.getContext();
      if (typeof window.SillyTavern?.getContext === 'function') return window.SillyTavern.getContext();
      return parentWin.SillyTavern || window.SillyTavern || null;
    } catch (_) {
      return null;
    }
  }

  function resolveTHFn(fnName) {
    if (typeof window[fnName] === 'function') return window[fnName];
    if (typeof window.TavernHelper?.[fnName] === 'function') return window.TavernHelper[fnName];
    if (typeof parentWin.TavernHelper?.[fnName] === 'function') return parentWin.TavernHelper[fnName];
    if (typeof parentWin[fnName] === 'function') return parentWin[fnName];
    return null;
  }

  // 清理旧实例与旧事件监听（防止热重载重复绑定触发多次）
  function cleanup() {
    if (typeof parentWin.__xiandaoDestroyHook === 'function') {
      try { parentWin.__xiandaoDestroyHook(); } catch (_) {}
      parentWin.__xiandaoDestroyHook = null;
    }
    $parent(`#${CONTAINER_ID}`).remove();
    $parent(`#${STYLE_ID}`).remove();
    $parent(parentDoc).off('.xiandaoWidget');
    $parent(parentWin).off('.xiandaoWidget');
  }
  cleanup();

  // HTML 转义辅助函数
  function escapeHtml(unsafe) {
    return String(unsafe ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#039;');
  }

  // ============================================================================
  // 【一、通用 SillyTavern & TavernHelper API 调用与世界书核心模块】
  // ============================================================================
  let stApiConfig = {
    useTavernApi: true,
    url: 'https://api.openai.com/v1',
    key: '',
    model: 'gpt-4o-mini',
    temperature: 1,
    maxTokens: 65535,
    timeout: 180000,
    stream: false,
    reasoningEffort: '',
    excludeParams: []
  };

  let panelSizeConfig = {
    width: 390,
    height: 600
  };

  let wbSettings = {
    targetWorldBook: '' // 空字符串表示“自动读取当前生效的全部世界书（聊天/角色主与附加/全局）”
  };

    let wbStats = {
    activationTotal: 0,
    activationEnabled: 0,
    blockTotal: 0,
    blockEnabled: 0,
    disActTotal: 0,
    disActEnabled: 0,
    disBlkTotal: 0,
    disBlkEnabled: 0
  };


  let cachedModelList = [];
  let lastStoryActivatedEntries = []; // 实时缓存正文生成时实际激活的世界书条目（已过滤屏蔽词并保留位置元数据）

  function loadGlobalSettings() {
    let parsed = null;
    try {
      const stContext = getSTContext();
      if (stContext?.extensionSettings?.[EXT_STORAGE_KEY]?.globalSettings) {
        parsed = stContext.extensionSettings[EXT_STORAGE_KEY].globalSettings;
      }
    } catch (_) {}
    if (!parsed) {
      try {
        const raw = (parentWin.localStorage || localStorage).getItem(GLOBAL_STORAGE_KEY);
        if (raw) parsed = JSON.parse(raw);
      } catch (e) {
        console.warn('[末日] 读取全局配置失败:', e);
      }
    }
    if (!parsed) return;
    if (parsed.stApiConfig) Object.assign(stApiConfig, parsed.stApiConfig);
    if (parsed.panelSizeConfig) Object.assign(panelSizeConfig, parsed.panelSizeConfig);
    if (parsed.wbSettings) {
      wbSettings.targetWorldBook = String(parsed.wbSettings.targetWorldBook ?? '');
    }
  }

  function saveGlobalSettings() {
    const payload = { stApiConfig, panelSizeConfig, wbSettings };
    try {
      (parentWin.localStorage || localStorage).setItem(GLOBAL_STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
      console.warn('[末日] 保存全局配置失败:', e);
    }
    try {
      const stContext = getSTContext();
      if (stContext?.extensionSettings) {
        if (!stContext.extensionSettings[EXT_STORAGE_KEY]) {
          stContext.extensionSettings[EXT_STORAGE_KEY] = {};
        }
        stContext.extensionSettings[EXT_STORAGE_KEY].globalSettings = payload;
        if (typeof stContext.saveSettingsDebounced === 'function') {
          stContext.saveSettingsDebounced();
        }
      }
    } catch (_) {}
  }

  loadGlobalSettings();

  function getAvailableWorldbookList() {
    const fn = resolveTHFn('getWorldbookNames');
    if (fn) {
      const list = fn();
      if (Array.isArray(list) && list.length > 0) return list;
    }
    const nativeList = parentWin.world_names || getSTContext()?.worldInfo?.world_names;
    return Array.isArray(nativeList) ? nativeList : [];
  }

  // 自动模式扫描：当前聊天世界书 + 角色主世界书 + 角色附加世界书 + 全局已启用世界书
  function getTargetWorldbookNames(customBoundBook = wbSettings.targetWorldBook) {
    if (customBoundBook) return [customBoundBook];

    const names = [];
    const addUnique = (n) => {
      const trimmed = String(n ?? '').trim();
      if (trimmed && !names.includes(trimmed)) names.push(trimmed);
    };

    try {
      const getChatWb = resolveTHFn('getChatWorldbookName');
      if (getChatWb) addUnique(getChatWb('current'));
    } catch (_) {}

    try {
      const getCharWbs = resolveTHFn('getCharWorldbookNames');
      if (getCharWbs) {
        const charWbs = getCharWbs('current');
        if (charWbs?.primary) addUnique(charWbs.primary);
        if (Array.isArray(charWbs?.additional)) {
          charWbs.additional.forEach(addUnique);
        }
      }
    } catch (_) {}

    try {
      const getCharPrimary = resolveTHFn('getCurrentCharPrimaryLorebook');
      if (getCharPrimary) addUnique(getCharPrimary());
    } catch (_) {}

    try {
      const getGlobalWbs = resolveTHFn('getGlobalWorldbookNames');
      if (getGlobalWbs) {
        const globals = getGlobalWbs();
        if (Array.isArray(globals)) globals.forEach(addUnique);
      } else {
        const stContext = getSTContext();
        const selectedGlobals = stContext?.worldInfo?.selected_world_info || parentWin.selected_world_info;
        if (Array.isArray(selectedGlobals)) selectedGlobals.forEach(addUnique);
      }
    } catch (_) {}

    if (names.length === 0) {
      const books = getAvailableWorldbookList();
      if (books.length > 0) addUnique(books[0]);
    }
    return names;
  }

  // 获取用于写入物资条目的主世界书名称（优先绑定书 -> 聊天书 -> 角色主书 -> 第一个可用书）
  function getPrimaryWritableWorldbookName() {
    const list = getTargetWorldbookNames(wbSettings.targetWorldBook);
    return list.length > 0 ? list[0] : '';
  }

  function extractEntryKeywords(entry) {
    if (!entry) return [];
    const list = [];
    const pushKeys = (raw) => {
      if (Array.isArray(raw)) {
        raw.forEach(k => {
          const s = String(k ?? '').trim();
          if (s) list.push(s);
        });
      } else if (typeof raw === 'string' && raw.trim()) {
        raw.split(/[,，]/).forEach(k => {
          const s = k.trim();
          if (s) list.push(s);
        });
      }
    };
    pushKeys(entry.strategy?.keys);
    pushKeys(entry.strategy?.keys_secondary?.keys);
    pushKeys(entry.keys);
    pushKeys(entry.key);
    pushKeys(entry.keysecondary);
    return list;
  }

  function entryHasKeyword(entry, keyword) {
    if (!entry || !keyword) return false;
    const targetLower = keyword.toLowerCase();
    const keys = extractEntryKeywords(entry);
    return keys.some(k => {
      const kl = k.toLowerCase();
      return kl === targetLower || kl.includes(targetLower);
    });
  }

  function isEntryEnabled(entry) {
    if (!entry) return false;
    return entry.enabled !== false && entry.disable !== true;
  }

  function isEntryBlocked(entry) {
    return entryHasKeyword(entry, BLOCK_KEYWORD);
  }

  function normalizeRoleValue(rawRole, fallback = 'system') {
    if (rawRole === 0 || rawRole === '0') return 'system';
    if (rawRole === 1 || rawRole === '1') return 'user';
    if (rawRole === 2 || rawRole === '2') return 'assistant';
    const str = String(rawRole ?? '').trim().toLowerCase();
    if (str === 'system' || str === 'user' || str === 'assistant') return str;
    return fallback;
  }

  // 解析世界书条目插入位置（完整兼容 TavernHelper 新版对象、at_depth_as_* 字符串、酒馆原生数字 0~7）
  function parseWorldbookEntryPosition(entry) {
    let placement = 'after'; // 'before' | 'after' | 'at_depth'
    let depth = 4;
    let role = 'system';
    let order = 100;

    const parseDepthRoleFromTypeStr = (typeStr) => {
      if (typeStr.includes('user')) return 'user';
      if (typeStr.includes('assistant')) return 'assistant';
      if (typeStr.includes('system')) return 'system';
      return null;
    };

    if (entry?.position && typeof entry.position === 'object') {
      const pType = String(entry.position.type ?? '').trim().toLowerCase();
      if (pType === 'before_character_definition' || pType === 'before_char' || pType === 'before' || pType === '0') {
        placement = 'before';
      } else if (pType === 'at_depth' || pType === 'atdepth' || pType === '4' || pType.startsWith('at_depth')) {
        placement = 'at_depth';
      } else {
        placement = 'after';
      }

      const parsedDepth = Number(entry.position.depth ?? entry.depth);
      if (Number.isFinite(parsedDepth)) depth = Math.max(0, Math.floor(parsedDepth));

      const inferredRole = parseDepthRoleFromTypeStr(pType);
      role = normalizeRoleValue(entry.position.role ?? entry.role ?? inferredRole, 'system');

      const parsedOrder = Number(entry.position.order ?? entry.order);
      if (Number.isFinite(parsedOrder)) order = parsedOrder;
    } else {
      const rawPos = entry?.position;
      const posStr = String(rawPos ?? '').trim().toLowerCase();
      const posNum = (rawPos !== undefined && rawPos !== null && rawPos !== '') ? Number(rawPos) : NaN;

      if (posNum === 0 || posStr === 'before_character_definition' || posStr === 'before_char' || posStr === 'before') {
        placement = 'before';
      } else if (posNum === 4 || posStr === 'at_depth' || posStr === 'atdepth' || posStr.startsWith('at_depth')) {
        placement = 'at_depth';
      } else {
        placement = 'after';
      }

      const parsedDepth = Number(entry?.depth);
      if (Number.isFinite(parsedDepth)) depth = Math.max(0, Math.floor(parsedDepth));

      const inferredRole = parseDepthRoleFromTypeStr(posStr);
      role = normalizeRoleValue(entry?.role ?? inferredRole, 'system');

      const parsedOrder = Number(entry?.order);
      if (Number.isFinite(parsedOrder)) order = parsedOrder;
    }

    return { placement, depth, role, order };
  }

  function normalizeWorldbookEntry(entry, bookName = '') {
    const content = String(entry?.content ?? '').trim();
    if (!content) return null;
    const name = String(entry?.name ?? entry?.comment ?? '未命名设定').trim() || '未命名设定';
    const worldName = String(bookName || entry?.world || '').trim();
    const hasUid = entry?.uid !== undefined && entry?.uid !== null && String(entry.uid) !== '';
    const uidKey = (worldName && hasUid) ? `${worldName}#${entry.uid}` : '';
    const contentKey = `${name}::${content.slice(0, 120)}::${content.length}`;
    const posMeta = parseWorldbookEntryPosition(entry);
        return {
      uidKey,
      contentKey,
      name,
      content,
      placement: posMeta.placement,
      depth: posMeta.depth,
      role: posMeta.role,
      order: posMeta.order,
      statusBlocked: entryHasKeyword(entry, BLOCK_KEYWORD),
      disassembleBlocked: entryHasKeyword(entry, DISASSEMBLE_BLOCK_KEYWORD)
    };
  }


  async function fetchEntriesFromBook(bookName) {
    if (!bookName) return [];
    const normalizeResult = (res) => {
      if (Array.isArray(res)) return res;
      if (res && typeof res === 'object') {
        if (Array.isArray(res.entries)) return res.entries;
        if (res.entries && typeof res.entries === 'object') return Object.values(res.entries);
        return Object.values(res);
      }
      return [];
    };

    const getWbFn = resolveTHFn('getWorldbook') || resolveTHFn('getLorebookEntries');
    if (getWbFn) {
      try {
        const list = normalizeResult(await getWbFn(bookName));
        if (list.length > 0) return list;
      } catch (e) {
        console.warn(`[末日] 读取世界书「${bookName}」失败:`, e);
      }
    }

    // 兜底：直接调用酒馆原生 loadWorldInfo
    try {
      const loadWiFn = parentWin.loadWorldInfo || getSTContext()?.loadWorldInfo;
      if (typeof loadWiFn === 'function') {
        return normalizeResult(await loadWiFn(bookName));
      }
    } catch (e) {
      console.warn(`[末日] 原生接口读取世界书「${bookName}」失败:`, e);
    }
    return [];
  }

  // 统计目标世界书中「激活词」与「屏蔽词」的总条数与已开启条数
  async function refreshWorldbookStats(customBookOverride = undefined) {
    const bookToScan = customBookOverride !== undefined ? customBookOverride : wbSettings.targetWorldBook;
    const bookNames = getTargetWorldbookNames(bookToScan);

        const stats = {
      activationTotal: 0,
      activationEnabled: 0,
      blockTotal: 0,
      blockEnabled: 0,
      disActTotal: 0,
      disActEnabled: 0,
      disBlkTotal: 0,
      disBlkEnabled: 0
    };

    for (const bookName of bookNames) {
      const entries = await fetchEntriesFromBook(bookName);
      for (const entry of entries) {
        if (!entry) continue;
        const enabled = isEntryEnabled(entry);
        if (entryHasKeyword(entry, ACTIVATION_KEYWORD)) {
          stats.activationTotal++;
          if (enabled) stats.activationEnabled++;
        }
        if (entryHasKeyword(entry, BLOCK_KEYWORD)) {
          stats.blockTotal++;
          if (enabled) stats.blockEnabled++;
        }
        if (entryHasKeyword(entry, DISASSEMBLE_ACTIVATION_KEYWORD)) {
          stats.disActTotal++;
          if (enabled) stats.disActEnabled++;
        }
        if (entryHasKeyword(entry, DISASSEMBLE_BLOCK_KEYWORD)) {
          stats.disBlkTotal++;
          if (enabled) stats.disBlkEnabled++;
        }
      }
    }


    wbStats = stats;
    updateWorldbookStatsUI();
    return stats;
  }

  // 切换模式时同步修改目标世界书中含「XD状态栏激活关键词」条目的激活方式（绿灯 <-> 蓝灯），严禁改动原启停开关
  async function syncWorldbookActivationMode(useScriptMode) {
    const targetType = useScriptMode ? 'selective' : 'constant'; // true=关键词激活(绿灯), false=常驻激活(蓝灯)
    const bookNames = getTargetWorldbookNames(wbSettings.targetWorldBook);
    if (!bookNames.length) {
      return { totalMatched: 0, changedCount: 0, bookNames: [] };
    }

    const updateWbWithFn = resolveTHFn('updateWorldbookWith');
    const getWbFn = resolveTHFn('getWorldbook');
    const replaceWbFn = resolveTHFn('replaceWorldbook');
    const getLoreFn = resolveTHFn('getLorebookEntries');
    const setLoreFn = resolveTHFn('setLorebookEntries');

    let totalMatched = 0;
    let changedCount = 0;

    const applyEntryStrategyChange = (entry) => {
      if (!entry || !entryHasKeyword(entry, ACTIVATION_KEYWORD)) return { entry, changed: false };
      totalMatched++;

      const next = { ...entry };
      let changed = false;

      if (next.strategy && typeof next.strategy === 'object') {
        if (next.strategy.type !== targetType) {
          next.strategy = { ...next.strategy, type: targetType };
          changed = true;
        }
      } else if ('type' in next) {
        if (next.type !== targetType) {
          next.type = targetType;
          changed = true;
        }
      } else if ('constant' in next) {
        const targetConst = !useScriptMode;
        if (Boolean(next.constant) !== targetConst) {
          next.constant = targetConst;
          changed = true;
        }
      }

      if (changed) changedCount++;
      return { entry: next, changed };
    };

    for (const bookName of bookNames) {
      if (updateWbWithFn) {
        await updateWbWithFn(bookName, (entries) => {
          if (!Array.isArray(entries)) return entries;
          return entries.map(e => applyEntryStrategyChange(e).entry);
        });
      } else if (getWbFn && replaceWbFn) {
        const entries = await getWbFn(bookName);
        if (Array.isArray(entries)) {
          let bookDirty = false;
          const updated = entries.map(e => {
            const res = applyEntryStrategyChange(e);
            if (res.changed) bookDirty = true;
            return res.entry;
          });
          if (bookDirty) {
            await replaceWbFn(bookName, updated);
          }
        }
      } else if (getLoreFn && setLoreFn) {
        const entries = await getLoreFn(bookName);
        if (Array.isArray(entries)) {
          const patches = [];
          entries.forEach(entry => {
            if (!entry || !entryHasKeyword(entry, ACTIVATION_KEYWORD)) return;
            totalMatched++;
            if (entry.type !== targetType) {
              patches.push({ uid: entry.uid, type: targetType });
              changedCount++;
            }
          });
          if (patches.length > 0) {
            await setLoreFn(bookName, patches);
          }
        }
      } else {
        throw new Error('未检测到酒馆助手世界书写入接口 (updateWorldbookWith / replaceWorldbook / setLorebookEntries)');
      }
    }

    return { totalMatched, changedCount, bookNames };
  }

    // 读取目标世界书中「已开启」、含指定激活词且不含指定屏蔽词的条目（自动去重）
  async function readKeywordWorldbookEntries(
    seenUidKeys = new Set(),
    seenContentKeys = new Set(),
    actKeyword = ACTIVATION_KEYWORD,
    blkKeyword = BLOCK_KEYWORD
  ) {
    const bookNames = getTargetWorldbookNames(wbSettings.targetWorldBook);
    if (!bookNames.length) return [];

    const collected = [];

    for (const bookName of bookNames) {
      const entries = await fetchEntriesFromBook(bookName);
      for (const entry of entries) {
        if (!entry) continue;
        if (blkKeyword && entryHasKeyword(entry, blkKeyword)) continue;
        if (!isEntryEnabled(entry)) continue;
        if (!entryHasKeyword(entry, actKeyword)) continue;


        const normalized = normalizeWorldbookEntry(entry, bookName);
        if (!normalized) continue;
        if (normalized.uidKey && seenUidKeys.has(normalized.uidKey)) continue;
        if (seenContentKeys.has(normalized.contentKey)) continue;

        if (normalized.uidKey) seenUidKeys.add(normalized.uidKey);
        seenContentKeys.add(normalized.contentKey);
        collected.push(normalized);
      }
    }

    return collected;
  }
  // ============================================================================
  // 【一之二、物资储备增量结算（支持小数/全单位/图纸/载具用品）与世界书维护模块】
  // ============================================================================
  function roundQty(num) {
    const n = Number(num);
    if (!Number.isFinite(n)) return 0;
    return Math.round(n * 1000) / 1000;
  }

  function formatQty(num) {
    const r = roundQty(num);
    return String(r);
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

  function normalizeInventoryItemObj(raw, isBlueprint = false) {
    if (typeof raw === 'number') {
      const qty = roundQty(raw);
      return qty > 0 ? { qty, unit: '', ...(isBlueprint ? { recipe: [] } : {}) } : null;
    }
    if (raw && typeof raw === 'object') {
      const qty = roundQty(raw.qty);
      if (qty <= 0) return null;
      const obj = { qty, unit: String(raw.unit ?? '').trim() };
      if (isBlueprint) obj.recipe = normalizeRecipeArray(raw.recipe);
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
      const isBp = targetKey === 'Blueprints';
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
    // 兼容旧版快照：Water 归入 Food，Keys 归入 SpecialItems
    mergeCat(state?.Water, 'Food');
    mergeCat(state?.Keys, 'SpecialItems');
    return out;
  }

  let currentInventoryState = createEmptyInventoryState();
  let currentInventoryBookName = '';
  let placedVehicleItems = new Set(); // 当前已放置在载具上的物品名称集合
  let inventorySearchQuery = '';
  let inventoryMode = 'normal'; // 'normal' | 'merge' | 'use'
  let mergeSelectedItems = []; // [{ catKey, name }]
  let lastUseInjectEndPos = null;

  function loadInventorySnapshots() {
    try {
      const raw = (parentWin.localStorage || localStorage).getItem(INVENTORY_SNAPSHOT_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) {
      return {};
    }
  }

  function saveInventorySnapshots(map) {
    try {
      (parentWin.localStorage || localStorage).setItem(INVENTORY_SNAPSHOT_KEY, JSON.stringify(map));
    } catch (e) {
      console.warn('[末日] 保存物资快照失败:', e);
    }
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

  // 解析图纸括号内的配方，如 "玻璃×5个,精密零件×2个"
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

  // 拆解图纸名称与配方，如 "净水器图纸(玻璃×5个,精密零件×2个)" -> { name: '净水器图纸', recipe: [...] }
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

  // 将内存中的总库存序列化为 <inventory_status> 格式写入世界书（不再输出 [Water] 与 [Keys]）
  function formatInventoryToWorldbookText(state) {
    const safe = cloneInventoryState(state);
    const lines = [
      '<inventory_status>',
      `[Coins|${formatQty(safe.Coins)}]`
    ];
    INVENTORY_CATEGORIES.forEach(cat => {
      const entries = Object.entries(safe[cat.key] || {});
      const valStr = entries.length > 0
        ? entries.map(([name, item]) => {
            const unitStr = item.unit || '';
            if (cat.key === 'Blueprints' && item.recipe && item.recipe.length > 0) {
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

  // 解析世界书中存放的总库存文本 -> 库存对象（支持小数与全单位，兼容旧版 Water / Keys）
  function parseWorldbookInventoryText(text) {
    const state = createEmptyInventoryState();
    const str = String(text ?? '');
    if (!str.trim()) return state;

    const coinsMatch = str.match(/\[Coins\|([^\]]*)\]/i);
    if (coinsMatch) {
      const numMatch = coinsMatch[1].match(/-?\d+(?:\.\d+)?/);
      if (numMatch) state.Coins = Math.max(0, roundQty(parseFloat(numMatch[0])));
    }

    const parseTagIntoCategory = (tagKey, targetCatKey) => {
      const reg = new RegExp(`\\[${tagKey}\\|([^\\]]*)\\]`, 'i');
      const m = str.match(reg);
      if (!m) return;
      const rawVal = m[1].trim();
      if (isEmptyValueText(rawVal)) return;

      const isBp = targetCatKey === 'Blueprints';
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
    parseTagIntoCategory('Keys', 'SpecialItems');

    return state;
  }

  // 解析 AI 状态栏输出中的增量 <inventory_status> 块（支持小数、全单位、多段求生币、Food+Water 合并）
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

    const coinsMatch = block.match(/\[Coins\|([^\]]*)\]/i);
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
      const reg = new RegExp(`\\[${tagKey}\\|([^\\]]*)\\]`, 'i');
      const m = block.match(reg);
      if (!m) return;
      const rawVal = m[1].trim();
      if (isEmptyValueText(rawVal)) return;

      const isBp = targetCatKey === 'Blueprints';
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
            // 图纸若未写 +1 仅给出配方，默认视为 +1个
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
      const isBp = cat.key === 'Blueprints';
      const changes = delta.items?.[cat.key] || [];
      changes.forEach(({ name, delta: diff, unit, recipe }) => {
        if (!name || !Number.isFinite(diff) || diff === 0) return;
        const exist = next[cat.key][name];
        const currentQty = exist ? exist.qty : 0;
        const updatedQty = roundQty(currentQty + diff);
        if (updatedQty > 0) {
          const resolvedUnit = (exist?.unit) || unit || '';
          if (isBp) {
            const resolvedRecipe = (recipe && recipe.length > 0) ? recipe : (exist?.recipe || []);
            next[cat.key][name] = { qty: updatedQty, unit: resolvedUnit, recipe: resolvedRecipe };
          } else {
            next[cat.key][name] = { qty: updatedQty, unit: resolvedUnit };
          }
        } else {
          delete next[cat.key][name];
        }
      });
    });

    return next;
  }

  function isInventoryEntry(entry) {
    if (!entry) return false;
    const name = String(entry.name ?? entry.comment ?? '').trim();
    return name === INVENTORY_ENTRY_NAME;
  }

  function isVehicleItemsEntry(entry) {
    if (!entry) return false;
    const name = String(entry.name ?? entry.comment ?? '').trim();
    return name === VEHICLE_ITEMS_ENTRY_NAME;
  }

  function parsePlacedVehicleItemsText(text) {
    const set = new Set();
    const str = String(text ?? '');
    const m = str.match(/<载具用品>([\s\S]*?)<\/载具用品>/i);
    if (!m) return set;
    const lineMatch = m[1].match(/已经放置的物品\s*[:：]\s*([^\n\r]*)/);
    if (!lineMatch) return set;
    const rawVal = lineMatch[1].trim();
    if (isEmptyValueText(rawVal)) return set;
    splitInventoryTokens(rawVal).forEach(name => {
      if (!isEmptyValueText(name)) set.add(name);
    });
    return set;
  }

  function formatPlacedVehicleItemsText(itemsSet) {
    const arr = Array.from(itemsSet || []).filter(Boolean);
    const listStr = arr.length > 0 ? arr.join('、') : '无';
    return `<载具用品>\n已经放置的物品:${listStr}\n</载具用品>`;
  }

  // 从目标世界书读取当前「XD物资储备」与「载具用品」条目
  async function loadInventoryFromWorldbook() {
    const bookNames = getTargetWorldbookNames(wbSettings.targetWorldBook);
    let foundInv = false;
    let invBook = '';
    let loadedState = createEmptyInventoryState();
    let loadedPlaced = new Set();

    for (const bookName of bookNames) {
      const entries = await fetchEntriesFromBook(bookName);
      if (!foundInv) {
        const invEntry = entries.find(isInventoryEntry);
        if (invEntry) {
          foundInv = true;
          invBook = bookName;
          loadedState = parseWorldbookInventoryText(invEntry.content || '');
        }
      }
      const vehEntry = entries.find(isVehicleItemsEntry);
      if (vehEntry && loadedPlaced.size === 0) {
        loadedPlaced = parsePlacedVehicleItemsText(vehEntry.content || '');
      }
    }

    currentInventoryBookName = invBook || getPrimaryWritableWorldbookName();
    currentInventoryState = loadedState;

    // 仅保留当前车载栏中仍存在的已放置物品
    const validPlaced = new Set();
    const toolsObj = currentInventoryState.Tools || {};
    loadedPlaced.forEach(itemName => {
      if (toolsObj[itemName] && toolsObj[itemName].qty > 0) {
        validPlaced.add(itemName);
      }
    });
    placedVehicleItems = validPlaced;

    renderInventoryView();
    return { found: foundInv, bookName: currentInventoryBookName, state: cloneInventoryState(currentInventoryState) };
  }

  // 通用世界书条目写入/新建封装
  async function upsertWorldbookEntry(bookName, matchFn, buildNewFn, patchFn) {
    const updateWbWithFn = resolveTHFn('updateWorldbookWith');
    const getWbFn = resolveTHFn('getWorldbook');
    const replaceWbFn = resolveTHFn('replaceWorldbook');
    const createWbEntriesFn = resolveTHFn('createWorldbookEntries');
    const getLoreFn = resolveTHFn('getLorebookEntries');
    const setLoreFn = resolveTHFn('setLorebookEntries');
    const createLoreFn = resolveTHFn('createLorebookEntry');

    if (updateWbWithFn) {
      await updateWbWithFn(bookName, (entries) => {
        const list = Array.isArray(entries) ? [...entries] : [];
        const idx = list.findIndex(matchFn);
        if (idx >= 0) {
          list[idx] = patchFn(list[idx]);
        } else {
          list.push(buildNewFn(list));
        }
        return list;
      });
    } else if (getWbFn && replaceWbFn) {
      const entries = await getWbFn(bookName);
      const list = Array.isArray(entries) ? [...entries] : [];
      const idx = list.findIndex(matchFn);
      if (idx >= 0) {
        list[idx] = patchFn(list[idx]);
      } else {
        list.push(buildNewFn(list));
      }
      await replaceWbFn(bookName, list);
    } else if (getLoreFn && setLoreFn && createLoreFn) {
      const entries = await getLoreFn(bookName);
      const list = Array.isArray(entries) ? entries : [];
      const found = list.find(matchFn);
      if (found) {
        const patched = patchFn(found);
        await setLoreFn(bookName, [{ uid: found.uid, content: patched.content }]);
      } else {
        await createLoreFn(bookName, buildNewFn(list));
      }
    } else if (createWbEntriesFn) {
      await createWbEntriesFn(bookName, [buildNewFn([])]);
    } else {
      throw new Error('未检测到酒馆助手世界书写入接口');
    }
  }

  // 写入或自动新建「XD物资储备」世界书条目
  async function saveInventoryToWorldbook(state, targetBookOverride = '') {
    const bookName = targetBookOverride || currentInventoryBookName || getPrimaryWritableWorldbookName();
    if (!bookName) {
      throw new Error('未找到可写入的目标世界书，请先在酒馆中绑定或创建一个世界书');
    }
    const contentText = formatInventoryToWorldbookText(state);
    await upsertWorldbookEntry(
      bookName,
      isInventoryEntry,
      (existingEntries = []) => {
        const maxUid = existingEntries.reduce((max, e) => {
          const u = Number(e?.uid);
          return Number.isFinite(u) ? Math.max(max, u) : max;
        }, -1);
        return {
          uid: maxUid + 1,
          name: INVENTORY_ENTRY_NAME,
          comment: INVENTORY_ENTRY_NAME,
          enabled: true,
          disable: false,
          content: contentText,
          strategy: {
            type: 'selective',
            keys: [ACTIVATION_KEYWORD],
            keys_secondary: { logic: 'and_any', keys: [] },
            scan_depth: 'same_as_global'
          },
          position: {
            type: 'before_character_definition',
            role: 'system',
            depth: 4,
            order: 100
          },
          recursion: {
            prevent_incoming: true,
            prevent_outgoing: true,
            delay_until: null
          },
          type: 'selective',
          constant: false,
          keys: [ACTIVATION_KEYWORD],
          key: [ACTIVATION_KEYWORD],
          order: 100,
          exclude_recursion: true,
          prevent_recursion: true
        };
      },
      (entry) => ({ ...entry, content: contentText })
    );

    currentInventoryBookName = bookName;
    currentInventoryState = cloneInventoryState(state);
    renderInventoryView();
    refreshWorldbookStats();
    return bookName;
  }

  // 写入或自动新建蓝灯常驻世界书条目「载具用品」
  async function savePlacedVehicleItemsToWorldbook(targetBookOverride = '') {
    const bookName = targetBookOverride || currentInventoryBookName || getPrimaryWritableWorldbookName();
    if (!bookName) {
      throw new Error('未找到可写入的目标世界书，请先在酒馆中绑定或创建一个世界书');
    }
    const contentText = formatPlacedVehicleItemsText(placedVehicleItems);
    await upsertWorldbookEntry(
      bookName,
      isVehicleItemsEntry,
      (existingEntries = []) => {
        const maxUid = existingEntries.reduce((max, e) => {
          const u = Number(e?.uid);
          return Number.isFinite(u) ? Math.max(max, u) : max;
        }, -1);
        return {
          uid: maxUid + 1,
          name: VEHICLE_ITEMS_ENTRY_NAME,
          comment: VEHICLE_ITEMS_ENTRY_NAME,
          enabled: true,
          disable: false,
          content: contentText,
          strategy: {
            type: 'constant',
            keys: [],
            keys_secondary: { logic: 'and_any', keys: [] },
            scan_depth: 'same_as_global'
          },
          position: {
            type: 'before_character_definition',
            role: 'system',
            depth: 4,
            order: 100
          },
          recursion: {
            prevent_incoming: true,
            prevent_outgoing: true,
            delay_until: null
          },
          type: 'constant',
          constant: true,
          keys: [],
          key: [],
          order: 100,
          exclude_recursion: true,
          prevent_recursion: true
        };
      },
      (entry) => ({
        ...entry,
        content: contentText,
        constant: true,
        type: 'constant',
        strategy: entry.strategy ? { ...entry.strategy, type: 'constant' } : entry.strategy
      })
    );
    return bookName;
  }

  // 当车载物品归零或被移除时，自动从「载具用品」中同步移除
  async function pruneAndSyncPlacedVehicleItems(bookName = '') {
    const toolsObj = currentInventoryState.Tools || {};
    let removedAny = false;
    Array.from(placedVehicleItems).forEach(name => {
      if (!toolsObj[name] || toolsObj[name].qty <= 0) {
        placedVehicleItems.delete(name);
        removedAny = true;
      }
    });
    if (removedAny) {
      try {
        await savePlacedVehicleItemsToWorldbook(bookName);
      } catch (e) {
        console.warn('[末日] 自动同步载具用品失败:', e);
      }
      renderInventoryView();
    }
  }

  // 在状态栏脚本生成后自动结算增量并写入世界书（支持同楼层重跑回滚）
  async function syncInventoryAfterStatusGeneration(chatId, targetIdx, generatedStatusText) {
    const delta = parseInventoryDeltaFromStatus(generatedStatusText);
    if (!delta) return { updated: false, reason: 'no_block' };

    const loaded = await loadInventoryFromWorldbook();
    const snapshots = loadInventorySnapshots();
    const chatKey = String(chatId || 'default');
    if (!snapshots[chatKey]) snapshots[chatKey] = {};

    const floorKey = String(targetIdx);
    let baseState;
    if (snapshots[chatKey][floorKey]) {
      baseState = cloneInventoryState(snapshots[chatKey][floorKey]);
    } else {
      baseState = cloneInventoryState(loaded.state);
      snapshots[chatKey][floorKey] = baseState;
      saveInventorySnapshots(snapshots);
    }

    const nextState = applyInventoryDelta(baseState, delta);

    if (!delta.hasAnyChange && loaded.found) {
      currentInventoryState = nextState;
      renderInventoryView();
      return { updated: false, reason: 'no_change' };
    }

    const savedBook = await saveInventoryToWorldbook(nextState, loaded.bookName);
    await pruneAndSyncPlacedVehicleItems(savedBook);
    return { updated: true, bookName: savedBook };
  }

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
    const pool = [];
    INVENTORY_CATEGORIES.forEach(cat => {
      if (cat.key === 'Blueprints') return;
      const obj = currentInventoryState[cat.key] || {};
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

  // 判断两个材料名是否相似（包含关系或至少共享2个连续字符）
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

  // 评估图纸在外层列表中的状态：'empty' | 'ready' | 'substitute' | 'missing'
  function evaluateBlueprintStatus(recipe) {
    if (!Array.isArray(recipe) || recipe.length === 0) return 'empty';
    const pool = getAllCraftablePoolItems();

    // 1. 严格同名校验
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

    // 2. 高材低用替代校验（仅当背包物品名包含所需材料名时，外层提示“有替代”；反向低材高用外层仍标红“缺材料”）
    const subRemain = {};
    pool.forEach(p => { subRemain[p.uid] = p.qty; });
    let allSubOk = true;
    for (const req of recipe) {
      let need = req.qty;
      const reqLower = req.name.toLowerCase();
      // 先用同名再用包含名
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


  function cleanApiUrl(rawUrl) {
    if (!rawUrl || typeof rawUrl !== 'string') return '';
    const trimmed = rawUrl.trim();
    try {
      const parsed = new URL(trimmed);
      let path = parsed.pathname.replace(/\/+$/, '');
      path = path.replace(/\/(chat\/completions|models)$/i, '');
      parsed.pathname = (!path || path === '') ? '/v1' : path;
      return parsed.toString().replace(/\/+$/, '');
    } catch (_) {
      return trimmed.replace(/\/+$/, '').replace(/\/chat\/completions$/i, '');
    }
  }

  function toggleV1Url(apiUrl) {
    if (!apiUrl) return '';
    try {
      const parsed = new URL(apiUrl);
      const path = parsed.pathname.replace(/\/+$/, '');
      parsed.pathname = path.toLowerCase().endsWith('/v1')
        ? path.slice(0, -3)
        : `${path}/v1`;
      return parsed.toString().replace(/\/+$/, '');
    } catch (_) {
      return apiUrl.endsWith('/v1') ? apiUrl.slice(0, -3) : `${apiUrl}/v1`;
    }
  }

  function cleanThinkingTags(rawText) {
    let text = String(rawText ?? '').trim();
    if (!text) return '';
    try {
      const stContext = getSTContext();
      if (typeof stContext?.parseReasoningFromString === 'function') {
        const parsed = stContext.parseReasoningFromString(text, { strict: false });
        if (parsed && typeof parsed.content === 'string' && parsed.content.trim()) {
          text = parsed.content.trim();
        }
      }
    } catch (_) {}
    text = text.replace(/<(?:think|thinking|thought)\b[^>]*>[\s\S]*?<\/(?:think|thinking|thought)>/gi, '');
    if (/<\/(?:think|thinking|thought)>/i.test(text)) {
      text = text.split(/<\/(?:think|thinking|thought)>/i).pop();
    }
    text = text.replace(/<(?:think|thinking|thought)\b[^>]*>[\s\S]*$/i, '');
    return text.trim();
  }

  function buildCustomApiConfig(apiSettings, targetUrl) {
    const temp = Number(apiSettings.temperature);
    const maxTok = Number(apiSettings.maxTokens);
    const effort = apiSettings.reasoningEffort?.trim() || '';
    const customApi = {
      apiurl: targetUrl,
      key: apiSettings.key || '',
      model: apiSettings.model,
      temperature: Number.isFinite(temp) ? temp : 0.7,
      max_tokens: Number.isFinite(maxTok) && maxTok > 0 ? maxTok : 4000,
    };
    if (effort || (Array.isArray(apiSettings.excludeParams) && apiSettings.excludeParams.length > 0)) {
      customApi.source = 'custom';
      if (effort) customApi.custom_include_body = { reasoning_effort: effort };
      if (Array.isArray(apiSettings.excludeParams) && apiSettings.excludeParams.length > 0) {
        customApi.custom_exclude_body = apiSettings.excludeParams.map(p => p.trim()).filter(Boolean);
      }
    } else {
      customApi.source = 'openai';
    }
    return customApi;
  }

  function normalizeModelList(rawResult) {
    const arr = Array.isArray(rawResult)
      ? rawResult
      : (Array.isArray(rawResult?.data) ? rawResult.data : []);
    const unique = new Set();
    arr.forEach(item => {
      const name = typeof item === 'string'
        ? item.trim()
        : String(item?.id ?? item?.model ?? item?.name ?? '').trim();
      if (name) unique.add(name);
    });
    return Array.from(unique).sort((a, b) => a.localeCompare(b));
  }

  async function fetchModelListViaProxy(url, key, onUrlFixedCallback = null) {
    const cleanUrl = cleanApiUrl(url);
    if (!cleanUrl) throw new Error('请先填写有效的 API 地址');

    const callGetModels = async (u) => {
      const fn = resolveTHFn('getModelList');
      if (fn) {
        const res = await fn({ apiurl: u, key: key || '' });
        const normalized = normalizeModelList(res);
        if (normalized.length > 0) return normalized;
        throw new Error('接口返回的模型列表为空');
      }

      const headers = { 'Content-Type': 'application/json' };
      if (key) headers['Authorization'] = `Bearer ${key}`;
      const resp = await fetch(`${u}/models`, { method: 'GET', headers });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const json = await resp.json();
      const normalized = normalizeModelList(json);
      if (normalized.length > 0) return normalized;
      throw new Error('接口返回的模型列表为空');
    };

    try {
      return await callGetModels(cleanUrl);
    } catch (err) {
      const altUrl = toggleV1Url(cleanUrl);
      if (altUrl && altUrl !== cleanUrl) {
        try {
          const models = await callGetModels(altUrl);
          stApiConfig.url = altUrl;
          if (typeof onUrlFixedCallback === 'function') onUrlFixedCallback(altUrl);
          return models;
        } catch (_) {}
      }
      throw err;
    }
  }

  async function callAIMessages(messages, genIdPrefix = 'xiandao', signal = null, apiSettings = stApiConfig, appName = '末日') {
    const genId = (genIdPrefix && (genIdPrefix.includes('_gen_') || genIdPrefix.includes('_step_')))
      ? genIdPrefix
      : `${genIdPrefix || 'script'}_gen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    const rawList = Array.isArray(messages)
      ? messages
      : [{ role: 'user', content: String(messages ?? '') }];

    const orderedPrompts = rawList
      .map(m => ({
        role: (m?.role === 'system' || m?.role === 'assistant' || m?.role === 'user') ? m.role : 'user',
        content: String(m?.content ?? '').trim()
      }))
      .filter(m => m.content.length > 0);

    if (orderedPrompts.length === 0) {
      notify('warning', '没有有效的提示词条目，请检查预设配置', appName);
      return null;
    }

    const timeoutMs = Math.max(10000, Number(apiSettings.timeout) || 180000);
    const isStream = Boolean(apiSettings.stream);
    let isTimeout = false;
    let isManualAbort = false;
    let timer = null;

    const stopCurrentGen = () => {
      try {
        const stopFn = resolveTHFn('stopGenerationById');
        if (stopFn) stopFn(genId);
      } catch (_) {}
    };

    return new Promise(async (resolve) => {
      const onAbort = () => {
        if (isManualAbort || isTimeout) return;
        isManualAbort = true;
        if (timer) clearTimeout(timer);
        stopCurrentGen();
        resolve(null);
      };

      if (signal?.aborted) {
        onAbort();
        return;
      }
      signal?.addEventListener('abort', onAbort, { once: true });

      timer = setTimeout(() => {
        if (isManualAbort) return;
        isTimeout = true;
        stopCurrentGen();
        notify('error', `API 请求超时 (>${Math.floor(timeoutMs / 1000)}秒)`, appName);
        resolve(null);
      }, timeoutMs);

      try {
        const genRawFn = resolveTHFn('generateRaw');
        if (!genRawFn) {
          throw new Error('未检测到酒馆助手 generateRaw 函数，请确认已启用 JS-Slash-Runner 扩展');
        }

        const executeGenRaw = async (promptsToUse) => {
          const baseConfig = {
            generation_id: genId,
            should_stream: isStream,
            should_silence: true,
            should_return_reasoning: false,
            ordered_prompts: promptsToUse
          };

          if (apiSettings.useTavernApi) {
            return await genRawFn(baseConfig);
          } else {
            const cleanUrl = cleanApiUrl(apiSettings.url);
            if (!cleanUrl) throw new Error('请先在设置中填写独立 API Address');
            if (!apiSettings.model) throw new Error('请先在设置中填写 Model 模型名称');
            try {
              return await genRawFn({
                ...baseConfig,
                custom_api: buildCustomApiConfig(apiSettings, cleanUrl)
              });
            } catch (firstErr) {
              if (isManualAbort || isTimeout) throw firstErr;
              const altUrl = toggleV1Url(cleanUrl);
              if (altUrl && altUrl !== cleanUrl) {
                const retryRes = await genRawFn({
                  ...baseConfig,
                  custom_api: buildCustomApiConfig(apiSettings, altUrl)
                });
                apiSettings.url = altUrl;
                return retryRes;
              }
              throw firstErr;
            }
          }
        };

        let rawResult;
        try {
          rawResult = await executeGenRaw(orderedPrompts);
        } catch (err1) {
          if (isManualAbort || isTimeout) return;
          const mergedPrompts = [];
          for (const p of orderedPrompts) {
            if (mergedPrompts.length > 0 && mergedPrompts[mergedPrompts.length - 1].role === p.role) {
              mergedPrompts[mergedPrompts.length - 1].content += '\n\n' + p.content;
            } else {
              mergedPrompts.push({ role: p.role, content: p.content });
            }
          }
          if (mergedPrompts.length > 1 && mergedPrompts[mergedPrompts.length - 1].role === 'assistant') {
            const lastAst = mergedPrompts.pop();
            mergedPrompts[mergedPrompts.length - 1].content += `\n\n【请直接以此开头继续输出】：\n${lastAst.content}`;
          }
          rawResult = await executeGenRaw(mergedPrompts);
        }

        if (isManualAbort || isTimeout) return;
        const textResult = typeof rawResult === 'string'
          ? rawResult
          : (rawResult?.content ?? JSON.stringify(rawResult ?? ''));
        const cleaned = cleanThinkingTags(textResult);
        if (!cleaned) throw new Error('AI 返回了空内容');
        resolve(cleaned);
      } catch (err) {
        if (isManualAbort || isTimeout) return;
        if (err?.name === 'AbortError' || String(err?.message).includes('abort')) {
          resolve(null);
          return;
        }
        console.error(`[${appName} ${genIdPrefix}] API异常:`, err);
        const rawErrMsg = String(err?.message || err);
        if (rawErrMsg.includes('<!doctype') || rawErrMsg.includes('<html') || rawErrMsg.includes("Unexpected token '<'")) {
          notify('error', 'API 站点返回了网页而非 JSON（请检查主 API 连接，或开启「流式传输」/切换独立 API）', appName);
        } else {
          notify('error', `状态栏请求失败: ${rawErrMsg}`, appName);
        }
        resolve(null);
      } finally {
        if (timer) clearTimeout(timer);
        signal?.removeEventListener('abort', onAbort);
      }
    });
  }

  // ============================================================================
  // 【二、原生多预设管理核心（1:1 还原酒馆原生 Marker + 无损导入酒馆 JSON）】
  // ============================================================================
    const PROMPT_MODULES_META = {
    status_plan: {
      title: '末日状态栏与剧情规划更新',
      desc: '在 AI 正文生成结束后自动结算状态变化、更新状态栏并推演后续剧情伏笔',
      macros: [
        '{{user}}',
        '{{char}}',
        '{{lastMessage}}',
        '{{recentChat}}',
        '{{vehicleLevel}}',
        '{{disassembleList}}'
      ]
    }
  };

  function cloneDefaultStatusPrompts() {
    return JSON.parse(JSON.stringify(DEFAULT_PROMPTS_PRESETS.status_plan));
  }

  function cloneDefaultDisassemblePrompts() {
    return JSON.parse(JSON.stringify(DEFAULT_PROMPTS_PRESETS.disassemble));
  }

  let plotPresetViewTarget = 'status'; // 'status' | 'disassemble'

  let plotStore = {
    version: 6,
    activePresetId: 'preset_default_xiandao',
    disassemblePresetId: 'preset_default_disassemble',
    autoTrigger: false,
    presets: [
      {
        id: 'preset_default_xiandao',
        name: '末日状态栏（默认原生）',
        prompts: cloneDefaultStatusPrompts()
      },
      {
        id: 'preset_default_disassemble',
        name: '末日分解台（默认原生）',
        prompts: cloneDefaultDisassemblePrompts()
      }
    ]
  };


  function normalizePromptItem(item, idx = 0) {
    const rawIdf = String(item?.identifier ?? item?.markerType ?? item?.id ?? '').trim();
    const isKnownNativeMarker = Boolean(NATIVE_MARKER_META[rawIdf]);
    const isMarker = Boolean(item?.marker === true || item?.isMarker === true || isKnownNativeMarker);
    const identifier = rawIdf || `prompt_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
    const id = String(item?.id || identifier);
    const markerType = isMarker ? (NATIVE_MARKER_META[identifier] ? identifier : String(item?.markerType || identifier)) : '';

    const defaultName = isMarker && NATIVE_MARKER_META[markerType]
      ? NATIVE_MARKER_META[markerType].defaultName
      : (identifier || `条目 ${idx + 1}`);

    const rawName = item?.name;
    const name = (rawName !== undefined && rawName !== null && String(rawName) !== '')
      ? String(rawName)
      : defaultName;

    const injPos = Number(item?.injection_position) === 1 ? 1 : 0;
    const rawDepth = Number(item?.injection_depth);
    const injDepth = Number.isFinite(rawDepth) ? Math.max(0, Math.floor(rawDepth)) : 4;
    const rawOrder = Number(item?.injection_order);
    const injOrder = Number.isFinite(rawOrder) ? rawOrder : 100;

    return {
      id,
      identifier,
      name,
      role: normalizeRoleValue(item?.role, isMarker && NATIVE_MARKER_META[markerType] ? NATIVE_MARKER_META[markerType].role : 'system'),
      content: isMarker ? '' : String(item?.content ?? ''),
      enabled: item?.enabled !== false,
      marker: isMarker,
      isMarker,
      markerType,
      injection_position: isMarker ? 0 : injPos,
      injection_depth: injDepth,
      injection_order: injOrder
    };
  }

  function migrateDefaultPresetToV4(oldPrompts) {
    const LEGACY_CUSTOM_MARKERS = new Set(['storyWorldbook', 'worldbookEntries', 'charPersona', 'chatHistory']);
    const defaults = cloneDefaultStatusPrompts();
    const defaultById = new Map(defaults.map(d => [d.id, d]));

    const retained = [];
    (Array.isArray(oldPrompts) ? oldPrompts : []).forEach((item, idx) => {
      if (!item) return;
      const itemId = String(item.id || item.identifier || '');
      if (itemId === 'st_sys_2') return;
      if (item.isMarker && (LEGACY_CUSTOM_MARKERS.has(item.markerType) || NATIVE_MARKER_META[itemId])) return;
      if (itemId === 'st_mk_story_wb' || itemId === 'st_mk_wb' || itemId === 'st_mk_char' || itemId === 'st_mk_chat') return;
      retained.push(normalizePromptItem(item, idx));
    });

    const ensureCoreIds = ['st_ast_1', 'st_sys_1', 'st_ast_2', 'st_user_1', 'st_ast_prefill'];
    const existingIds = new Set(retained.map(i => i.id));
    if (ensureCoreIds.some(cid => !existingIds.has(cid)) && retained.length === 0) {
      return defaults;
    }

    const preChatMarkers = NATIVE_MARKER_ORDER_PRE_CHAT.map(mk => defaultById.get(mk));
    const chatMarker = defaultById.get('chatHistory');

    const result = [];
    let insertedPreChat = false;
    let insertedChat = false;

    for (const item of retained) {
      if (item.id === 'st_user_1' && !insertedChat) {
        if (!insertedPreChat) {
          result.push(...preChatMarkers);
          insertedPreChat = true;
        }
        result.push(chatMarker);
        insertedChat = true;
      }
      result.push(item);
      if (item.id === 'st_ast_2' && !insertedPreChat) {
        result.push(...preChatMarkers);
        insertedPreChat = true;
      }
    }

    if (!insertedPreChat) {
      result.push(...preChatMarkers);
    }
    if (!insertedChat) {
      const userIdx = result.findIndex(i => i.id === 'st_user_1');
      if (userIdx >= 0) result.splice(userIdx, 0, chatMarker);
      else result.push(chatMarker);
    }

    return result;
  }

  function migrateDefaultPresetToV5(prompts) {
    return (Array.isArray(prompts) ? prompts : []).map(item => {
      if (item && String(item.id || item.identifier) === 'st_user_1') {
        const txt = String(item.content ?? '');
        if (txt.includes('{{lastStatus}}') || txt.includes('{{lastMessage}}')) {
          return { ...item, content: DEFAULT_USER_REQUEST_TEXT };
        }
      }
      return item;
    });
  }

  function migrateLegacyOtherPresetPrompts(oldPrompts) {
    const out = [];
    const seenMarkers = new Set();

    (Array.isArray(oldPrompts) ? oldPrompts : []).forEach((item, idx) => {
      if (!item) return;
      if (item.isMarker && !NATIVE_MARKER_META[item.identifier] && !NATIVE_MARKER_META[item.markerType]) {
        if (item.markerType === 'storyWorldbook') {
          if (!seenMarkers.has('worldInfoBefore')) {
            seenMarkers.add('worldInfoBefore');
            out.push(createNativeMarkerItem('worldInfoBefore', '世界信息：角色定义之前', item.enabled !== false));
          }
          return;
        }
        if (item.markerType === 'worldbookEntries') {
          if (!seenMarkers.has('worldInfoAfter')) {
            seenMarkers.add('worldInfoAfter');
            out.push(createNativeMarkerItem('worldInfoAfter', '世界信息：角色定义之后', item.enabled !== false));
          }
          return;
        }
        if (item.markerType === 'charPersona') {
          ['personaDescription', 'charDescription', 'charPersonality', 'scenario'].forEach(mk => {
            if (!seenMarkers.has(mk)) {
              seenMarkers.add(mk);
              out.push(createNativeMarkerItem(mk, null, item.enabled !== false));
            }
          });
          return;
        }
      }
      const norm = normalizePromptItem(item, idx);
      if (norm.isMarker && NATIVE_MARKER_META[norm.identifier]) {
        seenMarkers.add(norm.identifier);
      }
      out.push(norm);
    });

    return out;
  }

  function loadPlotStore() {
    let parsed = null;
    try {
      const stContext = getSTContext();
      if (stContext?.extensionSettings?.[EXT_STORAGE_KEY]?.plotStore) {
        parsed = stContext.extensionSettings[EXT_STORAGE_KEY].plotStore;
      }
    } catch (_) {}

    if (!parsed) {
      try {
        const raw = (parentWin.localStorage || localStorage).getItem(PLOT_PRESETS_STORAGE_KEY);
        if (raw) parsed = JSON.parse(raw);
      } catch (_) {}
    }

    if (parsed && Array.isArray(parsed.presets) && parsed.presets.length > 0) {
      const prevVer = Number(parsed.version) || 1;
      plotStore.presets = parsed.presets.map((p, pIdx) => {
        const presetId = String(p.id || `preset_${Date.now()}_${pIdx}`);
        let prompts;

        if (!Array.isArray(p.prompts)) {
          prompts = cloneDefaultStatusPrompts();
        } else if (prevVer < 4 && presetId === 'preset_default_xiandao') {
          prompts = migrateDefaultPresetToV4(p.prompts);
        } else if (prevVer < 4) {
          prompts = migrateLegacyOtherPresetPrompts(p.prompts);
        } else {
          prompts = p.prompts.map((item, idx) => normalizePromptItem(item, idx));
        }

        if (prevVer < 5 && presetId === 'preset_default_xiandao') {
          prompts = migrateDefaultPresetToV5(prompts);
        }

        return {
          id: presetId,
          name: String(p.name || `未命名预设 ${pIdx + 1}`),
          prompts
        };
      });
            if (!plotStore.presets.some(p => p.id === 'preset_default_disassemble') && prevVer < 6) {
        plotStore.presets.push({
          id: 'preset_default_disassemble',
          name: '末日分解台（默认原生）',
          prompts: cloneDefaultDisassemblePrompts()
        });
      }
      plotStore.version = 6;
      plotStore.activePresetId = plotStore.presets.some(p => p.id === parsed.activePresetId)
        ? parsed.activePresetId
        : plotStore.presets[0].id;
      plotStore.disassemblePresetId = plotStore.presets.some(p => p.id === parsed.disassemblePresetId)
        ? parsed.disassemblePresetId
        : (plotStore.presets.find(p => p.id === 'preset_default_disassemble')?.id || plotStore.presets[0].id);
      plotStore.autoTrigger = Boolean(parsed.autoTrigger);
    } else {
      plotStore = {
        version: 6,
        activePresetId: 'preset_default_xiandao',
        disassemblePresetId: 'preset_default_disassemble',
        autoTrigger: false,
        presets: [
          {
            id: 'preset_default_xiandao',
            name: '末日状态栏（默认原生）',
            prompts: cloneDefaultStatusPrompts()
          },
          {
            id: 'preset_default_disassemble',
            name: '末日分解台（默认原生）',
            prompts: cloneDefaultDisassemblePrompts()
          }
        ]
      };
    }
    savePlotStore();
  }


  function savePlotStore() {
    try {
      (parentWin.localStorage || localStorage).setItem(PLOT_PRESETS_STORAGE_KEY, JSON.stringify(plotStore));
    } catch (e) {
      console.warn('[末日] 保存预设到 localStorage 失败:', e);
    }
    try {
      const stContext = getSTContext();
      if (stContext && stContext.extensionSettings) {
        if (!stContext.extensionSettings[EXT_STORAGE_KEY]) {
          stContext.extensionSettings[EXT_STORAGE_KEY] = {};
        }
        stContext.extensionSettings[EXT_STORAGE_KEY].plotStore = plotStore;
        if (typeof stContext.saveSettingsDebounced === 'function') {
          stContext.saveSettingsDebounced();
        } else if (typeof saveSettingsDebounced === 'function') {
          saveSettingsDebounced();
        }
      }
    } catch (e) {
      console.warn('[末日] 同步预设到酒馆服务端失败:', e);
    }
  }

    function getActivePreset() {
    let preset = plotStore.presets.find(p => p.id === plotStore.activePresetId);
    if (!preset) {
      if (plotStore.presets.length === 0) {
        plotStore.presets.push({
          id: 'preset_default_xiandao',
          name: '末日状态栏（默认原生）',
          prompts: cloneDefaultStatusPrompts()
        });
      }
      preset = plotStore.presets[0];
      plotStore.activePresetId = preset.id;
    }
    return preset;
  }

  function getDisassemblePreset() {
    let preset = plotStore.presets.find(p => p.id === plotStore.disassemblePresetId);
    if (!preset) {
      preset = plotStore.presets.find(p => p.id === 'preset_default_disassemble') || plotStore.presets[0];
      if (!preset) {
        preset = {
          id: 'preset_default_disassemble',
          name: '末日分解台（默认原生）',
          prompts: cloneDefaultDisassemblePrompts()
        };
        plotStore.presets.push(preset);
      }
      plotStore.disassemblePresetId = preset.id;
    }
    return preset;
  }

  function getEditingPreset() {
    return plotPresetViewTarget === 'disassemble' ? getDisassemblePreset() : getActivePreset();
  }

  function setEditingPresetId(id) {
    if (plotPresetViewTarget === 'disassemble') {
      plotStore.disassemblePresetId = id;
    } else {
      plotStore.activePresetId = id;
    }
  }

  function parseImportedPresetJson(parsed, fallbackName = '导入预设') {
    const presetName = String(parsed?.name || parsed?.presetName || fallbackName).trim() || fallbackName;

    const looksLikeSTPreset =
      parsed &&
      !Array.isArray(parsed) &&
      Array.isArray(parsed.prompts) &&
      (Array.isArray(parsed.prompt_order) || parsed.prompts.some(p => p && typeof p.identifier === 'string' && !parsed.format?.startsWith('xiandao_preset')));

    if (looksLikeSTPreset) {
      const promptMap = new Map();
      parsed.prompts.forEach(p => {
        if (p && p.identifier !== undefined && p.identifier !== null) {
          promptMap.set(String(p.identifier), p);
        }
      });

      let orderList = [];
      if (Array.isArray(parsed.prompt_order) && parsed.prompt_order.length > 0) {
        const preferred =
          parsed.prompt_order.find(o => o && Number(o.character_id) === 100001 && Array.isArray(o.order)) ||
          [...parsed.prompt_order].reverse().find(o => o && Array.isArray(o.order) && o.order.length > 0);
        if (preferred && Array.isArray(preferred.order)) {
          orderList = preferred.order;
        }
      }

      const converted = [];
      const seenIds = new Set();

      const buildItemFromRaw = (raw, identifier, enabledFlag, idx) => {
        const idf = String(identifier);
        const isMarker = Boolean(raw?.marker === true || NATIVE_MARKER_META[idf]);
        const meta = NATIVE_MARKER_META[idf];
        const rawName = raw?.name;
        const exactName = (rawName !== undefined && rawName !== null && String(rawName) !== '')
          ? String(rawName)
          : (meta ? meta.defaultName : idf);

        const injPos = isMarker ? 0 : (Number(raw?.injection_position) === 1 ? 1 : 0);
        const rawDepth = Number(raw?.injection_depth);
        const injDepth = Number.isFinite(rawDepth) ? Math.max(0, Math.floor(rawDepth)) : 4;
        const rawOrder = Number(raw?.injection_order);
        const injOrder = Number.isFinite(rawOrder) ? rawOrder : 100;

        return {
          id: idf || `st_imp_${Date.now()}_${idx}`,
          identifier: idf || `st_imp_${Date.now()}_${idx}`,
          name: exactName,
          role: normalizeRoleValue(raw?.role, meta ? meta.role : 'system'),
          content: isMarker ? '' : String(raw?.content ?? ''),
          enabled: Boolean(enabledFlag),
          marker: isMarker,
          isMarker,
          markerType: isMarker ? idf : '',
          injection_position: injPos,
          injection_depth: injDepth,
          injection_order: injOrder
        };
      };

      if (orderList.length > 0) {
        orderList.forEach((entry, idx) => {
          if (!entry || entry.identifier === undefined || entry.identifier === null) return;
          const idf = String(entry.identifier);
          if (seenIds.has(idf)) return;

          const raw = promptMap.get(idf);
          if (raw) {
            seenIds.add(idf);
            const enabledFlag = entry.enabled !== undefined ? Boolean(entry.enabled) : raw.enabled !== false;
            converted.push(buildItemFromRaw(raw, idf, enabledFlag, idx));
          } else if (NATIVE_MARKER_META[idf]) {
            seenIds.add(idf);
            const enabledFlag = entry.enabled !== undefined ? Boolean(entry.enabled) : true;
            converted.push(buildItemFromRaw({ marker: true }, idf, enabledFlag, idx));
          }
        });

        parsed.prompts.forEach((raw, idx) => {
          if (!raw || raw.identifier === undefined || raw.identifier === null) return;
          const idf = String(raw.identifier);
          if (seenIds.has(idf)) return;
          seenIds.add(idf);
          converted.push(buildItemFromRaw(raw, idf, false, orderList.length + idx));
        });
      } else {
        parsed.prompts.forEach((raw, idx) => {
          if (!raw) return;
          const idf = String(raw.identifier ?? `st_imp_${Date.now()}_${idx}`);
          if (seenIds.has(idf)) return;
          seenIds.add(idf);
          converted.push(buildItemFromRaw(raw, idf, raw.enabled !== false, idx));
        });
      }

      if (converted.length === 0) {
        throw new Error('酒馆预设文件中未解析出任何有效条目');
      }

      return {
        sourceType: 'SillyTavern',
        name: presetName,
        prompts: converted
      };
    }

    const rawArr = Array.isArray(parsed)
      ? parsed
      : (Array.isArray(parsed?.prompts) ? parsed.prompts : null);

    if (!rawArr || rawArr.length === 0) {
      throw new Error('JSON 中未找到有效的 prompts 条目数组');
    }

    const hasLegacyCustomMarker = rawArr.some(
      item => item?.isMarker && (item.markerType === 'storyWorldbook' || item.markerType === 'worldbookEntries' || item.markerType === 'charPersona')
    );

    const normalizedPrompts = hasLegacyCustomMarker
      ? migrateLegacyOtherPresetPrompts(rawArr)
      : rawArr.map((item, idx) => normalizePromptItem(item, idx));

    return {
      sourceType: '原生',
      name: presetName,
      prompts: normalizedPrompts
    };
  }

  loadPlotStore();

  // ============================================================================
  // 【三、状态栏上下文组装（对齐 openai.js 原生逻辑）、运行监控中断与无损注入】
  // ============================================================================
  let isStatusRunning = false;
  let statusAbortController = null;
  let lastAutoProcessedSignature = '';
  let activeRunToken = 0;
  let activeRunSnapshot = null;
  let activeWatchTimer = null;

  function stripInjectedStatusBlock(text) {
    const str = String(text ?? '');
    const regex = /\n*<!--XD_STATUS_START-->[\s\S]*?<!--XD_STATUS_END-->\s*/g;
    return str.replace(regex, '').trimEnd();
  }

  function extractInjectedStatusBlock(text) {
    const str = String(text ?? '');
    const match = str.match(/<!--XD_STATUS_START-->([\s\S]*?)<!--XD_STATUS_END-->/);
    return match ? match[1].trim() : '';
  }

  function findLatestAiMessageIndex(chat) {
    if (!Array.isArray(chat) || chat.length === 0) return -1;
    for (let i = chat.length - 1; i >= 0; i--) {
      const m = chat[i];
      if (m && !m.is_user && !m.is_system) return i;
    }
    return -1;
  }

  function getCurrentChatIdentifier(stContext) {
    try {
      if (stContext?.chatId !== undefined && stContext?.chatId !== null) return String(stContext.chatId);
      if (typeof stContext?.getCurrentChatId === 'function') return String(stContext.getCurrentChatId() ?? '');
      const thChatId = resolveTHFn('getCurrentChatId');
      if (thChatId) return String(thChatId() ?? '');
    } catch (_) {}
    return `${stContext?.characterId ?? ''}_${stContext?.groupId ?? ''}`;
  }

  function createRunSnapshot(stContext, chat, targetIdx) {
    const targetMsg = chat[targetIdx];
    return {
      chatId: getCurrentChatIdentifier(stContext),
      chatLength: chat.length,
      targetIdx,
      swipeId: targetMsg?.swipe_id ?? 0,
      sendDate: String(targetMsg?.send_date ?? '')
    };
  }

  function isRunContextStillValid(snapshot) {
    if (!snapshot) return false;
    const stContext = getSTContext();
    const chat = stContext?.chat;
    if (!Array.isArray(chat)) return false;

    if (getCurrentChatIdentifier(stContext) !== snapshot.chatId) return false;
    if (chat.length !== snapshot.chatLength) return false;

    const targetMsg = chat[snapshot.targetIdx];
    if (!targetMsg || targetMsg.is_user || targetMsg.is_system) return false;
    if ((targetMsg.swipe_id ?? 0) !== snapshot.swipeId) return false;
    if (String(targetMsg.send_date ?? '') !== snapshot.sendDate) return false;

    return true;
  }

  function stopRunWatcher() {
    if (activeWatchTimer) {
      clearInterval(activeWatchTimer);
      activeWatchTimer = null;
    }
  }

  function getCurrentCharObj(stContext) {
    if (!stContext) return null;
    try {
      const charId = stContext.characterId;
      if (charId !== undefined && charId !== null && Array.isArray(stContext.characters)) {
        return stContext.characters[charId] || null;
      }
    } catch (_) {}
    return null;
  }

  function getNativeCardFields(stContext) {
    const charObj = getCurrentCharObj(stContext);
    const personaDescription = String(stContext?.powerUserSettings?.persona_description ?? '').trim();
    const charDescription = String(charObj?.description ?? charObj?.data?.description ?? '').trim();
    const charPersonality = String(charObj?.personality ?? charObj?.data?.personality ?? '').trim();
    const scenario = String(charObj?.scenario ?? charObj?.data?.scenario ?? '').trim();
    let dialogueExamples = String(charObj?.mes_example ?? charObj?.data?.mes_example ?? '').trim();
    if (dialogueExamples === '<START>') dialogueExamples = '';
    return {
      personaDescription,
      charDescription,
      charPersonality,
      scenario,
      dialogueExamples
    };
  }

  function applyMacros(content, macroMap) {
    let finalContent = String(content ?? '');
    finalContent = finalContent.replace(/\{\{([^}]+)\}\}/g, (fullMatch, key) => {
      const k = key.trim();
      return Object.prototype.hasOwnProperty.call(macroMap, k)
        ? String(macroMap[k] ?? '')
        : fullMatch;
    });
    try {
      const subFn = resolveTHFn('substitudeMacros');
      if (subFn) {
        finalContent = subFn(finalContent);
      } else {
        const stContext = getSTContext();
        if (typeof stContext?.substituteParams === 'function') {
          const sub = stContext.substituteParams(finalContent);
          if (typeof sub === 'string') finalContent = sub;
        }
      }
    } catch (_) {}
    return finalContent;
  }

  let nativeRegexEngine = null;
  async function ensureNativeRegexEngine() {
    if (nativeRegexEngine) return nativeRegexEngine;
    try {
      const engineUrl = new URL('scripts/extensions/regex/engine.js', parentWin.location.href).href;
      const parentImport = parentWin.Function('u', 'return import(u)');
      nativeRegexEngine = await parentImport(engineUrl);
    } catch (e) {
      console.warn('[末日] 加载酒馆原生正则引擎失败:', e);
      notify('warning', `原生正则加载失败：${e?.message || e}`, '末日');
    }
    return nativeRegexEngine;
  }

  function applyNativePromptRegex(text, placementType, depth = undefined) {
    const str = String(text ?? '');
    if (!str || !nativeRegexEngine?.getRegexedString) return str;
    try {
      const rp = nativeRegexEngine.regex_placement || { USER_INPUT: 1, AI_OUTPUT: 2, WORLD_INFO: 5 };
      const placement = rp[placementType];
      if (placement === undefined) return str;
      const params = { isPrompt: true };
      if (typeof depth === 'number') params.depth = depth;
      return nativeRegexEngine.getRegexedString(str, placement, params);
    } catch (e) {
      console.warn('[末日] 执行原生提示词正则失败:', e);
      return str;
    }
  }

  function collectVisibleChatMessages(chat, targetAiIdx, stContext, userName, charName) {
    const oaiSettings = stContext?.chatCompletionSettings || parentWin.oai_settings || {};
    const namesBehavior = Number(oaiSettings?.names_behavior ?? 0);
    const isGroup = Boolean(stContext?.groupId || parentWin.selected_group);

    const visibleMessages = [];
    for (let i = 0; i <= targetAiIdx; i++) {
      const m = chat[i];
      if (!m) continue;

      const isNarrator = m.extra?.type === 'narrator';
      if (m.is_system && !isNarrator) continue;

      let role = m.is_user ? 'user' : 'assistant';
      if (isNarrator) role = 'system';

      let content = (i === targetAiIdx)
        ? stripInjectedStatusBlock(m.mes || '')
        : String(m.mes || '');

      if (!isNarrator) {
        const msgDepth = Math.max(0, targetAiIdx - i);
        const pType = m.is_user ? 'USER_INPUT' : 'AI_OUTPUT';
        content = applyNativePromptRegex(content, pType, msgDepth);
      }

      content = content.replace(/\r/gm, '').trim();
      if (!content) continue;

      const msgName = m.name || (m.is_user ? userName : charName);
      if (namesBehavior === 0) {
        if ((isGroup && msgName !== userName) || (m.force_avatar && msgName !== userName && !isNarrator)) {
          content = `${msgName}: ${content}`;
        }
      } else if (namesBehavior === 2) {
        if (!isNarrator) {
          content = `${msgName}: ${content}`;
        }
      }

      visibleMessages.push({
        role,
        name: msgName,
        content
      });
    }
    return visibleMessages;
  }

  function applyInChatDepthInjections(baseChatMessages, allDepthInjections) {
    if (!Array.isArray(allDepthInjections) || allDepthInjections.length === 0) {
      return baseChatMessages.map(m => ({ role: m.role, content: m.content }));
    }

    const reversedMessages = baseChatMessages.map(m => ({ role: m.role, content: m.content })).reverse();
    const maxDepth = allDepthInjections.reduce((max, item) => Math.max(max, item.depth), 0);
    let totalInsertedMessages = 0;

    for (let i = 0; i <= maxDepth; i++) {
      const depthPrompts = allDepthInjections.filter(p => p.depth === i && p.content);
      if (depthPrompts.length === 0) continue;

      const orderGroups = {};
      for (const prompt of depthPrompts) {
        const ord = String(prompt.order ?? 100);
        if (!orderGroups[ord]) orderGroups[ord] = [];
        orderGroups[ord].push(prompt);
      }

      const orders = Object.keys(orderGroups).sort((a, b) => Number(b) - Number(a));
      const roleMessages = [];
      for (const ord of orders) {
        const orderPrompts = orderGroups[ord];
        for (const role of ['system', 'user', 'assistant']) {
          const joined = orderPrompts
            .filter(p => p.role === role)
            .map(p => p.content.trim())
            .filter(Boolean)
            .join('\n');
          if (joined) {
            roleMessages.push({ role, content: joined });
          }
        }
      }

      if (roleMessages.length > 0) {
        const injectIdx = Math.min(i + totalInsertedMessages, reversedMessages.length);
        reversedMessages.splice(injectIdx, 0, ...roleMessages);
        totalInsertedMessages += roleMessages.length;
      }
    }

    return reversedMessages.reverse();
  }

  async function buildStatusBarMessages(targetAiIdx, chat) {
    await ensureNativeRegexEngine();
    const stContext = getSTContext();
    const preset = getActivePreset();

    const userName = stContext?.name1 || '主角';
    const charName = stContext?.name2 || chat[targetAiIdx]?.name || '角色';
    const latestPureMessage = stripInjectedStatusBlock(chat[targetAiIdx]?.mes || '');

    let prevStatusText = '';
    for (let i = targetAiIdx - 1; i >= 0; i--) {
      const found = extractInjectedStatusBlock(chat[i]?.mes || '');
      if (found) {
        prevStatusText = found;
        break;
      }
    }

    const seenUidKeys = new Set();
    const seenContentKeys = new Set();
    const mergedWbEntries = [];

    const pushUniqueWb = (entry) => {
      if (!entry || !entry.content) return;
      if (entry.uidKey && seenUidKeys.has(entry.uidKey)) return;
      if (seenContentKeys.has(entry.contentKey)) return;
      if (entry.uidKey) seenUidKeys.add(entry.uidKey);
      seenContentKeys.add(entry.contentKey);
      mergedWbEntries.push(entry);
    };

        const storyWbEntries = Array.isArray(lastStoryActivatedEntries) ? lastStoryActivatedEntries : [];
    storyWbEntries.filter(e => !e.statusBlocked).forEach(pushUniqueWb);

    const extraWbEntries = await readKeywordWorldbookEntries(seenUidKeys, seenContentKeys, ACTIVATION_KEYWORD, BLOCK_KEYWORD);

    mergedWbEntries.push(...extraWbEntries);

    const wbBeforeList = [];
    const wbAfterList = [];
    const wbDepthList = [];

    mergedWbEntries.forEach((entry, seqIdx) => {
      const withSeq = { ...entry, _seq: seqIdx };
      if (entry.placement === 'before') {
        wbBeforeList.push(withSeq);
      } else if (entry.placement === 'at_depth') {
        wbDepthList.push(withSeq);
      } else {
        wbAfterList.push(withSeq);
      }
    });

    const sortByOrderAsc = (a, b) => ((a.order ?? 100) - (b.order ?? 100)) || (a._seq - b._seq);
    wbBeforeList.sort(sortByOrderAsc);
    wbAfterList.sort(sortByOrderAsc);

    const visibleChatMessages = collectVisibleChatMessages(chat, targetAiIdx, stContext, userName, charName);

    const recentChatPlainText = visibleChatMessages
      .map(m => `【${m.name}】\n${m.content}`)
      .join('\n\n---\n\n');

    const macroMap = {
      user: userName,
      char: charName,
      lastMessage: latestPureMessage,
      lastStatus: prevStatusText || '（暂无上一轮状态快照，请根据当前剧情与世界书初始化）',
      recentChat: recentChatPlainText
    };

    const wbBeforeText = wbBeforeList
      .map(e => applyMacros(e.content, macroMap).trim())
      .filter(Boolean)
      .join('\n\n');

    const wbAfterText = wbAfterList
      .map(e => applyMacros(e.content, macroMap).trim())
      .filter(Boolean)
      .join('\n\n');

    const cardFields = getNativeCardFields(stContext);
    const enabledItems = (preset.prompts || []).filter(item => item && item.enabled !== false);

    const allDepthInjections = [];

    wbDepthList.forEach(wb => {
      const content = applyMacros(wb.content, macroMap).trim();
      if (!content) return;
      allDepthInjections.push({
        name: wb.name,
        depth: Math.max(0, Math.floor(Number(wb.depth) || 0)),
        order: Number.isFinite(Number(wb.order)) ? Number(wb.order) : 100,
        role: normalizeRoleValue(wb.role, 'system'),
        content
      });
    });

    enabledItems.forEach(item => {
      if (item.isMarker || item.marker) return;
      if (Number(item.injection_position) !== 1) return;
      const content = applyMacros(item.content, macroMap).trim();
      if (!content) return;
      allDepthInjections.push({
        name: item.name,
        depth: Math.max(0, Math.floor(Number(item.injection_depth) || 0)),
        order: Number.isFinite(Number(item.injection_order)) ? Number(item.injection_order) : 100,
        role: normalizeRoleValue(item.role, 'system'),
        content
      });
    });

    console.log('[末日 · 组装摘要]', {
      聊天历史层数: visibleChatMessages.length,
      扫描世界书: getTargetWorldbookNames(wbSettings.targetWorldBook),
      正文捕获条目: storyWbEntries.length,
      额外关键词条目: extraWbEntries.length,
      世界书前: wbBeforeList.map(e => e.name),
      世界书后: wbAfterList.map(e => e.name),
      深度注入条目: allDepthInjections.map(e => `${e.name}(@D${e.depth}/${e.role})`)
    });

    const assembled = [];

    for (const item of enabledItems) {
      const isMarker = Boolean(item.isMarker || item.marker);
      if (isMarker) {
        const mkType = item.markerType || item.identifier;
        if (mkType === 'worldInfoBefore') {
          if (wbBeforeText) {
            assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: wbBeforeText });
          }
        } else if (mkType === 'personaDescription') {
          const text = applyMacros(cardFields.personaDescription, macroMap).trim();
          if (text) {
            assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
          }
        } else if (mkType === 'charDescription') {
          const text = applyMacros(cardFields.charDescription, macroMap).trim();
          if (text) {
            assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
          }
        } else if (mkType === 'charPersonality') {
          const text = applyMacros(cardFields.charPersonality, macroMap).trim();
          if (text) {
            assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
          }
        } else if (mkType === 'scenario') {
          const text = applyMacros(cardFields.scenario, macroMap).trim();
          if (text) {
            assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
          }
        } else if (mkType === 'worldInfoAfter') {
          if (wbAfterText) {
            assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: wbAfterText });
          }
        } else if (mkType === 'dialogueExamples') {
          const text = applyMacros(cardFields.dialogueExamples, macroMap).trim();
          if (text && text !== '<START>') {
            assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
          }
        } else if (mkType === 'chatHistory') {
          const chatMsgs = applyInChatDepthInjections(visibleChatMessages, allDepthInjections);
          chatMsgs.forEach(m => assembled.push(m));
        }
        continue;
      }

      if (Number(item.injection_position) === 1) continue;

      const text = applyMacros(item.content, macroMap).trim();
      if (text) {
        assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
      }
    }

    return assembled;
  }

  async function injectStatusIntoChatMessage(targetIdx, statusContent) {
    const stContext = getSTContext();
    const chat = stContext?.chat;
    if (!Array.isArray(chat) || !chat[targetIdx]) {
      throw new Error('未找到目标聊天楼层，无法写入状态栏');
    }

    const baseMessage = stripInjectedStatusBlock(chat[targetIdx].mes || '');
    const finalMessage = `${baseMessage}\n\n${STATUS_START_TAG}\n${statusContent.trim()}\n${STATUS_END_TAG}`;

    const setMsgsFn = resolveTHFn('setChatMessages');
    if (setMsgsFn) {
      await setMsgsFn([{ message_id: targetIdx, message: finalMessage }], { refresh: 'affected' });
      return true;
    }

    const setMsgFn = resolveTHFn('setChatMessage');
    if (setMsgFn) {
      await setMsgFn(finalMessage, targetIdx, { refresh: 'display_and_render_current' });
      return true;
    }

    const targetMsg = chat[targetIdx];
    targetMsg.mes = finalMessage;
    if (Array.isArray(targetMsg.swipes) && typeof targetMsg.swipe_id === 'number') {
      targetMsg.swipes[targetMsg.swipe_id] = finalMessage;
    }
    if (typeof stContext.saveChat === 'function') {
      await stContext.saveChat();
    }
    if (typeof stContext.updateMessageBlock === 'function') {
      stContext.updateMessageBlock(targetIdx, targetMsg);
    }
    return true;
  }

  function updateRunButtonUI() {
    const $runBtn = $parent(`#${CONTAINER_ID} #xd-plot-run-btn`);
    const $badge = $parent(`#${CONTAINER_ID} #xd-plot-status-dot`);
    if (isStatusRunning) {
      $runBtn.text('⏹ 中断').addClass('running');
      $badge.addClass('running').attr('title', '状态栏推演进行中...');
    } else {
      $runBtn.text('⚡ 立即更新').removeClass('running');
      $badge.removeClass('running').attr('title', plotStore.autoTrigger ? '脚本模式已开启（绿灯 + 自动更新）' : '脚本模式已关闭（蓝灯常驻）');
    }
  }

  function positionAbortBubble() {
    const $bubble = $parent(`#${CONTAINER_ID} #xd-abort-bubble`);
    const $btn = $parent(`#${CONTAINER_ID} .xd-trigger-btn`);
    if (!$bubble.length || !$btn.length || !$bubble.hasClass('visible')) return;

    const btnRect = $btn[0].getBoundingClientRect();
    const vw = parentWin.innerWidth || parentDoc.documentElement.clientWidth || 360;
    const vh = parentWin.innerHeight || parentDoc.documentElement.clientHeight || 640;
    const bubbleW = $bubble.outerWidth() || 136;
    const bubbleH = $bubble.outerHeight() || 66;
    const gap = 10;
    const margin = 8;

    const btnCenterX = btnRect.left + btnRect.width / 2;
    const btnCenterY = btnRect.top + btnRect.height / 2;

    let placeOnRight = btnCenterX < vw / 2;
    if (placeOnRight && (btnRect.right + gap + bubbleW > vw - margin) && (btnRect.left - gap - bubbleW >= margin)) {
      placeOnRight = false;
    } else if (!placeOnRight && (btnRect.left - gap - bubbleW < margin) && (btnRect.right + gap + bubbleW <= vw - margin)) {
      placeOnRight = true;
    }

    let left;
    if (placeOnRight) {
      left = btnRect.right + gap;
      $bubble.removeClass('dir-left').addClass('dir-right');
    } else {
      left = btnRect.left - gap - bubbleW;
      $bubble.removeClass('dir-right').addClass('dir-left');
    }

    left = Math.max(margin, Math.min(left, vw - bubbleW - margin));
    let top = btnCenterY - bubbleH / 2;
    top = Math.max(margin, Math.min(top, vh - bubbleH - margin));

    $bubble.css({ left: `${Math.round(left)}px`, top: `${Math.round(top)}px` });
  }

  function showAbortBubble() {
    const $bubble = $parent(`#${CONTAINER_ID} #xd-abort-bubble`);
    if (!$bubble.length) return;
    $bubble.addClass('visible');
    positionAbortBubble();
    setTimeout(positionAbortBubble, 30);
  }

  function hideAbortBubble() {
    $parent(`#${CONTAINER_ID} #xd-abort-bubble`).removeClass('visible');
  }

  function abortCurrentStatusRun(reasonMsg = '脚本运行中断', { silent = false } = {}) {
    if (!isStatusRunning) return;
    stopRunWatcher();
    activeRunSnapshot = null;
    activeRunToken++;
    isStatusRunning = false;
    hideAbortBubble();
    updateRunButtonUI();

    const ctrl = statusAbortController;
    statusAbortController = null;
    if (ctrl) {
      try { ctrl.abort(); } catch (_) {}
    }

    if (!silent) {
      notify('warning', reasonMsg, '末日 · 状态栏');
    }
  }

  async function runStatusBarUpdate({ isAuto = false } = {}) {
    if (isStatusRunning) {
      if (!isAuto) {
        abortCurrentStatusRun('脚本运行中断');
      }
      return;
    }

    const stContext = getSTContext();
    const chat = stContext?.chat;
    const targetIdx = findLatestAiMessageIndex(chat);

    if (targetIdx < 0) {
      if (!isAuto) notify('warning', '当前聊天中还没有 AI 正文楼层可供更新状态栏');
      return;
    }

    if (isAuto && targetIdx === 0) {
      return;
    }

    const rawMes = String(chat[targetIdx]?.mes || '').trim();
    if (!rawMes) {
      if (!isAuto) notify('warning', '最新 AI 楼层内容为空');
      return;
    }

    const pureText = stripInjectedStatusBlock(rawMes);
    const sig = `${getCurrentChatIdentifier(stContext)}_${targetIdx}_${chat[targetIdx]?.swipe_id ?? 0}_${pureText.length}_${pureText.slice(-40)}`;
    if (isAuto) {
      if (rawMes.includes(STATUS_END_TAG) || sig === lastAutoProcessedSignature) {
        return;
      }
      lastAutoProcessedSignature = sig;
    }

    const myToken = ++activeRunToken;
    const snapshot = createRunSnapshot(stContext, chat, targetIdx);
    activeRunSnapshot = snapshot;
    isStatusRunning = true;
    statusAbortController = new AbortController();
    updateRunButtonUI();
    showAbortBubble();

    stopRunWatcher();
    activeWatchTimer = setInterval(() => {
      if (!isStatusRunning || myToken !== activeRunToken) {
        stopRunWatcher();
        return;
      }
      if (!isRunContextStillValid(activeRunSnapshot)) {
        abortCurrentStatusRun('脚本运行中断');
      }
    }, 350);

    try {
      const messages = await buildStatusBarMessages(targetIdx, chat);
      if (myToken !== activeRunToken || !isStatusRunning) return;

      if (!messages || messages.length === 0) {
        notify('warning', '当前预设没有已启用的有效提示词条目', '末日 · 状态栏');
        return;
      }

      if (!isRunContextStillValid(snapshot)) {
        abortCurrentStatusRun('脚本运行中断');
        return;
      }

      const generated = await callAIMessages(
        messages,
        'xiandao_status',
        statusAbortController.signal,
        stApiConfig,
        '末日 · 状态栏'
      );

      if (myToken !== activeRunToken || !isStatusRunning) return;
      if (!generated) return;

      if (!isRunContextStillValid(snapshot)) {
        abortCurrentStatusRun('脚本运行中断');
        return;
      }

      await injectStatusIntoChatMessage(targetIdx, generated);

      let invMsg = '';
      try {
        const invRes = await syncInventoryAfterStatusGeneration(snapshot.chatId, targetIdx, generated);
        if (invRes.updated) {
          invMsg = `，物资储备已同步至世界书「${invRes.bookName}」`;
        }
      } catch (invErr) {
        console.error('[末日 · 物资储备] 同步世界书失败:', invErr);
        notify('warning', `状态栏已写入，但物资世界书同步失败：${invErr?.message || invErr}`, '末日 · 物资储备');
      }

      const latestStCtx = getSTContext();
      const latestPureAfterEdit = stripInjectedStatusBlock(latestStCtx?.chat?.[targetIdx]?.mes || '');
      lastAutoProcessedSignature = `${getCurrentChatIdentifier(latestStCtx)}_${targetIdx}_${latestStCtx?.chat?.[targetIdx]?.swipe_id ?? 0}_${latestPureAfterEdit.length}_${latestPureAfterEdit.slice(-40)}`;
      notify('success', `状态栏已更新并注入至第 ${targetIdx + 1} 层末尾${invMsg}`, '末日 · 状态栏');
    } catch (err) {
      if (myToken !== activeRunToken) return;
      console.error('[末日 · 状态栏] 运行失败:', err);
      notify('error', `状态栏更新失败：${err?.message || err}`, '末日 · 状态栏');
    } finally {
      if (myToken === activeRunToken) {
        stopRunWatcher();
        activeRunSnapshot = null;
        isStatusRunning = false;
        statusAbortController = null;
        hideAbortBubble();
        updateRunButtonUI();
      }
    }
  }
// ============================================================================
  // 【三之二、工作台载具等级扫描 & 分解台 API 组装与两层正则解析】
  // ============================================================================
  let isDisassembleRunning = false;
  let disassembleAbortController = null;

  // 从最新楼层倒序扫描 [VehicleLevel|...]（兼容 Lv.2 / 2级 / 2，缺省按 Lv.1，封顶 Lv.9）
  function detectCurrentVehicleLevel() {
    const stContext = getSTContext();
    const chat = stContext?.chat;
    if (Array.isArray(chat)) {
      for (let i = chat.length - 1; i >= 0; i--) {
        const mes = String(chat[i]?.mes ?? '');
        const m = mes.match(/\[VehicleLevel\|([^\]]+)\]/i);
        if (m) {
          const numMatch = m[1].match(/\d+/);
          if (numMatch) {
            const lv = parseInt(numMatch[0], 10);
            if (Number.isFinite(lv) && lv >= 1) {
              return Math.min(9, lv);
            }
          }
        }
      }
    }
    return 1;
  }

  // 与状态栏采用完全一致的原生组装流程，但使用「分解台预设」与分解专属世界书关键词
  async function buildDisassembleMessages(selectedItems) {
    await ensureNativeRegexEngine();
    const stContext = getSTContext();
    const chat = Array.isArray(stContext?.chat) ? stContext.chat : [];
    const targetIdx = chat.length > 0 ? chat.length - 1 : -1;
    const preset = getDisassemblePreset();

    const userName = stContext?.name1 || '主角';
    const charName = stContext?.name2 || (targetIdx >= 0 ? chat[targetIdx]?.name : '') || '角色';
    const latestAiIdx = findLatestAiMessageIndex(chat);
    const latestPureMessage = latestAiIdx >= 0 ? stripInjectedStatusBlock(chat[latestAiIdx]?.mes || '') : '';
    const vehicleLv = detectCurrentVehicleLevel();

    const disassembleListText = selectedItems.map((item, idx) => {
      const catLabel = INVENTORY_CATEGORIES.find(c => c.key === item.catKey)?.label || item.catKey;
      return `${idx + 1}. [${catLabel}] ${item.name}×${formatQty(item.qty)}${item.unit || ''}`;
    }).join('\n');

    const seenUidKeys = new Set();
    const seenContentKeys = new Set();
    const mergedWbEntries = [];

    const pushUniqueWb = (entry) => {
      if (!entry || !entry.content) return;
      if (entry.uidKey && seenUidKeys.has(entry.uidKey)) return;
      if (seenContentKeys.has(entry.contentKey)) return;
      if (entry.uidKey) seenUidKeys.add(entry.uidKey);
      seenContentKeys.add(entry.contentKey);
      mergedWbEntries.push(entry);
    };

    // 仅剔除含「分解道具不发送」的条目，并补充含「分解物品提示词调用」的已开启条目
    const storyWbEntries = Array.isArray(lastStoryActivatedEntries) ? lastStoryActivatedEntries : [];
    storyWbEntries.filter(e => !e.disassembleBlocked).forEach(pushUniqueWb);

    const extraWbEntries = await readKeywordWorldbookEntries(
      seenUidKeys,
      seenContentKeys,
      DISASSEMBLE_ACTIVATION_KEYWORD,
      DISASSEMBLE_BLOCK_KEYWORD
    );
    mergedWbEntries.push(...extraWbEntries);

    const wbBeforeList = [];
    const wbAfterList = [];
    const wbDepthList = [];

    mergedWbEntries.forEach((entry, seqIdx) => {
      const withSeq = { ...entry, _seq: seqIdx };
      if (entry.placement === 'before') wbBeforeList.push(withSeq);
      else if (entry.placement === 'at_depth') wbDepthList.push(withSeq);
      else wbAfterList.push(withSeq);
    });

    const sortByOrderAsc = (a, b) => ((a.order ?? 100) - (b.order ?? 100)) || (a._seq - b._seq);
    wbBeforeList.sort(sortByOrderAsc);
    wbAfterList.sort(sortByOrderAsc);

    const visibleChatMessages = targetIdx >= 0
      ? collectVisibleChatMessages(chat, targetIdx, stContext, userName, charName)
      : [];

    const recentChatPlainText = visibleChatMessages
      .map(m => `【${m.name}】\n${m.content}`)
      .join('\n\n---\n\n');

    const macroMap = {
      user: userName,
      char: charName,
      lastMessage: latestPureMessage,
      recentChat: recentChatPlainText,
      vehicleLevel: `Lv.${vehicleLv}`,
      disassembleList: disassembleListText
    };

    const wbBeforeText = wbBeforeList.map(e => applyMacros(e.content, macroMap).trim()).filter(Boolean).join('\n\n');
    const wbAfterText = wbAfterList.map(e => applyMacros(e.content, macroMap).trim()).filter(Boolean).join('\n\n');
    const cardFields = getNativeCardFields(stContext);
    const enabledItems = (preset.prompts || []).filter(item => item && item.enabled !== false);

    const allDepthInjections = [];
    wbDepthList.forEach(wb => {
      const content = applyMacros(wb.content, macroMap).trim();
      if (!content) return;
      allDepthInjections.push({
        name: wb.name,
        depth: Math.max(0, Math.floor(Number(wb.depth) || 0)),
        order: Number.isFinite(Number(wb.order)) ? Number(wb.order) : 100,
        role: normalizeRoleValue(wb.role, 'system'),
        content
      });
    });

    let presetUsedDisassembleMacro = false;
    enabledItems.forEach(item => {
      if (item.isMarker || item.marker) return;
      if (String(item.content || '').includes('{{disassembleList}}')) presetUsedDisassembleMacro = true;
      if (Number(item.injection_position) !== 1) return;
      const content = applyMacros(item.content, macroMap).trim();
      if (!content) return;
      allDepthInjections.push({
        name: item.name,
        depth: Math.max(0, Math.floor(Number(item.injection_depth) || 0)),
        order: Number.isFinite(Number(item.injection_order)) ? Number(item.injection_order) : 100,
        role: normalizeRoleValue(item.role, 'system'),
        content
      });
    });

    const assembled = [];
    for (const item of enabledItems) {
      const isMarker = Boolean(item.isMarker || item.marker);
      if (isMarker) {
        const mkType = item.markerType || item.identifier;
        if (mkType === 'worldInfoBefore' && wbBeforeText) {
          assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: wbBeforeText });
        } else if (mkType === 'personaDescription') {
          const text = applyMacros(cardFields.personaDescription, macroMap).trim();
          if (text) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
        } else if (mkType === 'charDescription') {
          const text = applyMacros(cardFields.charDescription, macroMap).trim();
          if (text) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
        } else if (mkType === 'charPersonality') {
          const text = applyMacros(cardFields.charPersonality, macroMap).trim();
          if (text) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
        } else if (mkType === 'scenario') {
          const text = applyMacros(cardFields.scenario, macroMap).trim();
          if (text) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
        } else if (mkType === 'worldInfoAfter' && wbAfterText) {
          assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: wbAfterText });
        } else if (mkType === 'dialogueExamples') {
          const text = applyMacros(cardFields.dialogueExamples, macroMap).trim();
          if (text && text !== '<START>') assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
        } else if (mkType === 'chatHistory') {
          const chatMsgs = applyInChatDepthInjections(visibleChatMessages, allDepthInjections);
          chatMsgs.forEach(m => assembled.push(m));
        }
        continue;
      }

      if (Number(item.injection_position) === 1) continue;
      const text = applyMacros(item.content, macroMap).trim();
      if (text) {
        assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
      }
    }

    // 兜底：若用户切换了未包含 {{disassembleList}} 的自建预设，自动在末尾附带待分解清单
    if (!presetUsedDisassembleMacro) {
      assembled.push({
        role: 'user',
        content: `当前工作台等级：Lv.${vehicleLv}。\n请评估以下待分解物品的拆解产物，并严格按 <disassemble_result> 格式输出：\n${disassembleListText}`
      });
    }

    return assembled;
  }

  // 两层正则解析 AI 返回的分解结果（字段缺省完全容错）
  function parseDisassembleResult(rawText, selectedItems) {
    const str = String(rawText ?? '');
    // 第一层：外层整体容器（若 AI 忘写外层标签则退化扫描全文中的 <item>）
    const outerMatch = str.match(/<disassemble_result>([\s\S]*?)<\/disassemble_result>/i);
    const scopeText = outerMatch ? outerMatch[1] : str;

    // 第二层：循环抓取每个独立的 <item> 块
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    const results = [];
    const usedSourceIdxSet = new Set();

    const yieldCatPairs = [
      ['Food', 'Food'],
      ['Water', 'Food'],
      ['Medicine', 'Medicine'],
      ['Materials', 'Materials'],
      ['Tools', 'Tools'],
      ['Equipment', 'Equipment'],
      ['SpecialItems', 'SpecialItems'],
      ['Keys', 'SpecialItems']
    ];

    let match;
    while ((match = itemRegex.exec(scopeText)) !== null) {
      const block = match[1];

      const idMatch = block.match(/\[Id\|([^\]]*)\]/i);
      const srcMatch = block.match(/\[Source\|([^\]]*)\]/i);
      const noteMatch = block.match(/\[Note\|([^\]]*)\]/i);
      const coinsMatch = block.match(/\[Coins\|([^\]]*)\]/i);

      // 优先靠 [Id|数字] 定位原物品，缺失时退化按 [Source|...] 名称匹配
      let srcIdx = -1;
      if (idMatch) {
        const numM = idMatch[1].match(/\d+/);
        if (numM) {
          const candidate = parseInt(numM[0], 10) - 1;
          if (candidate >= 0 && candidate < selectedItems.length && !usedSourceIdxSet.has(candidate)) {
            srcIdx = candidate;
          }
        }
      }
      if (srcIdx < 0 && srcMatch) {
        const rawSrc = srcMatch[1].trim();
        srcIdx = selectedItems.findIndex((it, idx) => !usedSourceIdxSet.has(idx) && rawSrc.includes(it.name));
      }
      if (srcIdx < 0) continue;
      usedSourceIdxSet.add(srcIdx);

      const srcItem = selectedItems[srcIdx];
      let coinsYield = 0;
      if (coinsMatch && !isEmptyValueText(coinsMatch[1])) {
        const nums = coinsMatch[1].match(/\d+(?:\.\d+)?/g);
        if (nums) {
          nums.forEach(n => {
            const v = parseFloat(n);
            if (Number.isFinite(v) && v > 0) coinsYield = roundQty(coinsYield + v);
          });
        }
      }

      const yields = []; // [{ catKey, catLabel, name, qty, unit }]
      yieldCatPairs.forEach(([tagKey, targetCatKey]) => {
        const reg = new RegExp(`\\[${tagKey}\\|([^\\]]*)\\]`, 'i');
        const m = block.match(reg);
        if (!m || isEmptyValueText(m[1])) return;

        const catLabel = INVENTORY_CATEGORIES.find(c => c.key === targetCatKey)?.label || targetCatKey;
        const tokens = splitInventoryTokens(m[1]);
        tokens.forEach(token => {
          if (isEmptyValueText(token)) return;
          let yName = token;
          let yQty = 1;
          let yUnit = '';

          const mulM = token.match(/^(.+?)\s*(?:[×xX*+])\s*(\d+(?:\.\d+)?)\s*([^\d\s()（）\[\]【】+×xX*,，、;；]*)$/);
          if (mulM) {
            yName = mulM[1].trim();
            yQty = roundQty(parseFloat(mulM[2]));
            yUnit = (mulM[3] || '').trim();
          } else {
            const spM = token.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*([^\d\s()（）\[\]【】+×xX*,，、;；]*)$/);
            if (spM) {
              yName = spM[1].trim();
              yQty = roundQty(parseFloat(spM[2]));
              yUnit = (spM[3] || '').trim();
            }
          }

          if (!yName || yQty <= 0) return;
          yields.push({ catKey: targetCatKey, catLabel, name: yName, qty: yQty, unit: yUnit });
        });
      });

      const canDisassemble = coinsYield > 0 || yields.length > 0;
      results.push({
        sourceIdx: srcIdx,
        sourceCatKey: srcItem.catKey,
        sourceName: srcItem.name,
        sourceQty: srcItem.qty,
        sourceUnit: srcItem.unit || '',
        coins: coinsYield,
        yields,
        note: noteMatch ? noteMatch[1].trim() : '',
        canDisassemble,
        checked: canDisassemble
      });
    }

    return results;
  }
  
  // ============================================================================
  // 【四、监听酒馆事件：世界书抓捕 + 自动触发 + 除编辑外全部中断】
  // ============================================================================
  function bindTavernEventListeners() {
    let debounceTimer = null;
    const cleanups = [];

    const onWorldInfoActivated = (entryList) => {
      if (isStatusRunning) return;
      if (!Array.isArray(entryList)) return;
      const seenUidKeys = new Set();
      const seenContentKeys = new Set();
      const captured = [];
            entryList.forEach(entry => {
        if (!entry) return;
        const normalized = normalizeWorldbookEntry(entry, entry?.world || '');

        if (!normalized) return;
        if (normalized.uidKey && seenUidKeys.has(normalized.uidKey)) return;
        if (seenContentKeys.has(normalized.contentKey)) return;
        if (normalized.uidKey) seenUidKeys.add(normalized.uidKey);
        seenContentKeys.add(normalized.contentKey);
        captured.push(normalized);
      });
      lastStoryActivatedEntries = captured;
      updateWorldbookStatsUI();
    };

    const onChatChanged = () => {
      if (isStatusRunning) {
        abortCurrentStatusRun('脚本运行中断');
      }
      lastStoryActivatedEntries = [];
      lastAutoProcessedSignature = '';
      refreshWorldbookStats();
      loadInventoryFromWorldbook();
    };

    const onInterruptingChatAction = () => {
      if (isStatusRunning) {
        abortCurrentStatusRun('脚本运行中断');
      }
    };

    const onGenerationStarted = (type, _options, dryRun) => {
      if (dryRun) return;
      if (type === 'quiet') return;
      if (isStatusRunning) {
        abortCurrentStatusRun('脚本运行中断');
      }
    };

    const onMessageReceived = () => {
      if (isStatusRunning) {
        abortCurrentStatusRun('脚本运行中断');
        return;
      }
      if (!plotStore.autoTrigger) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        if (!plotStore.autoTrigger || isStatusRunning) return;
        runStatusBarUpdate({ isAuto: true });
      }, 450);
    };

    const stContext = getSTContext();
    const eventSource = stContext?.eventSource || parentWin.eventSource;
    const eventTypes = stContext?.eventTypes || parentWin.event_types;

    const msgReceivedEvent = eventTypes?.MESSAGE_RECEIVED || 'message_received';
    const wiActivatedEvent = eventTypes?.WORLD_INFO_ACTIVATED || 'world_info_activated';
    const chatChangedEvent = eventTypes?.CHAT_CHANGED || 'chat_id_changed';
    const msgSentEvent = eventTypes?.MESSAGE_SENT || 'message_sent';
    const userMsgRenderedEvent = eventTypes?.USER_MESSAGE_RENDERED || 'user_message_rendered';
    const msgSwipedEvent = eventTypes?.MESSAGE_SWIPED || 'message_swiped';
    const msgDeletedEvent = eventTypes?.MESSAGE_DELETED || 'message_deleted';
    const genStartedEvent = eventTypes?.GENERATION_STARTED || 'generation_started';

    const bindOne = (evtName, thKey, handler) => {
      if (eventSource && typeof eventSource.on === 'function') {
        eventSource.on(evtName, handler);
        cleanups.push(() => {
          try {
            if (typeof eventSource.removeListener === 'function') eventSource.removeListener(evtName, handler);
            else if (typeof eventSource.off === 'function') eventSource.off(evtName, handler);
          } catch (_) {}
        });
        return;
      }
      const thEventOn = resolveTHFn('eventOn');
      const thEvents = window.tavern_events || parentWin.tavern_events;
      if (thEventOn && thEvents?.[thKey]) {
        const handle = thEventOn(thEvents[thKey], handler);
        cleanups.push(() => {
          try {
            if (typeof handle?.stop === 'function') handle.stop();
          } catch (_) {}
        });
      }
    };

    bindOne(wiActivatedEvent, 'WORLD_INFO_ACTIVATED', onWorldInfoActivated);
    bindOne(chatChangedEvent, 'CHAT_CHANGED', onChatChanged);
    bindOne(msgSentEvent, 'MESSAGE_SENT', onInterruptingChatAction);
    bindOne(userMsgRenderedEvent, 'USER_MESSAGE_RENDERED', onInterruptingChatAction);
    bindOne(msgSwipedEvent, 'MESSAGE_SWIPED', onInterruptingChatAction);
    bindOne(msgDeletedEvent, 'MESSAGE_DELETED', onInterruptingChatAction);
    bindOne(genStartedEvent, 'GENERATION_STARTED', onGenerationStarted);
    bindOne(msgReceivedEvent, 'MESSAGE_RECEIVED', onMessageReceived);

    parentWin.__xiandaoDestroyHook = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      stopRunWatcher();
      abortCurrentStatusRun('', { silent: true });
      cleanups.forEach(fn => {
        try { fn(); } catch (_) {}
      });
    };
  }

    // ============================================================================
  // 【五、UI 样式表 (暖米白 · 焦糖深棕 · 陶土废土手账风格)】
  // ============================================================================
  const css = `
    #${CONTAINER_ID} {
      position: fixed !important;
      top: 18%;
      right: 16px;
      width: 68px !important;
      height: 68px !important;
      z-index: 99999 !important;
      user-select: none;
      font-family: "PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", sans-serif;
      touch-action: none;
    }
    #${CONTAINER_ID} button,
    #${CONTAINER_ID} input,
    #${CONTAINER_ID} select,
    #${CONTAINER_ID} textarea {
      -webkit-tap-highlight-color: transparent !important;
      outline: none !important;
      box-shadow: none;
      font-family: "PingFang SC", "Microsoft YaHei", sans-serif;
      text-shadow: none !important;
    }

    #${CONTAINER_ID} .xd-trigger-btn {
      width: 68px !important;
      height: 68px !important;
      background-image: url('${LOGO_IMG_URL}');
      background-size: contain;
      background-repeat: no-repeat;
      background-position: center;
      filter: drop-shadow(0 4px 10px rgba(93, 66, 55, 0.42));
      cursor: grab;
      transition: transform 0.2s ease, filter 0.2s ease;
      position: relative;
      z-index: 100001;
    }
    #${CONTAINER_ID} .xd-trigger-btn:hover {
      transform: scale(1.07);
      filter: drop-shadow(0 6px 14px rgba(181, 118, 96, 0.55));
    }
    #${CONTAINER_ID} .xd-trigger-btn:active { cursor: grabbing; transform: scale(0.95); }

    #${CONTAINER_ID} .xd-abort-bubble {
      position: fixed !important;
      z-index: 100002 !important;
      min-width: 128px;
      max-width: 168px;
      padding: 8px 10px;
      border-radius: 12px;
      background: linear-gradient(155deg, rgba(255, 248, 240, 0.96) 0%, rgba(244, 231, 219, 0.94) 100%);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 1.5px solid #7a584a;
      box-shadow: 0 8px 22px rgba(74, 52, 43, 0.28), inset 0 0 0 1px rgba(255, 255, 255, 0.7);
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
      box-sizing: border-box;
      opacity: 0;
      pointer-events: none;
      transform: scale(0.9);
      transition: opacity 0.18s ease, transform 0.18s ease;
    }
    #${CONTAINER_ID} .xd-abort-bubble.visible {
      opacity: 1;
      pointer-events: auto;
      transform: scale(1);
    }
    #${CONTAINER_ID} .xd-abort-bubble::after {
      content: '';
      position: absolute;
      top: 50%;
      width: 9px;
      height: 9px;
      background: #faf0e6;
      border-top: 1.5px solid #7a584a;
      border-right: 1.5px solid #7a584a;
      transform: translateY(-50%) rotate(45deg);
    }
    #${CONTAINER_ID} .xd-abort-bubble.dir-left::after {
      right: -5.5px;
      transform: translateY(-50%) rotate(45deg);
    }
    #${CONTAINER_ID} .xd-abort-bubble.dir-right::after {
      left: -5.5px;
      transform: translateY(-50%) rotate(-135deg);
    }
    #${CONTAINER_ID} .xd-abort-bubble-text {
      font-size: 12px;
      font-weight: 700;
      color: #5b4036;
      white-space: nowrap;
      line-height: 1.3;
    }
    #${CONTAINER_ID} .xd-abort-bubble-btn {
      width: 100% !important;
      padding: 4px 10px !important;
      border-radius: 8px !important;
      border: 1px solid #7c382c !important;
      background: linear-gradient(135deg, #c65d47 0%, #b04a37 100%) !important;
      color: #fff8f2 !important;
      font-size: 11.5px !important;
      font-weight: 700 !important;
      cursor: pointer;
      line-height: 1.4;
      transition: filter 0.15s ease, transform 0.12s ease;
    }
    #${CONTAINER_ID} .xd-abort-bubble-btn:hover { filter: brightness(1.06); }
    #${CONTAINER_ID} .xd-abort-bubble-btn:active { transform: scale(0.96); }

    #${CONTAINER_ID} .xd-panel {
      position: fixed !important;
      left: 50% !important;
      top: 7vh !important;
      width: ${panelSizeConfig.width}px !important;
      height: ${panelSizeConfig.height}px !important;
      max-width: calc(100vw - 18px) !important;
      max-height: calc(90vh - 16px) !important;
      background-color: #f4e6d8;
      background-image: url('${BG_IMG_URL}');
      background-size: cover;
      background-position: center top;
      border-radius: 20px;
      box-shadow: 0 16px 42px rgba(72, 50, 40, 0.42), inset 0 0 0 1.5px rgba(255, 248, 240, 0.72);
      border: 2px solid #765648;
      display: flex;
      flex-direction: column;
      color: #5a4035;
      opacity: 0;
      pointer-events: none;
      transform: translateX(-50%) translateY(-10px) scale(0.94) !important;
      transform-origin: top center;
      transition: opacity 0.24s ease, transform 0.26s cubic-bezier(0.25, 0.8, 0.25, 1);
      z-index: 100000;
      box-sizing: border-box !important;
      overflow: hidden;
    }
    #${CONTAINER_ID}.expanded .xd-panel {
      opacity: 1;
      transform: translateX(-50%) translateY(0) scale(1) !important;
      pointer-events: auto;
    }

    #${CONTAINER_ID} .xd-sidebar-dock {
      position: absolute;
      top: 10px;
      left: 10px;
      z-index: 35;
      display: flex;
      flex-direction: column;
      align-items: flex-start;
    }
        #${CONTAINER_ID} .xd-sidebar-toggle {
      width: 56px !important;
      height: 56px !important;
      padding: 0 !important;
      border: none !important;
      background: transparent url('https://img.baibai.cv/f/47VmhA/1000159821.png') center/contain no-repeat !important;
      cursor: pointer;
      filter: drop-shadow(0 3px 8px rgba(78, 55, 45, 0.42));
      transition: transform 0.22s ease, filter 0.22s ease;
      position: relative;
      z-index: 37;
    }

    #${CONTAINER_ID} .xd-sidebar-toggle:hover {
      transform: scale(1.06);
      filter: drop-shadow(0 0 10px rgba(184, 121, 98, 0.65));
    }
    #${CONTAINER_ID} .xd-sidebar-menu {
      margin-top: 4px;
      width: 114px;
      background: linear-gradient(180deg, rgba(105, 75, 63, 0.94) 0%, rgba(84, 59, 49, 0.92) 100%);
      backdrop-filter: blur(8px);
      -webkit-backdrop-filter: blur(8px);
      border: 1.5px solid #e7d2c0;
      border-radius: 14px;
      padding: 8px 6px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      box-shadow: 0 10px 24px rgba(64, 44, 36, 0.38);
      transform-origin: top center;
      max-height: 260px;
      opacity: 1;
      overflow: hidden;
      transition: max-height 0.28s cubic-bezier(0.25, 0.8, 0.25, 1), opacity 0.22s ease, padding 0.22s ease, margin-top 0.22s ease, border-width 0.22s ease;
    }
    #${CONTAINER_ID} .xd-sidebar-dock.collapsed .xd-sidebar-menu {
      max-height: 0;
      opacity: 0;
      padding-top: 0;
      padding-bottom: 0;
      margin-top: 0;
      border-width: 0;
      pointer-events: none;
    }
    #${CONTAINER_ID} .xd-nav-btn {
      width: 100% !important;
      padding: 8px 10px !important;
      border-radius: 10px !important;
      border: 1px solid transparent !important;
      background: rgba(255, 245, 235, 0.08) !important;
      color: #f8ede3 !important;
      font-size: 12.5px !important;
      font-weight: 600 !important;
      letter-spacing: 0.6px;
      cursor: pointer;
      display: flex;
      align-items: center;
      gap: 7px;
      transition: all 0.18s ease;
      text-align: left;
    }
    #${CONTAINER_ID} .xd-nav-btn:hover {
      background: rgba(236, 207, 184, 0.22) !important;
      color: #fff8f0 !important;
      border-color: rgba(242, 217, 196, 0.45) !important;
    }
    #${CONTAINER_ID} .xd-nav-btn.active {
      background: linear-gradient(90deg, rgba(196, 131, 106, 0.72) 0%, rgba(164, 105, 84, 0.48) 100%) !important;
      color: #fff9f2 !important;
      border-color: #f3dcc8 !important;
      box-shadow: inset 0 0 8px rgba(255, 240, 224, 0.22) !important;
    }
    #${CONTAINER_ID} .xd-nav-icon { font-size: 13px; width: 16px; text-align: center; flex-shrink: 0; }

    #${CONTAINER_ID} .xd-main-stage {
      flex: 1;
      width: 100%;
      height: 100%;
      padding: 46px 12px 12px 12px;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      position: relative;
    }
    #${CONTAINER_ID} .xd-view-layer {
      display: flex;
      flex-direction: column;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }
    #${CONTAINER_ID} .xd-view-layer.hidden { display: none !important; }

    #${CONTAINER_ID} .xd-glass-sheet {
      flex: 1;
      background: linear-gradient(160deg, rgba(255, 249, 242, 0.78) 0%, rgba(246, 234, 222, 0.72) 100%);
      backdrop-filter: blur(6px);
      -webkit-backdrop-filter: blur(6px);
      border: 1.5px solid rgba(132, 98, 84, 0.48);
      box-shadow: 0 8px 24px rgba(88, 62, 51, 0.16), inset 0 0 0 1px rgba(255, 252, 247, 0.8);
      border-radius: 16px;
      padding: 10px;
      display: flex;
      flex-direction: column;
      overflow: hidden;
      color: #5a4035;
    }

    /* 物资储备面板专属样式 */
    #${CONTAINER_ID} .xd-inv-coins-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 8px 12px;
      border-radius: 12px;
      background: linear-gradient(135deg, rgba(255, 246, 232, 0.94) 0%, rgba(240, 219, 198, 0.88) 100%);
      border: 1.5px solid rgba(168, 121, 96, 0.65);
      margin-bottom: 7px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-inv-coins-label {
      font-size: 12.5px;
      font-weight: 800;
      color: #694738;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    #${CONTAINER_ID} .xd-inv-coins-val {
      font-family: monospace, sans-serif;
      font-size: 17px;
      font-weight: 900;
      color: #a6573b;
    }

    #${CONTAINER_ID} .xd-inv-search-bar {
      position: relative;
      display: flex;
      align-items: center;
      margin-bottom: 6px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-inv-search-input {
      width: 100%;
      padding: 6px 28px 6px 10px;
      border-radius: 10px;
      border: 1.2px solid rgba(154, 118, 102, 0.58);
      background: rgba(255, 252, 248, 0.9);
      color: #543b30;
      font-size: 12px;
      box-sizing: border-box;
    }
    #${CONTAINER_ID} .xd-inv-search-input::placeholder { color: #9c8073; }
    #${CONTAINER_ID} .xd-inv-search-input:focus { border-color: #9e6550; background: #fffdfb; }
    #${CONTAINER_ID} .xd-inv-search-clear {
      position: absolute;
      right: 6px;
      width: 20px !important;
      height: 20px !important;
      border-radius: 50% !important;
      border: none !important;
      background: rgba(154, 118, 102, 0.22) !important;
      color: #6b4c3f !important;
      font-size: 12px !important;
      line-height: 1;
      cursor: pointer;
      display: none;
      align-items: center;
      justify-content: center;
      padding: 0 !important;
    }
    #${CONTAINER_ID} .xd-inv-search-clear.visible { display: inline-flex; }

    #${CONTAINER_ID} .xd-inv-mode-bar {
      display: none;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 6px 9px;
      margin-bottom: 6px;
      border-radius: 10px;
      background: rgba(184, 121, 98, 0.16);
      border: 1.2px dashed #a86c56;
      font-size: 11px;
      font-weight: 700;
      color: #694132;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-inv-mode-bar.visible { display: flex; }
    #${CONTAINER_ID} .xd-inv-mode-actions { display: flex; gap: 5px; flex-shrink: 0; }

    #${CONTAINER_ID} .xd-inv-meta-bar {
      font-size: 10.5px;
      color: #826557;
      margin-bottom: 6px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-inv-grid {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding-right: 3px;
      touch-action: pan-y;
    }
    #${CONTAINER_ID} .xd-inv-cat-card {
      background: rgba(255, 250, 245, 0.84);
      border: 1.2px solid rgba(176, 142, 124, 0.52);
      border-radius: 12px;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    #${CONTAINER_ID} .xd-inv-cat-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px dashed rgba(176, 142, 124, 0.5);
      padding-bottom: 4px;
    }
    #${CONTAINER_ID} .xd-inv-cat-title {
      font-size: 12px;
      font-weight: 800;
      color: #5e4237;
      display: flex;
      align-items: center;
      gap: 5px;
    }
    #${CONTAINER_ID} .xd-inv-cat-count {
      font-size: 10px;
      font-weight: 700;
      color: #7c5c4e;
      background: #f2e2d4;
      padding: 1px 7px;
      border-radius: 999px;
      border: 1px solid rgba(176, 142, 124, 0.55);
    }
    #${CONTAINER_ID} .xd-inv-items-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    #${CONTAINER_ID} .xd-inv-item-chip {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 8px;
      border-radius: 9px;
      background: #f5e9de;
      border: 1.2px solid rgba(170, 134, 115, 0.58);
      font-size: 11.5px;
      color: #543b30;
      font-weight: 600;
      transition: all 0.14s ease;
    }
    #${CONTAINER_ID} .xd-inv-item-chip.clickable { cursor: pointer; }
    #${CONTAINER_ID} .xd-inv-item-chip.clickable:hover {
      background: #fff7ef;
      border-color: #a86c56;
      transform: translateY(-1px);
    }
    #${CONTAINER_ID} .xd-inv-item-chip.selected-chip {
      background: linear-gradient(135deg, #c6876f 0%, #b3725b 100%);
      border-color: #6d4a3d;
      color: #fff8f2;
      box-shadow: 0 2px 6px rgba(114, 72, 57, 0.28);
    }
    #${CONTAINER_ID} .xd-inv-item-chip.selected-chip .xd-inv-item-qty {
      background: rgba(255, 248, 240, 0.25);
      color: #fff8f2;
    }
    #${CONTAINER_ID} .xd-inv-item-chip.dimmed-chip {
      opacity: 0.45;
      cursor: not-allowed;
    }
    #${CONTAINER_ID} .xd-inv-item-qty {
      font-family: monospace, sans-serif;
      font-size: 11px;
      font-weight: 800;
      color: #9e563d;
      background: rgba(255, 250, 245, 0.85);
      padding: 0 5px;
      border-radius: 5px;
    }
    #${CONTAINER_ID} .xd-inv-empty-tip {
      font-size: 11px;
      color: #9a7e71;
      font-style: italic;
    }

    /* 车载放置切换按钮 */
    #${CONTAINER_ID} .xd-place-btn {
      padding: 1px 6px !important;
      border-radius: 6px !important;
      font-size: 10px !important;
      font-weight: 700 !important;
      border: 1px solid rgba(154, 118, 102, 0.65) !important;
      background: rgba(255, 251, 247, 0.9) !important;
      color: #7d5d4f !important;
      cursor: pointer;
      margin-left: 2px;
      transition: all 0.14s ease;
    }
    #${CONTAINER_ID} .xd-place-btn.placed {
      background: #67874d !important;
      border-color: #4b6635 !important;
      color: #fffaf2 !important;
    }

    /* 图纸状态徽章 */
    #${CONTAINER_ID} .xd-bp-badge {
      font-size: 10px;
      font-weight: 800;
      padding: 1px 6px;
      border-radius: 6px;
      line-height: 1.3;
    }
    #${CONTAINER_ID} .xd-bp-badge.ready { background: #e1eed7; color: #466c2d; border: 1px solid #96b87f; }
    #${CONTAINER_ID} .xd-bp-badge.substitute { background: #faebd3; color: #a86416; border: 1px solid #d9a760; }
    #${CONTAINER_ID} .xd-bp-badge.missing { background: #f8dfd9; color: #b54533; border: 1px solid #d99184; }
    #${CONTAINER_ID} .xd-bp-badge.empty { background: #ede3da; color: #7e6659; border: 1px solid #c7b4a6; }

        /* 图纸制作 & 合并通用弹窗（复刻参考图暖米白双框风格） */
    #${CONTAINER_ID} .xd-modal-overlay {
      position: fixed !important;
      top: 0 !important;
      left: 0 !important;
      right: 0 !important;
      bottom: 0 !important;
      width: 100vw !important;
      height: 100vh !important;
      height: 100dvh !important;
      z-index: 100020 !important;
      background: rgba(48, 33, 27, 0.56);
      backdrop-filter: blur(3px);
      -webkit-backdrop-filter: blur(3px);
      display: none;
      align-items: center !important;
      justify-content: center !important;
      padding: 16px;
      box-sizing: border-box;
    }
    #${CONTAINER_ID} .xd-modal-overlay.open { display: flex !important; }

    #${CONTAINER_ID} .xd-craft-dialog {
      position: fixed !important;
      top: 50% !important;
      left: 50% !important;
      transform: translate(-50%, -50%) !important;
      margin: 0 !important;
      width: 336px;
      max-width: 92vw;
      max-height: 78vh;
      max-height: 78dvh;
      background: #fff4ea;
      border: 3px solid #6b4d41;
      border-radius: 22px;
      box-shadow: 0 18px 42px rgba(42, 26, 20, 0.52), inset 0 0 0 2px #f6e4d5;
      padding: 14px 14px 16px 14px;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      gap: 12px;
      color: #5b3f34;
    }

    #${CONTAINER_ID} .xd-craft-header {
      position: relative;
      background: #7d5b4e;
      border: 2px solid #5f4237;
      box-shadow: inset 0 0 0 1.5px rgba(247, 231, 217, 0.45);
      border-radius: 15px;
      padding: 9px 30px;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 8px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-craft-title {
      font-size: 16px;
      font-weight: 800;
      color: #fff6ed;
      letter-spacing: 0.8px;
      text-align: center;
      word-break: break-all;
    }
    #${CONTAINER_ID} .xd-craft-spark {
      color: #e6cbb6;
      font-size: 11px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-craft-close {
      position: absolute;
      top: -10px;
      right: -10px;
      width: 32px !important;
      height: 32px !important;
      border-radius: 50% !important;
      border: 2.5px solid #fff4ea !important;
      background: #705044 !important;
      color: #fff5ec !important;
      font-size: 16px !important;
      font-weight: 900 !important;
      display: flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      box-shadow: 0 3px 8px rgba(46, 28, 22, 0.38);
      padding: 0 !important;
      z-index: 3;
    }
    #${CONTAINER_ID} .xd-craft-close:hover { background: #5a3e33 !important; transform: scale(1.06); }

        #${CONTAINER_ID} .xd-craft-body {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 9px;
      padding-right: 2px;
      touch-action: pan-y;
    }
    #${CONTAINER_ID} .xd-craft-mat-card {
      background: #efe0d3;
      border: 1.5px solid #dcc4b1;
      border-radius: 15px;
      overflow: hidden;
      flex-shrink: 0;
      transition: border-color 0.15s ease;
    }

    #${CONTAINER_ID} .xd-craft-mat-card.expanded { border-color: #9e6b57; }
    #${CONTAINER_ID} .xd-craft-mat-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding: 8px 12px 8px 8px;
      gap: 10px;
      cursor: pointer;
    }
    #${CONTAINER_ID} .xd-craft-mat-row:hover { background: rgba(255, 248, 240, 0.42); }
    #${CONTAINER_ID} .xd-craft-mat-left {
      display: flex;
      align-items: center;
      gap: 10px;
      min-width: 0;
      flex: 1;
    }
    #${CONTAINER_ID} .xd-craft-mat-icon {
      width: 44px;
      height: 44px;
      border-radius: 12px;
      background: #e1ccb9;
      border: 1.2px solid #cbb19c;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 22px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-craft-mat-info {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }
    #${CONTAINER_ID} .xd-craft-mat-name {
      font-size: 14px;
      font-weight: 800;
      color: #5b3f34;
      word-break: break-all;
    }
    #${CONTAINER_ID} .xd-craft-mat-sub {
      font-size: 10.5px;
      color: #8c6a5b;
      line-height: 1.3;
    }
    #${CONTAINER_ID} .xd-craft-mat-progress {
      font-family: monospace, sans-serif;
      font-size: 15px;
      font-weight: 900;
      white-space: nowrap;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-craft-mat-progress .have.ok { color: #547f3d; }
    #${CONTAINER_ID} .xd-craft-mat-progress .have.short { color: #cb573c; }
    #${CONTAINER_ID} .xd-craft-mat-progress .need { color: #8c7062; font-weight: 700; }

    #${CONTAINER_ID} .xd-craft-sub-drawer {
      border-top: 1px dashed #cfaea0;
      background: #faf0e6;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
    }
    #${CONTAINER_ID} .xd-craft-sub-sec-title {
      font-size: 10.5px;
      font-weight: 800;
      color: #7d5b4e;
    }
    #${CONTAINER_ID} .xd-craft-sub-list {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-height: 128px;
      overflow-y: auto;
    }
    #${CONTAINER_ID} .xd-craft-sub-opt {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      padding: 5px 8px;
      border-radius: 8px;
      background: #fff9f2;
      border: 1px solid #dec9b8;
      font-size: 11.5px;
      color: #593e33;
      cursor: pointer;
    }
    #${CONTAINER_ID} .xd-craft-sub-opt.checked {
      background: #f2ddd0;
      border-color: #a86b56;
      font-weight: 700;
    }
    #${CONTAINER_ID} .xd-craft-sub-opt-left {
      display: flex;
      align-items: center;
      gap: 6px;
      min-width: 0;
    }
    #${CONTAINER_ID} .xd-craft-order-badge {
      width: 16px;
      height: 16px;
      border-radius: 50%;
      background: #b5735d;
      color: #fff;
      font-size: 10px;
      font-weight: 800;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
    }

    #${CONTAINER_ID} .xd-craft-cat-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
    }
    #${CONTAINER_ID} .xd-craft-cat-btn {
      padding: 7px 4px !important;
      border-radius: 10px !important;
      border: 1.5px solid #d5bca9 !important;
      background: #f5e8dc !important;
      color: #5e4237 !important;
      font-size: 11.5px !important;
      font-weight: 700 !important;
      cursor: pointer;
      text-align: center;
    }
    #${CONTAINER_ID} .xd-craft-cat-btn.active {
      background: linear-gradient(135deg, #be7e67 0%, #a56550 100%) !important;
      border-color: #6b493c !important;
      color: #fff8f2 !important;
    }

    #${CONTAINER_ID} .xd-craft-action-btn {
      width: 100% !important;
      padding: 10px 14px !important;
      border-radius: 16px !important;
      border: 2.2px solid #6b4c3f !important;
      box-shadow: inset 0 1px 0 rgba(255, 236, 220, 0.45), 0 3px 8px rgba(82, 52, 41, 0.25) !important;
      background: linear-gradient(180deg, #c1826b 0%, #a86852 100%) !important;
      color: #fff7ef !important;
      font-size: 15px !important;
      font-weight: 800 !important;
      letter-spacing: 2px;
      cursor: pointer;
      transition: filter 0.15s ease, transform 0.12s ease;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-craft-action-btn:hover:not(:disabled) { filter: brightness(1.06); }
    #${CONTAINER_ID} .xd-craft-action-btn:active:not(:disabled) { transform: scale(0.98); }
    #${CONTAINER_ID} .xd-craft-action-btn:disabled {
      background: #cbb8aa !important;
      border-color: #9e8a7d !important;
      color: #f6ede6 !important;
      cursor: not-allowed;
      box-shadow: none !important;
    }
    #${CONTAINER_ID} .xd-craft-secondary-btn {
      width: 100% !important;
      padding: 8px 12px !important;
      border-radius: 12px !important;
      border: 1.5px solid #bda392 !important;
      background: #f3e4d7 !important;
      color: #694b3e !important;
      font-size: 13px !important;
      font-weight: 700 !important;
      cursor: pointer;
    }

    /* 通用头部、按钮、预设列表、设置区（统一暖棕配色） */
    #${CONTAINER_ID} .xd-sheet-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1.2px solid rgba(154, 118, 102, 0.34);
      padding-bottom: 7px;
      margin-bottom: 8px;
      flex-shrink: 0;
      gap: 6px;
    }
    #${CONTAINER_ID} .xd-sheet-title {
      font-size: 14.5px;
      font-weight: 800;
      color: #5b3f34;
      letter-spacing: 0.6px;
      display: flex;
      align-items: center;
      gap: 5px;
      white-space: nowrap;
    }
    #${CONTAINER_ID} .xd-status-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #b8a397;
      display: inline-block;
      transition: background 0.2s, box-shadow 0.2s;
    }
    #${CONTAINER_ID} .xd-status-dot.active {
      background: #5f8c47;
      box-shadow: 0 0 6px rgba(95, 140, 71, 0.7);
    }
    #${CONTAINER_ID} .xd-status-dot.running {
      background: #d48836;
      box-shadow: 0 0 8px rgba(212, 136, 54, 0.85);
      animation: xdPulse 1s infinite alternate;
    }
    @keyframes xdPulse {
      from { opacity: 0.45; transform: scale(0.85); }
      to { opacity: 1; transform: scale(1.2); }
    }

    #${CONTAINER_ID} .xd-header-right {
      display: flex;
      align-items: center;
      gap: 5px;
      flex-shrink: 0;
    }

    #${CONTAINER_ID} .xd-auto-switch-wrap {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: rgba(255, 251, 247, 0.78);
      border: 1px solid rgba(154, 118, 102, 0.48);
      border-radius: 999px;
      padding: 2px 7px 2px 8px;
      cursor: pointer;
    }
    #${CONTAINER_ID} .xd-auto-switch-label {
      font-size: 11px;
      font-weight: 700;
      color: #63463a;
      user-select: none;
    }
    #${CONTAINER_ID} .xd-toggle {
      position: relative;
      display: inline-block;
      width: 30px;
      height: 16px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-toggle input { opacity: 0; width: 0; height: 0; position: absolute; }
    #${CONTAINER_ID} .xd-toggle-slider {
      position: absolute;
      inset: 0;
      background: #c2aca0;
      border-radius: 999px;
      transition: background 0.2s ease;
      cursor: pointer;
    }
    #${CONTAINER_ID} .xd-toggle-slider::before {
      content: '';
      position: absolute;
      width: 12px;
      height: 12px;
      left: 2px;
      top: 2px;
      border-radius: 50%;
      background: #fffaf5;
      transition: transform 0.2s ease;
      box-shadow: 0 1px 3px rgba(60, 38, 28, 0.25);
    }
    #${CONTAINER_ID} .xd-toggle input:checked + .xd-toggle-slider {
      background: linear-gradient(135deg, #b87860 0%, #8c5543 100%);
    }
    #${CONTAINER_ID} .xd-toggle input:checked + .xd-toggle-slider::before { transform: translateX(14px); }
    #${CONTAINER_ID} .xd-toggle input:disabled + .xd-toggle-slider { opacity: 0.6; cursor: wait; }

    #${CONTAINER_ID} .xd-preset-bar {
      display: flex;
      align-items: center;
      gap: 4px;
      margin-bottom: 6px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-preset-select {
      flex: 1;
      min-width: 0;
      padding: 5px 7px;
      border-radius: 8px;
      border: 1px solid rgba(154, 118, 102, 0.58);
      background: rgba(255, 252, 248, 0.88);
      color: #543b30;
      font-size: 11.5px;
      font-weight: 700;
    }
    #${CONTAINER_ID} .xd-mini-icon-btn {
      width: 26px !important;
      height: 26px !important;
      padding: 0 !important;
      border-radius: 7px !important;
      border: 1px solid rgba(154, 118, 102, 0.55) !important;
      background: rgba(255, 250, 245, 0.86) !important;
      color: #6b4c3f !important;
      font-size: 12px !important;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-mini-icon-btn:hover { background: #fff !important; }
    #${CONTAINER_ID} .xd-mini-icon-btn.danger { color: #bf4b38 !important; }

    #${CONTAINER_ID} .xd-plot-toolbar {
      display: flex;
      gap: 4px;
      margin-bottom: 6px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-tool-btn {
      flex: 1;
      padding: 5px 4px !important;
      font-size: 11px !important;
      font-weight: 700 !important;
      background: rgba(255, 250, 245, 0.86) !important;
      color: #63463a !important;
      border: 1px solid rgba(154, 118, 102, 0.55) !important;
      border-radius: 8px !important;
      cursor: pointer;
      white-space: nowrap;
    }
    #${CONTAINER_ID} .xd-tool-btn:hover { background: #fffdfb !important; }
    #${CONTAINER_ID} .xd-tool-btn.primary {
      background: linear-gradient(135deg, #b87860 0%, #9b5f4a 100%) !important;
      color: #fff8f2 !important;
      border-color: #70493b !important;
    }
    #${CONTAINER_ID} .xd-tool-btn.running {
      background: linear-gradient(135deg, #c95642 0%, #b34332 100%) !important;
      color: #fff !important;
      border-color: #822f22 !important;
    }

    #${CONTAINER_ID} .xd-quick-strip {
      background: rgba(255, 250, 245, 0.74);
      border: 1px solid rgba(170, 136, 118, 0.5);
      border-radius: 9px;
      padding: 5px 8px;
      margin-bottom: 7px;
      flex-shrink: 0;
      font-size: 10.5px;
      color: #63473a;
    }
    #${CONTAINER_ID} .xd-quick-summary {
      display: flex;
      justify-content: space-between;
      align-items: center;
      cursor: pointer;
      font-weight: 700;
      gap: 6px;
    }
    #${CONTAINER_ID} .xd-quick-summary span:first-child {
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
    }
    #${CONTAINER_ID} .xd-collapse-arrow {
      display: inline-block;
      transition: transform 0.18s ease;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-quick-strip.open > .xd-quick-summary .xd-collapse-arrow,
    #${CONTAINER_ID} .xd-preset-collapse.open > .xd-quick-summary .xd-collapse-arrow {
      transform: rotate(180deg);
    }
    #${CONTAINER_ID} .xd-quick-body {
      display: none;
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px dashed rgba(170, 136, 118, 0.48);
      flex-direction: column;
      gap: 6px;
    }
    #${CONTAINER_ID} .xd-quick-strip.open .xd-quick-body { display: flex; }

    #${CONTAINER_ID} .xd-preset-collapse {
      background: rgba(255, 250, 245, 0.74);
      border: 1px solid rgba(170, 136, 118, 0.5);
      border-radius: 9px;
      padding: 6px 8px;
      display: flex;
      flex-direction: column;
      flex: 0 0 auto;
      overflow: hidden;
      font-size: 10.5px;
      color: #63473a;
    }
    #${CONTAINER_ID} .xd-preset-collapse.open { flex: 1 1 auto; min-height: 0; }
    #${CONTAINER_ID} .xd-preset-collapse-body {
      display: none;
      margin-top: 6px;
      padding-top: 6px;
      border-top: 1px dashed rgba(170, 136, 118, 0.48);
      flex: 1;
      min-height: 0;
      flex-direction: column;
      overflow: hidden;
    }
    #${CONTAINER_ID} .xd-preset-collapse.open .xd-preset-collapse-body { display: flex; }

    #${CONTAINER_ID} .xd-kw-readonly-card {
      background: rgba(248, 239, 230, 0.85);
      border: 1px solid rgba(176, 142, 124, 0.58);
      border-radius: 8px;
      padding: 6px 8px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    #${CONTAINER_ID} .xd-kw-readonly-card.block-card {
      background: rgba(252, 236, 232, 0.85);
      border-color: rgba(208, 134, 120, 0.62);
    }
    #${CONTAINER_ID} .xd-kw-row-top {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      flex-wrap: wrap;
    }
    #${CONTAINER_ID} .xd-kw-title { font-size: 11px; font-weight: 700; color: #5e4237; }
    #${CONTAINER_ID} .xd-kw-readonly-card.block-card .xd-kw-title { color: #9c3d2e; }
    #${CONTAINER_ID} .xd-kw-stat-pill {
      font-size: 10px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 999px;
      background: rgba(255, 252, 248, 0.92);
      border: 1px solid rgba(168, 132, 114, 0.55);
      color: #7c5646;
      white-space: nowrap;
    }
    #${CONTAINER_ID} .xd-kw-readonly-card.block-card .xd-kw-stat-pill {
      border-color: rgba(208, 134, 120, 0.65);
      color: #ad3f2e;
    }
    #${CONTAINER_ID} .xd-kw-code {
      display: block;
      font-family: monospace, sans-serif;
      font-size: 11.5px;
      font-weight: 700;
      padding: 4px 7px;
      border-radius: 6px;
      background: rgba(255, 252, 248, 0.92);
      border: 1px dashed rgba(168, 132, 114, 0.58);
      color: #543b30;
      user-select: text;
      -webkit-user-select: text;
      cursor: text;
    }
    #${CONTAINER_ID} .xd-kw-readonly-card.block-card .xd-kw-code {
      border-color: rgba(204, 126, 114, 0.65);
      color: #8f3224;
    }

    #${CONTAINER_ID} .xd-prompt-list {
      flex: 1;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 5px;
      padding-right: 2px;
      touch-action: pan-y;
    }
    #${CONTAINER_ID} .xd-prompt-item-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: rgba(255, 251, 247, 0.88);
      border: 1px solid rgba(182, 148, 130, 0.52);
      border-radius: 9px;
      padding: 6px 8px;
      gap: 6px;
      user-select: none;
      transition: opacity 0.18s, transform 0.15s, box-shadow 0.15s, background 0.15s;
    }
    #${CONTAINER_ID} .xd-prompt-item-row.marker-row {
      background: linear-gradient(90deg, #f5e6d6 0%, #fcf4ec 100%);
      border-color: rgba(186, 132, 102, 0.68);
    }
    #${CONTAINER_ID} .xd-prompt-item-row.disabled-row {
      opacity: 0.48;
      background: rgba(235, 223, 214, 0.55);
    }
    #${CONTAINER_ID} .xd-prompt-item-row.dragging-row {
      opacity: 0.95;
      background: #fff6ed;
      border-color: #a86b56;
      box-shadow: 0 4px 12px rgba(105, 68, 54, 0.25);
      z-index: 50;
    }
    #${CONTAINER_ID} .xd-prompt-left {
      display: flex;
      align-items: center;
      gap: 5px;
      flex: 1;
      min-width: 0;
      overflow: hidden;
    }
    #${CONTAINER_ID} .xd-prompt-icon-btn {
      background: #f3e6da !important;
      border: 1px solid #d5bca9 !important;
      border-radius: 5px !important;
      width: 22px;
      height: 22px;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 10.5px;
      color: #6b4b3d !important;
      cursor: pointer;
      flex-shrink: 0;
      padding: 0 !important;
    }
    #${CONTAINER_ID} .xd-prompt-icon-btn.del-btn { color: #c44a37 !important; }
    #${CONTAINER_ID} .xd-role-badge {
      font-size: 9px;
      font-weight: 800;
      padding: 1px 4px;
      border-radius: 4px;
      flex-shrink: 0;
      line-height: 1.35;
    }
    #${CONTAINER_ID} .xd-role-badge.role-system { background: #f2e5dc; color: #7a4f3d; border: 1px solid #d4b5a2; }
    #${CONTAINER_ID} .xd-role-badge.role-user { background: #e6f0de; color: #4a7335; border: 1px solid #b5cfa5; }
    #${CONTAINER_ID} .xd-role-badge.role-assistant { background: #fbeddb; color: #a86420; border: 1px solid #e3be8d; }
    #${CONTAINER_ID} .xd-role-badge.role-marker { background: #f5dfce; color: #8c4f37; border: 1px solid #d49e81; }
    #${CONTAINER_ID} .xd-role-badge.role-depth { background: #f4e2e6; color: #8a4457; border: 1px solid #d4a6b2; font-family: monospace, sans-serif; }
    #${CONTAINER_ID} .xd-prompt-name {
      font-size: 11.5px;
      font-weight: 600;
      color: #543b30;
      white-space: nowrap;
      overflow: hidden;
      text-overflow: ellipsis;
      flex: 1;
    }
    #${CONTAINER_ID} .xd-prompt-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
    #${CONTAINER_ID} .xd-prompt-drag-handle { color: #8c6c5e; font-size: 13px; cursor: grab; padding: 2px 3px; touch-action: none; }

    #${CONTAINER_ID} .xd-sub-view {
      display: none;
      flex-direction: column;
      width: 100%;
      height: 100%;
      overflow: hidden;
    }
    #${CONTAINER_ID} .set-scroll {
      flex: 1;
      overflow-y: auto;
      padding-right: 4px;
      display: flex;
      flex-direction: column;
      gap: 10px;
      touch-action: pan-y;
    }
    #${CONTAINER_ID} .set-section {
      background: rgba(255, 250, 245, 0.72);
      border: 1.2px solid rgba(176, 142, 124, 0.5);
      border-radius: 12px;
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    #${CONTAINER_ID} .set-sec-title {
      font-size: 12.5px;
      font-weight: 800;
      color: #5e4237;
      border-bottom: 1px dashed rgba(176, 142, 124, 0.55);
      padding-bottom: 5px;
      letter-spacing: 0.4px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
    }
    #${CONTAINER_ID} .set-row { display: flex; flex-direction: column; gap: 4px; font-size: 11.5px; color: #63463a; }
    #${CONTAINER_ID} .set-row-inline { display: flex; justify-content: space-between; align-items: center; font-size: 11.5px; color: #5b3f34; gap: 8px; }
    #${CONTAINER_ID} .set-hint { font-size: 10.5px; color: #826456; line-height: 1.45; }
    #${CONTAINER_ID} .set-input,
    #${CONTAINER_ID} .set-select {
      width: 100%;
      padding: 6px 8px;
      border-radius: 8px;
      border: 1.2px solid rgba(154, 118, 102, 0.55);
      background: rgba(255, 252, 248, 0.9);
      color: #543b30;
      font-size: 12px;
      box-sizing: border-box;
    }
    #${CONTAINER_ID} .set-input:focus,
    #${CONTAINER_ID} .set-select:focus {
      border-color: #a86c56;
      background: #fffdfb;
    }

    #${CONTAINER_ID} .xd-model-combo { display: flex; align-items: center; gap: 5px; width: 100%; }
    #${CONTAINER_ID} .xd-model-combo .set-input { flex: 1; min-width: 0; }
    #${CONTAINER_ID} .xd-model-arrow-btn {
      width: 30px !important;
      height: 30px !important;
      padding: 0 !important;
      border-radius: 8px !important;
      border: 1.2px solid rgba(154, 118, 102, 0.58) !important;
      background: rgba(255, 250, 245, 0.9) !important;
      color: #69493c !important;
      font-size: 13px !important;
      font-weight: 700 !important;
      cursor: pointer;
      flex-shrink: 0;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.18s ease, background 0.15s ease;
    }
    #${CONTAINER_ID} .xd-model-arrow-btn:hover { background: #fffdfb !important; }
    #${CONTAINER_ID} .xd-model-arrow-btn.open { transform: rotate(180deg); border-color: #a86c56 !important; }
    #${CONTAINER_ID} .xd-model-dropdown {
      display: none;
      flex-direction: column;
      gap: 5px;
      margin-top: 2px;
      padding: 6px;
      background: #fffaf4;
      border: 1.2px solid rgba(154, 118, 102, 0.65);
      border-radius: 9px;
      box-shadow: 0 6px 16px rgba(78, 52, 42, 0.16);
    }
    #${CONTAINER_ID} .xd-model-dropdown.open { display: flex; }
    #${CONTAINER_ID} .xd-model-search { padding: 4px 8px !important; font-size: 11.5px !important; background: #faf1e8 !important; }
    #${CONTAINER_ID} .xd-model-options {
      max-height: 165px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 3px;
      touch-action: pan-y;
    }
    #${CONTAINER_ID} .xd-model-opt-item {
      padding: 6px 8px;
      border-radius: 6px;
      font-size: 11.5px;
      color: #543b30;
      background: #f6ebe0;
      border: 1px solid transparent;
      cursor: pointer;
      word-break: break-all;
      transition: background 0.12s ease, border-color 0.12s ease;
    }
    #${CONTAINER_ID} .xd-model-opt-item:hover { background: #edd9c8; border-color: #b8846e; }
    #${CONTAINER_ID} .xd-model-opt-item.selected {
      background: linear-gradient(90deg, rgba(196, 131, 106, 0.34) 0%, rgba(236, 212, 192, 0.72) 100%);
      border-color: #a86c56;
      font-weight: 700;
      color: #4d3329;
    }
    #${CONTAINER_ID} .xd-model-empty { text-align: center; font-size: 11px; color: #8c6e60; padding: 12px 6px; }

    #${CONTAINER_ID} .set-btn {
      background: linear-gradient(135deg, #b87860 0%, #9b5f4a 100%) !important;
      color: #fff7ef !important;
      border: 1.5px solid #6e4a3d !important;
      border-radius: 10px !important;
      padding: 8px 12px !important;
      font-size: 12.5px !important;
      font-weight: 700 !important;
      cursor: pointer;
      transition: all 0.16s ease;
    }
    #${CONTAINER_ID} .set-btn:hover { filter: brightness(1.06); transform: translateY(-1px); }
    #${CONTAINER_ID} .set-btn.secondary {
      background: #f2e4d8 !important;
      color: #6b4c3f !important;
      border: 1.2px solid #c5a896 !important;
    }
    #${CONTAINER_ID} .nb-back-btn {
      background: rgba(255, 250, 245, 0.86) !important;
      border: 1.2px solid rgba(154, 118, 102, 0.58) !important;
      color: #66483b !important;
      padding: 4px 8px !important;
      border-radius: 9px !important;
      font-size: 11px !important;
      font-weight: 700 !important;
      cursor: pointer;
      white-space: nowrap;
      transition: all 0.14s ease;
    }
    #${CONTAINER_ID} .nb-back-btn:hover { background: #fffdfb !important; }
    #${CONTAINER_ID} .nb-back-btn.mode-active {
      background: linear-gradient(135deg, #b87860 0%, #9c5f4b 100%) !important;
      color: #fff8f2 !important;
      border-color: #6d4a3d !important;
    }
    #${CONTAINER_ID} .xd-macro-chip {
      font-size: 9.5px;
      background: #f5e6d8;
      color: #8c513b;
      border: 1px solid #d4b099;
      border-radius: 4px;
      padding: 2px 6px;
      cursor: pointer;
      white-space: nowrap;
    }
    #${CONTAINER_ID} .xd-card {
      background: rgba(255, 250, 245, 0.8);
      border: 1px solid rgba(176, 142, 124, 0.5);
      border-radius: 10px;
      padding: 8px;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    #${CONTAINER_ID} .xd-label { font-size: 11px; font-weight: 700; color: #63463a; }
/* 工作台与分解台专属样式 */
    #${CONTAINER_ID} .xd-wb-level-banner {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 7px 11px;
      border-radius: 11px;
      background: linear-gradient(135deg, rgba(255, 246, 232, 0.94) 0%, rgba(240, 219, 198, 0.88) 100%);
      border: 1.4px solid rgba(168, 121, 96, 0.65);
      margin-bottom: 7px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-wb-level-name {
      font-size: 12.5px;
      font-weight: 800;
      color: #644335;
    }
    #${CONTAINER_ID} .xd-wb-level-pill {
      font-family: monospace, sans-serif;
      font-size: 11.5px;
      font-weight: 900;
      padding: 2px 8px;
      border-radius: 999px;
      background: #8c5543;
      color: #fff7ef;
    }
    #${CONTAINER_ID} .xd-seg-tabs {
      display: flex;
      gap: 6px;
      margin-bottom: 7px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-seg-tab-btn {
      flex: 1;
      padding: 6px 8px !important;
      border-radius: 10px !important;
      border: 1.4px solid rgba(154, 118, 102, 0.55) !important;
      background: rgba(255, 250, 245, 0.82) !important;
      color: #6b4c3f !important;
      font-size: 12px !important;
      font-weight: 800 !important;
      cursor: pointer;
      transition: all 0.15s ease;
    }
    #${CONTAINER_ID} .xd-seg-tab-btn.active {
      background: linear-gradient(135deg, #b87860 0%, #9b5f4a 100%) !important;
      border-color: #6e4a3d !important;
      color: #fff8f2 !important;
    }

    /* 分解台芯片内数量步进器 (- 1 +) */
    #${CONTAINER_ID} .xd-qty-stepper {
      display: inline-flex;
      align-items: center;
      gap: 3px;
      margin-left: 3px;
      background: rgba(255, 248, 240, 0.24);
      border-radius: 6px;
      padding: 1px 3px;
    }
    #${CONTAINER_ID} .xd-qty-step-btn {
      width: 17px !important;
      height: 17px !important;
      padding: 0 !important;
      border-radius: 4px !important;
      border: 1px solid rgba(255, 244, 232, 0.72) !important;
      background: rgba(94, 58, 45, 0.45) !important;
      color: #fff8f2 !important;
      font-size: 11px !important;
      font-weight: 900 !important;
      line-height: 1;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      cursor: pointer;
    }
    #${CONTAINER_ID} .xd-qty-step-val {
      font-family: monospace, sans-serif;
      font-size: 11px;
      font-weight: 900;
      min-width: 14px;
      text-align: center;
      color: #fffaf5;
    }
    #${CONTAINER_ID} .xd-dis-footer {
      display: flex;
      align-items: center;
      gap: 6px;
      padding-top: 8px;
      margin-top: 6px;
      border-top: 1px dashed rgba(176, 142, 124, 0.58);
      flex-shrink: 0;
    }

    /* 分解确认结果弹窗卡片 */
    #${CONTAINER_ID} .xd-dis-res-card {
      background: #efe0d3;
      border: 1.5px solid #d4bba8;
      border-radius: 13px;
      padding: 8px 10px;
      display: flex;
      flex-direction: column;
      gap: 6px;
      flex-shrink: 0;
      cursor: pointer;
      transition: all 0.14s ease;
    }
    #${CONTAINER_ID} .xd-dis-res-card.checked {
      background: #fff9f2;
      border-color: #a86b56;
      box-shadow: 0 2px 8px rgba(124, 78, 61, 0.16);
    }
    #${CONTAINER_ID} .xd-dis-res-card.disabled {
      opacity: 0.56;
      background: #e8ddd4;
      cursor: not-allowed;
    }
    #${CONTAINER_ID} .xd-dis-res-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    #${CONTAINER_ID} .xd-dis-res-src {
      display: flex;
      align-items: center;
      gap: 6px;
      font-size: 12.5px;
      font-weight: 800;
      color: #5b3f34;
    }
    #${CONTAINER_ID} .xd-dis-yield-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      padding-left: 22px;
    }
    #${CONTAINER_ID} .xd-dis-yield-tag {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      font-size: 11px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 7px;
      background: #f5e6d8;
      border: 1px solid #d1b29c;
      color: #5a3c30;
    }
    #${CONTAINER_ID} .xd-dis-yield-cat {
      font-size: 9.5px;
      padding: 0 4px;
      border-radius: 4px;
      background: #8c5543;
      color: #fff7ef;
    }
    #${CONTAINER_ID} .xd-dis-note {
      font-size: 10.5px;
      color: #846557;
      padding-left: 22px;
      line-height: 1.4;
    }
    
    #${CONTAINER_ID} ::-webkit-scrollbar { width: 4px; height: 4px; }
    #${CONTAINER_ID} ::-webkit-scrollbar-thumb { background: rgba(154, 114, 96, 0.48); border-radius: 3px; }
  `;

  $parent('head').append(`<style id="${STYLE_ID}">${css}</style>`);

  // ============================================================================
  // 【六、HTML 视图结构（仅保留：剧情规划、物资储备、设置）】
  // ============================================================================
  const html = `
    <div id="${CONTAINER_ID}">
      <div class="xd-panel" id="xd-main-panel">

        <div class="xd-sidebar-dock collapsed" id="xd-sidebar-dock">
          <button class="xd-sidebar-toggle" id="xd-sidebar-toggle" title="点击展开/收起侧边栏"></button>
          <div class="xd-sidebar-menu" id="xd-sidebar-menu">
            <button class="xd-nav-btn" data-tab="plot">
              <span class="xd-nav-icon">📜</span><span>剧情规划</span>
            </button>
                        <button class="xd-nav-btn" data-tab="inventory">
              <span class="xd-nav-icon">🎒</span><span>物资储备</span>
            </button>
            <button class="xd-nav-btn" data-tab="workbench">
              <span class="xd-nav-icon">🔨</span><span>工作台</span>
            </button>
            <button class="xd-nav-btn" data-tab="settings">
              <span class="xd-nav-icon">⚙️</span><span>设置</span>
            </button>

          </div>
        </div>

        <div class="xd-main-stage">

          <!-- 视图1：剧情规划 -->
          <div class="xd-view-layer hidden" id="xd-view-plot">
            <div class="xd-glass-sheet">

              <div id="xd-plot-main-subview" style="display:flex; flex-direction:column; width:100%; height:100%; overflow:hidden;">
                <div class="xd-sheet-header">
                  <span class="xd-sheet-title">
                    <span class="xd-status-dot" id="xd-plot-status-dot"></span>
                    📜 剧情状态栏
                  </span>
                  <div class="xd-header-right">
                    <label class="xd-auto-switch-wrap" title="打开：启用脚本并把激活词条目设为绿灯(关键词激活)；关闭：停用脚本并设为蓝灯(常驻激活)，不改动原开关">
                      <span class="xd-auto-switch-label">脚本</span>
                      <span class="xd-toggle">
                        <input type="checkbox" id="xd-auto-trigger-toggle" />
                        <span class="xd-toggle-slider"></span>
                      </span>
                    </label>
                    <button class="nb-back-btn" id="xd-preset-import-btn" title="支持原样导入 SillyTavern 对话补全预设或本脚本导出的 JSON">📥 导入</button>
                    <input type="file" id="xd-preset-import-file" accept=".json" style="display:none;" />
                  </div>
                </div>
<div class="xd-seg-tabs" id="xd-preset-target-tabs">
                  <button type="button" class="xd-seg-tab-btn active" data-target="status">📜 状态栏预设</button>
                  <button type="button" class="xd-seg-tab-btn" data-target="disassemble">♻️ 分解台预设</button>
                </div>
                <div class="xd-preset-bar">
                  <select class="xd-preset-select" id="xd-preset-select" title="切换已保存/导入的状态栏预设"></select>
                  <button class="xd-mini-icon-btn" id="xd-preset-new-btn" title="新建默认预设">＋</button>
                  <button class="xd-mini-icon-btn" id="xd-preset-rename-btn" title="重命名当前预设">✎</button>
                  <button class="xd-mini-icon-btn" id="xd-preset-export-btn" title="导出当前预设为 JSON">📤</button>
                  <button class="xd-mini-icon-btn danger" id="xd-preset-del-btn" title="删除当前预设">🗑</button>
                </div>

                <div class="xd-plot-toolbar">
                  <button class="xd-tool-btn" id="xd-item-add-btn">+ 加条目</button>
                  <button class="xd-tool-btn" id="xd-preset-reset-btn">↺ 恢复默认</button>
                  <button class="xd-tool-btn primary" id="xd-plot-run-btn" title="立即根据当前预设结算并更新最新楼层状态栏">⚡ 立即更新</button>
                </div>

                <div class="xd-quick-strip" id="xd-quick-strip">
                  <div class="xd-quick-summary" id="xd-quick-strip-toggle">
                    <span id="xd-quick-summary-text">📚 正文0 ｜ 激活0/0 ｜ 屏蔽0/0</span>
                    <span class="xd-collapse-arrow">▾</span>
                  </div>
                  <div class="xd-quick-body">
                    <div class="set-row-inline">
                      <span>世界书实时统计（自动对齐酒馆全部未隐藏楼层）</span>
                      <button class="nb-back-btn xd-refresh-wb-stats-btn" type="button" title="重新扫描目标世界书条目统计">🔄 刷新</button>
                    </div>

                    <div class="xd-kw-readonly-card">
                      <div class="xd-kw-row-top">
                        <span class="xd-kw-title">📌 脚本激活关键词（只读）</span>
                        <span class="xd-kw-stat-pill xd-stat-act-text">共 0 条 · 激活状态 0 条</span>
                      </div>
                      <span class="xd-kw-code">${escapeHtml(ACTIVATION_KEYWORD)}</span>
                    </div>

                    <div class="xd-kw-readonly-card block-card">
                      <div class="xd-kw-row-top">
                        <span class="xd-kw-title">🚫 脚本屏蔽关键词（只读）</span>
                        <span class="xd-kw-stat-pill xd-stat-blk-text">共 0 条 · 激活状态 0 条</span>
                      </div>
                      <span class="xd-kw-code">${escapeHtml(BLOCK_KEYWORD)}</span>
                    </div>

                    <div class="set-hint">
                      本轮正文已捕获 <strong id="xd-captured-wb-count">0</strong> 条世界书（已自动过滤屏蔽词条目，运行时将按各自位置自动分流至 <code>worldInfoBefore</code> / <code>worldInfoAfter</code> / <code>@D</code>）。
                    </div>
                  </div>
                </div>

                <div class="xd-preset-collapse" id="xd-preset-collapse">
                  <div class="xd-quick-summary" id="xd-preset-collapse-toggle">
                    <span id="xd-preset-collapse-summary">📝 预设条目 · 已开 0 / 共 0 条</span>
                    <span class="xd-collapse-arrow">▾</span>
                  </div>
                  <div class="xd-preset-collapse-body">
                    <div class="xd-prompt-list" id="xd-plot-prompt-list"></div>
                  </div>
                </div>
              </div>

              <div id="xd-plot-edit-subview" class="xd-sub-view">
                <div class="xd-sheet-header">
                  <button class="nb-back-btn" id="xd-edit-back-btn">&lt; 返回列表</button>
                  <span class="xd-sheet-title" id="xd-edit-view-title">编辑条目</span>
                  <div></div>
                </div>
                <div class="set-scroll" style="gap: 8px;">
                  <div class="xd-card">
                    <label class="xd-label">条目名称</label>
                    <input type="text" class="set-input" id="xd-edit-name" placeholder="输入条目名称..." />
                  </div>
                  <div class="xd-card" id="xd-edit-role-box">
                    <label class="xd-label">作用角色 (Role)</label>
                    <select class="set-select" id="xd-edit-role">
                      <option value="system">系统 (system)</option>
                      <option value="user">用户 (user)</option>
                      <option value="assistant">AI助手 (assistant)</option>
                    </select>
                  </div>
                  <div class="xd-card" id="xd-edit-injection-box">
                    <label class="xd-label">插入位置 (Injection Position)</label>
                    <select class="set-select" id="xd-edit-inj-pos">
                      <option value="0">相对位置 (Relative)</option>
                      <option value="1">聊天内深度插入 (@D / In-Chat)</option>
                    </select>
                    <div id="xd-edit-depth-row" style="display:none; gap:8px; margin-top:4px;">
                      <div style="flex:1; display:flex; flex-direction:column; gap:3px;">
                        <label class="xd-label">插入深度 (@D)</label>
                        <input type="number" min="0" step="1" class="set-input" id="xd-edit-inj-depth" value="4" />
                      </div>
                      <div style="flex:1; display:flex; flex-direction:column; gap:3px;">
                        <label class="xd-label">排序权重 (Order)</label>
                        <input type="number" step="1" class="set-input" id="xd-edit-inj-order" value="100" />
                      </div>
                    </div>
                  </div>
                  <div class="xd-card" id="xd-edit-marker-info" style="display:none;">
                    <div class="xd-label">酒馆原生占位符说明</div>
                    <div id="xd-edit-marker-id" style="font-size:10.5px; font-family:monospace, sans-serif; color:#6b5218;"></div>
                    <div id="xd-edit-marker-desc" style="font-size:11px; color:#3a456b; line-height:1.5;"></div>
                  </div>
                  <div class="xd-card" id="xd-edit-macros-box">
                    <div class="xd-label">可用动态宏（点击插入到光标处）：</div>
                    <div id="xd-edit-macros-list" style="display:flex; flex-wrap:wrap; gap:4px; margin-top:2px;"></div>
                  </div>
                  <div class="xd-card" id="xd-edit-content-box" style="flex:1; display:flex; flex-direction:column;">
                    <label class="xd-label">提示词内容 (Content)</label>
                    <textarea class="set-input" id="xd-edit-content" placeholder="输入提示词具体内容..." style="resize:vertical; min-height:150px; font-family:monospace, sans-serif; line-height:1.45;"></textarea>
                  </div>
                  <div style="display:flex; gap:8px; flex-shrink:0; padding-bottom:4px;">
                    <button class="set-btn secondary" id="xd-edit-cancel-btn" style="flex:1;">取消</button>
                    <button class="set-btn" id="xd-edit-save-btn" style="flex:1;">保存修改</button>
                  </div>
                </div>
              </div>

            </div>
          </div>

                    <!-- 视图2：物资储备 -->
          <div class="xd-view-layer hidden" id="xd-view-inventory">
            <div class="xd-glass-sheet">
              <div class="xd-sheet-header">
                <span class="xd-sheet-title">🎒 物资储备</span>
                <div class="xd-header-right">
                  <button class="nb-back-btn" id="xd-inv-refresh-btn" type="button" title="从世界书重新读取最新物资">🔄 刷新</button>
                  <button class="nb-back-btn" id="xd-inv-merge-btn" type="button" title="勾选同类物品合并，或单选改名/换分类">🔗 合并</button>
                  <button class="nb-back-btn" id="xd-inv-use-btn" type="button" title="点击物品直接将名称填入聊天输入框">👆 使用</button>
                </div>
              </div>

              <div class="xd-inv-coins-banner">
                <span class="xd-inv-coins-label">🪙 求生币</span>
                <span class="xd-inv-coins-val" id="xd-inv-coins-val">0</span>
              </div>

              <div class="xd-inv-search-bar">
                <input type="text" class="xd-inv-search-input" id="xd-inv-search-input" placeholder="🔍 搜索定位物资或图纸..." autocomplete="off" />
                <button type="button" class="xd-inv-search-clear" id="xd-inv-search-clear" title="清空搜索">×</button>
              </div>

              <div class="xd-inv-mode-bar" id="xd-inv-mode-bar">
                <span id="xd-inv-mode-hint"></span>
                <div class="xd-inv-mode-actions" id="xd-inv-mode-actions"></div>
              </div>

              <div class="xd-inv-meta-bar">
                <span id="xd-inv-book-label">同步世界书：未检测</span>
                <span>${escapeHtml(INVENTORY_ENTRY_NAME)} / ${escapeHtml(VEHICLE_ITEMS_ENTRY_NAME)}</span>
              </div>

              <div class="xd-inv-grid" id="xd-inv-grid"></div>
            </div>
          </div>

<!-- 视图2.5：工作台（制作台 / 分解台） -->
          <div class="xd-view-layer hidden" id="xd-view-workbench">
            <div class="xd-glass-sheet">
              <div class="xd-sheet-header">
                <span class="xd-sheet-title">🔨 工作台</span>
                <div class="xd-header-right">
                  <button class="nb-back-btn" id="xd-wb-refresh-btn" type="button" title="重新同步物资并识别当前载具等级">🔄 同步</button>
                </div>
              </div>

              <div class="xd-wb-level-banner">
                <span class="xd-wb-level-name" id="xd-wb-level-title">Lv.1 · 简易手作台</span>
                <span class="xd-wb-level-pill" id="xd-wb-level-badge">载具 Lv.1</span>
              </div>

              <div class="xd-seg-tabs" id="xd-wb-subtabs">
                <button type="button" class="xd-seg-tab-btn active" data-subtab="craft">🛠️ 制作台</button>
                <button type="button" class="xd-seg-tab-btn" data-subtab="disassemble">♻️ 分解台</button>
              </div>

              <!-- 子视图A：制作台 -->
              <div id="xd-wb-craft-pane" class="xd-inv-grid"></div>

              <!-- 子视图B：分解台 -->
              <div id="xd-wb-disassemble-pane" style="display:none; flex:1; flex-direction:column; min-height:0; overflow:hidden;">
                <div class="xd-inv-grid" id="xd-wb-disassemble-grid"></div>
                <div class="xd-dis-footer">
                  <button type="button" class="nb-back-btn" id="xd-dis-clear-btn">清空</button>
                  <button type="button" class="set-btn" id="xd-dis-run-btn" style="flex:1; padding:7px 10px !important;" disabled>♻️ 分解所选 (0)</button>
                </div>
              </div>
            </div>
          </div>
          
          <!-- 视图3：系统设置 -->
          <div class="xd-view-layer hidden" id="xd-view-settings">
            <div class="xd-glass-sheet">
              <div class="xd-sheet-header">
                <span class="xd-sheet-title">⚙️ 系统设置</span>
              </div>
              <div class="set-scroll">

                <div class="set-section">
                  <div class="set-sec-title">
                    <span>📚 世界书绑定与脚本关键词</span>
                    <button class="nb-back-btn xd-refresh-wb-stats-btn" type="button">🔄 刷新统计</button>
                  </div>
                  <div class="set-row">
                    <label>目标世界书（选中后自动保存，供脚本扫描与物资同步）</label>
                    <select class="set-select" id="set-target-worldbook">
                      <option value="">-- 自动读取当前生效的全部世界书（聊天/角色/全局） --</option>
                    </select>
                  </div>

                  <div class="xd-kw-readonly-card">
                    <div class="xd-kw-row-top">
                      <span class="xd-kw-title">📌 脚本激活关键词（固定不可修改）</span>
                      <span class="xd-kw-stat-pill xd-stat-act-text">共 0 条 · 激活状态 0 条</span>
                    </div>
                    <span class="xd-kw-code">${escapeHtml(ACTIVATION_KEYWORD)}</span>
                    <div class="set-hint">
                      打开右上角「脚本」开关时，含此词的条目自动切换为<strong>绿灯（关键词激活）</strong>；关闭开关时自动切换为<strong>蓝灯（常驻激活）</strong>，不改变条目原有启停开关。
                    </div>
                  </div>

                  <div class="xd-kw-readonly-card block-card">
                    <div class="xd-kw-row-top">
                      <span class="xd-kw-title">🚫 脚本屏蔽关键词（固定不可修改）</span>
                      <span class="xd-kw-stat-pill xd-stat-blk-text">共 0 条 · 激活状态 0 条</span>
                    </div>
                    <span class="xd-kw-code">${escapeHtml(BLOCK_KEYWORD)}</span>
                    <div class="set-hint">
                      只要世界书条目关键词栏包含此词，即使该条目处于开启状态或正文已激活，也<strong>绝不发送给脚本</strong>。
                    </div>
                  </div>
                </div>
<div class="xd-kw-readonly-card">
                    <div class="xd-kw-row-top">
                      <span class="xd-kw-title">♻️ 分解提示词调用关键词（固定不可修改）</span>
                      <span class="xd-kw-stat-pill xd-stat-dis-act-text">共 0 条 · 激活状态 0 条</span>
                    </div>
                    <span class="xd-kw-code">${escapeHtml(DISASSEMBLE_ACTIVATION_KEYWORD)}</span>
                    <div class="set-hint">
                      点击分解时，额外读取所有已开启且含此关键词的世界书条目（平时在世界书设为绿灯即可）。
                    </div>
                  </div>

                  <div class="xd-kw-readonly-card block-card">
                    <div class="xd-kw-row-top">
                      <span class="xd-kw-title">⛔ 分解台屏蔽关键词（固定不可修改）</span>
                      <span class="xd-kw-stat-pill xd-stat-dis-blk-text">共 0 条 · 激活状态 0 条</span>
                    </div>
                    <span class="xd-kw-code">${escapeHtml(DISASSEMBLE_BLOCK_KEYWORD)}</span>
                    <div class="set-hint">
                      调用分解 API 时，只要世界书条目关键词包含此词，即使已开启或正文已激活也<strong>绝不发送</strong>。
                    </div>
                  </div>
                  
                <div class="set-section">
                  <div class="set-sec-title"><span>🔌 API 接口设置</span></div>
                  <div class="set-row-inline">
                    <span>跟随酒馆当前主 API</span>
                    <input type="checkbox" id="set-use-tavern" />
                  </div>
                  <div class="set-row-inline">
                    <span>开启流式传输 (Stream)</span>
                    <input type="checkbox" id="set-api-stream" />
                  </div>
                  <div id="custom-api-fields" style="display:flex; flex-direction:column; gap:8px;">
                    <div class="set-row">
                      <label>独立 API 地址 (URL)</label>
                      <input type="text" class="set-input" id="set-api-url" placeholder="https://api.openai.com/v1" />
                    </div>
                    <div class="set-row">
                      <label>API 密钥 (Key)</label>
                      <input type="password" class="set-input" id="set-api-key" placeholder="sk-..." />
                    </div>
                    <div class="set-row" id="xd-model-field-row">
                      <div style="display:flex; justify-content:space-between; align-items:center;">
                        <label>模型名称 (Model)</label>
                        <button class="nb-back-btn" id="set-fetch-models" type="button">获取模型列表</button>
                      </div>
                      <div class="xd-model-combo">
                        <input type="text" class="set-input" id="set-api-model" placeholder="gpt-4o-mini" autocomplete="off" />
                        <button class="xd-model-arrow-btn" id="set-model-toggle-btn" type="button" title="展开/收起模型列表">▾</button>
                      </div>
                      <div class="xd-model-dropdown" id="xd-model-dropdown">
                        <input type="text" class="set-input xd-model-search" id="xd-model-search" placeholder="🔍 搜索筛选模型..." autocomplete="off" />
                        <div class="xd-model-options" id="xd-model-options"></div>
                      </div>
                    </div>
                    <div style="display:flex; gap:8px;">
                      <div class="set-row" style="flex:1;">
                        <label>温度 (Temp)</label>
                        <input type="number" step="0.1" class="set-input" id="set-api-temp" />
                      </div>
                      <div class="set-row" style="flex:1;">
                        <label>最大 Token</label>
                        <input type="number" class="set-input" id="set-api-tokens" />
                      </div>
                    </div>
                  </div>
                </div>

                <div class="set-section">
                  <div class="set-sec-title"><span>📐 展开面板尺寸设置</span></div>
                  <div class="set-row">
                    <div class="set-row-inline">
                      <span>面板宽度 (Width)</span>
                      <span id="lbl-panel-w">${panelSizeConfig.width} px</span>
                    </div>
                    <input type="range" min="320" max="620" step="5" id="set-panel-w" value="${panelSizeConfig.width}" />
                  </div>
                  <div class="set-row">
                    <div class="set-row-inline">
                      <span>面板高度 (Height)</span>
                      <span id="lbl-panel-h">${panelSizeConfig.height} px</span>
                    </div>
                    <input type="range" min="440" max="780" step="5" id="set-panel-h" value="${panelSizeConfig.height}" />
                  </div>
                </div>

                <button class="set-btn" id="set-save-all">💾 保存全部设置</button>
              </div>
            </div>
          </div>

        </div>
      </div>
<!-- 图纸制作 / 物资合并弹窗层 -->
      <div class="xd-modal-overlay" id="xd-modal-overlay"></div>
      
      <!-- 侧边智能中断气泡 -->
      <div class="xd-abort-bubble" id="xd-abort-bubble">
        <div class="xd-abort-bubble-text">正在更新状态栏</div>
        <button class="xd-abort-bubble-btn" id="xd-abort-bubble-btn" type="button">中断</button>
      </div>

      <div class="xd-trigger-btn" title="点击打开/关闭末日面板（可自由拖拽）"></div>
    </div>
  `;

  $parent('body').append(html);

  const $container = $parent(`#${CONTAINER_ID}`);
  const $panel = $container.find('#xd-main-panel');
  const $triggerBtn = $container.find('.xd-trigger-btn');
  const $sidebarDock = $container.find('#xd-sidebar-dock');
  const $abortBubble = $container.find('#xd-abort-bubble');

    const viewMap = {
    plot: $container.find('#xd-view-plot'),
    inventory: $container.find('#xd-view-inventory'),
    workbench: $container.find('#xd-view-workbench'),
    settings: $container.find('#xd-view-settings')
  };


  $abortBubble.on('mousedown touchstart click touchend', (e) => {
    e.stopPropagation();
  });

  $container.find('#xd-abort-bubble-btn').on('click', (e) => {
    e.stopPropagation();
    abortCurrentStatusRun('脚本运行中断');
  });

  function closeModelDropdown() {
    $container.find('#xd-model-dropdown').removeClass('open');
    $container.find('#set-model-toggle-btn').removeClass('open');
  }

    function updateWorldbookStatsUI() {
    const capturedCount = Array.isArray(lastStoryActivatedEntries) ? lastStoryActivatedEntries.length : 0;
    $container.find('#xd-quick-summary-text').text(
      `📚 正文${capturedCount} ｜ 激活${wbStats.activationEnabled}/${wbStats.activationTotal} ｜ 屏蔽${wbStats.blockEnabled}/${wbStats.blockTotal}`
    );
    $container.find('#xd-captured-wb-count').text(capturedCount);

    $container.find('.xd-stat-act-text').text(`共 ${wbStats.activationTotal} 条 · 激活状态 ${wbStats.activationEnabled} 条`);
    $container.find('.xd-stat-blk-text').text(`共 ${wbStats.blockTotal} 条 · 激活状态 ${wbStats.blockEnabled} 条`);
    $container.find('.xd-stat-dis-act-text').text(`共 ${wbStats.disActTotal} 条 · 激活状态 ${wbStats.disActEnabled} 条`);
    $container.find('.xd-stat-dis-blk-text').text(`共 ${wbStats.disBlkTotal} 条 · 激活状态 ${wbStats.disBlkEnabled} 条`);
  }


  function updatePresetCollapseSummary() {
    const active = getActivePreset();
    const list = active.prompts || [];
    const enabledCount = list.filter(i => i && i.enabled !== false).length;
    $container.find('#xd-preset-collapse-summary').text(
      `📝 预设条目 · 已开 ${enabledCount} / 共 ${list.length} 条`
    );
  }

    const $modalOverlay = $container.find('#xd-modal-overlay');
  let activeModalState = null; // null | { type: 'craft', ... } | { type: 'merge', ... }

  function closeXdModal() {
    activeModalState = null;
    $modalOverlay.removeClass('open').empty();
  }

  $modalOverlay.on('click', (e) => {
    if (e.target === $modalOverlay[0]) closeXdModal();
  });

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

    $coins.text(formatQty(currentInventoryState.Coins ?? 0));
    $bookLbl.text(`同步世界书：${currentInventoryBookName || '未检测'}`);
    updateInventoryModeToolbar();

    const kw = String(inventorySearchQuery || '').trim().toLowerCase();
    $container.find('#xd-inv-search-clear').toggleClass('visible', kw.length > 0);

    const mergeKeySet = new Set(mergeSelectedItems.map(x => `${x.catKey}::${x.name}`));
    let htmlStr = '';
    let matchedAny = false;

        INVENTORY_CATEGORIES.forEach(cat => {
      if (cat.key === 'Blueprints') return;
      const itemsObj = currentInventoryState[cat.key] || {};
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
    if (typeof renderWorkbenchView === 'function') renderWorkbenchView();
  }

  // 搜索框交互

  $container.find('#xd-inv-search-input').on('input', function () {
    inventorySearchQuery = $parent(this).val() || '';
    renderInventoryView();
  });

  $container.find('#xd-inv-search-clear').on('click', () => {
    inventorySearchQuery = '';
    $container.find('#xd-inv-search-input').val('').focus();
    renderInventoryView();
  });

  // 刷新 / 合并 / 使用按钮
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

  // 车载「放置 / 未放置」按钮点击
  $container.on('click', '.xd-place-btn', async function (e) {
    e.stopPropagation();
    const $btn = $parent(this);
    const itemName = String($btn.attr('data-name') || '').trim();
    if (!itemName) return;

    const wasPlaced = placedVehicleItems.has(itemName);
    if (wasPlaced) placedVehicleItems.delete(itemName);
    else placedVehicleItems.add(itemName);

    renderInventoryView();
    try {
      await savePlacedVehicleItemsToWorldbook();
      notify('success', `${itemName} 已设为【${wasPlaced ? '未放置' : '已放置'}】，已同步世界书「${VEHICLE_ITEMS_ENTRY_NAME}」`, '末日 · 载具用品');
    } catch (err) {
      // 回滚内存状态
      if (wasPlaced) placedVehicleItems.add(itemName);
      else placedVehicleItems.delete(itemName);
      renderInventoryView();
      notify('error', `同步载具用品失败：${err?.message || err}`, '末日 · 载具用品');
    }
  });

  // 物品芯片点击（根据当前模式分发：使用 / 合并勾选 / 打开图纸弹窗）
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
    const picked = [];
    let totalQty = 0;
    let firstUnit = '';
    mergeSelectedItems.forEach(({ catKey, name }) => {
      const item = currentInventoryState[catKey]?.[name];
      if (!item || item.qty <= 0) return;
      picked.push({ catKey, name, qty: item.qty, unit: item.unit || '' });
      totalQty = roundQty(totalQty + item.qty);
      if (!firstUnit && item.unit) firstUnit = item.unit;
    });
    if (picked.length === 0) return;

    const first = picked[0];
    const nonBpCats = INVENTORY_CATEGORIES.filter(c => c.key !== 'Blueprints');
    const summaryText = picked.map(p => `${p.name}×${formatQty(p.qty)}${p.unit}`).join(' + ');

    activeModalState = { type: 'merge', picked, totalQty, targetCat: first.catKey };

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
    if (!activeModalState || activeModalState.type !== 'merge') return;
    activeModalState.targetCat = String($parent(this).attr('data-cat') || '');
    $modalOverlay.find('#xd-merge-cat-grid .xd-craft-cat-btn').removeClass('active');
    $parent(this).addClass('active');
  });

  $modalOverlay.on('click', '#xd-merge-exec-btn', async function () {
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
      const nextState = cloneInventoryState(currentInventoryState);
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

      // 若原本是已放置的车载物品且合并后仍在车载栏，自动保留放置状态到新名称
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
  // 【图纸制作弹窗（支持多材料混合凑数 + 成品入库分类选择 + 永久保留图纸）】
  // ============================================================================
  function guessOutputCategory(itemName) {
    const s = String(itemName ?? '');
    if (/(车载|净水|发电|引擎|轮胎|装甲|滤芯|油箱|车灯|千斤顶|车用|储水)/.test(s)) return 'Tools';
    if (/(刀|剑|斧|枪|弓|弩|盾|甲|盔|背心|护|棍|矛|锤)/.test(s)) return 'Equipment';
    if (/(药|剂|膏|绷带|针|急救|抗生素|血清)/.test(s)) return 'Medicine';
    if (/(饼|肉|干|汤|水|粮|酒|罐头|面包)/.test(s)) return 'Food';
    if (/(钢|板|砖|绳|线|管|齿轮|零件|玻璃|布|电池)/.test(s)) return 'Materials';
    return 'SpecialItems';
  }

    function openCraftModalCommon({ sourceType, titleName, outputName, recipe }) {
    const safeRecipe = Array.isArray(recipe) ? recipe : [];
    const pool = getAllCraftablePoolItems();
    const selections = safeRecipe.map(req =>
      pool.filter(p => p.name === req.name).map(p => p.uid)
    );

    activeModalState = {
      type: 'craft',
      sourceType, // 'blueprint' | 'workbench'
      bpName: titleName,
      recipe: safeRecipe,
      selections,
      expandedRowIdx: -1,
      subSearch: '',
      step: 'materials',
      outputName: outputName || titleName
    };

    renderCraftModal();
    $modalOverlay.addClass('open');
  }

  function openBlueprintCraftModal(bpName) {
    const bpItem = currentInventoryState.Blueprints?.[bpName];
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


  // 按每行勾选顺序模拟扣减，精准计算可用量与防止跨行超扣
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

      // 展示数值：若用户勾选的物品本身总量超过所需，仍显示勾选物品在未被前面行占完后的可用总和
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
    if (!activeModalState || activeModalState.type !== 'craft') return;
    const st = activeModalState;
    const plan = computeCraftPlan(st);

    if (st.step === 'output') {
      const nonBpCats = INVENTORY_CATEGORIES.filter(c => c.key !== 'Blueprints');
      const allDeductions = [];
      plan.rowResults.forEach(r => r.deductions.forEach(d => allDeductions.push(d)));

      $modalOverlay.html(`
        <div class="xd-craft-dialog">
          <button type="button" class="xd-craft-close" id="xd-modal-close-btn">×</button>
          <div class="xd-craft-header">
            <span class="xd-craft-spark">✦·</span>
            <span class="xd-craft-title">成品入库 · ${escapeHtml(st.bpName)}</span>
            <span class="xd-craft-spark">·✦</span>
          </div>
          <div class="xd-craft-body">
            <div class="xd-card">
              <div class="xd-label">将扣除以下材料（图纸永久保留）</div>
              <div style="font-size:11px; color:#825c4c; line-height:1.5;">
                ${allDeductions.map(d => `${escapeHtml(d.name)} -${formatQty(d.amount)}${escapeHtml(d.unit)}`).join('、')}
              </div>
            </div>
            <div style="display:flex; gap:8px;">
              <div class="xd-card" style="flex:2;">
                <label class="xd-label">成品名称</label>
                <input type="text" class="set-input" id="xd-craft-out-name" value="${escapeHtml(st.outputName)}" />
              </div>
              <div class="xd-card" style="flex:1;">
                <label class="xd-label">单位</label>
                <input type="text" class="set-input" id="xd-craft-out-unit" value="${escapeHtml(st.outputUnit)}" />
              </div>
            </div>
            <div class="xd-card">
              <label class="xd-label">选择成品归属分类</label>
              <div class="xd-craft-cat-grid" id="xd-craft-cat-grid">
                ${nonBpCats.map(c => `
                  <button type="button" class="xd-craft-cat-btn ${c.key === st.outputCat ? 'active' : ''}" data-cat="${escapeHtml(c.key)}">${c.icon} ${escapeHtml(c.label)}</button>
                `).join('')}
              </div>
            </div>
          </div>
          <div style="display:flex; gap:8px;">
            <button type="button" class="xd-craft-secondary-btn" id="xd-craft-back-btn" style="flex:1;">返回材料</button>
            <button type="button" class="xd-craft-action-btn" id="xd-craft-final-btn" style="flex:2; letter-spacing:0.5px;">确认制作</button>
          </div>
        </div>
      `);
      return;
    }

    // step === 'materials'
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

  // 展开/收起某一行材料的替代选择区
  $modalOverlay.on('click', '.xd-craft-mat-row', function () {
    if (!activeModalState || activeModalState.type !== 'craft') return;
    const rowIdx = Number($parent(this).attr('data-row'));
    activeModalState.expandedRowIdx = activeModalState.expandedRowIdx === rowIdx ? -1 : rowIdx;
    activeModalState.subSearch = '';
    renderCraftModal();
  });

  // 勾选/取消勾选某替代材料（按勾选顺序入队）
  $modalOverlay.on('click', '.xd-craft-sub-opt', function (e) {
    e.stopPropagation();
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

  // 替代材料抽屉内的搜索框
  $modalOverlay.on('input', '.xd-craft-sub-search', function (e) {
    e.stopPropagation();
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

    // 点击「制作」直接将制作信息与所选材料追加到酒馆输入框（不扣库存、不覆盖原有内容）
  $modalOverlay.on('click', '#xd-craft-next-btn', () => {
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

    // 汇总本次实际选中的材料与数量（含替代材料，同名同单位自动合并）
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


    // 追加到输入框末尾（输入框已有内容时自动换行，绝不覆盖原文本）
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


// ============================================================================
  // 【工作台（制作台 + 分解台）渲染与交互】
  // ============================================================================
  let workbenchSubTab = 'craft'; // 'craft' | 'disassemble'
  let disassembleSelected = {}; // { [uid]: { catKey, name, qty, maxQty, unit } }

  function pruneDisassembleSelection() {
    Object.keys(disassembleSelected).forEach(uid => {
      const sel = disassembleSelected[uid];
      const real = currentInventoryState[sel.catKey]?.[sel.name];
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

    const badgeTextMap = {
      ready: '可制作',
      substitute: '有替代',
      missing: '缺材料',
      empty: '无配方'
    };

    // 1. 已收集图纸区块
    const bpEntries = Object.entries(currentInventoryState.Blueprints || {});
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

        // 2. 已解锁的系统图纸（合并 1 ～ vehicleLv，随等级提升自动追加到底下）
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

    let htmlStr = '';
    INVENTORY_CATEGORIES.forEach(cat => {
      if (cat.key === 'Blueprints') return;
      const entries = Object.entries(currentInventoryState[cat.key] || {});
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

    const isCraft = workbenchSubTab === 'craft';
    $container.find('#xd-wb-craft-pane').css('display', isCraft ? 'flex' : 'none');
    $container.find('#xd-wb-disassemble-pane').css('display', isCraft ? 'none' : 'flex');

    renderWorkbenchCraftPane(vehicleLv);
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
    const real = currentInventoryState[catKey]?.[name];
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

  // 渲染分解结果确认弹窗（支持单选、全选、取消、确定直接写世界书）
  function renderDisassembleConfirmModal() {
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
    if (!activeModalState || activeModalState.type !== 'disassemble_confirm') return;
    if ($parent(e.target).is('input')) return;
    const idx = Number($parent(this).attr('data-idx'));
    const it = activeModalState.results?.[idx];
    if (!it || !it.canDisassemble) return;
    it.checked = !it.checked;
    renderDisassembleConfirmModal();
  });

  $modalOverlay.on('change', '.xd-dis-res-chk', function () {
    if (!activeModalState || activeModalState.type !== 'disassemble_confirm') return;
    const idx = Number($parent(this).attr('data-idx'));
    const it = activeModalState.results?.[idx];
    if (!it || !it.canDisassemble) return;
    it.checked = $parent(this).is(':checked');
    renderDisassembleConfirmModal();
  });

  $modalOverlay.on('change', '#xd-dis-select-all', function () {
    if (!activeModalState || activeModalState.type !== 'disassemble_confirm') return;
    const checked = $parent(this).is(':checked');
    activeModalState.results.forEach(it => {
      if (it.canDisassemble) it.checked = checked;
    });
    renderDisassembleConfirmModal();
  });

  $modalOverlay.on('click', '#xd-dis-cancel-btn', closeXdModal);

  $modalOverlay.on('click', '#xd-dis-confirm-btn', async function () {
    if (!activeModalState || activeModalState.type !== 'disassemble_confirm') return;
    const toApply = (activeModalState.results || []).filter(it => it.canDisassemble && it.checked);
    if (toApply.length === 0) return;

    const $btn = $parent(this);
    $btn.prop('disabled', true).text('结算中...');
    try {
      const loaded = await loadInventoryFromWorldbook();
      const nextState = cloneInventoryState(loaded.state);

      toApply.forEach(it => {
        // 1. 扣除原物品
        const srcObj = nextState[it.sourceCatKey]?.[it.sourceName];
        if (srcObj) {
          const left = roundQty(srcObj.qty - it.sourceQty);
          if (left > 0) srcObj.qty = left;
          else delete nextState[it.sourceCatKey][it.sourceName];
        }
        // 2. 增加求生币
        if (it.coins > 0) {
          nextState.Coins = roundQty((nextState.Coins || 0) + it.coins);
        }
        // 3. 将分解产物按标签归入对应分类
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

      activeModalState = { type: 'disassemble_confirm', results: parsed };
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
  
    function switchTab(tabKey) {
    const $targetBtn = $container.find(`.xd-nav-btn[data-tab="${tabKey}"]`);
    const isAlreadyActive = $targetBtn.hasClass('active');

    closeModelDropdown();
    closeXdModal();

    Object.values(viewMap).forEach($v => $v.addClass('hidden'));
    $container.find('.xd-nav-btn').removeClass('active');

    if (!isAlreadyActive && viewMap[tabKey]) {
      viewMap[tabKey].removeClass('hidden');
      $targetBtn.addClass('active');

      if (tabKey === 'plot') {
        $container.find('#xd-plot-edit-subview').hide();
        $container.find('#xd-plot-main-subview').css('display', 'flex');
        renderPlotMainView();
        refreshWorldbookStats();
            } else if (tabKey === 'inventory') {
        loadInventoryFromWorldbook();
      } else if (tabKey === 'workbench') {
        loadInventoryFromWorldbook().then(() => renderWorkbenchView());
      } else if (tabKey === 'settings') {
        syncSettingsForm();
        refreshWorldbookStats();
      }
    }

    $sidebarDock.addClass('collapsed');
  }

  $container.find('#xd-sidebar-toggle').on('click', (e) => {
    e.stopPropagation();
    $sidebarDock.toggleClass('collapsed');
  });

  $container.find('.xd-nav-btn').on('click', function () {
    const tab = $parent(this).data('tab');
    if (tab) switchTab(tab);
  });

  $panel.on('click', (e) => {
    if (!$sidebarDock.hasClass('collapsed') && $parent(e.target).closest('#xd-sidebar-dock').length === 0) {
      $sidebarDock.addClass('collapsed');
    }
    if ($parent(e.target).closest('#xd-model-field-row').length === 0) {
      closeModelDropdown();
    }
  });

  // ============================================================================
  // 【七、剧情规划（脚本开关联动世界书 + 多预设折叠管理 + 拖拽排序）交互绑定】
  // ============================================================================
  let currentEditingItemId = null;

  function renderPresetSelector() {
    const $select = $container.find('#xd-preset-select').empty();
    const active = getActivePreset();
    plotStore.presets.forEach(p => {
      const selected = p.id === active.id ? 'selected' : '';
      $select.append(`<option value="${escapeHtml(p.id)}" ${selected}>${escapeHtml(p.name)}</option>`);
    });
  }

  function renderPlotPromptList() {
    const active = getActivePreset();
    const list = active.prompts || [];
    const $listBox = $container.find('#xd-plot-prompt-list');

    updatePresetCollapseSummary();

    if (list.length === 0) {
      $listBox.html(`<div style="font-size:11.5px; color:#4f5a80; text-align:center; padding:36px 12px;">当前预设暂无条目，点击上方「+ 加条目」或「恢复默认」</div>`);
      return;
    }

    const roleLabelMap = {
      system: { text: 'SYS', cls: 'role-system' },
      user: { text: 'USER', cls: 'role-user' },
      assistant: { text: 'AST', cls: 'role-assistant' }
    };

    let htmlStr = '';
    list.forEach((item, idx) => {
      const isEnabled = item.enabled !== false;
      const isMarker = Boolean(item.isMarker || item.marker);
      const roleInfo = roleLabelMap[item.role] || roleLabelMap.system;
      const isInChatDepth = !isMarker && Number(item.injection_position) === 1;
      const depthVal = Number.isFinite(Number(item.injection_depth)) ? Math.max(0, Math.floor(Number(item.injection_depth))) : 4;

      const badgesHtml = isMarker
        ? `<span class="xd-role-badge role-marker" title="酒馆原生占位符: ${escapeHtml(item.identifier || item.markerType || '')}">MARKER</span>`
        : `<span class="xd-role-badge ${roleInfo.cls}">${escapeHtml(roleInfo.text)}</span>${isInChatDepth ? `<span class="xd-role-badge role-depth" title="聊天内深度插入 @D${depthVal} (Order: ${escapeHtml(item.injection_order ?? 100)})">@D${depthVal}</span>` : ''}`;

      const itemTitleAttr = isMarker
        ? `${item.name} [${item.identifier || item.markerType || 'marker'}]`
        : (isInChatDepth ? `${item.name} (@D${depthVal})` : item.name);

      htmlStr += `
        <div class="xd-prompt-item-row ${isMarker ? 'marker-row' : ''} ${isEnabled ? '' : 'disabled-row'}" data-id="${escapeHtml(item.id)}" data-index="${idx}">
          <div class="xd-prompt-left">
            <button class="xd-prompt-icon-btn xd-item-edit-btn" data-id="${escapeHtml(item.id)}" title="编辑条目">✎</button>
            <button class="xd-prompt-icon-btn del-btn xd-item-del-btn" data-id="${escapeHtml(item.id)}" title="删除条目">🗑</button>
            ${badgesHtml}
            <span class="xd-prompt-name" title="${escapeHtml(itemTitleAttr)}">${escapeHtml(item.name)}</span>
          </div>
          <div class="xd-prompt-right">
            <label class="xd-toggle" title="启用/禁用该条目">
              <input type="checkbox" class="xd-item-toggle" data-id="${escapeHtml(item.id)}" ${isEnabled ? 'checked' : ''} />
              <span class="xd-toggle-slider"></span>
            </label>
            <span class="xd-prompt-drag-handle" title="长按上下拖拽排序">☰</span>
          </div>
        </div>
      `;
    });

    $listBox.html(htmlStr);
  }

  function renderPlotMainView() {
    $container.find('#xd-auto-trigger-toggle').prop('checked', Boolean(plotStore.autoTrigger));
    $container.find('#xd-plot-status-dot').toggleClass('active', Boolean(plotStore.autoTrigger));
    updateRunButtonUI();
    renderPresetSelector();
    updateWorldbookStatsUI();
    renderPlotPromptList();
  }

  function syncEditDepthRowVisibility() {
    const isDepthMode = String($container.find('#xd-edit-inj-pos').val()) === '1';
    $container.find('#xd-edit-depth-row').css('display', isDepthMode ? 'flex' : 'none');
  }

  function openPlotItemEditor(itemId) {
    const active = getActivePreset();
    const target = (active.prompts || []).find(i => String(i.id) === String(itemId));
    if (!target) return;

    currentEditingItemId = String(target.id);
    const isMarker = Boolean(target.isMarker || target.marker);
    const mkType = target.markerType || target.identifier;

    $container.find('#xd-edit-name').val(target.name || '');
    $container.find('#xd-edit-role').val(target.role || 'system');

    if (isMarker) {
      const meta = NATIVE_MARKER_META[mkType];
      $container.find('#xd-edit-view-title').text(`占位符配置 · ${target.name}`);
      $container.find('#xd-edit-marker-id').text(`Identifier: ${target.identifier || mkType || 'unknown'}`);
      $container.find('#xd-edit-marker-desc').text(
        meta ? meta.desc : `酒馆导入占位符 (${target.identifier || mkType})：该条目为系统占位符，将在预设对应位置保留其开关状态与排序。`
      );
      $container.find('#xd-edit-role-box').toggle(mkType !== 'chatHistory');
      $container.find('#xd-edit-injection-box').hide();
      $container.find('#xd-edit-marker-info').show();
      $container.find('#xd-edit-macros-box').hide();
      $container.find('#xd-edit-content-box').hide();
    } else {
      $container.find('#xd-edit-view-title').text('编辑提示词条目');
      $container.find('#xd-edit-role-box').show();
      $container.find('#xd-edit-injection-box').show();
      $container.find('#xd-edit-inj-pos').val(Number(target.injection_position) === 1 ? '1' : '0');
      $container.find('#xd-edit-inj-depth').val(Number.isFinite(Number(target.injection_depth)) ? Math.max(0, Math.floor(Number(target.injection_depth))) : 4);
      $container.find('#xd-edit-inj-order').val(Number.isFinite(Number(target.injection_order)) ? Number(target.injection_order) : 100);
      syncEditDepthRowVisibility();

      $container.find('#xd-edit-marker-info').hide();
      $container.find('#xd-edit-macros-box').show();
      $container.find('#xd-edit-content-box').show();
      $container.find('#xd-edit-content').val(target.content || '');

      const macros = PROMPT_MODULES_META.status_plan.macros || [];
      $container.find('#xd-edit-macros-list').html(
        macros.map(m => `<span class="xd-macro-chip" data-macro="${escapeHtml(m)}">${escapeHtml(m)}</span>`).join('')
      );
    }

    $container.find('#xd-plot-main-subview').hide();
    $container.find('#xd-plot-edit-subview').css('display', 'flex');
  }

  $container.find('#xd-edit-inj-pos').on('change', syncEditDepthRowVisibility);

  $container.find('#xd-auto-trigger-toggle').on('change', async function () {
    const $toggle = $parent(this);
    const nextState = $toggle.is(':checked');

    plotStore.autoTrigger = nextState;
    savePlotStore();
    $container.find('#xd-plot-status-dot').toggleClass('active', nextState);
    updateRunButtonUI();

    $toggle.prop('disabled', true);
    try {
      const res = await syncWorldbookActivationMode(nextState);
      await refreshWorldbookStats();
      const modeText = nextState ? '关键词激活（绿灯）' : '常驻激活（蓝灯）';
      if (res.totalMatched > 0) {
        notify(
          'success',
          `${nextState ? '已开启脚本模式' : '已关闭脚本模式'}：共扫描到 ${res.totalMatched} 条含「${ACTIVATION_KEYWORD}」的条目，已将 ${res.changedCount} 条切换为【${modeText}】（保持原有开关状态）`
        );
      } else {
        notify(
          'info',
          `${nextState ? '已开启脚本模式' : '已关闭脚本模式'}（当前目标世界书中未找到含「${ACTIVATION_KEYWORD}」的条目）`
        );
      }
    } catch (err) {
      console.error('[末日] 切换世界书激活方式失败:', err);
      notify('error', `模式已切换，但自动修改世界书绿/蓝灯失败：${err?.message || err}`);
    } finally {
      $toggle.prop('disabled', false);
    }
  });

  $container.find('#xd-quick-strip-toggle').on('click', () => {
    const $strip = $container.find('#xd-quick-strip');
    $strip.toggleClass('open');
    if ($strip.hasClass('open')) {
      refreshWorldbookStats();
    }
  });

  $container.find('#xd-preset-collapse-toggle').on('click', () => {
    $container.find('#xd-preset-collapse').toggleClass('open');
  });

  $container.on('click', '.xd-refresh-wb-stats-btn', async function (e) {
    e.stopPropagation();
    const $btn = $parent(this);
    const oldText = $btn.text();
    $btn.prop('disabled', true).text('统计中...');
    try {
      const overrideBook = $container.find('#xd-view-settings').hasClass('hidden')
        ? undefined
        : ($container.find('#set-target-worldbook').val() || '');
      await refreshWorldbookStats(overrideBook);
      notify('success', `统计已刷新：激活词 ${wbStats.activationEnabled}/${wbStats.activationTotal}，屏蔽词 ${wbStats.blockEnabled}/${wbStats.blockTotal}`);
    } finally {
      $btn.prop('disabled', false).text(oldText);
    }
  });

  $container.find('#xd-preset-select').on('change', function () {
    plotStore.activePresetId = $parent(this).val();
    savePlotStore();
    renderPlotPromptList();
  });

  $container.find('#xd-preset-new-btn').on('click', () => {
    const newName = parentWin.prompt('请输入新预设名称：', `状态栏预设 ${plotStore.presets.length + 1}`);
    if (!newName || !newName.trim()) return;
    const newPreset = {
      id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name: newName.trim(),
      prompts: cloneDefaultStatusPrompts()
    };
    plotStore.presets.push(newPreset);
    plotStore.activePresetId = newPreset.id;
    savePlotStore();
    renderPresetSelector();
    renderPlotPromptList();
    notify('success', `已新建预设「${newPreset.name}」`);
  });

  $container.find('#xd-preset-rename-btn').on('click', () => {
    const active = getActivePreset();
    const renamed = parentWin.prompt('重命名当前预设：', active.name);
    if (!renamed || !renamed.trim()) return;
    active.name = renamed.trim();
    savePlotStore();
    renderPresetSelector();
    notify('success', '预设已重命名');
  });

    $container.find('#xd-preset-del-btn').on('click', () => {
    if (plotStore.presets.length <= 1) {
      notify('warning', '至少需保留一份预设，若想清空请点击「恢复默认」');
      return;
    }
    const active = getEditingPreset();
    if (!parentWin.confirm(`确定要删除预设「${active.name}」吗？`)) return;
    plotStore.presets = plotStore.presets.filter(p => p.id !== active.id);
    if (!plotStore.presets.some(p => p.id === plotStore.activePresetId)) {
      plotStore.activePresetId = plotStore.presets[0].id;
    }
    if (!plotStore.presets.some(p => p.id === plotStore.disassemblePresetId)) {
      plotStore.disassemblePresetId = plotStore.presets[0].id;
    }
    savePlotStore();
    renderPresetSelector();
    renderPlotPromptList();
    notify('success', `已删除预设「${active.name}」`);
  });

  $container.on('click', '#xd-preset-target-tabs .xd-seg-tab-btn', function () {
    plotPresetViewTarget = String($parent(this).attr('data-target') || 'status');
    $container.find('#xd-preset-target-tabs .xd-seg-tab-btn').removeClass('active');
    $parent(this).addClass('active');
    renderPresetSelector();
    renderPlotPromptList();
  });


  $container.find('#xd-preset-export-btn').on('click', () => {
    const active = getActivePreset();
    const payload = {
      format: 'xiandao_preset_v5',
      name: active.name,
      exportTime: new Date().toISOString(),
      prompts: active.prompts
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = parentDoc.createElement('a');
    a.href = url;
    a.download = `末日预设_${active.name}.json`;
    parentDoc.body.appendChild(a);
    a.click();
    parentDoc.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  $container.find('#xd-preset-import-btn').on('click', () => {
    $container.find('#xd-preset-import-file').val('').click();
  });

  $container.find('#xd-preset-import-file').on('change', function (e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const baseName = file.name.replace(/\.json$/i, '');
    const reader = new FileReader();
    reader.onload = function (evt) {
      try {
        const parsed = JSON.parse(evt.target.result);
        const imported = parseImportedPresetJson(parsed, baseName);
        const newPreset = {
          id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: imported.name,
          prompts: imported.prompts
        };
        plotStore.presets.push(newPreset);
        plotStore.activePresetId = newPreset.id;
        savePlotStore();
        renderPresetSelector();
        renderPlotPromptList();
        notify('success', `已原样导入${imported.sourceType}预设「${newPreset.name}」（共 ${newPreset.prompts.length} 条）`);
      } catch (err) {
        notify('error', `导入失败：${err.message}`);
      }
    };
    reader.readAsText(file);
  });

  $container.find('#xd-item-add-btn').on('click', () => {
    const active = getActivePreset();
    const uid = `prompt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    active.prompts.unshift({
      id: uid,
      identifier: uid,
      name: '新建提示词条目',
      role: 'system',
      content: '',
      enabled: true,
      marker: false,
      isMarker: false,
      markerType: '',
      injection_position: 0,
      injection_depth: 4,
      injection_order: 100
    });
    savePlotStore();
    renderPlotPromptList();
    $container.find('#xd-preset-collapse').addClass('open');
    notify('success', '已在列表顶部添加新条目');
  });

    $container.find('#xd-preset-reset-btn').on('click', () => {
    const active = getEditingPreset();
    const isDis = plotPresetViewTarget === 'disassemble';
    const label = isDis ? '末日分解台' : '末日状态栏';
    if (!parentWin.confirm(`确定要将「${active.name}」的所有条目恢复为内置默认「${label}」预设吗？`)) return;
    active.prompts = isDis ? cloneDefaultDisassemblePrompts() : cloneDefaultStatusPrompts();
    savePlotStore();
    renderPlotPromptList();
    notify('success', `已恢复为内置默认${label}预设`);
  });


  $container.find('#xd-plot-run-btn').on('click', () => {
    runStatusBarUpdate({ isAuto: false });
  });

  $container.on('change', '.xd-item-toggle', function (e) {
    e.stopPropagation();
    const id = String($parent(this).attr('data-id') ?? '');
    const checked = $parent(this).is(':checked');
    const active = getActivePreset();
    const target = active.prompts.find(i => String(i.id) === id);
    if (target) {
      target.enabled = checked;
      savePlotStore();
      $parent(this).closest('.xd-prompt-item-row').toggleClass('disabled-row', !checked);
      updatePresetCollapseSummary();
    }
  });

  $container.on('click', '.xd-item-del-btn', function (e) {
    e.stopPropagation();
    const id = String($parent(this).attr('data-id') ?? '');
    const active = getActivePreset();
    const target = active.prompts.find(i => String(i.id) === id);
    if (!target) return;
    if (!parentWin.confirm(`确定要删除条目「${target.name}」吗？`)) return;
    active.prompts = active.prompts.filter(i => String(i.id) !== id);
    savePlotStore();
    renderPlotPromptList();
  });

  $container.on('click', '.xd-item-edit-btn', function (e) {
    e.stopPropagation();
    openPlotItemEditor(String($parent(this).attr('data-id') ?? ''));
  });

  $container.find('#xd-edit-back-btn, #xd-edit-cancel-btn').on('click', () => {
    currentEditingItemId = null;
    $container.find('#xd-plot-edit-subview').hide();
    $container.find('#xd-plot-main-subview').css('display', 'flex');
  });

  $container.on('click', '.xd-macro-chip', function () {
    const macro = $parent(this).attr('data-macro');
    if (!macro) return;
    const $textarea = $container.find('#xd-edit-content');
    const el = $textarea[0];
    if (el) {
      const start = el.selectionStart || 0;
      const end = el.selectionEnd || 0;
      const val = $textarea.val() || '';
      $textarea.val(val.substring(0, start) + macro + val.substring(end));
      el.focus();
      el.setSelectionRange(start + macro.length, start + macro.length);
    }
  });

  $container.find('#xd-edit-save-btn').on('click', () => {
    if (!currentEditingItemId) return;
    const active = getActivePreset();
    const target = active.prompts.find(i => String(i.id) === String(currentEditingItemId));
    if (!target) return;

    const newName = $container.find('#xd-edit-name').val().trim();
    if (!newName) {
      notify('warning', '条目名称不能为空');
      return;
    }

    const isMarker = Boolean(target.isMarker || target.marker);
    target.name = newName;
    if (!isMarker || (target.markerType || target.identifier) !== 'chatHistory') {
      target.role = $container.find('#xd-edit-role').val();
    }
    if (!isMarker) {
      target.content = $container.find('#xd-edit-content').val();
      const injPos = Number($container.find('#xd-edit-inj-pos').val()) === 1 ? 1 : 0;
      const rawDepth = Number($container.find('#xd-edit-inj-depth').val());
      const rawOrder = Number($container.find('#xd-edit-inj-order').val());
      target.injection_position = injPos;
      target.injection_depth = Number.isFinite(rawDepth) ? Math.max(0, Math.floor(rawDepth)) : 4;
      target.injection_order = Number.isFinite(rawOrder) ? rawOrder : 100;
    }

    savePlotStore();
    renderPlotPromptList();
    currentEditingItemId = null;
    $container.find('#xd-plot-edit-subview').hide();
    $container.find('#xd-plot-main-subview').css('display', 'flex');
    notify('success', '条目已保存');
  });

  let isPromptDragging = false;
  let promptDragEl = null;
  let promptDragPointerId = null;
  let promptStartY = 0;
  let $promptPlaceholderLine = null;

  $container.on('pointerdown', '.xd-prompt-item-row', function (e) {
    if ($parent(e.target).closest('button, input, select, label').length > 0) return;
    const origEvt = e.originalEvent || e;
    isPromptDragging = false;
    promptDragEl = this;
    promptDragPointerId = origEvt.pointerId;
    promptStartY = origEvt.clientY;
    if (this.setPointerCapture && origEvt.pointerId !== undefined) {
      try { this.setPointerCapture(origEvt.pointerId); } catch (_) {}
    }
  });

  $container.on('pointermove', '.xd-prompt-item-row', function (e) {
    const origEvt = e.originalEvent || e;
    if (!promptDragEl || origEvt.pointerId !== promptDragPointerId) return;
    if (Math.abs(origEvt.clientY - promptStartY) > 6 && !isPromptDragging) {
      isPromptDragging = true;
      $parent(promptDragEl).addClass('dragging-row');
      if (!$promptPlaceholderLine) {
        $promptPlaceholderLine = $parent('<div style="height:3px; background:#d4a853; border-radius:2px; margin:2px 0;"></div>');
      }
    }
    if (!isPromptDragging) return;
    e.preventDefault();

    const listEl = $container.find('#xd-plot-prompt-list')[0];
    const siblings = [...listEl.querySelectorAll('.xd-prompt-item-row:not(.dragging-row)')];
    let inserted = false;
    for (const sib of siblings) {
      const rect = sib.getBoundingClientRect();
      if (origEvt.clientY < rect.top + rect.height / 2) {
        $promptPlaceholderLine.insertBefore(sib);
        inserted = true;
        break;
      }
    }
    if (!inserted && siblings.length > 0) {
      $promptPlaceholderLine.insertAfter(siblings[siblings.length - 1]);
    }
  });

  $container.on('pointerup pointercancel', '.xd-prompt-item-row', function (e) {
    const origEvt = e.originalEvent || e;
    if (!promptDragEl || origEvt.pointerId !== promptDragPointerId) return;
    const $row = $parent(promptDragEl).removeClass('dragging-row');
    if (isPromptDragging && $promptPlaceholderLine && $promptPlaceholderLine.parent().length > 0) {
      $row.insertBefore($promptPlaceholderLine);
      $promptPlaceholderLine.remove();

      const active = getActivePreset();
      const idMap = new Map(active.prompts.map(item => [String(item.id), item]));
      const reordered = [];
      $container.find('#xd-plot-prompt-list .xd-prompt-item-row').each(function () {
        const id = String($parent(this).attr('data-id') ?? '');
        if (idMap.has(id)) reordered.push(idMap.get(id));
      });
      if (reordered.length === active.prompts.length) {
        active.prompts = reordered;
        savePlotStore();
      }
    }
    isPromptDragging = false;
    promptDragEl = null;
    promptDragPointerId = null;
    if ($promptPlaceholderLine) {
      $promptPlaceholderLine.remove();
      $promptPlaceholderLine = null;
    }
  });

  // ============================================================================
  // 【八、系统设置表单同步、自定义模型下拉与保存事件】
  // ============================================================================
  function renderModelDropdownOptions(filterKeyword = '') {
    const $optsBox = $container.find('#xd-model-options');
    const currentModel = ($container.find('#set-api-model').val() || '').trim();
    const kw = String(filterKeyword ?? '').trim().toLowerCase();

    if (cachedModelList.length === 0) {
      $optsBox.html(`<div class="xd-model-empty">暂未获取模型列表，请点击上方「获取模型列表」</div>`);
      return;
    }

    const filtered = kw
      ? cachedModelList.filter(m => m.toLowerCase().includes(kw))
      : cachedModelList;

    if (filtered.length === 0) {
      $optsBox.html(`<div class="xd-model-empty">未匹配到包含「${escapeHtml(filterKeyword)}」的模型</div>`);
      return;
    }

    const htmlItems = filtered.map(m => {
      const selectedCls = m === currentModel ? 'selected' : '';
      return `<div class="xd-model-opt-item ${selectedCls}" data-model="${escapeHtml(m)}">${escapeHtml(m)}</div>`;
    }).join('');
    $optsBox.html(htmlItems);
  }

  function openModelDropdown() {
    $container.find('#xd-model-search').val('');
    renderModelDropdownOptions('');
    $container.find('#xd-model-dropdown').addClass('open');
    $container.find('#set-model-toggle-btn').addClass('open');
  }

  function syncSettingsForm() {
    const worldNamesList = getAvailableWorldbookList();
    const $wbSelect = $container.find('#set-target-worldbook').empty();
    $wbSelect.append(`<option value="">-- 自动读取当前生效的全部世界书（聊天/角色/全局） --</option>`);
    worldNamesList.forEach(name => {
      const selected = wbSettings.targetWorldBook === name ? 'selected' : '';
      $wbSelect.append(`<option value="${escapeHtml(name)}" ${selected}>${escapeHtml(name)}</option>`);
    });

    $container.find('#set-use-tavern').prop('checked', Boolean(stApiConfig.useTavernApi));
    $container.find('#set-api-stream').prop('checked', Boolean(stApiConfig.stream));
    $container.find('#set-api-url').val(stApiConfig.url || '');
    $container.find('#set-api-key').val(stApiConfig.key || '');
    $container.find('#set-api-model').val(stApiConfig.model || '');
    $container.find('#set-api-temp').val(stApiConfig.temperature ?? 1);
    $container.find('#set-api-tokens').val(stApiConfig.maxTokens ?? 65535);
    $container.find('#custom-api-fields').toggle(!stApiConfig.useTavernApi);

    $container.find('#set-panel-w').val(panelSizeConfig.width);
    $container.find('#lbl-panel-w').text(panelSizeConfig.width + ' px');
    $container.find('#set-panel-h').val(panelSizeConfig.height);
    $container.find('#lbl-panel-h').text(panelSizeConfig.height + ' px');
  }

  $container.find('#set-target-worldbook').on('change', async function () {
    wbSettings.targetWorldBook = $parent(this).val() || '';
    saveGlobalSettings();
    await refreshWorldbookStats(wbSettings.targetWorldBook);
    await loadInventoryFromWorldbook();
    notify('success', wbSettings.targetWorldBook ? `已绑定世界书「${wbSettings.targetWorldBook}」` : '已切换为自动读取世界书');
  });

  $container.find('#set-use-tavern').on('change', function () {
    const useTavern = $parent(this).is(':checked');
    $container.find('#custom-api-fields').toggle(!useTavern);
    if (useTavern) closeModelDropdown();
  });

  async function triggerFetchModels() {
    const url = $container.find('#set-api-url').val().trim();
    const key = $container.find('#set-api-key').val().trim();
    const $btnFetch = $container.find('#set-fetch-models');
    if ($btnFetch.prop('disabled')) return;

    $btnFetch.prop('disabled', true).text('获取中...');
    try {
      const models = await fetchModelListViaProxy(url, key, (fixedUrl) => {
        $container.find('#set-api-url').val(fixedUrl);
      });
      cachedModelList = models;
      if (models.length > 0 && !$container.find('#set-api-model').val().trim()) {
        $container.find('#set-api-model').val(models[0]);
      }
      openModelDropdown();
      notify('success', `成功获取 ${models.length} 个模型，已展开列表`);
    } catch (err) {
      notify('error', '获取模型失败：' + (err?.message || err));
    } finally {
      $btnFetch.prop('disabled', false).text('获取模型列表');
    }
  }

  $container.find('#set-fetch-models').on('click', (e) => {
    e.stopPropagation();
    triggerFetchModels();
  });

  $container.find('#set-model-toggle-btn').on('click', (e) => {
    e.stopPropagation();
    const isOpen = $container.find('#xd-model-dropdown').hasClass('open');
    if (isOpen) {
      closeModelDropdown();
    } else if (cachedModelList.length > 0) {
      openModelDropdown();
    } else {
      triggerFetchModels();
    }
  });

  $container.find('#xd-model-search').on('input', function () {
    renderModelDropdownOptions($parent(this).val());
  });

  $container.on('click', '.xd-model-opt-item', function (e) {
    e.stopPropagation();
    const modelName = $parent(this).attr('data-model');
    if (modelName) {
      $container.find('#set-api-model').val(modelName);
      closeModelDropdown();
    }
  });

  function applyPanelSize(w, h) {
    panelSizeConfig.width = Number(w) || 390;
    panelSizeConfig.height = Number(h) || 600;
    $panel[0].style.setProperty('width', panelSizeConfig.width + 'px', 'important');
    $panel[0].style.setProperty('height', panelSizeConfig.height + 'px', 'important');
  }

  $container.find('#set-panel-w').on('input change', function () {
    const w = $parent(this).val();
    $container.find('#lbl-panel-w').text(w + ' px');
    applyPanelSize(w, panelSizeConfig.height);
  });

  $container.find('#set-panel-h').on('input change', function () {
    const h = $parent(this).val();
    $container.find('#lbl-panel-h').text(h + ' px');
    applyPanelSize(panelSizeConfig.width, h);
  });

  $container.find('#set-save-all').on('click', async () => {
    wbSettings.targetWorldBook = $container.find('#set-target-worldbook').val() || '';

    stApiConfig.useTavernApi = $container.find('#set-use-tavern').is(':checked');
    stApiConfig.stream = $container.find('#set-api-stream').is(':checked');
    stApiConfig.url = $container.find('#set-api-url').val().trim();
    stApiConfig.key = $container.find('#set-api-key').val().trim();
    stApiConfig.model = $container.find('#set-api-model').val().trim();
    const rawTemp = Number($container.find('#set-api-temp').val());
    stApiConfig.temperature = Number.isFinite(rawTemp) ? rawTemp : 1;
    stApiConfig.maxTokens = Number($container.find('#set-api-tokens').val()) || 4000;

    saveGlobalSettings();
    closeModelDropdown();
    await refreshWorldbookStats();
    await loadInventoryFromWorldbook();
    notify('success', '世界书绑定、API 与面板尺寸设置已保存');
  });

  // ============================================================================
  // 【九、悬浮触发器自由拖拽与全屏边界保护（同步跟随侧边气泡）】
  // ============================================================================
  let isDragging = false;
  let hasMoved = false;
  let startX = 0, startY = 0;
  let initialLeft = 0, initialTop = 0;

  function clampPosition(left, top) {
    const btnWidth = $container.outerWidth() || 68;
    const btnHeight = $container.outerHeight() || 68;
    const vw = parentWin.innerWidth || parentDoc.documentElement.clientWidth || 360;
    const vh = parentWin.innerHeight || parentDoc.documentElement.clientHeight || 640;
    const margin = 6;
    return {
      left: Math.max(margin, Math.min(left, vw - btnWidth - margin)),
      top: Math.max(margin, Math.min(top, vh - btnHeight - margin))
    };
  }

  function enforceBoundaryProtection() {
    const rect = $container[0].getBoundingClientRect();
    const pos = clampPosition(rect.left, rect.top);
    $container.css({ left: pos.left + 'px', top: pos.top + 'px', right: 'auto', bottom: 'auto' });
    positionAbortBubble();
  }

  function onStart(e) {
    isDragging = true;
    hasMoved = false;
    const touch = e.originalEvent && e.originalEvent.touches ? e.originalEvent.touches[0] : e;
    startX = touch.clientX;
    startY = touch.clientY;
    const rect = $container[0].getBoundingClientRect();
    initialLeft = rect.left;
    initialTop = rect.top;
  }

  function onMove(e) {
    if (!isDragging) return;
    const touch = e.originalEvent && e.originalEvent.touches ? e.originalEvent.touches[0] : e;
    const dx = touch.clientX - startX;
    const dy = touch.clientY - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) hasMoved = true;
    if (hasMoved) {
      if (e.cancelable) e.preventDefault();
      const pos = clampPosition(initialLeft + dx, initialTop + dy);
      $container.css({ left: pos.left + 'px', top: pos.top + 'px', right: 'auto', bottom: 'auto' });
      positionAbortBubble();
    }
  }

  function onEnd() {
    if (!isDragging) return;
    isDragging = false;
    enforceBoundaryProtection();
  }

  $triggerBtn.on('mousedown touchstart', onStart);
  $parent(parentDoc).on('mousemove.xiandaoWidget touchmove.xiandaoWidget', onMove);
  $parent(parentDoc).on('mouseup.xiandaoWidget touchend.xiandaoWidget', onEnd);
  $parent(parentWin).on('resize.xiandaoWidget', enforceBoundaryProtection);

  $triggerBtn.on('click touchend', function (e) {
    if (e.type === 'touchend' && hasMoved) return;
    if (e.type === 'touchend') e.preventDefault();
    if (hasMoved) return;

    $container.toggleClass('expanded');
    if ($container.hasClass('expanded')) {
      syncSettingsForm();
      renderPlotMainView();
      refreshWorldbookStats();
      loadInventoryFromWorldbook();
    } else {
      closeModelDropdown();
      closeXdModal();
    }
  });

  bindTavernEventListeners();
  renderPlotMainView();
  refreshWorldbookStats();
  loadInventoryFromWorldbook();

  $(window).on('pagehide unload', () => {
    cleanup();
  });
})();
