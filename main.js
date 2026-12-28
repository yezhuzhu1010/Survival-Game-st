import { WORKBENCH_LEVELS } from './recipes.js';
import { getWidgetCss } from './styles.js';
import { getWidgetHtml } from './template.js';
import { createInventoryUtils } from './inventory-utils.js';
import { createSettingsModule } from './settings.js';
import { createApiModule } from './api.js';
import { createPlotUIModule } from './plot-ui.js';
import { createWorkbenchModule } from './workbench.js';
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
  const {
  roundQty,
  formatQty,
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
} = createInventoryUtils({ INVENTORY_CATEGORIES });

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


  const { fetchModelListViaProxy, callAIMessages } = createApiModule({
  getSTContext,
  resolveTHFn,
  notify,
  stApiConfig
});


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
  const css = getWidgetCss({ CONTAINER_ID, LOGO_IMG_URL, BG_IMG_URL, panelSizeConfig });

  $parent('head').append(`<style id="${STYLE_ID}">${css}</style>`);

  // ============================================================================
  // 【六、HTML 视图结构（仅保留：剧情规划、物资储备、设置）】
  // ============================================================================
  const html = getWidgetHtml({
  CONTAINER_ID,
  escapeHtml,
  ACTIVATION_KEYWORD,
  BLOCK_KEYWORD,
  DISASSEMBLE_ACTIVATION_KEYWORD,
  DISASSEMBLE_BLOCK_KEYWORD,
  INVENTORY_ENTRY_NAME,
  VEHICLE_ITEMS_ENTRY_NAME,
  panelSizeConfig
});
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
  const { renderWorkbenchView } = createWorkbenchModule({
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
  getCurrentInventoryState: () => currentInventoryState,
  evaluateBlueprintStatus,
  detectCurrentVehicleLevel,
  openBlueprintCraftModal,
  openWorkbenchRecipeModal,
  loadInventoryFromWorldbook,
  saveInventoryToWorldbook,
  pruneAndSyncPlacedVehicleItems,
  buildDisassembleMessages,
  callAIMessages,
  parseDisassembleResult,
  stApiConfig,
  getActiveModalState: () => activeModalState,
  setActiveModalState: (val) => { activeModalState = val; },
  closeXdModal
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
  const { renderPlotMainView } = createPlotUIModule({
  $container,
  $parent,
  parentWin,
  parentDoc,
  escapeHtml,
  notify,
  ACTIVATION_KEYWORD,
  NATIVE_MARKER_META,
  PROMPT_MODULES_META,
  plotStore,
  wbStats,
  getActivePreset,
  getEditingPreset,
  getPlotPresetViewTarget: () => plotPresetViewTarget,
  setPlotPresetViewTarget: (val) => { plotPresetViewTarget = val; },
  savePlotStore,
  cloneDefaultStatusPrompts,
  cloneDefaultDisassemblePrompts,
  parseImportedPresetJson,
  updateRunButtonUI,
  updateWorldbookStatsUI,
  updatePresetCollapseSummary,
  syncWorldbookActivationMode,
  refreshWorldbookStats,
  runStatusBarUpdate
});

  // 【八、系统设置表单同步、自定义模型下拉与保存事件】
  // ============================================================================
  const { syncSettingsForm } = createSettingsModule({
  $container,
  $parent,
  $panel,
  escapeHtml,
  wbSettings,
  stApiConfig,
  panelSizeConfig,
  getAvailableWorldbookList,
  saveGlobalSettings,
  refreshWorldbookStats,
  loadInventoryFromWorldbook,
  fetchModelListViaProxy,
  closeModelDropdown,
  notify
});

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
