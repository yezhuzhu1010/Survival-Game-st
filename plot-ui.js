export function createPlotUIModule({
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
  getPlotPresetViewTarget,
  setPlotPresetViewTarget,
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
}) {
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
    setPlotPresetViewTarget(String($parent(this).attr('data-target') || 'status'));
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
    const isDis = getPlotPresetViewTarget() === 'disassemble';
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

  return {
    renderPlotMainView
  };
}
