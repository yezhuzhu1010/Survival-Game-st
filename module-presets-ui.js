export function createModulePresetsUIModule({
  $container,
  $parent,
  parentWin,
  parentDoc,
  escapeHtml,
  notify,
  NATIVE_MARKER_META,
  MODULE_PRESETS_META,
  getModulePrompts,
  setModulePrompts,
  resetModulePrompts,
  savePlotStore,
  parseImportedPresetJson
}) {
  let currentModuleKey = null;
  let currentEditingItemId = null;

  function getModuleMeta(key) {
    return MODULE_PRESETS_META.find(m => m.key === key) || null;
  }

  function updateSettingsEntryBadge() {
    $container.find('#xd-mod-entry-badge').text(`共 ${MODULE_PRESETS_META.length} 个模块`);
  }

  function showSettingsSubview(viewId) {
    $container.find('#xd-settings-main-subview').hide();
    $container.find('#xd-mod-list-subview').hide();
    $container.find('#xd-mod-detail-subview').hide();
    $container.find('#xd-mod-edit-subview').hide();
    $container.find(`#${viewId}`).css('display', 'flex');
  }

  function resetToSettingsMain() {
    currentModuleKey = null;
    currentEditingItemId = null;
    updateSettingsEntryBadge();
    showSettingsSubview('xd-settings-main-subview');
  }

  function renderModuleListView() {
    const $listBox = $container.find('#xd-mod-list-box');
    if (!MODULE_PRESETS_META.length) {
      $listBox.html(`<div style="font-size:11.5px; color:#6b5c4d; text-align:center; padding:36px 12px;">暂无可配置的功能模块</div>`);
      return;
    }

    const html = MODULE_PRESETS_META.map(meta => {
      const prompts = getModulePrompts(meta.key) || [];
      const total = prompts.length;
      const enabled = prompts.filter(i => i && i.enabled !== false).length;
      return `
        <button type="button" class="xd-mod-card" data-module-key="${escapeHtml(meta.key)}">
          <div class="xd-mod-card-body">
            <div class="xd-mod-card-top">
              <span class="xd-mod-card-title">${escapeHtml(meta.title)}</span>
              <span class="xd-mod-card-badge">${enabled}/${total} 启用</span>
            </div>
            <div class="xd-mod-card-desc">${escapeHtml(meta.desc || '')}</div>
          </div>
          <span class="xd-mod-arrow">›</span>
        </button>
      `;
    }).join('');

    $listBox.html(html);
  }

  function renderModuleDetailList() {
    const meta = getModuleMeta(currentModuleKey);
    if (!meta) return;
    $container.find('#xd-mod-detail-title').text(meta.title);

    const list = getModulePrompts(meta.key) || [];
    const $listBox = $container.find('#xd-mod-prompt-list');

    if (list.length === 0) {
      $listBox.html(`<div style="font-size:11.5px; color:#6b5c4d; text-align:center; padding:36px 12px;">当前模块暂无条目，点击上方「+ 添加」或「↺ 恢复默认」</div>`);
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
            <button type="button" class="xd-prompt-icon-btn xd-mod-item-edit-btn" data-id="${escapeHtml(item.id)}" title="编辑条目">✎</button>
            <button type="button" class="xd-prompt-icon-btn del-btn xd-mod-item-del-btn" data-id="${escapeHtml(item.id)}" title="删除条目">🗑</button>
            ${badgesHtml}
            <span class="xd-prompt-name" title="${escapeHtml(itemTitleAttr)}">${escapeHtml(item.name)}</span>
          </div>
          <div class="xd-prompt-right">
            <label class="xd-toggle" title="启用/禁用该条目">
              <input type="checkbox" class="xd-mod-item-toggle" data-id="${escapeHtml(item.id)}" ${isEnabled ? 'checked' : ''} />
              <span class="xd-toggle-slider"></span>
            </label>
            <span class="xd-prompt-drag-handle" title="长按上下拖拽排序">☰</span>
          </div>
        </div>
      `;
    });

    $listBox.html(htmlStr);
  }

  function syncModEditDepthRowVisibility() {
    const isDepthMode = String($container.find('#xd-mod-edit-inj-pos').val()) === '1';
    $container.find('#xd-mod-edit-depth-row').css('display', isDepthMode ? 'flex' : 'none');
  }

  function openModuleItemEditor(itemId) {
    const meta = getModuleMeta(currentModuleKey);
    if (!meta) return;
    const list = getModulePrompts(meta.key) || [];
    const target = list.find(i => String(i.id) === String(itemId));
    if (!target) return;

    currentEditingItemId = String(target.id);
    const isMarker = Boolean(target.isMarker || target.marker);
    const mkType = target.markerType || target.identifier;

    $container.find('#xd-mod-edit-name').val(target.name || '');
    $container.find('#xd-mod-edit-role').val(target.role || 'system');

    if (isMarker) {
      const mkMeta = NATIVE_MARKER_META[mkType];
      $container.find('#xd-mod-edit-view-title').text(`占位符配置 · ${target.name}`);
      $container.find('#xd-mod-edit-marker-id').text(`Identifier: ${target.identifier || mkType || 'unknown'}`);
      $container.find('#xd-mod-edit-marker-desc').text(
        mkMeta ? mkMeta.desc : `酒馆导入占位符 (${target.identifier || mkType})：该条目为系统占位符，将在模块对应位置保留其开关状态与排序。`
      );
      $container.find('#xd-mod-edit-role-box').toggle(mkType !== 'chatHistory');
      $container.find('#xd-mod-edit-injection-box').hide();
      $container.find('#xd-mod-edit-marker-info').show();
      $container.find('#xd-mod-edit-macros-box').hide();
      $container.find('#xd-mod-edit-content-box').hide();
    } else {
      $container.find('#xd-mod-edit-view-title').text(`编辑条目 · ${meta.title}`);
      $container.find('#xd-mod-edit-role-box').show();
      $container.find('#xd-mod-edit-injection-box').show();
      $container.find('#xd-mod-edit-inj-pos').val(Number(target.injection_position) === 1 ? '1' : '0');
      $container.find('#xd-mod-edit-inj-depth').val(Number.isFinite(Number(target.injection_depth)) ? Math.max(0, Math.floor(Number(target.injection_depth))) : 4);
      $container.find('#xd-mod-edit-inj-order').val(Number.isFinite(Number(target.injection_order)) ? Number(target.injection_order) : 100);
      syncModEditDepthRowVisibility();

      $container.find('#xd-mod-edit-marker-info').hide();
      $container.find('#xd-mod-edit-macros-box').show();
      $container.find('#xd-mod-edit-content-box').show();
      $container.find('#xd-mod-edit-content').val(target.content || '');

      const macros = meta.macros || [];
      $container.find('#xd-mod-edit-macros-list').html(
        macros.map(m => `<span class="xd-macro-chip xd-mod-macro-chip" data-macro="${escapeHtml(m)}">${escapeHtml(m)}</span>`).join('')
      );
    }

    showSettingsSubview('xd-mod-edit-subview');
  }

  // 入口与导航切换
  $container.find('#set-open-module-presets-btn').on('click', () => {
    renderModuleListView();
    showSettingsSubview('xd-mod-list-subview');
  });

  $container.find('#xd-mod-back-settings-btn').on('click', () => {
    resetToSettingsMain();
  });

  $container.on('click', '.xd-mod-card', function () {
    const key = String($parent(this).attr('data-module-key') || '');
    if (!getModuleMeta(key)) return;
    currentModuleKey = key;
    renderModuleDetailList();
    showSettingsSubview('xd-mod-detail-subview');
  });

  $container.find('#xd-mod-back-list-btn').on('click', () => {
    currentModuleKey = null;
    currentEditingItemId = null;
    renderModuleListView();
    showSettingsSubview('xd-mod-list-subview');
  });

  // 详情页 4 个工具按钮：添加 / 恢复默认 / 导入 / 导出
  $container.find('#xd-mod-item-add-btn').on('click', () => {
    const meta = getModuleMeta(currentModuleKey);
    if (!meta) return;
    const list = getModulePrompts(meta.key);
    const uid = `mod_${meta.key}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    list.unshift({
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
    renderModuleDetailList();
    notify('success', '已在列表顶部添加新条目');
  });

  $container.find('#xd-mod-reset-btn').on('click', () => {
    const meta = getModuleMeta(currentModuleKey);
    if (!meta) return;
    if (!parentWin.confirm(`确定要将「${meta.title}」的所有条目恢复为内置默认预设吗？`)) return;
    resetModulePrompts(meta.key);
    renderModuleDetailList();
    notify('success', `已恢复「${meta.title}」默认预设`);
  });

  $container.find('#xd-mod-import-btn').on('click', () => {
    if (!currentModuleKey) return;
    $container.find('#xd-mod-import-file').val('').click();
  });

  $container.find('#xd-mod-import-file').on('change', function (e) {
    const meta = getModuleMeta(currentModuleKey);
    const file = e.target.files && e.target.files[0];
    if (!meta || !file) return;
    const baseName = file.name.replace(/\.json$/i, '');
    const reader = new FileReader();
    reader.onload = function (evt) {
      try {
        const parsed = JSON.parse(evt.target.result);
        const imported = parseImportedPresetJson(parsed, baseName);
        if (!parentWin.confirm(`确定要用「${imported.name}」（共 ${imported.prompts.length} 条）覆盖当前「${meta.title}」的提示词吗？`)) return;
        setModulePrompts(meta.key, imported.prompts);
        renderModuleDetailList();
        notify('success', `已导入至「${meta.title}」（共 ${imported.prompts.length} 条）`);
      } catch (err) {
        notify('error', `导入失败：${err.message}`);
      }
    };
    reader.readAsText(file);
  });

  $container.find('#xd-mod-export-btn').on('click', () => {
    const meta = getModuleMeta(currentModuleKey);
    if (!meta) return;
    const prompts = getModulePrompts(meta.key) || [];
    const cleanName = meta.title.replace(/[^\u4e00-\u9fa5a-zA-Z0-9_-]/g, '') || meta.key;
    const payload = {
      format: 'xiandao_preset_v5',
      name: meta.title,
      moduleKey: meta.key,
      exportTime: new Date().toISOString(),
      prompts
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = parentDoc.createElement('a');
    a.href = url;
    a.download = `末日模块预设_${cleanName}.json`;
    parentDoc.body.appendChild(a);
    a.click();
    parentDoc.body.removeChild(a);
    URL.revokeObjectURL(url);
  });

  // 条目操作：开关 / 删除 / 编辑
  $container.on('change', '#xd-mod-prompt-list .xd-mod-item-toggle', function (e) {
    e.stopPropagation();
    if (!currentModuleKey) return;
    const id = String($parent(this).attr('data-id') ?? '');
    const checked = $parent(this).is(':checked');
    const list = getModulePrompts(currentModuleKey);
    const target = list.find(i => String(i.id) === id);
    if (target) {
      target.enabled = checked;
      savePlotStore();
      $parent(this).closest('.xd-prompt-item-row').toggleClass('disabled-row', !checked);
    }
  });

  $container.on('click', '#xd-mod-prompt-list .xd-mod-item-del-btn', function (e) {
    e.stopPropagation();
    if (!currentModuleKey) return;
    const id = String($parent(this).attr('data-id') ?? '');
    const list = getModulePrompts(currentModuleKey);
    const target = list.find(i => String(i.id) === id);
    if (!target) return;
    if (!parentWin.confirm(`确定要删除条目「${target.name}」吗？`)) return;
    setModulePrompts(currentModuleKey, list.filter(i => String(i.id) !== id));
    renderModuleDetailList();
  });

  $container.on('click', '#xd-mod-prompt-list .xd-mod-item-edit-btn', function (e) {
    e.stopPropagation();
    openModuleItemEditor(String($parent(this).attr('data-id') ?? ''));
  });

  // 编辑子页事件
  $container.find('#xd-mod-edit-inj-pos').on('change', syncModEditDepthRowVisibility);

  $container.find('#xd-mod-edit-back-btn, #xd-mod-edit-cancel-btn').on('click', () => {
    currentEditingItemId = null;
    showSettingsSubview('xd-mod-detail-subview');
  });

  $container.on('click', '#xd-mod-edit-subview .xd-mod-macro-chip', function () {
    const macro = $parent(this).attr('data-macro');
    if (!macro) return;
    const $textarea = $container.find('#xd-mod-edit-content');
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

  $container.find('#xd-mod-edit-save-btn').on('click', () => {
    if (!currentModuleKey || !currentEditingItemId) return;
    const list = getModulePrompts(currentModuleKey);
    const target = list.find(i => String(i.id) === String(currentEditingItemId));
    if (!target) return;

    const newName = $container.find('#xd-mod-edit-name').val().trim();
    if (!newName) {
      notify('warning', '条目名称不能为空');
      return;
    }

    const isMarker = Boolean(target.isMarker || target.marker);
    target.name = newName;
    if (!isMarker || (target.markerType || target.identifier) !== 'chatHistory') {
      target.role = $container.find('#xd-mod-edit-role').val();
    }
    if (!isMarker) {
      target.content = $container.find('#xd-mod-edit-content').val();
      const injPos = Number($container.find('#xd-mod-edit-inj-pos').val()) === 1 ? 1 : 0;
      const rawDepth = Number($container.find('#xd-mod-edit-inj-depth').val());
      const rawOrder = Number($container.find('#xd-mod-edit-inj-order').val());
      target.injection_position = injPos;
      target.injection_depth = Number.isFinite(rawDepth) ? Math.max(0, Math.floor(rawDepth)) : 4;
      target.injection_order = Number.isFinite(rawOrder) ? rawOrder : 100;
    }

    savePlotStore();
    renderModuleDetailList();
    currentEditingItemId = null;
    showSettingsSubview('xd-mod-detail-subview');
    notify('success', '条目已保存');
  });

  // 条目长按上下拖拽排序
  let isModDragging = false;
  let modDragEl = null;
  let modDragPointerId = null;
  let modStartY = 0;
  let $modPlaceholderLine = null;

  $container.on('pointerdown', '#xd-mod-prompt-list .xd-prompt-item-row', function (e) {
    if ($parent(e.target).closest('button, input, select, label').length > 0) return;
    const origEvt = e.originalEvent || e;
    isModDragging = false;
    modDragEl = this;
    modDragPointerId = origEvt.pointerId;
    modStartY = origEvt.clientY;
    if (this.setPointerCapture && origEvt.pointerId !== undefined) {
      try { this.setPointerCapture(origEvt.pointerId); } catch (_) {}
    }
  });

  $container.on('pointermove', '#xd-mod-prompt-list .xd-prompt-item-row', function (e) {
    const origEvt = e.originalEvent || e;
    if (!modDragEl || origEvt.pointerId !== modDragPointerId) return;
    if (Math.abs(origEvt.clientY - modStartY) > 6 && !isModDragging) {
      isModDragging = true;
      $parent(modDragEl).addClass('dragging-row');
      if (!$modPlaceholderLine) {
        $modPlaceholderLine = $parent('<div style="height:3px; background:#d4a853; border-radius:2px; margin:2px 0;"></div>');
      }
    }
    if (!isModDragging) return;
    e.preventDefault();

    const listEl = $container.find('#xd-mod-prompt-list')[0];
    const siblings = [...listEl.querySelectorAll('.xd-prompt-item-row:not(.dragging-row)')];
    let inserted = false;
    for (const sib of siblings) {
      const rect = sib.getBoundingClientRect();
      if (origEvt.clientY < rect.top + rect.height / 2) {
        $modPlaceholderLine.insertBefore(sib);
        inserted = true;
        break;
      }
    }
    if (!inserted && siblings.length > 0) {
      $modPlaceholderLine.insertAfter(siblings[siblings.length - 1]);
    }
  });

  $container.on('pointerup pointercancel', '#xd-mod-prompt-list .xd-prompt-item-row', function (e) {
    const origEvt = e.originalEvent || e;
    if (!modDragEl || origEvt.pointerId !== modDragPointerId) return;
    const $row = $parent(modDragEl).removeClass('dragging-row');
    if (isModDragging && $modPlaceholderLine && $modPlaceholderLine.parent().length > 0 && currentModuleKey) {
      $row.insertBefore($modPlaceholderLine);
      $modPlaceholderLine.remove();

      const list = getModulePrompts(currentModuleKey);
      const idMap = new Map(list.map(item => [String(item.id), item]));
      const reordered = [];
      $container.find('#xd-mod-prompt-list .xd-prompt-item-row').each(function () {
        const id = String($parent(this).attr('data-id') ?? '');
        if (idMap.has(id)) reordered.push(idMap.get(id));
      });
      if (reordered.length === list.length) {
        setModulePrompts(currentModuleKey, reordered);
      }
    }
    isModDragging = false;
    modDragEl = null;
    modDragPointerId = null;
    if ($modPlaceholderLine) {
      $modPlaceholderLine.remove();
      $modPlaceholderLine = null;
    }
  });

  updateSettingsEntryBadge();

  return {
    resetToSettingsMain
  };
}
