export function createSettingsModule({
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
}) {
  let cachedModelList = [];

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

  return {
    syncSettingsForm
  };
}
