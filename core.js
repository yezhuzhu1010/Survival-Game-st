export function createCoreEngine({
  parentWin,
  getSTContext,
  resolveTHFn,
  notify,
  callAIMessages,
  stApiConfig,
  panelSizeConfig,
  GLOBAL_STORAGE_KEY,
  EXT_STORAGE_KEY,
  PLOT_PRESETS_STORAGE_KEY,
  INVENTORY_SNAPSHOT_KEY,
  INVENTORY_ENTRY_NAME,
  VEHICLE_ITEMS_ENTRY_NAME,
  NPC_ENTRY_NAME,
  STATUS_START_TAG,
  STATUS_END_TAG,
  INVENTORY_CATEGORIES,
  ACTIVATION_KEYWORD,
  BLOCK_KEYWORD,
  DISASSEMBLE_ACTIVATION_KEYWORD,
  DISASSEMBLE_BLOCK_KEYWORD,
  GACHA_ACTIVATION_KEYWORD,
  GACHA_BLOCK_KEYWORD,
  NATIVE_MARKER_META,
  DEFAULT_USER_REQUEST_TEXT,
  createNativeMarkerItem,
  DEFAULT_PROMPTS_PRESETS,
  invUtils,
  uiCallbacks
}) {
  const {
    roundQty,
    formatQty,
    createEmptyInventoryState,
    cloneInventoryState,
    isEmptyValueText,
    splitInventoryTokens,
    parseBlueprintRecipeString,
    extractBlueprintInfo,
    formatInventoryToWorldbookText,
    parseWorldbookInventoryText,
    parseInventoryDeltaFromStatus,
    applyInventoryDelta
  } = invUtils;

  const wbSettings = { targetWorldBook: '' };
  const wbStats = {
    activationTotal: 0,
    activationEnabled: 0,
    blockTotal: 0,
    blockEnabled: 0,
    disActTotal: 0,
    disActEnabled: 0,
    disBlkTotal: 0,
    disBlkEnabled: 0,
    gachaActTotal: 0,
    gachaActEnabled: 0,
    gachaBlkTotal: 0,
    gachaBlkEnabled: 0
  };


  let lastStoryActivatedEntries = [];
  let currentInventoryState = createEmptyInventoryState();
  let currentInventoryBookName = '';
  let placedVehicleItems = new Set();
  let currentNpcList = [];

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

  // ============================================================================
  // 【世界书读写与关键词统计】
  // ============================================================================
  function getAvailableWorldbookList() {
    const fn = resolveTHFn('getWorldbookNames');
    if (fn) {
      const list = fn();
      if (Array.isArray(list) && list.length > 0) return list;
    }
    const nativeList = parentWin.world_names || getSTContext()?.worldInfo?.world_names;
    return Array.isArray(nativeList) ? nativeList : [];
  }

  function getTargetWorldbookNames(customBoundBook = wbSettings.targetWorldBook) {
    if (customBoundBook) return [customBoundBook];
    const names = [];
    const addUnique = (n) => {
      const trimmed = String(n ?? '').trim();
      if (trimmed && !names.includes(trimmed)) names.push(trimmed);
    };

    try { const f = resolveTHFn('getChatWorldbookName'); if (f) addUnique(f('current')); } catch (_) {}
    try {
      const f = resolveTHFn('getCharWorldbookNames');
      if (f) {
        const charWbs = f('current');
        if (charWbs?.primary) addUnique(charWbs.primary);
        if (Array.isArray(charWbs?.additional)) charWbs.additional.forEach(addUnique);
      }
    } catch (_) {}
    try { const f = resolveTHFn('getCurrentCharPrimaryLorebook'); if (f) addUnique(f()); } catch (_) {}
    try {
      const f = resolveTHFn('getGlobalWorldbookNames');
      if (f) {
        const globals = f();
        if (Array.isArray(globals)) globals.forEach(addUnique);
      } else {
        const selectedGlobals = getSTContext()?.worldInfo?.selected_world_info || parentWin.selected_world_info;
        if (Array.isArray(selectedGlobals)) selectedGlobals.forEach(addUnique);
      }
    } catch (_) {}

    if (names.length === 0) {
      const books = getAvailableWorldbookList();
      if (books.length > 0) addUnique(books[0]);
    }
    return names;
  }

  function getPrimaryWritableWorldbookName() {
    const list = getTargetWorldbookNames(wbSettings.targetWorldBook);
    return list.length > 0 ? list[0] : '';
  }

  function extractEntryKeywords(entry) {
    if (!entry) return [];
    const list = [];
    const pushKeys = (raw) => {
      if (Array.isArray(raw)) {
        raw.forEach(k => { const s = String(k ?? '').trim(); if (s) list.push(s); });
      } else if (typeof raw === 'string' && raw.trim()) {
        raw.split(/[,，]/).forEach(k => { const s = k.trim(); if (s) list.push(s); });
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
    return extractEntryKeywords(entry).some(k => {
      const kl = k.toLowerCase();
      return kl === targetLower || kl.includes(targetLower);
    });
  }

  function isEntryEnabled(entry) {
    return Boolean(entry) && entry.enabled !== false && entry.disable !== true;
  }

  function normalizeRoleValue(rawRole, fallback = 'system') {
    if (rawRole === 0 || rawRole === '0') return 'system';
    if (rawRole === 1 || rawRole === '1') return 'user';
    if (rawRole === 2 || rawRole === '2') return 'assistant';
    const str = String(rawRole ?? '').trim().toLowerCase();
    if (str === 'system' || str === 'user' || str === 'assistant') return str;
    return fallback;
  }

  function parseWorldbookEntryPosition(entry) {
    let placement = 'after', depth = 4, role = 'system', order = 100;
    const parseDepthRole = (s) => s.includes('user') ? 'user' : (s.includes('assistant') ? 'assistant' : (s.includes('system') ? 'system' : null));

    if (entry?.position && typeof entry.position === 'object') {
      const pType = String(entry.position.type ?? '').trim().toLowerCase();
      if (pType === 'before_character_definition' || pType === 'before_char' || pType === 'before' || pType === '0') placement = 'before';
      else if (pType === 'at_depth' || pType === 'atdepth' || pType === '4' || pType.startsWith('at_depth')) placement = 'at_depth';
      const pd = Number(entry.position.depth ?? entry.depth);
      if (Number.isFinite(pd)) depth = Math.max(0, Math.floor(pd));
      role = normalizeRoleValue(entry.position.role ?? entry.role ?? parseDepthRole(pType), 'system');
      const po = Number(entry.position.order ?? entry.order);
      if (Number.isFinite(po)) order = po;
    } else {
      const rawPos = entry?.position;
      const posStr = String(rawPos ?? '').trim().toLowerCase();
      const posNum = (rawPos !== undefined && rawPos !== null && rawPos !== '') ? Number(rawPos) : NaN;
      if (posNum === 0 || posStr === 'before_character_definition' || posStr === 'before_char' || posStr === 'before') placement = 'before';
      else if (posNum === 4 || posStr === 'at_depth' || posStr === 'atdepth' || posStr.startsWith('at_depth')) placement = 'at_depth';
      const pd = Number(entry?.depth);
      if (Number.isFinite(pd)) depth = Math.max(0, Math.floor(pd));
      role = normalizeRoleValue(entry?.role ?? parseDepthRole(posStr), 'system');
      const po = Number(entry?.order);
      if (Number.isFinite(po)) order = po;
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
      uidKey, contentKey, name, content,
      placement: posMeta.placement, depth: posMeta.depth, role: posMeta.role, order: posMeta.order,
      statusBlocked: entryHasKeyword(entry, BLOCK_KEYWORD),
      disassembleBlocked: entryHasKeyword(entry, DISASSEMBLE_BLOCK_KEYWORD),
      gachaBlocked: entryHasKeyword(entry, GACHA_BLOCK_KEYWORD)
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
    try {
      const loadWiFn = parentWin.loadWorldInfo || getSTContext()?.loadWorldInfo;
      if (typeof loadWiFn === 'function') return normalizeResult(await loadWiFn(bookName));
    } catch (e) {
      console.warn(`[末日] 原生接口读取世界书「${bookName}」失败:`, e);
    }
    return [];
  }

  async function refreshWorldbookStats(customBookOverride = undefined) {
    const bookToScan = customBookOverride !== undefined ? customBookOverride : wbSettings.targetWorldBook;
    const bookNames = getTargetWorldbookNames(bookToScan);
    const stats = {
      activationTotal: 0, activationEnabled: 0,
      blockTotal: 0, blockEnabled: 0,
      disActTotal: 0, disActEnabled: 0,
      disBlkTotal: 0, disBlkEnabled: 0,
      gachaActTotal: 0, gachaActEnabled: 0,
      gachaBlkTotal: 0, gachaBlkEnabled: 0
    };


    for (const bookName of bookNames) {
      const entries = await fetchEntriesFromBook(bookName);
      for (const entry of entries) {
        if (!entry) continue;
        const enabled = isEntryEnabled(entry);
        if (entryHasKeyword(entry, ACTIVATION_KEYWORD)) { stats.activationTotal++; if (enabled) stats.activationEnabled++; }
        if (entryHasKeyword(entry, BLOCK_KEYWORD)) { stats.blockTotal++; if (enabled) stats.blockEnabled++; }
        if (entryHasKeyword(entry, DISASSEMBLE_ACTIVATION_KEYWORD)) { stats.disActTotal++; if (enabled) stats.disActEnabled++; }
        if (entryHasKeyword(entry, DISASSEMBLE_BLOCK_KEYWORD)) { stats.disBlkTotal++; if (enabled) stats.disBlkEnabled++; }
        if (entryHasKeyword(entry, GACHA_ACTIVATION_KEYWORD)) { stats.gachaActTotal++; if (enabled) stats.gachaActEnabled++; }
        if (entryHasKeyword(entry, GACHA_BLOCK_KEYWORD)) { stats.gachaBlkTotal++; if (enabled) stats.gachaBlkEnabled++; }
      }
    }
    Object.assign(wbStats, stats);
    uiCallbacks.onWorldbookStatsUpdated?.();
    return wbStats;
  }

  async function syncWorldbookActivationMode(useScriptMode) {
    const targetType = useScriptMode ? 'selective' : 'constant';
    const bookNames = getTargetWorldbookNames(wbSettings.targetWorldBook);
    if (!bookNames.length) return { totalMatched: 0, changedCount: 0, bookNames: [] };

    const updateWbWithFn = resolveTHFn('updateWorldbookWith');
    const getWbFn = resolveTHFn('getWorldbook');
    const replaceWbFn = resolveTHFn('replaceWorldbook');
    const getLoreFn = resolveTHFn('getLorebookEntries');
    const setLoreFn = resolveTHFn('setLorebookEntries');
    let totalMatched = 0, changedCount = 0;

    const applyChange = (entry) => {
      if (!entry || !entryHasKeyword(entry, ACTIVATION_KEYWORD)) return { entry, changed: false };
      totalMatched++;
      const next = { ...entry };
      let changed = false;
      if (next.strategy && typeof next.strategy === 'object') {
        if (next.strategy.type !== targetType) { next.strategy = { ...next.strategy, type: targetType }; changed = true; }
      } else if ('type' in next) {
        if (next.type !== targetType) { next.type = targetType; changed = true; }
      } else if ('constant' in next) {
        const targetConst = !useScriptMode;
        if (Boolean(next.constant) !== targetConst) { next.constant = targetConst; changed = true; }
      }
      if (changed) changedCount++;
      return { entry: next, changed };
    };

    for (const bookName of bookNames) {
      if (updateWbWithFn) {
        await updateWbWithFn(bookName, (entries) => Array.isArray(entries) ? entries.map(e => applyChange(e).entry) : entries);
      } else if (getWbFn && replaceWbFn) {
        const entries = await getWbFn(bookName);
        if (Array.isArray(entries)) {
          let dirty = false;
          const updated = entries.map(e => { const r = applyChange(e); if (r.changed) dirty = true; return r.entry; });
          if (dirty) await replaceWbFn(bookName, updated);
        }
      } else if (getLoreFn && setLoreFn) {
        const entries = await getLoreFn(bookName);
        if (Array.isArray(entries)) {
          const patches = [];
          entries.forEach(entry => {
            if (!entry || !entryHasKeyword(entry, ACTIVATION_KEYWORD)) return;
            totalMatched++;
            if (entry.type !== targetType) { patches.push({ uid: entry.uid, type: targetType }); changedCount++; }
          });
          if (patches.length > 0) await setLoreFn(bookName, patches);
        }
      } else {
        throw new Error('未检测到酒馆助手世界书写入接口');
      }
    }
    return { totalMatched, changedCount, bookNames };
  }

  async function readKeywordWorldbookEntries(seenUidKeys = new Set(), seenContentKeys = new Set(), actKeyword = ACTIVATION_KEYWORD, blkKeyword = BLOCK_KEYWORD) {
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
  // 【物资世界书同步】
  // ============================================================================
    function loadInventorySnapshots() {
    try {
      const stContext = getSTContext();
      const serverData = stContext?.extensionSettings?.[EXT_STORAGE_KEY]?.inventorySnapshots;
      if (serverData && typeof serverData === 'object') return serverData;
    } catch (_) {}
    try {
      const raw = (parentWin.localStorage || localStorage).getItem(INVENTORY_SNAPSHOT_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (_) { return {}; }
  }

  function saveInventorySnapshots(map) {
    try { (parentWin.localStorage || localStorage).setItem(INVENTORY_SNAPSHOT_KEY, JSON.stringify(map)); } catch (_) {}
    try {
      const stContext = getSTContext();
      if (stContext?.extensionSettings) {
        if (!stContext.extensionSettings[EXT_STORAGE_KEY]) {
          stContext.extensionSettings[EXT_STORAGE_KEY] = {};
        }
        stContext.extensionSettings[EXT_STORAGE_KEY].inventorySnapshots = map;
        if (typeof stContext.saveSettingsDebounced === 'function') {
          stContext.saveSettingsDebounced();
        }
      }
    } catch (_) {}
  }


  function isInventoryEntry(entry) { return Boolean(entry) && String(entry.name ?? entry.comment ?? '').trim() === INVENTORY_ENTRY_NAME; }
  function isVehicleItemsEntry(entry) { return Boolean(entry) && String(entry.name ?? entry.comment ?? '').trim() === VEHICLE_ITEMS_ENTRY_NAME; }
  function isNpcEntry(entry) { return Boolean(entry) && String(entry.name ?? entry.comment ?? '').trim() === NPC_ENTRY_NAME; }

  function cloneNpcList(list) {
    return (Array.isArray(list) ? list : []).map(it => ({
      name: String(it?.name ?? '').trim(),
      background: String(it?.background ?? '').trim(),
      personality: String(it?.personality ?? '').trim(),
      relation: String(it?.relation ?? '').trim(),
      willingness: String(it?.willingness ?? '').trim()
    })).filter(it => it.name);
  }

  function formatNpcListToWorldbookText(list) {
    return cloneNpcList(list).map(it => (
      `<${it.name}>\n` +
      `背景：${it.background || '未知'}\n` +
      `性格：${it.personality || '未知'}\n` +
      `关系倾向：${it.relation || '未知'}\n` +
      `发展意愿：${it.willingness || '未知'}\n` +
      `</${it.name}>`
    )).join('\n\n');
  }

  function parseWorldbookNpcText(text) {
    const str = String(text ?? '').trim();
    if (!str) return [];
    const results = [];
    const blockRegex = /<([^<>\r\n/]+)>([\s\S]*?)<\/\1>/g;
    let m;
    while ((m = blockRegex.exec(str)) !== null) {
      const name = String(m[1] || '').trim();
      if (!name || isEmptyValueText(name)) continue;
      const body = String(m[2] || '');
      const getField = (label) => {
        const fm = body.match(new RegExp(`^\\s*${label}\\s*[:：]?\\s*(.*)$`, 'm'));
        return fm ? fm[1].trim() : '';
      };
      results.push({
        name,
        background: getField('背景') || '未知',
        personality: getField('性格') || '未知',
        relation: getField('关系倾向') || '未知',
        willingness: getField('发展意愿') || '未知'
      });
    }
    return results;
  }

  function parseOtherPlayersFromStatus(rawText) {
    const str = String(rawText ?? '');
    const outer = str.match(/<other_players_status>([\s\S]*?)<\/other_players_status>/i);
    if (!outer) return { found: false, players: [] };
    const scope = outer[1].trim();
    if (!scope || isEmptyValueText(scope)) return { found: true, players: [] };

    const players = [];
    const itemRegex = /<other_player>([\s\S]*?)<\/other_player>/gi;
    let m;
    while ((m = itemRegex.exec(scope)) !== null) {
      const block = m[1];
      const pick = (tag) => {
        const tm = block.match(new RegExp(`\\[${tag}\\s*[|｜]\\s*([^\\]]*)\\]`, 'i'));
        return tm ? tm[1].trim() : '';
      };
      const name = pick('Name');
      if (!name || isEmptyValueText(name)) continue;
      players.push({
        name,
        background: pick('Background'),
        personality: pick('Personality'),
        relation: pick('Relation'),
        willingness: pick('Willingness')
      });
    }
    return { found: true, players };
  }

  function mergeNpcLists(baseList, incomingPlayers) {
    const next = cloneNpcList(baseList);
    let changed = false;

    (Array.isArray(incomingPlayers) ? incomingPlayers : []).forEach(inc => {
      const name = String(inc?.name ?? '').trim();
      if (!name || isEmptyValueText(name)) return;
      const idx = next.findIndex(it => it.name === name);

      if (idx < 0) {
        next.push({
          name,
          background: inc.background || '未知',
          personality: inc.personality || '未知',
          relation: inc.relation || '未知',
          willingness: inc.willingness || '未知'
        });
        changed = true;
      } else {
        const old = next[idx];
        const newBg = (inc.background && inc.background.length >= 5) ? inc.background : (old.background || inc.background || '未知');
        const newPers = (inc.personality && inc.personality.length >= 5) ? inc.personality : (old.personality || inc.personality || '未知');
        const newRel = inc.relation || old.relation || '未知';
        const newWill = inc.willingness || old.willingness || '未知';

        if (
          old.background !== newBg ||
          old.personality !== newPers ||
          old.relation !== newRel ||
          old.willingness !== newWill
        ) {
          next[idx] = { name, background: newBg, personality: newPers, relation: newRel, willingness: newWill };
          changed = true;
        }
      }
    });

    return { nextList: next, changed };
  }

  async function loadNpcFromWorldbook() {
    const bookNames = getTargetWorldbookNames(wbSettings.targetWorldBook);
    let loaded = [];
    for (const bookName of bookNames) {
      const entries = await fetchEntriesFromBook(bookName);
      const npcEntry = entries.find(isNpcEntry);
      if (npcEntry) {
        loaded = parseWorldbookNpcText(npcEntry.content || '');
        break;
      }
    }
    currentNpcList = loaded;
    uiCallbacks.onNpcUpdated?.();
    return cloneNpcList(currentNpcList);
  }

  async function saveNpcListToWorldbook(list, targetBookOverride = '', { skipSnapshot = false, onlyIfExists = false } = {}) {
    const bookName = targetBookOverride || currentInventoryBookName || getPrimaryWritableWorldbookName();
    if (!bookName) throw new Error('未找到可写入的目标世界书，请先在酒馆中绑定或创建一个世界书');
    const cleanList = cloneNpcList(list);
    const contentText = formatNpcListToWorldbookText(cleanList);

    if (onlyIfExists && cleanList.length === 0) {
      const existingEntries = await fetchEntriesFromBook(bookName);
      if (!existingEntries.some(isNpcEntry)) {
        currentNpcList = [];
        uiCallbacks.onNpcUpdated?.();
        return bookName;
      }
    }

    await upsertWorldbookEntry(
      bookName,
      isNpcEntry,
      (existingEntries = []) => {
        const maxUid = existingEntries.reduce((max, e) => Number.isFinite(Number(e?.uid)) ? Math.max(max, Number(e.uid)) : max, -1);
        return {
          uid: maxUid + 1, name: NPC_ENTRY_NAME, comment: NPC_ENTRY_NAME,
          enabled: true, disable: false, content: contentText,
          strategy: { type: 'constant', keys: [], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
          position: { type: 'after_character_definition', role: 'system', depth: 4, order: 130 },
          recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
          type: 'constant', constant: true, keys: [], key: [],
          order: 130, exclude_recursion: true, prevent_recursion: true
        };
      },
      (entry) => ({
        ...entry,
        content: contentText,
        constant: true,
        type: 'constant',
        order: 130,
        strategy: entry.strategy ? { ...entry.strategy, type: 'constant' } : entry.strategy,
        position: (entry.position && typeof entry.position === 'object')
          ? { ...entry.position, type: 'after_character_definition', order: 130 }
          : { type: 'after_character_definition', role: 'system', depth: 4, order: 130 }
      })
    );

    currentNpcList = cleanList;
    if (!skipSnapshot) {
      const stContext = getSTContext();
      recordFloorSnapshot(getCurrentChatIdentifier(stContext), getCurrentFloorIndex(stContext), currentInventoryState, placedVehicleItems, { npcs: currentNpcList });
    }
    uiCallbacks.onNpcUpdated?.();
    return bookName;
  }

  async function syncNpcAfterStatusGeneration(chatId, targetIdx, generatedStatusText) {
    const parsed = parseOtherPlayersFromStatus(generatedStatusText);
    const snapshots = loadInventorySnapshots();
    const chatKey = String(chatId || 'default');
    const floorKey = String(targetIdx);
    const existingFloorSnap = snapshots[chatKey]?.[floorKey];

    const baseNpcs = Array.isArray(existingFloorSnap?.preNpcs)
      ? cloneNpcList(existingFloorSnap.preNpcs)
      : cloneNpcList(currentNpcList);

    if (!parsed.found || parsed.players.length === 0) {
      recordFloorSnapshot(chatKey, targetIdx, currentInventoryState, placedVehicleItems, { npcs: baseNpcs, preNpcs: baseNpcs });
      return { updated: false, count: baseNpcs.length };
    }

    const { nextList, changed } = mergeNpcLists(baseNpcs, parsed.players);
    if (!changed && nextList.length === baseNpcs.length) {
      currentNpcList = nextList;
      recordFloorSnapshot(chatKey, targetIdx, currentInventoryState, placedVehicleItems, { npcs: nextList, preNpcs: baseNpcs });
      uiCallbacks.onNpcUpdated?.();
      return { updated: false, count: nextList.length };
    }

    const savedBook = await saveNpcListToWorldbook(nextList, '', { skipSnapshot: true });
    recordFloorSnapshot(chatKey, targetIdx, currentInventoryState, placedVehicleItems, { npcs: currentNpcList, preNpcs: baseNpcs });
    return { updated: true, bookName: savedBook, count: currentNpcList.length };
  }


  function parsePlacedVehicleItemsText(text) {
    const set = new Set();
    const m = String(text ?? '').match(/<载具用品>([\s\S]*?)<\/载具用品>/i);
    if (!m) return set;
    const lineMatch = m[1].match(/已经放置的物品\s*[:：]\s*([^\n\r]*)/);
    if (!lineMatch) return set;
    const rawVal = lineMatch[1].trim();
    if (isEmptyValueText(rawVal)) return set;
    splitInventoryTokens(rawVal).forEach(name => { if (!isEmptyValueText(name)) set.add(name); });
    return set;
  }

  function formatPlacedVehicleItemsText(itemsSet) {
    const arr = Array.from(itemsSet || []).filter(Boolean);
    return `<载具用品>\n已经放置的物品:${arr.length > 0 ? arr.join('、') : '无'}\n</载具用品>`;
  }

  async function loadInventoryFromWorldbook() {
    const bookNames = getTargetWorldbookNames(wbSettings.targetWorldBook);
    let foundInv = false, invBook = '', loadedState = createEmptyInventoryState(), loadedPlaced = new Set();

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

    const validPlaced = new Set();
    const toolsObj = currentInventoryState.Tools || {};
    loadedPlaced.forEach(itemName => {
      if (toolsObj[itemName] && toolsObj[itemName].qty > 0) validPlaced.add(itemName);
    });
    placedVehicleItems = validPlaced;

    uiCallbacks.onInventoryUpdated?.();
    return { found: foundInv, bookName: currentInventoryBookName, state: cloneInventoryState(currentInventoryState) };
  }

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
        if (idx >= 0) list[idx] = patchFn(list[idx]);
        else list.push(buildNewFn(list));
        return list;
      });
    } else if (getWbFn && replaceWbFn) {
      const entries = await getWbFn(bookName);
      const list = Array.isArray(entries) ? [...entries] : [];
      const idx = list.findIndex(matchFn);
      if (idx >= 0) list[idx] = patchFn(list[idx]);
      else list.push(buildNewFn(list));
      await replaceWbFn(bookName, list);
    } else if (getLoreFn && setLoreFn && createLoreFn) {
      const entries = await getLoreFn(bookName);
      const list = Array.isArray(entries) ? entries : [];
      const found = list.find(matchFn);
      if (found) await setLoreFn(bookName, [{ uid: found.uid, content: patchFn(found).content }]);
      else await createLoreFn(bookName, buildNewFn(list));
    } else if (createWbEntriesFn) {
      await createWbEntriesFn(bookName, [buildNewFn([])]);
    } else {
      throw new Error('未检测到酒馆助手世界书写入接口');
    }
  }

    function getCurrentFloorIndex(stContext = getSTContext()) {
    const chat = stContext?.chat;
    return Array.isArray(chat) && chat.length > 0 ? chat.length - 1 : 0;
  }

    function recordFloorSnapshot(chatKey, floorIdx, invState, vehSet, { preInv = undefined, preVeh = undefined, npcs = undefined, preNpcs = undefined } = {}) {
    if (!chatKey) return;
    const snapshots = loadInventorySnapshots();
    if (!snapshots[chatKey] || typeof snapshots[chatKey] !== 'object') snapshots[chatKey] = {};
    const floorKey = String(floorIdx);
    const existing = snapshots[chatKey][floorKey];
    const nextRecord = {
      inv: cloneInventoryState(invState),
      veh: Array.from(vehSet || []),
      npcs: npcs !== undefined ? cloneNpcList(npcs) : cloneNpcList(currentNpcList)
    };
    if (preInv !== undefined) {
      nextRecord.preInv = cloneInventoryState(preInv);
    } else if (existing?.preInv) {
      nextRecord.preInv = existing.preInv;
    }
    if (preVeh !== undefined) {
      nextRecord.preVeh = Array.from(preVeh || []);
    } else if (Array.isArray(existing?.preVeh)) {
      nextRecord.preVeh = existing.preVeh;
    }
    if (preNpcs !== undefined) {
      nextRecord.preNpcs = cloneNpcList(preNpcs);
    } else if (Array.isArray(existing?.preNpcs)) {
      nextRecord.preNpcs = existing.preNpcs;
    }
    snapshots[chatKey][floorKey] = nextRecord;
    saveInventorySnapshots(snapshots);
  }

  async function syncWorldbookFromChatSnapshot({ isSwipe = false } = {}) {
    const stContext = getSTContext();
    const chatKey = getCurrentChatIdentifier(stContext);
    const currentFloor = getCurrentFloorIndex(stContext);
    const snapshots = loadInventorySnapshots();
    const chatSnaps = snapshots[chatKey] && typeof snapshots[chatKey] === 'object' ? snapshots[chatKey] : null;

    let restoredInv = createEmptyInventoryState();
    let restoredVeh = new Set();
    let restoredNpcs = [];
    let dirtySnapshots = false;

    if (chatSnaps) {
      Object.keys(chatSnaps).forEach(k => {
        const num = Number(k);
        if (Number.isFinite(num) && num > currentFloor) {
          delete chatSnaps[k];
          dirtySnapshots = true;
        }
      });

      const curKey = String(currentFloor);
      const curSnap = chatSnaps[curKey];

      if (isSwipe && curSnap) {
        if (curSnap.preInv) {
          restoredInv = cloneInventoryState(curSnap.preInv);
          restoredVeh = new Set(Array.isArray(curSnap.preVeh) ? curSnap.preVeh : []);
        } else {
          const prevFloors = Object.keys(chatSnaps)
            .map(Number)
            .filter(n => Number.isFinite(n) && n < currentFloor && chatSnaps[String(n)]?.inv)
            .sort((a, b) => b - a);
          if (prevFloors.length > 0) {
            const prevSnap = chatSnaps[String(prevFloors[0])];
            restoredInv = cloneInventoryState(prevSnap.inv);
            restoredVeh = new Set(Array.isArray(prevSnap.veh) ? prevSnap.veh : []);
          }
        }
        if (Array.isArray(curSnap.preNpcs)) {
          restoredNpcs = cloneNpcList(curSnap.preNpcs);
        } else {
          const prevNpcFloors = Object.keys(chatSnaps)
            .map(Number)
            .filter(n => Number.isFinite(n) && n < currentFloor && Array.isArray(chatSnaps[String(n)]?.npcs))
            .sort((a, b) => b - a);
          if (prevNpcFloors.length > 0) {
            restoredNpcs = cloneNpcList(chatSnaps[String(prevNpcFloors[0])].npcs);
          }
        }
        delete chatSnaps[curKey];
        dirtySnapshots = true;
      } else {
        const validFloors = Object.keys(chatSnaps)
          .map(Number)
          .filter(n => Number.isFinite(n) && n <= currentFloor && chatSnaps[String(n)]?.inv)
          .sort((a, b) => b - a);
        if (validFloors.length > 0) {
          const latestSnap = chatSnaps[String(validFloors[0])];
          restoredInv = cloneInventoryState(latestSnap.inv);
          restoredVeh = new Set(Array.isArray(latestSnap.veh) ? latestSnap.veh : []);
        }
        const validNpcFloors = Object.keys(chatSnaps)
          .map(Number)
          .filter(n => Number.isFinite(n) && n <= currentFloor && Array.isArray(chatSnaps[String(n)]?.npcs))
          .sort((a, b) => b - a);
        if (validNpcFloors.length > 0) {
          restoredNpcs = cloneNpcList(chatSnaps[String(validNpcFloors[0])].npcs);
        }
      }

      if (dirtySnapshots) saveInventorySnapshots(snapshots);
    }

    const validPlaced = new Set();
    const toolsObj = restoredInv.Tools || {};
    restoredVeh.forEach(itemName => {
      if (toolsObj[itemName] && toolsObj[itemName].qty > 0) validPlaced.add(itemName);
    });

    currentInventoryState = restoredInv;
    placedVehicleItems = validPlaced;
    currentNpcList = restoredNpcs;
    currentInventoryBookName = getPrimaryWritableWorldbookName();

    if (currentInventoryBookName) {
      try {
        await saveInventoryToWorldbook(currentInventoryState, currentInventoryBookName, { skipSnapshot: true });
        await savePlacedVehicleItemsToWorldbook(currentInventoryBookName, { skipSnapshot: true });
        await saveNpcListToWorldbook(currentNpcList, currentInventoryBookName, { skipSnapshot: true, onlyIfExists: true });
      } catch (e) {
        console.warn('[末日] 按聊天快照同步世界书失败:', e);
      }
    }
    uiCallbacks.onInventoryUpdated?.();
    uiCallbacks.onNpcUpdated?.();
  }


  async function saveInventoryToWorldbook(state, targetBookOverride = '', { skipSnapshot = false } = {}) {
    const bookName = targetBookOverride || currentInventoryBookName || getPrimaryWritableWorldbookName();
    if (!bookName) throw new Error('未找到可写入的目标世界书，请先在酒馆中绑定或创建一个世界书');
    const contentText = formatInventoryToWorldbookText(state);
    await upsertWorldbookEntry(
      bookName,
      isInventoryEntry,
      (existingEntries = []) => {
        const maxUid = existingEntries.reduce((max, e) => Number.isFinite(Number(e?.uid)) ? Math.max(max, Number(e.uid)) : max, -1);
        return {
          uid: maxUid + 1, name: INVENTORY_ENTRY_NAME, comment: INVENTORY_ENTRY_NAME,
          enabled: true, disable: false, content: contentText,
          strategy: { type: 'selective', keys: [ACTIVATION_KEYWORD], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
          position: { type: 'before_character_definition', role: 'system', depth: 4, order: 100 },
          recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
          type: 'selective', constant: false, keys: [ACTIVATION_KEYWORD], key: [ACTIVATION_KEYWORD],
          order: 100, exclude_recursion: true, prevent_recursion: true
        };
      },
      (entry) => ({ ...entry, content: contentText })
    );
    currentInventoryBookName = bookName;
    currentInventoryState = cloneInventoryState(state);
    if (!skipSnapshot) {
      const stContext = getSTContext();
      recordFloorSnapshot(getCurrentChatIdentifier(stContext), getCurrentFloorIndex(stContext), currentInventoryState, placedVehicleItems);
    }
    uiCallbacks.onInventoryUpdated?.();
    refreshWorldbookStats();
    return bookName;
  }

  async function savePlacedVehicleItemsToWorldbook(targetBookOverride = '', { skipSnapshot = false } = {}) {
    const bookName = targetBookOverride || currentInventoryBookName || getPrimaryWritableWorldbookName();
    if (!bookName) throw new Error('未找到可写入的目标世界书，请先在酒馆中绑定或创建一个世界书');
    const contentText = formatPlacedVehicleItemsText(placedVehicleItems);
    await upsertWorldbookEntry(
      bookName,
      isVehicleItemsEntry,
      (existingEntries = []) => {
        const maxUid = existingEntries.reduce((max, e) => Number.isFinite(Number(e?.uid)) ? Math.max(max, Number(e.uid)) : max, -1);
        return {
          uid: maxUid + 1, name: VEHICLE_ITEMS_ENTRY_NAME, comment: VEHICLE_ITEMS_ENTRY_NAME,
          enabled: true, disable: false, content: contentText,
          strategy: { type: 'constant', keys: [], keys_secondary: { logic: 'and_any', keys: [] }, scan_depth: 'same_as_global' },
          position: { type: 'before_character_definition', role: 'system', depth: 4, order: 100 },
          recursion: { prevent_incoming: true, prevent_outgoing: true, delay_until: null },
          type: 'constant', constant: true, keys: [], key: [],
          order: 100, exclude_recursion: true, prevent_recursion: true
        };
      },
      (entry) => ({
        ...entry, content: contentText, constant: true, type: 'constant',
        strategy: entry.strategy ? { ...entry.strategy, type: 'constant' } : entry.strategy
      })
    );
    if (!skipSnapshot) {
      const stContext = getSTContext();
      recordFloorSnapshot(getCurrentChatIdentifier(stContext), getCurrentFloorIndex(stContext), currentInventoryState, placedVehicleItems);
    }
    return bookName;
  }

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
      try { await savePlacedVehicleItemsToWorldbook(bookName); } catch (_) {}
      uiCallbacks.onInventoryUpdated?.();
    }
  }

  async function syncInventoryAfterStatusGeneration(chatId, targetIdx, generatedStatusText) {
    const delta = parseInventoryDeltaFromStatus(generatedStatusText);
    if (!delta) return { updated: false, reason: 'no_block' };

    const snapshots = loadInventorySnapshots();
    const chatKey = String(chatId || 'default');
    const floorKey = String(targetIdx);
    const existingFloorSnap = snapshots[chatKey]?.[floorKey];

    let baseState;
    let baseVeh = Array.from(placedVehicleItems);
    if (existingFloorSnap?.preInv) {
      baseState = cloneInventoryState(existingFloorSnap.preInv);
      if (Array.isArray(existingFloorSnap.preVeh)) baseVeh = existingFloorSnap.preVeh;
    } else {
      baseState = cloneInventoryState(currentInventoryState);
    }

    const nextState = applyInventoryDelta(baseState, delta);
    if (!delta.hasAnyChange) {
      currentInventoryState = nextState;
      recordFloorSnapshot(chatKey, targetIdx, nextState, placedVehicleItems, { preInv: baseState, preVeh: baseVeh });
      uiCallbacks.onInventoryUpdated?.();
      return { updated: false, reason: 'no_change' };
    }

    const savedBook = await saveInventoryToWorldbook(nextState, '', { skipSnapshot: true });
    await pruneAndSyncPlacedVehicleItems(savedBook);
    recordFloorSnapshot(chatKey, targetIdx, currentInventoryState, placedVehicleItems, { preInv: baseState, preVeh: baseVeh });
    return { updated: true, bookName: savedBook };
  }


  // ============================================================================
  // 【多预设存储管理】
  // ============================================================================
    const PROMPT_MODULES_META = {
    status_plan: {
      title: '末日状态栏与剧情规划更新',
      desc: '在 AI 正文生成结束后自动结算状态变化、更新状态栏并推演后续剧情伏笔',
      macros: ['{{user}}', '{{char}}', '{{lastMessage}}', '{{recentChat}}']
    }
  };

  const NATIVE_MARKER_ORDER_PRE_CHAT = [
    'worldInfoBefore', 'personaDescription', 'charDescription',
    'charPersonality', 'scenario', 'worldInfoAfter', 'dialogueExamples'
  ];

    function cloneDefaultStatusPrompts() { return JSON.parse(JSON.stringify(DEFAULT_PROMPTS_PRESETS.status_plan)); }
  function cloneDefaultDisassemblePrompts() { return JSON.parse(JSON.stringify(DEFAULT_PROMPTS_PRESETS.disassemble)); }
  function cloneDefaultGachaPrompts() { return JSON.parse(JSON.stringify(DEFAULT_PROMPTS_PRESETS.gacha)); }

  // 除剧情规划外的所有独立模块预设注册表（以后加新功能模块，在这里追加一项即可）
  const MODULE_PRESETS_META = [
    {
      key: 'disassemble',
      title: '♻️ 末日分解台',
      desc: '在工作台点击「分解」时调用，按载具等级与世界书设定评估物品拆解产物',
      macros: ['{{user}}', '{{char}}', '{{lastMessage}}', '{{recentChat}}', '{{vehicleLevel}}', '{{disassembleList}}'],
      getDefaultPrompts: cloneDefaultDisassemblePrompts
    },
    {
      key: 'gacha',
      title: '🎁 末日扭蛋机',
      desc: '在扭蛋机点击单抽/十连时调用，按系统摇定的品级槽位生成道具、图纸、菜谱或神奇的蛋',
      macros: ['{{user}}', '{{char}}', '{{lastMessage}}', '{{recentChat}}', '{{vehicleLevel}}', '{{gachaSlots}}'],
      getDefaultPrompts: cloneDefaultGachaPrompts
    }
  ];

  const plotStore = {
    version: 7,
    activePresetId: 'preset_default_xiandao',
    autoTrigger: false,
    presets: [
      { id: 'preset_default_xiandao', name: '末日状态栏（默认原生）', prompts: cloneDefaultStatusPrompts() }
    ],
    modulePresets: {
      disassemble: cloneDefaultDisassemblePrompts(),
      gacha: cloneDefaultGachaPrompts()
    }
  };



  function normalizePromptItem(item, idx = 0) {
    const rawIdf = String(item?.identifier ?? item?.markerType ?? item?.id ?? '').trim();
    const isKnownNativeMarker = Boolean(NATIVE_MARKER_META[rawIdf]);
    const isMarker = Boolean(item?.marker === true || item?.isMarker === true || isKnownNativeMarker);
    const identifier = rawIdf || `prompt_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`;
    const id = String(item?.id || identifier);
    const markerType = isMarker ? (NATIVE_MARKER_META[identifier] ? identifier : String(item?.markerType || identifier)) : '';
    const defaultName = isMarker && NATIVE_MARKER_META[markerType] ? NATIVE_MARKER_META[markerType].defaultName : (identifier || `条目 ${idx + 1}`);
    const name = (item?.name !== undefined && item?.name !== null && String(item.name) !== '') ? String(item.name) : defaultName;
    const injPos = Number(item?.injection_position) === 1 ? 1 : 0;
    const injDepth = Number.isFinite(Number(item?.injection_depth)) ? Math.max(0, Math.floor(Number(item.injection_depth))) : 4;
    const injOrder = Number.isFinite(Number(item?.injection_order)) ? Number(item.injection_order) : 100;
    return {
      id, identifier, name,
      role: normalizeRoleValue(item?.role, isMarker && NATIVE_MARKER_META[markerType] ? NATIVE_MARKER_META[markerType].role : 'system'),
      content: isMarker ? '' : String(item?.content ?? ''),
      enabled: item?.enabled !== false,
      marker: isMarker, isMarker, markerType,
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
      if (['st_mk_story_wb', 'st_mk_wb', 'st_mk_char', 'st_mk_chat'].includes(itemId)) return;
      retained.push(normalizePromptItem(item, idx));
    });
    if (retained.length === 0) return defaults;
    const preChatMarkers = NATIVE_MARKER_ORDER_PRE_CHAT.map(mk => defaultById.get(mk));
    const chatMarker = defaultById.get('chatHistory');
    const result = [];
    let insertedPreChat = false, insertedChat = false;
    for (const item of retained) {
      if (item.id === 'st_user_1' && !insertedChat) {
        if (!insertedPreChat) { result.push(...preChatMarkers); insertedPreChat = true; }
        result.push(chatMarker); insertedChat = true;
      }
      result.push(item);
      if (item.id === 'st_ast_2' && !insertedPreChat) { result.push(...preChatMarkers); insertedPreChat = true; }
    }
    if (!insertedPreChat) result.push(...preChatMarkers);
    if (!insertedChat) {
      const userIdx = result.findIndex(i => i.id === 'st_user_1');
      if (userIdx >= 0) result.splice(userIdx, 0, chatMarker); else result.push(chatMarker);
    }
    return result;
  }

  function migrateDefaultPresetToV5(prompts) {
    return (Array.isArray(prompts) ? prompts : []).map(item => {
      if (item && String(item.id || item.identifier) === 'st_user_1') {
        const txt = String(item.content ?? '');
        if (txt.includes('{{lastStatus}}') || txt.includes('{{lastMessage}}')) return { ...item, content: DEFAULT_USER_REQUEST_TEXT };
      }
      return item;
    });
  }

  function migrateLegacyOtherPresetPrompts(oldPrompts) {
    const out = [], seenMarkers = new Set();
    (Array.isArray(oldPrompts) ? oldPrompts : []).forEach((item, idx) => {
      if (!item) return;
      if (item.isMarker && !NATIVE_MARKER_META[item.identifier] && !NATIVE_MARKER_META[item.markerType]) {
        if (item.markerType === 'storyWorldbook' && !seenMarkers.has('worldInfoBefore')) {
          seenMarkers.add('worldInfoBefore'); out.push(createNativeMarkerItem('worldInfoBefore', '世界信息：角色定义之前', item.enabled !== false)); return;
        }
        if (item.markerType === 'worldbookEntries' && !seenMarkers.has('worldInfoAfter')) {
          seenMarkers.add('worldInfoAfter'); out.push(createNativeMarkerItem('worldInfoAfter', '世界信息：角色定义之后', item.enabled !== false)); return;
        }
        if (item.markerType === 'charPersona') {
          ['personaDescription', 'charDescription', 'charPersonality', 'scenario'].forEach(mk => {
            if (!seenMarkers.has(mk)) { seenMarkers.add(mk); out.push(createNativeMarkerItem(mk, null, item.enabled !== false)); }
          });
          return;
        }
      }
      const norm = normalizePromptItem(item, idx);
      if (norm.isMarker && NATIVE_MARKER_META[norm.identifier]) seenMarkers.add(norm.identifier);
      out.push(norm);
    });
    return out;
  }

  function savePlotStore() {
    try { (parentWin.localStorage || localStorage).setItem(PLOT_PRESETS_STORAGE_KEY, JSON.stringify(plotStore)); } catch (_) {}
    try {
      const stContext = getSTContext();
      if (stContext?.extensionSettings) {
        if (!stContext.extensionSettings[EXT_STORAGE_KEY]) stContext.extensionSettings[EXT_STORAGE_KEY] = {};
        stContext.extensionSettings[EXT_STORAGE_KEY].plotStore = plotStore;
        if (typeof stContext.saveSettingsDebounced === 'function') stContext.saveSettingsDebounced();
      }
    } catch (_) {}
  }

    function loadPlotStore() {
    let parsed = null;
    try { parsed = getSTContext()?.extensionSettings?.[EXT_STORAGE_KEY]?.plotStore; } catch (_) {}
    if (!parsed) {
      try { const raw = (parentWin.localStorage || localStorage).getItem(PLOT_PRESETS_STORAGE_KEY); if (raw) parsed = JSON.parse(raw); } catch (_) {}
    }
    if (parsed && Array.isArray(parsed.presets) && parsed.presets.length > 0) {
      const prevVer = Number(parsed.version) || 1;
      const normalizedAll = parsed.presets.map((p, pIdx) => {
        const presetId = String(p.id || `preset_${Date.now()}_${pIdx}`);
        let prompts;
        if (!Array.isArray(p.prompts)) prompts = cloneDefaultStatusPrompts();
        else if (prevVer < 4 && presetId === 'preset_default_xiandao') prompts = migrateDefaultPresetToV4(p.prompts);
        else if (prevVer < 4) prompts = migrateLegacyOtherPresetPrompts(p.prompts);
        else prompts = p.prompts.map((item, idx) => normalizePromptItem(item, idx));
        if (prevVer < 5 && presetId === 'preset_default_xiandao') prompts = migrateDefaultPresetToV5(prompts);
        return { id: presetId, name: String(p.name || `未命名预设 ${pIdx + 1}`), prompts };
      });

      const nextModulePresets = {};
      const savedModules = (parsed.modulePresets && typeof parsed.modulePresets === 'object') ? parsed.modulePresets : {};
      MODULE_PRESETS_META.forEach(meta => {
        if (Array.isArray(savedModules[meta.key])) {
          nextModulePresets[meta.key] = savedModules[meta.key].map((item, idx) => normalizePromptItem(item, idx));
        } else if (meta.key === 'disassemble') {
          const legacyDis = normalizedAll.find(p => p.id === parsed.disassemblePresetId)
            || normalizedAll.find(p => p.id === 'preset_default_disassemble');
          nextModulePresets[meta.key] = legacyDis ? legacyDis.prompts : meta.getDefaultPrompts();
        } else {
          nextModulePresets[meta.key] = meta.getDefaultPrompts();
        }
      });
      plotStore.modulePresets = nextModulePresets;

      const statusPresets = normalizedAll.filter(p => p.id !== 'preset_default_disassemble');
      plotStore.presets = statusPresets.length > 0
        ? statusPresets
        : [{ id: 'preset_default_xiandao', name: '末日状态栏（默认原生）', prompts: cloneDefaultStatusPrompts() }];

      plotStore.version = 7;
      plotStore.activePresetId = plotStore.presets.some(p => p.id === parsed.activePresetId)
        ? parsed.activePresetId
        : plotStore.presets[0].id;
      plotStore.autoTrigger = Boolean(parsed.autoTrigger);
    }
    savePlotStore();
  }

  function getActivePreset() {
    let preset = plotStore.presets.find(p => p.id === plotStore.activePresetId);
    if (!preset) {
      if (plotStore.presets.length === 0) {
        plotStore.presets.push({ id: 'preset_default_xiandao', name: '末日状态栏（默认原生）', prompts: cloneDefaultStatusPrompts() });
      }
      preset = plotStore.presets[0];
      plotStore.activePresetId = preset.id;
    }
    return preset;
  }

  function getModulePrompts(moduleKey) {
    if (!plotStore.modulePresets || typeof plotStore.modulePresets !== 'object') {
      plotStore.modulePresets = {};
    }
    if (!Array.isArray(plotStore.modulePresets[moduleKey])) {
      const meta = MODULE_PRESETS_META.find(m => m.key === moduleKey);
      plotStore.modulePresets[moduleKey] = meta ? meta.getDefaultPrompts() : [];
    }
    return plotStore.modulePresets[moduleKey];
  }

  function setModulePrompts(moduleKey, prompts) {
    if (!plotStore.modulePresets || typeof plotStore.modulePresets !== 'object') {
      plotStore.modulePresets = {};
    }
    plotStore.modulePresets[moduleKey] = (Array.isArray(prompts) ? prompts : []).map((item, idx) => normalizePromptItem(item, idx));
    savePlotStore();
  }

  function resetModulePrompts(moduleKey) {
    const meta = MODULE_PRESETS_META.find(m => m.key === moduleKey);
    if (!meta) return [];
    plotStore.modulePresets[moduleKey] = meta.getDefaultPrompts();
    savePlotStore();
    return plotStore.modulePresets[moduleKey];
  }

  function getDisassemblePreset() {
    return {
      id: 'module_disassemble',
      name: '末日分解台',
      prompts: getModulePrompts('disassemble')
    };
  }

  function getGachaPreset() {
    return {
      id: 'module_gacha',
      name: '末日扭蛋机',
      prompts: getModulePrompts('gacha')
    };
  }
  
  function parseImportedPresetJson(parsed, fallbackName = '导入预设') {
    const presetName = String(parsed?.name || parsed?.presetName || fallbackName).trim() || fallbackName;
    const looksLikeSTPreset = parsed && !Array.isArray(parsed) && Array.isArray(parsed.prompts) &&
      (Array.isArray(parsed.prompt_order) || parsed.prompts.some(p => p && typeof p.identifier === 'string' && !parsed.format?.startsWith('xiandao_preset')));

    if (looksLikeSTPreset) {
      const promptMap = new Map();
      parsed.prompts.forEach(p => { if (p && p.identifier != null) promptMap.set(String(p.identifier), p); });
      let orderList = [];
      if (Array.isArray(parsed.prompt_order) && parsed.prompt_order.length > 0) {
        const preferred = parsed.prompt_order.find(o => o && Number(o.character_id) === 100001 && Array.isArray(o.order)) ||
          [...parsed.prompt_order].reverse().find(o => o && Array.isArray(o.order) && o.order.length > 0);
        if (preferred?.order) orderList = preferred.order;
      }
      const converted = [], seenIds = new Set();
      const buildItem = (raw, identifier, enabledFlag, idx) => {
        const idf = String(identifier);
        const isMarker = Boolean(raw?.marker === true || NATIVE_MARKER_META[idf]);
        const meta = NATIVE_MARKER_META[idf];
        const exactName = (raw?.name != null && String(raw.name) !== '') ? String(raw.name) : (meta ? meta.defaultName : idf);
        return {
          id: idf || `st_imp_${Date.now()}_${idx}`, identifier: idf || `st_imp_${Date.now()}_${idx}`, name: exactName,
          role: normalizeRoleValue(raw?.role, meta ? meta.role : 'system'),
          content: isMarker ? '' : String(raw?.content ?? ''), enabled: Boolean(enabledFlag),
          marker: isMarker, isMarker, markerType: isMarker ? idf : '',
          injection_position: isMarker ? 0 : (Number(raw?.injection_position) === 1 ? 1 : 0),
          injection_depth: Number.isFinite(Number(raw?.injection_depth)) ? Math.max(0, Math.floor(Number(raw.injection_depth))) : 4,
          injection_order: Number.isFinite(Number(raw?.injection_order)) ? Number(raw.injection_order) : 100
        };
      };
      if (orderList.length > 0) {
        orderList.forEach((entry, idx) => {
          if (!entry || entry.identifier == null) return;
          const idf = String(entry.identifier);
          if (seenIds.has(idf)) return;
          const raw = promptMap.get(idf);
          if (raw) { seenIds.add(idf); converted.push(buildItem(raw, idf, entry.enabled !== undefined ? Boolean(entry.enabled) : raw.enabled !== false, idx)); }
          else if (NATIVE_MARKER_META[idf]) { seenIds.add(idf); converted.push(buildItem({ marker: true }, idf, entry.enabled !== undefined ? Boolean(entry.enabled) : true, idx)); }
        });
        parsed.prompts.forEach((raw, idx) => {
          if (!raw || raw.identifier == null) return;
          const idf = String(raw.identifier);
          if (seenIds.has(idf)) return;
          seenIds.add(idf); converted.push(buildItem(raw, idf, false, orderList.length + idx));
        });
      } else {
        parsed.prompts.forEach((raw, idx) => {
          if (!raw) return;
          const idf = String(raw.identifier ?? `st_imp_${Date.now()}_${idx}`);
          if (seenIds.has(idf)) return;
          seenIds.add(idf); converted.push(buildItem(raw, idf, raw.enabled !== false, idx));
        });
      }
      if (converted.length === 0) throw new Error('酒馆预设文件中未解析出任何有效条目');
      return { sourceType: 'SillyTavern', name: presetName, prompts: converted };
    }

    const rawArr = Array.isArray(parsed) ? parsed : (Array.isArray(parsed?.prompts) ? parsed.prompts : null);
    if (!rawArr || rawArr.length === 0) throw new Error('JSON 中未找到有效的 prompts 条目数组');
    const hasLegacy = rawArr.some(item => item?.isMarker && ['storyWorldbook', 'worldbookEntries', 'charPersona'].includes(item.markerType));
    return { sourceType: '原生', name: presetName, prompts: hasLegacy ? migrateLegacyOtherPresetPrompts(rawArr) : rawArr.map((item, idx) => normalizePromptItem(item, idx)) };
  }

  loadPlotStore();

  // ============================================================================
  // 【状态栏与分解台后台组装引擎】
  // ============================================================================
  let isStatusRunning = false;
  let statusAbortController = null;
  let lastAutoProcessedSignature = '';
  let activeRunToken = 0;
  let activeRunSnapshot = null;
  let activeWatchTimer = null;
  let nativeRegexEngine = null;

  function stripInjectedStatusBlock(text) {
    return String(text ?? '').replace(/\n*<!--XD_STATUS_START-->[\s\S]*?<!--XD_STATUS_END-->\s*/g, '').trimEnd();
  }

  function extractInjectedStatusBlock(text) {
    const match = String(text ?? '').match(/<!--XD_STATUS_START-->([\s\S]*?)<!--XD_STATUS_END-->/);
    return match ? match[1].trim() : '';
  }

  function findLatestAiMessageIndex(chat) {
    if (!Array.isArray(chat) || chat.length === 0) return -1;
    for (let i = chat.length - 1; i >= 0; i--) {
      if (chat[i] && !chat[i].is_user && !chat[i].is_system) return i;
    }
    return -1;
  }

  function getCurrentChatIdentifier(stContext) {
    try {
      if (stContext?.chatId != null) return String(stContext.chatId);
      if (typeof stContext?.getCurrentChatId === 'function') return String(stContext.getCurrentChatId() ?? '');
      const thChatId = resolveTHFn('getCurrentChatId');
      if (thChatId) return String(thChatId() ?? '');
    } catch (_) {}
    return `${stContext?.characterId ?? ''}_${stContext?.groupId ?? ''}`;
  }

  function createRunSnapshot(stContext, chat, targetIdx) {
    const targetMsg = chat[targetIdx];
    return { chatId: getCurrentChatIdentifier(stContext), chatLength: chat.length, targetIdx, swipeId: targetMsg?.swipe_id ?? 0, sendDate: String(targetMsg?.send_date ?? '') };
  }

  function isRunContextStillValid(snapshot) {
    if (!snapshot) return false;
    const stContext = getSTContext();
    const chat = stContext?.chat;
    if (!Array.isArray(chat)) return false;
    if (getCurrentChatIdentifier(stContext) !== snapshot.chatId || chat.length !== snapshot.chatLength) return false;
    const targetMsg = chat[snapshot.targetIdx];
    return Boolean(targetMsg && !targetMsg.is_user && !targetMsg.is_system && (targetMsg.swipe_id ?? 0) === snapshot.swipeId && String(targetMsg.send_date ?? '') === snapshot.sendDate);
  }

  function stopRunWatcher() { if (activeWatchTimer) { clearInterval(activeWatchTimer); activeWatchTimer = null; } }

  function getNativeCardFields(stContext) {
    let charObj = null;
    try { if (stContext?.characterId != null && Array.isArray(stContext.characters)) charObj = stContext.characters[stContext.characterId] || null; } catch (_) {}
    let dialogueExamples = String(charObj?.mes_example ?? charObj?.data?.mes_example ?? '').trim();
    if (dialogueExamples === '<START>') dialogueExamples = '';
    return {
      personaDescription: String(stContext?.powerUserSettings?.persona_description ?? '').trim(),
      charDescription: String(charObj?.description ?? charObj?.data?.description ?? '').trim(),
      charPersonality: String(charObj?.personality ?? charObj?.data?.personality ?? '').trim(),
      scenario: String(charObj?.scenario ?? charObj?.data?.scenario ?? '').trim(),
      dialogueExamples
    };
  }

  function applyMacros(content, macroMap) {
    let finalContent = String(content ?? '').replace(/\{\{([^}]+)\}\}/g, (fullMatch, key) => {
      const k = key.trim();
      return Object.prototype.hasOwnProperty.call(macroMap, k) ? String(macroMap[k] ?? '') : fullMatch;
    });
    try {
      const subFn = resolveTHFn('substitudeMacros');
      if (subFn) finalContent = subFn(finalContent);
      else {
        const sub = getSTContext()?.substituteParams?.(finalContent);
        if (typeof sub === 'string') finalContent = sub;
      }
    } catch (_) {}
    return finalContent;
  }

  async function ensureNativeRegexEngine() {
    if (nativeRegexEngine) return nativeRegexEngine;
    try {
      const engineUrl = new URL('scripts/extensions/regex/engine.js', parentWin.location.href).href;
      nativeRegexEngine = await parentWin.Function('u', 'return import(u)')(engineUrl);
    } catch (e) {
      console.warn('[末日] 加载酒馆原生正则引擎失败:', e);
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
    } catch (_) { return str; }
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
      let role = isNarrator ? 'system' : (m.is_user ? 'user' : 'assistant');
      let content = (i === targetAiIdx) ? stripInjectedStatusBlock(m.mes || '') : String(m.mes || '');
      if (!isNarrator) content = applyNativePromptRegex(content, m.is_user ? 'USER_INPUT' : 'AI_OUTPUT', Math.max(0, targetAiIdx - i));
      content = content.replace(/\r/gm, '').trim();
      if (!content) continue;

      const msgName = m.name || (m.is_user ? userName : charName);
      if (namesBehavior === 0 && ((isGroup && msgName !== userName) || (m.force_avatar && msgName !== userName && !isNarrator))) {
        content = `${msgName}: ${content}`;
      } else if (namesBehavior === 2 && !isNarrator) {
        content = `${msgName}: ${content}`;
      }
      visibleMessages.push({ role, name: msgName, content });
    }
    return visibleMessages;
  }

  function applyInChatDepthInjections(baseChatMessages, allDepthInjections) {
    if (!Array.isArray(allDepthInjections) || allDepthInjections.length === 0) {
      return baseChatMessages.map(m => ({ role: m.role, content: m.content }));
    }
    const reversedMessages = baseChatMessages.map(m => ({ role: m.role, content: m.content })).reverse();
    const maxDepth = allDepthInjections.reduce((max, item) => Math.max(max, item.depth), 0);
    let totalInserted = 0;

    for (let i = 0; i <= maxDepth; i++) {
      const depthPrompts = allDepthInjections.filter(p => p.depth === i && p.content);
      if (depthPrompts.length === 0) continue;
      const orderGroups = {};
      depthPrompts.forEach(p => { const ord = String(p.order ?? 100); if (!orderGroups[ord]) orderGroups[ord] = []; orderGroups[ord].push(p); });
      const roleMessages = [];
      Object.keys(orderGroups).sort((a, b) => Number(b) - Number(a)).forEach(ord => {
        ['system', 'user', 'assistant'].forEach(role => {
          const joined = orderGroups[ord].filter(p => p.role === role).map(p => p.content.trim()).filter(Boolean).join('\n');
          if (joined) roleMessages.push({ role, content: joined });
        });
      });
      if (roleMessages.length > 0) {
        reversedMessages.splice(Math.min(i + totalInserted, reversedMessages.length), 0, ...roleMessages);
        totalInserted += roleMessages.length;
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
      if (found) { prevStatusText = found; break; }
    }

    const seenUidKeys = new Set(), seenContentKeys = new Set(), mergedWbEntries = [];
    const pushUniqueWb = (entry) => {
      if (!entry?.content) return;
      if (entry.uidKey && seenUidKeys.has(entry.uidKey)) return;
      if (seenContentKeys.has(entry.contentKey)) return;
      if (entry.uidKey) seenUidKeys.add(entry.uidKey);
      seenContentKeys.add(entry.contentKey);
      mergedWbEntries.push(entry);
    };

    (Array.isArray(lastStoryActivatedEntries) ? lastStoryActivatedEntries : []).filter(e => !e.statusBlocked).forEach(pushUniqueWb);
    mergedWbEntries.push(...await readKeywordWorldbookEntries(seenUidKeys, seenContentKeys, ACTIVATION_KEYWORD, BLOCK_KEYWORD));

    const wbBeforeList = [], wbAfterList = [], wbDepthList = [];
    mergedWbEntries.forEach((entry, seqIdx) => {
      const withSeq = { ...entry, _seq: seqIdx };
      if (entry.placement === 'before') wbBeforeList.push(withSeq);
      else if (entry.placement === 'at_depth') wbDepthList.push(withSeq);
      else wbAfterList.push(withSeq);
    });
    const sortAsc = (a, b) => ((a.order ?? 100) - (b.order ?? 100)) || (a._seq - b._seq);
    wbBeforeList.sort(sortAsc); wbAfterList.sort(sortAsc);

    const visibleChatMessages = collectVisibleChatMessages(chat, targetAiIdx, stContext, userName, charName);
    const macroMap = {
      user: userName, char: charName, lastMessage: latestPureMessage,
      lastStatus: prevStatusText || '（暂无上一轮状态快照，请根据当前剧情与世界书初始化）',
      recentChat: visibleChatMessages.map(m => `【${m.name}】\n${m.content}`).join('\n\n---\n\n')
    };

    const wbBeforeText = wbBeforeList.map(e => applyMacros(e.content, macroMap).trim()).filter(Boolean).join('\n\n');
    const wbAfterText = wbAfterList.map(e => applyMacros(e.content, macroMap).trim()).filter(Boolean).join('\n\n');
    const cardFields = getNativeCardFields(stContext);
    const enabledItems = (preset.prompts || []).filter(item => item && item.enabled !== false);

    const allDepthInjections = [];
    wbDepthList.forEach(wb => {
      const content = applyMacros(wb.content, macroMap).trim();
      if (content) allDepthInjections.push({ name: wb.name, depth: Math.max(0, Math.floor(Number(wb.depth) || 0)), order: Number.isFinite(Number(wb.order)) ? Number(wb.order) : 100, role: normalizeRoleValue(wb.role, 'system'), content });
    });
    enabledItems.forEach(item => {
      if (item.isMarker || item.marker || Number(item.injection_position) !== 1) return;
      const content = applyMacros(item.content, macroMap).trim();
      if (content) allDepthInjections.push({ name: item.name, depth: Math.max(0, Math.floor(Number(item.injection_depth) || 0)), order: Number.isFinite(Number(item.injection_order)) ? Number(item.injection_order) : 100, role: normalizeRoleValue(item.role, 'system'), content });
    });

    const assembled = [];
    for (const item of enabledItems) {
      if (item.isMarker || item.marker) {
        const mkType = item.markerType || item.identifier;
        if (mkType === 'worldInfoBefore' && wbBeforeText) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: wbBeforeText });
        else if (mkType === 'worldInfoAfter' && wbAfterText) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: wbAfterText });
        else if (mkType === 'chatHistory') applyInChatDepthInjections(visibleChatMessages, allDepthInjections).forEach(m => assembled.push(m));
        else if (cardFields[mkType]) {
          const text = applyMacros(cardFields[mkType], macroMap).trim();
          if (text && text !== '<START>') assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
        }
        continue;
      }
      if (Number(item.injection_position) === 1) continue;
      const text = applyMacros(item.content, macroMap).trim();
      if (text) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
    }
    return assembled;
  }

  async function injectStatusIntoChatMessage(targetIdx, statusContent) {
    const stContext = getSTContext();
    const chat = stContext?.chat;
    if (!Array.isArray(chat) || !chat[targetIdx]) throw new Error('未找到目标聊天楼层，无法写入状态栏');
    const finalMessage = `${stripInjectedStatusBlock(chat[targetIdx].mes || '')}\n\n${STATUS_START_TAG}\n${statusContent.trim()}\n${STATUS_END_TAG}`;

    const setMsgsFn = resolveTHFn('setChatMessages');
    if (setMsgsFn) { await setMsgsFn([{ message_id: targetIdx, message: finalMessage }], { refresh: 'affected' }); return true; }
    const setMsgFn = resolveTHFn('setChatMessage');
    if (setMsgFn) { await setMsgFn(finalMessage, targetIdx, { refresh: 'display_and_render_current' }); return true; }

    const targetMsg = chat[targetIdx];
    targetMsg.mes = finalMessage;
    if (Array.isArray(targetMsg.swipes) && typeof targetMsg.swipe_id === 'number') targetMsg.swipes[targetMsg.swipe_id] = finalMessage;
    await stContext.saveChat?.();
    stContext.updateMessageBlock?.(targetIdx, targetMsg);
    return true;
  }

  function abortCurrentStatusRun(reasonMsg = '脚本运行中断', { silent = false } = {}) {
    if (!isStatusRunning) return;
    stopRunWatcher();
    activeRunSnapshot = null;
    activeRunToken++;
    isStatusRunning = false;
    uiCallbacks.onHideAbortBubble?.();
    uiCallbacks.onRunStateChanged?.();

    const ctrl = statusAbortController;
    statusAbortController = null;
    if (ctrl) { try { ctrl.abort(); } catch (_) {} }
    if (!silent) notify('warning', reasonMsg, '末日 · 状态栏');
  }

  async function runStatusBarUpdate({ isAuto = false } = {}) {
    if (isStatusRunning) {
      if (!isAuto) abortCurrentStatusRun('脚本运行中断');
      return;
    }
    const stContext = getSTContext();
    const chat = stContext?.chat;
    const targetIdx = findLatestAiMessageIndex(chat);
    if (targetIdx < 0) { if (!isAuto) notify('warning', '当前聊天中还没有 AI 正文楼层可供更新状态栏'); return; }
    if (isAuto && targetIdx === 0) return;

    const rawMes = String(chat[targetIdx]?.mes || '').trim();
    if (!rawMes) { if (!isAuto) notify('warning', '最新 AI 楼层内容为空'); return; }

    const pureText = stripInjectedStatusBlock(rawMes);
    const sig = `${getCurrentChatIdentifier(stContext)}_${targetIdx}_${chat[targetIdx]?.swipe_id ?? 0}_${pureText.length}_${pureText.slice(-40)}`;
    if (isAuto) {
      if (rawMes.includes(STATUS_END_TAG) || sig === lastAutoProcessedSignature) return;
      lastAutoProcessedSignature = sig;
    }

    const myToken = ++activeRunToken;
    const snapshot = createRunSnapshot(stContext, chat, targetIdx);
    activeRunSnapshot = snapshot;
    isStatusRunning = true;
    statusAbortController = new AbortController();
    uiCallbacks.onRunStateChanged?.();
    uiCallbacks.onShowAbortBubble?.();

    stopRunWatcher();
    activeWatchTimer = setInterval(() => {
      if (!isStatusRunning || myToken !== activeRunToken) { stopRunWatcher(); return; }
      if (!isRunContextStillValid(activeRunSnapshot)) abortCurrentStatusRun('脚本运行中断');
    }, 350);

    try {
      const messages = await buildStatusBarMessages(targetIdx, chat);
      if (myToken !== activeRunToken || !isStatusRunning) return;
      if (!messages?.length) { notify('warning', '当前预设没有已启用的有效提示词条目', '末日 · 状态栏'); return; }
      if (!isRunContextStillValid(snapshot)) { abortCurrentStatusRun('脚本运行中断'); return; }

      const generated = await callAIMessages(messages, 'xiandao_status', statusAbortController.signal, stApiConfig, '末日 · 状态栏');
      if (myToken !== activeRunToken || !isStatusRunning || !generated) return;
      if (!isRunContextStillValid(snapshot)) { abortCurrentStatusRun('脚本运行中断'); return; }

      await injectStatusIntoChatMessage(targetIdx, generated);
            let invMsg = '';
      try {
        const invRes = await syncInventoryAfterStatusGeneration(snapshot.chatId, targetIdx, generated);
        if (invRes.updated) invMsg = `，物资储备已同步至世界书「${invRes.bookName}」`;
      } catch (invErr) {
        notify('warning', `状态栏已写入，但物资世界书同步失败：${invErr?.message || invErr}`, '末日 · 物资储备');
      }

      let npcMsg = '';
      try {
        const npcRes = await syncNpcAfterStatusGeneration(snapshot.chatId, targetIdx, generated);
        if (npcRes.updated) npcMsg = `，人物已同步（共 ${npcRes.count} 人）`;
      } catch (npcErr) {
        notify('warning', `状态栏已写入，但人物世界书同步失败：${npcErr?.message || npcErr}`, '末日 · 人物');
      }

      const latestStCtx = getSTContext();
      const latestPureAfterEdit = stripInjectedStatusBlock(latestStCtx?.chat?.[targetIdx]?.mes || '');
      lastAutoProcessedSignature = `${getCurrentChatIdentifier(latestStCtx)}_${targetIdx}_${latestStCtx?.chat?.[targetIdx]?.swipe_id ?? 0}_${latestPureAfterEdit.length}_${latestPureAfterEdit.slice(-40)}`;
      notify('success', `状态栏已更新并注入至第 ${targetIdx + 1} 层末尾${invMsg}${npcMsg}`, '末日 · 状态栏');

    } catch (err) {
      if (myToken === activeRunToken) notify('error', `状态栏更新失败：${err?.message || err}`, '末日 · 状态栏');
    } finally {
      if (myToken === activeRunToken) {
        stopRunWatcher(); activeRunSnapshot = null; isStatusRunning = false; statusAbortController = null;
        uiCallbacks.onHideAbortBubble?.(); uiCallbacks.onRunStateChanged?.();
      }
    }
  }

  function detectCurrentVehicleLevel() {
    const chat = getSTContext()?.chat;
    if (Array.isArray(chat)) {
      for (let i = chat.length - 1; i >= 0; i--) {
        const m = String(chat[i]?.mes ?? '').match(/\[VehicleLevel\|([^\]]+)\]/i);
        if (m) {
          const numMatch = m[1].match(/\d+/);
          if (numMatch) { const lv = parseInt(numMatch[0], 10); if (Number.isFinite(lv) && lv >= 1) return Math.min(9, lv); }
        }
      }
    }
    return 1;
  }

  async function buildDisassembleMessages(selectedItems) {
    await ensureNativeRegexEngine();
    const stContext = getSTContext();
    const chat = Array.isArray(stContext?.chat) ? stContext.chat : [];
    const targetIdx = chat.length > 0 ? chat.length - 1 : -1;
    const preset = getDisassemblePreset();
    const userName = stContext?.name1 || '主角';
    const charName = stContext?.name2 || (targetIdx >= 0 ? chat[targetIdx]?.name : '') || '角色';
    const latestAiIdx = findLatestAiMessageIndex(chat);
    const vehicleLv = detectCurrentVehicleLevel();

    const disassembleListText = selectedItems.map((item, idx) => {
      const catLabel = INVENTORY_CATEGORIES.find(c => c.key === item.catKey)?.label || item.catKey;
      return `${idx + 1}. [${catLabel}] ${item.name}×${formatQty(item.qty)}${item.unit || ''}`;
    }).join('\n');

    const seenUidKeys = new Set(), seenContentKeys = new Set(), mergedWbEntries = [];
    const pushUniqueWb = (entry) => {
      if (!entry?.content) return;
      if (entry.uidKey && seenUidKeys.has(entry.uidKey)) return;
      if (seenContentKeys.has(entry.contentKey)) return;
      if (entry.uidKey) seenUidKeys.add(entry.uidKey);
      seenContentKeys.add(entry.contentKey);
      mergedWbEntries.push(entry);
    };

    (Array.isArray(lastStoryActivatedEntries) ? lastStoryActivatedEntries : []).filter(e => !e.disassembleBlocked).forEach(pushUniqueWb);
    mergedWbEntries.push(...await readKeywordWorldbookEntries(seenUidKeys, seenContentKeys, DISASSEMBLE_ACTIVATION_KEYWORD, DISASSEMBLE_BLOCK_KEYWORD));

    const wbBeforeList = [], wbAfterList = [], wbDepthList = [];
    mergedWbEntries.forEach((entry, seqIdx) => {
      const withSeq = { ...entry, _seq: seqIdx };
      if (entry.placement === 'before') wbBeforeList.push(withSeq);
      else if (entry.placement === 'at_depth') wbDepthList.push(withSeq);
      else wbAfterList.push(withSeq);
    });
    const sortAsc = (a, b) => ((a.order ?? 100) - (b.order ?? 100)) || (a._seq - b._seq);
    wbBeforeList.sort(sortAsc); wbAfterList.sort(sortAsc);

    const visibleChatMessages = targetIdx >= 0 ? collectVisibleChatMessages(chat, targetIdx, stContext, userName, charName) : [];
    const macroMap = {
      user: userName, char: charName,
      lastMessage: latestAiIdx >= 0 ? stripInjectedStatusBlock(chat[latestAiIdx]?.mes || '') : '',
      recentChat: visibleChatMessages.map(m => `【${m.name}】\n${m.content}`).join('\n\n---\n\n'),
      vehicleLevel: `Lv.${vehicleLv}`, disassembleList: disassembleListText
    };

    const wbBeforeText = wbBeforeList.map(e => applyMacros(e.content, macroMap).trim()).filter(Boolean).join('\n\n');
    const wbAfterText = wbAfterList.map(e => applyMacros(e.content, macroMap).trim()).filter(Boolean).join('\n\n');
    const cardFields = getNativeCardFields(stContext);
    const enabledItems = (preset.prompts || []).filter(item => item && item.enabled !== false);

    const allDepthInjections = [];
    wbDepthList.forEach(wb => {
      const content = applyMacros(wb.content, macroMap).trim();
      if (content) allDepthInjections.push({ name: wb.name, depth: Math.max(0, Math.floor(Number(wb.depth) || 0)), order: Number.isFinite(Number(wb.order)) ? Number(wb.order) : 100, role: normalizeRoleValue(wb.role, 'system'), content });
    });

    let presetUsedMacro = false;
    enabledItems.forEach(item => {
      if (item.isMarker || item.marker) return;
      if (String(item.content || '').includes('{{disassembleList}}')) presetUsedMacro = true;
      if (Number(item.injection_position) !== 1) return;
      const content = applyMacros(item.content, macroMap).trim();
      if (content) allDepthInjections.push({ name: item.name, depth: Math.max(0, Math.floor(Number(item.injection_depth) || 0)), order: Number.isFinite(Number(item.injection_order)) ? Number(item.injection_order) : 100, role: normalizeRoleValue(item.role, 'system'), content });
    });

    const assembled = [];
    for (const item of enabledItems) {
      if (item.isMarker || item.marker) {
        const mkType = item.markerType || item.identifier;
        if (mkType === 'worldInfoBefore' && wbBeforeText) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: wbBeforeText });
        else if (mkType === 'worldInfoAfter' && wbAfterText) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: wbAfterText });
        else if (mkType === 'chatHistory') applyInChatDepthInjections(visibleChatMessages, allDepthInjections).forEach(m => assembled.push(m));
        else if (cardFields[mkType]) {
          const text = applyMacros(cardFields[mkType], macroMap).trim();
          if (text && text !== '<START>') assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
        }
        continue;
      }
      if (Number(item.injection_position) === 1) continue;
      const text = applyMacros(item.content, macroMap).trim();
      if (text) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
    }
    if (!presetUsedMacro) {
      assembled.push({ role: 'user', content: `当前工作台等级：Lv.${vehicleLv}。\n请评估以下待分解物品的拆解产物，并严格按 <disassemble_result> 格式输出：\n${disassembleListText}` });
    }
    return assembled;
  }

  function parseDisassembleResult(rawText, selectedItems) {
    const str = String(rawText ?? '');
    const outerMatch = str.match(/<disassemble_result>([\s\S]*?)<\/disassemble_result>/i);
    const scopeText = outerMatch ? outerMatch[1] : str;
    const itemRegex = /<item>([\s\S]*?)<\/item>/gi;
    const results = [], usedSourceIdxSet = new Set();
     const yieldCatPairs = [
   ['Food', 'Food'], ['Water', 'Food'], ['Ingredients', 'Food'], ['Medicine', 'Medicine'],
      ['Materials', 'Materials'], ['Tools', 'Tools'], ['Equipment', 'Equipment'],
      ['SpecialItems', 'SpecialItems'], ['Keys', 'SpecialItems']
    ];

    let match;
    while ((match = itemRegex.exec(scopeText)) !== null) {
      const block = match[1];
      const idMatch = block.match(/\[Id\|([^\]]*)\]/i);
      const srcMatch = block.match(/\[Source\|([^\]]*)\]/i);
      const noteMatch = block.match(/\[Note\|([^\]]*)\]/i);
      const coinsMatch = block.match(/\[Coins\|([^\]]*)\]/i);

      let srcIdx = -1;
      if (idMatch) {
        const numM = idMatch[1].match(/\d+/);
        if (numM) {
          const candidate = parseInt(numM[0], 10) - 1;
          if (candidate >= 0 && candidate < selectedItems.length && !usedSourceIdxSet.has(candidate)) srcIdx = candidate;
        }
      }
      if (srcIdx < 0 && srcMatch) {
        srcIdx = selectedItems.findIndex((it, idx) => !usedSourceIdxSet.has(idx) && srcMatch[1].trim().includes(it.name));
      }
      if (srcIdx < 0) continue;
      usedSourceIdxSet.add(srcIdx);

      const srcItem = selectedItems[srcIdx];
      let coinsYield = 0;
      if (coinsMatch && !isEmptyValueText(coinsMatch[1])) {
        (coinsMatch[1].match(/\d+(?:\.\d+)?/g) || []).forEach(n => { const v = parseFloat(n); if (Number.isFinite(v) && v > 0) coinsYield = roundQty(coinsYield + v); });
      }

      const yields = [];
      yieldCatPairs.forEach(([tagKey, targetCatKey]) => {
        const m = block.match(new RegExp(`\\[${tagKey}\\|([^\\]]*)\\]`, 'i'));
        if (!m || isEmptyValueText(m[1])) return;
        const catLabel = INVENTORY_CATEGORIES.find(c => c.key === targetCatKey)?.label || targetCatKey;
        splitInventoryTokens(m[1]).forEach(token => {
          if (isEmptyValueText(token)) return;
          let yName = token, yQty = 1, yUnit = '';
          const mulM = token.match(/^(.+?)\s*(?:[×xX*+])\s*(\d+(?:\.\d+)?)\s*([^\d\s()（）\[\]【】+×xX*,，、;；]*)$/);
          if (mulM) { yName = mulM[1].trim(); yQty = roundQty(parseFloat(mulM[2])); yUnit = (mulM[3] || '').trim(); }
          else {
            const spM = token.match(/^(.+?)\s+(\d+(?:\.\d+)?)\s*([^\d\s()（）\[\]【】+×xX*,，、;；]*)$/);
            if (spM) { yName = spM[1].trim(); yQty = roundQty(parseFloat(spM[2])); yUnit = (spM[3] || '').trim(); }
          }
          if (yName && yQty > 0) yields.push({ catKey: targetCatKey, catLabel, name: yName, qty: yQty, unit: yUnit });
        });
      });

      const canDisassemble = coinsYield > 0 || yields.length > 0;
      results.push({
        sourceIdx: srcIdx, sourceCatKey: srcItem.catKey, sourceName: srcItem.name,
        sourceQty: srcItem.qty, sourceUnit: srcItem.unit || '',
        coins: coinsYield, yields, note: noteMatch ? noteMatch[1].trim() : '',
        canDisassemble, checked: canDisassemble
      });
    }
    return results;
  }

  async function buildGachaMessages(slots) {
    await ensureNativeRegexEngine();
    const stContext = getSTContext();
    const chat = Array.isArray(stContext?.chat) ? stContext.chat : [];
    const targetIdx = chat.length > 0 ? chat.length - 1 : -1;
    const preset = getGachaPreset();
    const userName = stContext?.name1 || '主角';
    const charName = stContext?.name2 || (targetIdx >= 0 ? chat[targetIdx]?.name : '') || '角色';
    const latestAiIdx = findLatestAiMessageIndex(chat);
    const vehicleLv = detectCurrentVehicleLevel();

        const gachaSlotsText = (slots || []).map((s, i) => `${i + 1}. [${s.rarity}]`).join('\n');


    const seenUidKeys = new Set(), seenContentKeys = new Set(), mergedWbEntries = [];
    const pushUniqueWb = (entry) => {
      if (!entry?.content) return;
      if (entry.uidKey && seenUidKeys.has(entry.uidKey)) return;
      if (seenContentKeys.has(entry.contentKey)) return;
      if (entry.uidKey) seenUidKeys.add(entry.uidKey);
      seenContentKeys.add(entry.contentKey);
      mergedWbEntries.push(entry);
    };

    (Array.isArray(lastStoryActivatedEntries) ? lastStoryActivatedEntries : []).filter(e => !e.gachaBlocked).forEach(pushUniqueWb);
    mergedWbEntries.push(...await readKeywordWorldbookEntries(seenUidKeys, seenContentKeys, GACHA_ACTIVATION_KEYWORD, GACHA_BLOCK_KEYWORD));

    const wbBeforeList = [], wbAfterList = [], wbDepthList = [];
    mergedWbEntries.forEach((entry, seqIdx) => {
      const withSeq = { ...entry, _seq: seqIdx };
      if (entry.placement === 'before') wbBeforeList.push(withSeq);
      else if (entry.placement === 'at_depth') wbDepthList.push(withSeq);
      else wbAfterList.push(withSeq);
    });
    const sortAsc = (a, b) => ((a.order ?? 100) - (b.order ?? 100)) || (a._seq - b._seq);
    wbBeforeList.sort(sortAsc); wbAfterList.sort(sortAsc);

    const visibleChatMessages = targetIdx >= 0 ? collectVisibleChatMessages(chat, targetIdx, stContext, userName, charName) : [];
    const macroMap = {
      user: userName, char: charName,
      lastMessage: latestAiIdx >= 0 ? stripInjectedStatusBlock(chat[latestAiIdx]?.mes || '') : '',
      recentChat: visibleChatMessages.map(m => `【${m.name}】\n${m.content}`).join('\n\n---\n\n'),
      vehicleLevel: `Lv.${vehicleLv}`, gachaSlots: gachaSlotsText
    };

    const wbBeforeText = wbBeforeList.map(e => applyMacros(e.content, macroMap).trim()).filter(Boolean).join('\n\n');
    const wbAfterText = wbAfterList.map(e => applyMacros(e.content, macroMap).trim()).filter(Boolean).join('\n\n');
    const cardFields = getNativeCardFields(stContext);
    const enabledItems = (preset.prompts || []).filter(item => item && item.enabled !== false);

    const allDepthInjections = [];
    wbDepthList.forEach(wb => {
      const content = applyMacros(wb.content, macroMap).trim();
      if (content) allDepthInjections.push({ name: wb.name, depth: Math.max(0, Math.floor(Number(wb.depth) || 0)), order: Number.isFinite(Number(wb.order)) ? Number(wb.order) : 100, role: normalizeRoleValue(wb.role, 'system'), content });
    });

    let presetUsedMacro = false;
    enabledItems.forEach(item => {
      if (item.isMarker || item.marker) return;
      if (String(item.content || '').includes('{{gachaSlots}}')) presetUsedMacro = true;
      if (Number(item.injection_position) !== 1) return;
      const content = applyMacros(item.content, macroMap).trim();
      if (content) allDepthInjections.push({ name: item.name, depth: Math.max(0, Math.floor(Number(item.injection_depth) || 0)), order: Number.isFinite(Number(item.injection_order)) ? Number(item.injection_order) : 100, role: normalizeRoleValue(item.role, 'system'), content });
    });

    const assembled = [];
    for (const item of enabledItems) {
      if (item.isMarker || item.marker) {
        const mkType = item.markerType || item.identifier;
        if (mkType === 'worldInfoBefore' && wbBeforeText) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: wbBeforeText });
        else if (mkType === 'worldInfoAfter' && wbAfterText) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: wbAfterText });
        else if (mkType === 'chatHistory') applyInChatDepthInjections(visibleChatMessages, allDepthInjections).forEach(m => assembled.push(m));
        else if (cardFields[mkType]) {
          const text = applyMacros(cardFields[mkType], macroMap).trim();
          if (text && text !== '<START>') assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
        }
        continue;
      }
      if (Number(item.injection_position) === 1) continue;
      const text = applyMacros(item.content, macroMap).trim();
      if (text) assembled.push({ role: normalizeRoleValue(item.role, 'system'), content: text });
    }
    if (!presetUsedMacro) {
      assembled.push({ role: 'user', content: `当前载具等级：Lv.${vehicleLv}。\n请按以下品级槽位生成末日扭蛋物品，并严格按 <gacha_result> 格式输出：\n${gachaSlotsText}` });
    }
    return assembled;
  }

  function resolveGachaCategoryKey(rawCat, itemName = '') {
    const s = String(rawCat ?? '').trim();
    const low = s.toLowerCase();
    const direct = INVENTORY_CATEGORIES.find(c => c.key.toLowerCase() === low || c.label === s);
    if (direct) return direct.key;
    if (low === 'coins' || s.includes('求生币')) return 'Coins';
    if (low === 'water' || s.includes('食') || s.includes('水') || s.includes('粮')) return 'Food';
    if (s.includes('药') || s.includes('医') || low.includes('med')) return 'Medicine';
    if (s.includes('材') || s.includes('料') || low.includes('mat')) return 'Materials';
    if (s.includes('车载') || s.includes('工具') || low.includes('tool')) return 'Tools';
    if (s.includes('武器') || s.includes('防具') || s.includes('装备') || low.includes('equip')) return 'Equipment';
     if (s.includes('菜谱') || s.includes('食谱') || low === 'recipes' || /菜谱|食谱/.test(itemName)) return 'Recipes';
 if (s.includes('图纸') || low.includes('blue') || /图纸/.test(itemName)) return 'Blueprints';
    return 'SpecialItems';
  }

    function normalizeStrictGachaUnit(rawUnit) {
    const u = String(rawUnit ?? '').trim();
    const low = u.toLowerCase();
    if (low === 'l' || u === '升') return 'L';
    if (low === 'kg' || u === '公斤' || u === '千克') return 'kg';
    return '个';
  }

  function parseGachaResult(rawText, slots = []) {
    const str = String(rawText ?? '');
    const outerMatch = str.match(/<gacha_result>([\s\S]*?)<\/gacha_result>/i);
    const scopeText = outerMatch ? outerMatch[1] : str;
    const cardRegex = /<card>([\s\S]*?)<\/card>/gi;
    const results = [];
    const usedSlotIdx = new Set();

    let match;
    while ((match = cardRegex.exec(scopeText)) !== null) {
      const block = match[1];
      const idMatch = block.match(/\[Id\|([^\]]*)\]/i);
      const catMatch = block.match(/\[Category\|([^\]]*)\]/i);
      const nameMatch = block.match(/\[Name\|([^\]]*)\]/i);
      const qtyMatch = block.match(/\[Qty\|([^\]]*)\]/i);
      const unitMatch = block.match(/\[Unit\|([^\]]*)\]/i);
      const recipeMatch = block.match(/\[Recipe\|([^\]]*)\]/i);
      const descMatch = block.match(/\[Desc\|([^\]]*)\]/i);

      const rawName = nameMatch ? nameMatch[1].trim() : '';
      if (!rawName || isEmptyValueText(rawName)) continue;

      let slotIdx = -1;
      if (idMatch) {
        const numM = idMatch[1].match(/\d+/);
        if (numM) {
          const cand = parseInt(numM[0], 10) - 1;
          if (cand >= 0 && cand < slots.length && !usedSlotIdx.has(cand)) slotIdx = cand;
        }
      }
      if (slotIdx < 0) {
        slotIdx = slots.findIndex((_, i) => !usedSlotIdx.has(i));
      }
      if (slotIdx >= 0) usedSlotIdx.add(slotIdx);

      // 严格以 JS 摇定的品级为准，防止 AI 擅自篡改品级
      const authRarity = slotIdx >= 0 ? slots[slotIdx].rarity : '普通';
      const catKey = resolveGachaCategoryKey(catMatch ? catMatch[1] : '', rawName);

      let qty = 1;
      if (qtyMatch) {
        const qm = qtyMatch[1].match(/\d+(?:\.\d+)?/);
        if (qm) {
          const parsedQty = roundQty(parseFloat(qm[0]));
          if (parsedQty > 0) qty = parsedQty;
        }
      }

      const rawUnit = unitMatch && !isEmptyValueText(unitMatch[1]) ? unitMatch[1].trim() : '';
      const unit = catKey === 'Coins' ? '' : (catKey === 'Blueprints' ? '个' : normalizeStrictGachaUnit(rawUnit));
      if (unit === '个') qty = Math.max(1, Math.round(qty));

      let finalName = rawName;
      let recipe = [];
      if (catKey === 'Blueprints') {
        if (recipeMatch && !isEmptyValueText(recipeMatch[1])) {
          recipe = parseBlueprintRecipeString(recipeMatch[1].trim());
        }
        const bpInfo = extractBlueprintInfo(rawName);
        if (bpInfo.name) finalName = bpInfo.name;
        if (recipe.length === 0 && bpInfo.recipe.length > 0) recipe = bpInfo.recipe;
        recipe = recipe
          .map(r => {
            const ru = normalizeStrictGachaUnit(r.unit);
            const rq = ru === '个' ? Math.max(1, Math.round(roundQty(r.qty))) : roundQty(r.qty);
            return { name: String(r.name || '').trim(), qty: rq, unit: ru };
          })
          .filter(r => r.name && r.qty > 0);
      }

      results.push({
        slotIndex: slotIdx >= 0 ? slotIdx + 1 : results.length + 1,
        rarity: authRarity,
        catKey,
        name: finalName,
        qty,
        unit,
        recipe,
        desc: descMatch ? descMatch[1].trim() : ''
      });
    }

    return results;
  }


  function bindTavernEventListeners() {
    let debounceTimer = null;
    const cleanups = [];

    const onWorldInfoActivated = (entryList) => {
      if (isStatusRunning || !Array.isArray(entryList)) return;
      const seenUidKeys = new Set(), seenContentKeys = new Set(), captured = [];
      entryList.forEach(entry => {
        if (!entry) return;
        const normalized = normalizeWorldbookEntry(entry, entry?.world || '');
        if (!normalized || (normalized.uidKey && seenUidKeys.has(normalized.uidKey)) || seenContentKeys.has(normalized.contentKey)) return;
        if (normalized.uidKey) seenUidKeys.add(normalized.uidKey);
        seenContentKeys.add(normalized.contentKey);
        captured.push(normalized);
      });
      lastStoryActivatedEntries = captured;
      uiCallbacks.onWorldbookStatsUpdated?.();
    };

        let syncSnapshotTimer = null;
    const scheduleSnapshotSync = (opts = {}, delay = 180) => {
      if (syncSnapshotTimer) clearTimeout(syncSnapshotTimer);
      syncSnapshotTimer = setTimeout(() => {
        syncWorldbookFromChatSnapshot(opts);
      }, delay);
    };

    const onChatChanged = () => {
      if (isStatusRunning) abortCurrentStatusRun('脚本运行中断');
      lastStoryActivatedEntries = [];
      lastAutoProcessedSignature = '';
      refreshWorldbookStats();
      scheduleSnapshotSync({ isSwipe: false }, 220);
    };

    const onInterruptingChatAction = () => { if (isStatusRunning) abortCurrentStatusRun('脚本运行中断'); };
    const onMessageDeleted = () => {
      if (isStatusRunning) abortCurrentStatusRun('脚本运行中断');
      scheduleSnapshotSync({ isSwipe: false }, 180);
    };
    const onMessageSwiped = () => {
      if (isStatusRunning) abortCurrentStatusRun('脚本运行中断');
      scheduleSnapshotSync({ isSwipe: true }, 180);
    };

    const onGenerationStarted = (type, _options, dryRun) => { if (!dryRun && type !== 'quiet' && isStatusRunning) abortCurrentStatusRun('脚本运行中断'); };
    const onMessageReceived = () => {
      if (isStatusRunning) { abortCurrentStatusRun('脚本运行中断'); return; }
      if (!plotStore.autoTrigger) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => { if (plotStore.autoTrigger && !isStatusRunning) runStatusBarUpdate({ isAuto: true }); }, 450);
    };

    const stContext = getSTContext();
    const eventSource = stContext?.eventSource || parentWin.eventSource;
    const eventTypes = stContext?.eventTypes || parentWin.event_types;

    const bindOne = (evtName, thKey, handler) => {
      if (eventSource && typeof eventSource.on === 'function') {
        eventSource.on(evtName, handler);
        cleanups.push(() => { try { (eventSource.removeListener || eventSource.off)?.call(eventSource, evtName, handler); } catch (_) {} });
        return;
      }
      const thEventOn = resolveTHFn('eventOn');
      const thEvents = window.tavern_events || parentWin.tavern_events;
      if (thEventOn && thEvents?.[thKey]) {
        const handle = thEventOn(thEvents[thKey], handler);
        cleanups.push(() => { try { handle?.stop?.(); } catch (_) {} });
      }
    };

    bindOne(eventTypes?.WORLD_INFO_ACTIVATED || 'world_info_activated', 'WORLD_INFO_ACTIVATED', onWorldInfoActivated);
    bindOne(eventTypes?.CHAT_CHANGED || 'chat_id_changed', 'CHAT_CHANGED', onChatChanged);
    bindOne(eventTypes?.MESSAGE_SENT || 'message_sent', 'MESSAGE_SENT', onInterruptingChatAction);
    bindOne(eventTypes?.USER_MESSAGE_RENDERED || 'user_message_rendered', 'USER_MESSAGE_RENDERED', onInterruptingChatAction);
        bindOne(eventTypes?.MESSAGE_SWIPED || 'message_swiped', 'MESSAGE_SWIPED', onMessageSwiped);
    bindOne(eventTypes?.MESSAGE_DELETED || 'message_deleted', 'MESSAGE_DELETED', onMessageDeleted);
    bindOne(eventTypes?.GENERATION_STARTED || 'generation_started', 'GENERATION_STARTED', onGenerationStarted);
    bindOne(eventTypes?.MESSAGE_RECEIVED || 'message_received', 'MESSAGE_RECEIVED', onMessageReceived);

    parentWin.__xiandaoDestroyHook = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      stopRunWatcher();
      abortCurrentStatusRun('', { silent: true });
      cleanups.forEach(fn => { try { fn(); } catch (_) {} });
    };
  }

    return {
    wbSettings, wbStats, plotStore, PROMPT_MODULES_META, MODULE_PRESETS_META,
    getLastStoryActivatedCount: () => lastStoryActivatedEntries.length,
    getIsStatusRunning: () => isStatusRunning,
    getCurrentInventoryState: () => currentInventoryState,
    getCurrentInventoryBookName: () => currentInventoryBookName,
    getPlacedVehicleItems: () => placedVehicleItems,
    getCurrentNpcList: () => currentNpcList,
    loadNpcFromWorldbook, saveNpcListToWorldbook,
    saveGlobalSettings, getAvailableWorldbookList, refreshWorldbookStats, syncWorldbookActivationMode,
    loadInventoryFromWorldbook, saveInventoryToWorldbook, savePlacedVehicleItemsToWorldbook, pruneAndSyncPlacedVehicleItems,
    cloneDefaultStatusPrompts, cloneDefaultDisassemblePrompts, savePlotStore,
    getActivePreset, getModulePrompts, setModulePrompts, resetModulePrompts, parseImportedPresetJson,
    abortCurrentStatusRun, runStatusBarUpdate,
    getCurrentChatId: () => getCurrentChatIdentifier(getSTContext()),
    getCurrentChatId: () => getCurrentChatIdentifier(getSTContext()),
    detectCurrentVehicleLevel, buildDisassembleMessages, parseDisassembleResult,
    buildGachaMessages, parseGachaResult,
    bindTavernEventListeners
  };

}
