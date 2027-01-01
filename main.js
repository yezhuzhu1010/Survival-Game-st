import { WORKBENCH_LEVELS } from './recipes.js';
import {
  ACTIVATION_KEYWORD,
  BLOCK_KEYWORD,
  DISASSEMBLE_ACTIVATION_KEYWORD,
  DISASSEMBLE_BLOCK_KEYWORD,
  GACHA_ACTIVATION_KEYWORD,
  GACHA_BLOCK_KEYWORD,
  NATIVE_MARKER_META,
  DEFAULT_USER_REQUEST_TEXT,
  createNativeMarkerItem,
  DEFAULT_PROMPTS_PRESETS
} from './presets.js';
import { getWidgetCss } from './styles.js';
import { getWidgetHtml } from './template.js';
import { createApiModule } from './api.js';
import { createInventoryUtils } from './inventory-utils.js';
import { createCoreEngine } from './core.js';
import { createInventoryUIModule } from './inventory-ui.js';
import { createWorkbenchModule } from './workbench.js';
import { createCookingModule } from './cooking.js';
import { createGachaModule } from './gacha.js';
import { createPlotUIModule } from './plot-ui.js';
import { createSettingsModule } from './settings.js';
import { createModulePresetsUIModule } from './module-presets-ui.js';
import { createNpcUIModule } from './npc-ui.js';

(function () {
  const parentWin = window.parent;
  const parentDoc = window.parent.document;
  const $parent = window.parent.$;

  // 1. 基础常量配置
  const CONTAINER_ID = 'xiandao-widget';
  const STYLE_ID = 'xiandao-style';
  const BG_IMG_URL = 'https://img.baibai.cv/f/dVDwfQ/file_00000000e110920e81a07672b9b6a8a1.png';
  const LOGO_IMG_URL = 'https://img.baibai.cv/f/jbdnSX/1000159778.png';
  const GLOBAL_STORAGE_KEY = 'xiandao_global_v1';
  const EXT_STORAGE_KEY = 'xiandao_ext_v1';
  const PLOT_PRESETS_STORAGE_KEY = 'xiandao_plot_presets_v2';
  const INVENTORY_SNAPSHOT_KEY = 'xiandao_inv_snapshots_v1';
  const INVENTORY_ENTRY_NAME = 'XD物资储备';
  const VEHICLE_ITEMS_ENTRY_NAME = '载具用品';
  const NPC_ENTRY_NAME = 'NPC面板';
  const STATUS_START_TAG = '<!--XD_STATUS_START-->';
  const STATUS_END_TAG = '<!--XD_STATUS_END-->';

  const INVENTORY_CATEGORIES = [
    { key: 'Food', label: '食物', icon: '🍞' },
    { key: 'Medicine', label: '药品', icon: '💊' },
    { key: 'Materials', label: '材料', icon: '🧱' },
    { key: 'Tools', label: '车载', icon: '🚗' },
    { key: 'Equipment', label: '武器防具', icon: '⚔️' },
    { key: 'Blueprints', label: '图纸', icon: '📐' },
    { key: 'Recipes', label: '食谱', icon: '🍳' },
    { key: 'SpecialItems', label: '特殊物品', icon: '✨' }
  ];

  const stApiConfig = {
    useTavernApi: true, url: 'https://api.openai.com/v1', key: '', model: 'gpt-4o-mini',
    temperature: 1, maxTokens: 65535, timeout: 180000, stream: false, reasoningEffort: '', excludeParams: []
  };
  const panelSizeConfig = { width: 390, height: 600 };

  // 2. 基础工具与清理
  function notify(type, msg, title = '末日') {
    const t = typeof toastr !== 'undefined' ? toastr : parentWin.toastr;
    if (t && typeof t[type] === 'function') t[type](msg, title);
    else console.log(`[${title}][${type}]`, msg);
  }

  function getSTContext() {
    try {
      if (typeof parentWin.SillyTavern?.getContext === 'function') return parentWin.SillyTavern.getContext();
      if (typeof window.SillyTavern?.getContext === 'function') return window.SillyTavern.getContext();
      return parentWin.SillyTavern || window.SillyTavern || null;
    } catch (_) { return null; }
  }

  function resolveTHFn(fnName) {
    if (typeof window[fnName] === 'function') return window[fnName];
    if (typeof window.TavernHelper?.[fnName] === 'function') return window.TavernHelper[fnName];
    if (typeof parentWin.TavernHelper?.[fnName] === 'function') return parentWin.TavernHelper[fnName];
    if (typeof parentWin[fnName] === 'function') return parentWin[fnName];
    return null;
  }

  function escapeHtml(unsafe) {
    return String(unsafe ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#039;');
  }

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

  // 3. 初始化底层引擎（API + 物资计算 + 核心引擎）
  const { fetchModelListViaProxy, callAIMessages } = createApiModule({ getSTContext, resolveTHFn, notify, stApiConfig });
  const invUtils = createInventoryUtils({ INVENTORY_CATEGORIES });

  let renderInventoryView = () => {};
  let renderWorkbenchView = () => {};
  let renderGachaView = () => {};
  let renderNpcView = () => {};
  let updateRunButtonUI = () => {};
  let updateWorldbookStatsUI = () => {};
  let showAbortBubble = () => {};
  let hideAbortBubble = () => {};

  const core = createCoreEngine({
    parentWin, getSTContext, resolveTHFn, notify, callAIMessages, stApiConfig, panelSizeConfig,
    GLOBAL_STORAGE_KEY, EXT_STORAGE_KEY, PLOT_PRESETS_STORAGE_KEY, INVENTORY_SNAPSHOT_KEY,
    INVENTORY_ENTRY_NAME, VEHICLE_ITEMS_ENTRY_NAME, NPC_ENTRY_NAME, STATUS_START_TAG, STATUS_END_TAG, INVENTORY_CATEGORIES,
    ACTIVATION_KEYWORD, BLOCK_KEYWORD, DISASSEMBLE_ACTIVATION_KEYWORD, DISASSEMBLE_BLOCK_KEYWORD,
    GACHA_ACTIVATION_KEYWORD, GACHA_BLOCK_KEYWORD,
    NATIVE_MARKER_META, DEFAULT_USER_REQUEST_TEXT, createNativeMarkerItem, DEFAULT_PROMPTS_PRESETS,
    invUtils,
    uiCallbacks: {
      onWorldbookStatsUpdated: () => updateWorldbookStatsUI(),
      onInventoryUpdated: () => { renderInventoryView(); renderGachaView(); },
      onNpcUpdated: () => { renderNpcView(); },
      onRunStateChanged: () => updateRunButtonUI(),
      onShowAbortBubble: () => showAbortBubble(),
      onHideAbortBubble: () => hideAbortBubble()
    }
  });

  // 4. 挂载 CSS 与 HTML 骨架
  $parent('head').append(`<style id="${STYLE_ID}">${getWidgetCss({ CONTAINER_ID, LOGO_IMG_URL, BG_IMG_URL, panelSizeConfig })}</style>`);
  $parent('body').append(getWidgetHtml({
    CONTAINER_ID, escapeHtml, ACTIVATION_KEYWORD, BLOCK_KEYWORD,
        DISASSEMBLE_ACTIVATION_KEYWORD, DISASSEMBLE_BLOCK_KEYWORD,
    GACHA_ACTIVATION_KEYWORD, GACHA_BLOCK_KEYWORD,
    INVENTORY_ENTRY_NAME, VEHICLE_ITEMS_ENTRY_NAME, panelSizeConfig
  }));


  const $container = $parent(`#${CONTAINER_ID}`);
  const $panel = $container.find('#xd-main-panel');
  const $triggerBtn = $container.find('.xd-trigger-btn');
  const $sidebarDock = $container.find('#xd-sidebar-dock');
  const $abortBubble = $container.find('#xd-abort-bubble');
  const $modalOverlay = $container.find('#xd-modal-overlay');

  let activeModalState = null;
  function closeXdModal() { activeModalState = null; $modalOverlay.removeClass('open').empty(); }
    $modalOverlay.on('click', (e) => { if (e.target === $modalOverlay[0] && activeModalState?.type !== 'gacha_result') closeXdModal(); });

  function closeModelDropdown() {
    $container.find('#xd-model-dropdown').removeClass('open');
    $container.find('#set-model-toggle-btn').removeClass('open');
  }

  // 5. 状态气泡与统计栏更新
  function positionAbortBubble() {
    const $bubble = $container.find('#xd-abort-bubble');
    if (!$bubble.length || !$triggerBtn.length || !$bubble.hasClass('visible')) return;
    const btnRect = $triggerBtn[0].getBoundingClientRect();
    const vw = parentWin.innerWidth || parentDoc.documentElement.clientWidth || 360;
    const vh = parentWin.innerHeight || parentDoc.documentElement.clientHeight || 640;
    const bubbleW = $bubble.outerWidth() || 136, bubbleH = $bubble.outerHeight() || 66, gap = 10, margin = 8;
    let placeOnRight = (btnRect.left + btnRect.width / 2) < vw / 2;
    if (placeOnRight && (btnRect.right + gap + bubbleW > vw - margin) && (btnRect.left - gap - bubbleW >= margin)) placeOnRight = false;
    else if (!placeOnRight && (btnRect.left - gap - bubbleW < margin) && (btnRect.right + gap + bubbleW <= vw - margin)) placeOnRight = true;
    const left = Math.max(margin, Math.min(placeOnRight ? btnRect.right + gap : btnRect.left - gap - bubbleW, vw - bubbleW - margin));
    const top = Math.max(margin, Math.min((btnRect.top + btnRect.height / 2) - bubbleH / 2, vh - bubbleH - margin));
    $bubble.toggleClass('dir-right', placeOnRight).toggleClass('dir-left', !placeOnRight).css({ left: `${Math.round(left)}px`, top: `${Math.round(top)}px` });
  }

  showAbortBubble = () => { $abortBubble.addClass('visible'); positionAbortBubble(); setTimeout(positionAbortBubble, 30); };
  hideAbortBubble = () => { $abortBubble.removeClass('visible'); };
  $abortBubble.on('mousedown touchstart click touchend', (e) => e.stopPropagation());
  $container.find('#xd-abort-bubble-btn').on('click', (e) => { e.stopPropagation(); core.abortCurrentStatusRun('脚本运行中断'); });

  updateRunButtonUI = () => {
    const running = core.getIsStatusRunning();
    const $runBtn = $container.find('#xd-plot-run-btn');
    const $badge = $container.find('#xd-plot-status-dot');
    if (running) { $runBtn.text('⏹ 中断').addClass('running'); $badge.addClass('running').attr('title', '状态栏推演进行中...'); }
    else { $runBtn.text('⚡ 立即更新').removeClass('running'); $badge.removeClass('running').attr('title', core.plotStore.autoTrigger ? '脚本模式已开启' : '脚本模式已关闭'); }
  };

  updateWorldbookStatsUI = () => {
    const cap = core.getLastStoryActivatedCount();
    const s = core.wbStats;
    $container.find('#xd-quick-summary-text').text(`📚 正文${cap} ｜ 激活${s.activationEnabled}/${s.activationTotal} ｜ 屏蔽${s.blockEnabled}/${s.blockTotal}`);
    $container.find('#xd-captured-wb-count').text(cap);
    $container.find('.xd-stat-act-text').text(`共 ${s.activationTotal} 条 · 激活状态 ${s.activationEnabled} 条`);
    $container.find('.xd-stat-blk-text').text(`共 ${s.blockTotal} 条 · 激活状态 ${s.blockEnabled} 条`);
    $container.find('.xd-stat-dis-act-text').text(`共 ${s.disActTotal} 条 · 激活状态 ${s.disActEnabled} 条`);
    $container.find('.xd-stat-dis-blk-text').text(`共 ${s.disBlkTotal} 条 · 激活状态 ${s.disBlkEnabled} 条`);
    $container.find('.xd-stat-gacha-act-text').text(`共 ${s.gachaActTotal} 条 · 激活状态 ${s.gachaActEnabled} 条`);
    $container.find('.xd-stat-gacha-blk-text').text(`共 ${s.gachaBlkTotal} 条 · 激活状态 ${s.gachaBlkEnabled} 条`);
  };

  function updatePresetCollapseSummary() {
    const list = core.getActivePreset().prompts || [];
    const enabledCount = list.filter(i => i && i.enabled !== false).length;
    $container.find('#xd-preset-collapse-summary').text(`📝 预设条目 · 已开 ${enabledCount} / 共 ${list.length} 条`);
  }

  // 6. 挂载四大功能页签模块（一个按钮对应一个独立文件）
  const invUI = createInventoryUIModule({
    $container, $parent, parentDoc, $modalOverlay, escapeHtml, notify,
    INVENTORY_CATEGORIES, WORKBENCH_LEVELS, VEHICLE_ITEMS_ENTRY_NAME,
    roundQty: invUtils.roundQty, formatQty: invUtils.formatQty, cloneInventoryState: invUtils.cloneInventoryState,
    getCurrentInventoryState: core.getCurrentInventoryState, getCurrentInventoryBookName: core.getCurrentInventoryBookName,
    getPlacedVehicleItems: core.getPlacedVehicleItems, loadInventoryFromWorldbook: core.loadInventoryFromWorldbook,
    saveInventoryToWorldbook: core.saveInventoryToWorldbook, savePlacedVehicleItemsToWorldbook: core.savePlacedVehicleItemsToWorldbook,
    getActiveModalState: () => activeModalState, setActiveModalState: (val) => { activeModalState = val; },
    closeXdModal, onInventoryRendered: () => renderWorkbenchView()
  });
  renderInventoryView = invUI.renderInventoryView;
  
  const cookingUI = createCookingModule({
 $container, $parent, $modalOverlay, escapeHtml, notify, INVENTORY_CATEGORIES,
 roundQty: invUtils.roundQty, formatQty: invUtils.formatQty,
 getCurrentInventoryState: core.getCurrentInventoryState,
 getActiveModalState: () => activeModalState, setActiveModalState: (val) => { activeModalState = val; },
 closeXdModal
});
  const wbUI = createWorkbenchModule({
    $container, $parent, $modalOverlay, escapeHtml, notify, WORKBENCH_LEVELS, INVENTORY_CATEGORIES,
    roundQty: invUtils.roundQty, formatQty: invUtils.formatQty, cloneInventoryState: invUtils.cloneInventoryState,
    getCurrentInventoryState: core.getCurrentInventoryState, evaluateBlueprintStatus: invUI.evaluateBlueprintStatus,
    detectCurrentVehicleLevel: core.detectCurrentVehicleLevel, openBlueprintCraftModal: invUI.openBlueprintCraftModal,
    openWorkbenchRecipeModal: invUI.openWorkbenchRecipeModal, 
    renderCookingPane: cookingUI.renderCookingPane,
    loadInventoryFromWorldbook: core.loadInventoryFromWorldbook,
    saveInventoryToWorldbook: core.saveInventoryToWorldbook, pruneAndSyncPlacedVehicleItems: core.pruneAndSyncPlacedVehicleItems,
    buildDisassembleMessages: core.buildDisassembleMessages, callAIMessages, parseDisassembleResult: core.parseDisassembleResult,
    stApiConfig, getActiveModalState: () => activeModalState, setActiveModalState: (val) => { activeModalState = val; }, closeXdModal
  });
  renderWorkbenchView = wbUI.renderWorkbenchView;
  const gachaUI = createGachaModule({
    $container, $parent, parentWin, $modalOverlay, escapeHtml, notify, INVENTORY_CATEGORIES,
    roundQty: invUtils.roundQty, formatQty: invUtils.formatQty, cloneInventoryState: invUtils.cloneInventoryState,
        extractBlueprintInfo: invUtils.extractBlueprintInfo, formatBlueprintRecipe: invUtils.formatBlueprintRecipe,
    getCurrentInventoryState: core.getCurrentInventoryState, getCurrentChatId: core.getCurrentChatId,
    loadInventoryFromWorldbook: core.loadInventoryFromWorldbook, saveInventoryToWorldbook: core.saveInventoryToWorldbook,
    buildGachaMessages: core.buildGachaMessages, callAIMessages, parseGachaResult: core.parseGachaResult,
    stApiConfig, getActiveModalState: () => activeModalState, setActiveModalState: (val) => { activeModalState = val; },
    closeXdModal, onGachaClaimed: () => { renderInventoryView(); renderWorkbenchView(); }
  });
  renderGachaView = gachaUI.renderGachaView;

    const { renderPlotMainView } = createPlotUIModule({
    $container, $parent, parentWin, parentDoc, escapeHtml, notify,
    ACTIVATION_KEYWORD, NATIVE_MARKER_META, PROMPT_MODULES_META: core.PROMPT_MODULES_META,
    plotStore: core.plotStore, wbStats: core.wbStats,
    getActivePreset: core.getActivePreset,
    savePlotStore: core.savePlotStore, cloneDefaultStatusPrompts: core.cloneDefaultStatusPrompts,
    parseImportedPresetJson: core.parseImportedPresetJson,
    updateRunButtonUI, updateWorldbookStatsUI, updatePresetCollapseSummary,
    syncWorldbookActivationMode: core.syncWorldbookActivationMode, refreshWorldbookStats: core.refreshWorldbookStats,
    runStatusBarUpdate: core.runStatusBarUpdate
  });


  const { syncSettingsForm } = createSettingsModule({
    $container, $parent, $panel, escapeHtml, wbSettings: core.wbSettings, stApiConfig, panelSizeConfig,
    getAvailableWorldbookList: core.getAvailableWorldbookList, saveGlobalSettings: core.saveGlobalSettings,
    refreshWorldbookStats: core.refreshWorldbookStats, loadInventoryFromWorldbook: core.loadInventoryFromWorldbook,
    fetchModelListViaProxy, closeModelDropdown, notify
  });
const { resetToSettingsMain } = createModulePresetsUIModule({
    $container, $parent, parentWin, parentDoc, escapeHtml, notify,
    NATIVE_MARKER_META, MODULE_PRESETS_META: core.MODULE_PRESETS_META,
    getModulePrompts: core.getModulePrompts, setModulePrompts: core.setModulePrompts,
    resetModulePrompts: core.resetModulePrompts, savePlotStore: core.savePlotStore,
    parseImportedPresetJson: core.parseImportedPresetJson
  });
  
  const npcUI = createNpcUIModule({
    $container, $parent, $modalOverlay, escapeHtml, notify,
    NPC_ENTRY_NAME,
    getCurrentNpcList: core.getCurrentNpcList,
    getCurrentInventoryBookName: core.getCurrentInventoryBookName,
    loadNpcFromWorldbook: core.loadNpcFromWorldbook,
    saveNpcListToWorldbook: core.saveNpcListToWorldbook,
    getActiveModalState: () => activeModalState,
    setActiveModalState: (val) => { activeModalState = val; },
    closeXdModal
  });
  renderNpcView = npcUI.renderNpcView;
  
  // 7. 侧边栏导航切换
    const viewMap = {
    plot: $container.find('#xd-view-plot'),
    inventory: $container.find('#xd-view-inventory'),
    gacha: $container.find('#xd-view-gacha'),
    workbench: $container.find('#xd-view-workbench'),
    npc: $container.find('#xd-view-npc'),
    settings: $container.find('#xd-view-settings')
  };


  function switchTab(tabKey) {
    const $targetBtn = $container.find(`.xd-nav-btn[data-tab="${tabKey}"]`);
    const isAlreadyActive = $targetBtn.hasClass('active');
    closeModelDropdown(); closeXdModal();
    Object.values(viewMap).forEach($v => $v.addClass('hidden'));
    $container.find('.xd-nav-btn').removeClass('active');

    if (!isAlreadyActive && viewMap[tabKey]) {
      viewMap[tabKey].removeClass('hidden');
      $targetBtn.addClass('active');
      if (tabKey === 'plot') { $container.find('#xd-plot-edit-subview').hide(); $container.find('#xd-plot-main-subview').css('display', 'flex'); renderPlotMainView(); core.refreshWorldbookStats(); }
      else if (tabKey === 'inventory') { core.loadInventoryFromWorldbook(); }
      else if (tabKey === 'gacha') { core.loadInventoryFromWorldbook().then(() => renderGachaView()); }
      else if (tabKey === 'workbench') { core.loadInventoryFromWorldbook().then(() => renderWorkbenchView()); }
      else if (tabKey === 'npc') { core.loadNpcFromWorldbook(); }

      else if (tabKey === 'settings') { resetToSettingsMain(); syncSettingsForm(); core.refreshWorldbookStats(); }

    }
    $sidebarDock.addClass('collapsed');
  }

  $container.find('#xd-sidebar-toggle').on('click', (e) => { e.stopPropagation(); $sidebarDock.toggleClass('collapsed'); });
  $container.find('.xd-nav-btn').on('click', function () { const tab = $parent(this).data('tab'); if (tab) switchTab(tab); });
  $panel.on('click', (e) => {
    if (!$sidebarDock.hasClass('collapsed') && $parent(e.target).closest('#xd-sidebar-dock').length === 0) $sidebarDock.addClass('collapsed');
    if ($parent(e.target).closest('#xd-model-field-row').length === 0) closeModelDropdown();
  });

  // 8. 悬浮球自由拖拽与边界保护
  let isDragging = false, hasMoved = false, startX = 0, startY = 0, initialLeft = 0, initialTop = 0;
  function clampPosition(left, top) {
    const btnW = $container.outerWidth() || 68, btnH = $container.outerHeight() || 68;
    const vw = parentWin.innerWidth || parentDoc.documentElement.clientWidth || 360;
    const vh = parentWin.innerHeight || parentDoc.documentElement.clientHeight || 640;
    return { left: Math.max(6, Math.min(left, vw - btnW - 6)), top: Math.max(6, Math.min(top, vh - btnH - 6)) };
  }
  function enforceBoundaryProtection() {
    const rect = $container[0].getBoundingClientRect();
    const pos = clampPosition(rect.left, rect.top);
    $container.css({ left: pos.left + 'px', top: pos.top + 'px', right: 'auto', bottom: 'auto' });
    positionAbortBubble();
  }

  $triggerBtn.on('mousedown touchstart', (e) => {
    isDragging = true; hasMoved = false;
    const touch = e.originalEvent?.touches ? e.originalEvent.touches[0] : e;
    startX = touch.clientX; startY = touch.clientY;
    const rect = $container[0].getBoundingClientRect();
    initialLeft = rect.left; initialTop = rect.top;
  });
  $parent(parentDoc).on('mousemove.xiandaoWidget touchmove.xiandaoWidget', (e) => {
    if (!isDragging) return;
    const touch = e.originalEvent?.touches ? e.originalEvent.touches[0] : e;
    const dx = touch.clientX - startX, dy = touch.clientY - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) hasMoved = true;
    if (hasMoved) {
      if (e.cancelable) e.preventDefault();
      const pos = clampPosition(initialLeft + dx, initialTop + dy);
      $container.css({ left: pos.left + 'px', top: pos.top + 'px', right: 'auto', bottom: 'auto' });
      positionAbortBubble();
    }
  });
  $parent(parentDoc).on('mouseup.xiandaoWidget touchend.xiandaoWidget', () => { if (isDragging) { isDragging = false; enforceBoundaryProtection(); } });
  $parent(parentWin).on('resize.xiandaoWidget', enforceBoundaryProtection);

  $triggerBtn.on('click touchend', function (e) {
    if (e.type === 'touchend' && hasMoved) return;
    if (e.type === 'touchend') e.preventDefault();
    if (hasMoved) return;
    $container.toggleClass('expanded');
    if ($container.hasClass('expanded')) {
     syncSettingsForm(); renderPlotMainView(); core.refreshWorldbookStats(); core.loadInventoryFromWorldbook(); core.loadNpcFromWorldbook();

    } else {
      closeModelDropdown(); closeXdModal();
    }
  });

  // 9. 启动脚本
  core.bindTavernEventListeners();
  renderPlotMainView();
  core.refreshWorldbookStats();
  core.loadInventoryFromWorldbook();
  core.loadNpcFromWorldbook();
  $(window).on('pagehide unload', () => cleanup());

})();
