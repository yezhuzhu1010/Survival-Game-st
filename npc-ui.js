export function createNpcUIModule({
  $container,
  $parent,
  $modalOverlay,
  escapeHtml,
  notify,
  NPC_ENTRY_NAME,
  getCurrentNpcList,
  getCurrentInventoryBookName,
  loadNpcFromWorldbook,
  saveNpcListToWorldbook,
  getActiveModalState,
  setActiveModalState,
  closeXdModal
}) {
  let npcSearchKeyword = '';

  function renderNpcView() {
    const list = Array.isArray(getCurrentNpcList()) ? getCurrentNpcList() : [];
    const bookName = getCurrentInventoryBookName() || '未检测';
    const kw = npcSearchKeyword.trim().toLowerCase();

    $container.find('#xd-npc-book-label').text(`同步世界书：${bookName}`);
    $container.find('#xd-npc-count-badge').text(`共 ${list.length} 人`);
    $container.find('#xd-npc-search-clear').toggleClass('visible', Boolean(kw));

    const $listBox = $container.find('#xd-npc-list');
    if (!$listBox.length) return;

    const indexed = list.map((item, idx) => ({ item, idx }));
    const filtered = kw
      ? indexed.filter(({ item }) => {
          const hay = `${item.name} ${item.background} ${item.personality} ${item.relation} ${item.willingness}`.toLowerCase();
          return hay.includes(kw);
        })
      : indexed;

    if (list.length === 0) {
      $listBox.html(`
        <div class="xd-npc-empty">
          <div class="xd-npc-empty-icon">👥</div>
          <div>暂无已记录的人物</div>
          <div class="xd-npc-empty-sub">AI 状态栏输出 &lt;other_players_status&gt; 后会自动收录，也可点击右上角「＋ 添加」手动录入</div>
        </div>
      `);
      return;
    }

    if (filtered.length === 0) {
      $listBox.html(`
        <div class="xd-npc-empty">
          <div class="xd-npc-empty-icon">🔍</div>
          <div>未找到包含「${escapeHtml(npcSearchKeyword)}」的人物</div>
        </div>
      `);
      return;
    }

    const html = filtered.map(({ item, idx }) => `
      <div class="xd-npc-card" data-npc-idx="${idx}">
        <div class="xd-npc-card-head">
          <span class="xd-npc-name">${escapeHtml(item.name)}</span>
          <div class="xd-npc-actions">
            <button type="button" class="xd-npc-icon-btn edit" data-npc-idx="${idx}" title="编辑人物信息">✏️</button>
            <button type="button" class="xd-npc-icon-btn del" data-npc-idx="${idx}" title="删除人物">🗑️</button>
          </div>
        </div>
        <div class="xd-npc-tags">
          <span class="xd-npc-tag rel" title="关系倾向"><strong>关系</strong> ${escapeHtml(item.relation || '未知')}</span>
          <span class="xd-npc-tag will" title="发展意愿"><strong>意愿</strong> ${escapeHtml(item.willingness || '未知')}</span>
        </div>
        <div class="xd-npc-details">
          <div class="xd-npc-row"><span class="xd-npc-field-label">背景</span><span class="xd-npc-field-val">${escapeHtml(item.background || '未知')}</span></div>
          <div class="xd-npc-row"><span class="xd-npc-field-label">性格</span><span class="xd-npc-field-val">${escapeHtml(item.personality || '未知')}</span></div>
        </div>
      </div>
    `).join('');

    $listBox.html(html);
  }

  function openNpcEditModal(editIdx = -1) {
    const list = Array.isArray(getCurrentNpcList()) ? getCurrentNpcList() : [];
    const isEdit = editIdx >= 0 && Boolean(list[editIdx]);
    const target = isEdit
      ? list[editIdx]
      : { name: '', background: '', personality: '', relation: '', willingness: '' };

    setActiveModalState({ type: 'npc_edit', editIdx: isEdit ? editIdx : -1 });

    $modalOverlay.html(`
      <div class="xd-modal-card xd-npc-modal">
        <div class="xd-modal-header">
          <span>${isEdit ? `✏️ 编辑人物 · ${escapeHtml(target.name)}` : '＋ 手动添加人物'}</span>
          <button type="button" class="xd-modal-close" id="xd-npc-modal-close">×</button>
        </div>
        <div class="xd-modal-body xd-npc-form">
          <div class="xd-npc-form-row">
            <label>姓名 / 代号 <span style="color:#c94a4a;">*</span></label>
            <input type="text" class="set-input" id="xd-npc-input-name" value="${escapeHtml(target.name)}" placeholder="输入人物姓名或代号..." />
          </div>
          <div class="xd-npc-form-row">
            <label>关系倾向</label>
            <input type="text" class="set-input" id="xd-npc-input-relation" value="${escapeHtml(target.relation)}" placeholder="例如：警惕观望、友善合作、敌对..." />
          </div>
          <div class="xd-npc-form-row">
            <label>发展意愿</label>
            <input type="text" class="set-input" id="xd-npc-input-willingness" value="${escapeHtml(target.willingness)}" placeholder="例如：愿意交换物资、想拉拢入伙..." />
          </div>
          <div class="xd-npc-form-row">
            <label>背景故事</label>
            <textarea class="set-input" id="xd-npc-input-background" rows="2" placeholder="末日前身份、组织背景、关键经历...">${escapeHtml(target.background)}</textarea>
          </div>
          <div class="xd-npc-form-row">
            <label>性格表现</label>
            <textarea class="set-input" id="xd-npc-input-personality" rows="2" placeholder="性格与行事风格...">${escapeHtml(target.personality)}</textarea>
          </div>
        </div>
        <div class="xd-modal-footer">
          <button type="button" class="set-btn secondary" id="xd-npc-modal-cancel" style="flex:1;">取消</button>
          <button type="button" class="set-btn" id="xd-npc-modal-save" style="flex:1;">💾 保存并同步</button>
        </div>
      </div>
    `).addClass('open');

    $modalOverlay.find('#xd-npc-modal-close, #xd-npc-modal-cancel').on('click', closeXdModal);
    $modalOverlay.find('#xd-npc-modal-save').on('click', async () => {
      const name = String($modalOverlay.find('#xd-npc-input-name').val() || '').trim();
      if (!name) {
        notify('warning', '请先填写人物姓名或代号', '末日 · 人物');
        return;
      }

      const nextItem = {
        name,
        background: String($modalOverlay.find('#xd-npc-input-background').val() || '').trim() || '未知',
        personality: String($modalOverlay.find('#xd-npc-input-personality').val() || '').trim() || '未知',
        relation: String($modalOverlay.find('#xd-npc-input-relation').val() || '').trim() || '未知',
        willingness: String($modalOverlay.find('#xd-npc-input-willingness').val() || '').trim() || '未知'
      };

      const curList = (Array.isArray(getCurrentNpcList()) ? getCurrentNpcList() : []).map(it => ({ ...it }));
      const state = getActiveModalState();
      const idx = state?.type === 'npc_edit' ? state.editIdx : -1;

      if (idx >= 0 && idx < curList.length) {
        const dupIdx = curList.findIndex((it, i) => i !== idx && it.name === name);
        if (dupIdx >= 0) {
          notify('warning', `已存在名为「${name}」的人物，请勿重名`, '末日 · 人物');
          return;
        }
        curList[idx] = nextItem;
      } else {
        const existingIdx = curList.findIndex(it => it.name === name);
        if (existingIdx >= 0) curList[existingIdx] = nextItem;
        else curList.push(nextItem);
      }

      const $btn = $modalOverlay.find('#xd-npc-modal-save').prop('disabled', true).text('同步中...');
      try {
        await saveNpcListToWorldbook(curList);
        closeXdModal();
        notify('success', `已保存「${name}」并同步至世界书「${NPC_ENTRY_NAME}」`, '末日 · 人物');
      } catch (err) {
        $btn.prop('disabled', false).text('💾 保存并同步');
        notify('error', `同步世界书失败：${err?.message || err}`, '末日 · 人物');
      }
    });
  }

  function openNpcDeleteConfirmModal(delIdx) {
    const list = Array.isArray(getCurrentNpcList()) ? getCurrentNpcList() : [];
    const target = list[delIdx];
    if (!target) return;

    setActiveModalState({ type: 'npc_delete', delIdx });

    $modalOverlay.html(`
      <div class="xd-modal-card xd-npc-modal">
        <div class="xd-modal-header">
          <span>🗑️ 删除人物确认</span>
          <button type="button" class="xd-modal-close" id="xd-npc-del-close">×</button>
        </div>
        <div class="xd-modal-body" style="padding:12px 14px; font-size:12.5px; color:#4b3d33; line-height:1.6;">
          确定要删除人物 <strong>「${escapeHtml(target.name)}」</strong> 吗？<br/>
          删除后会立即从世界书「${escapeHtml(NPC_ENTRY_NAME)}」中同步移除。
        </div>
        <div class="xd-modal-footer">
          <button type="button" class="set-btn secondary" id="xd-npc-del-cancel" style="flex:1;">取消</button>
          <button type="button" class="set-btn xd-npc-danger-btn" id="xd-npc-del-confirm" style="flex:1;">确认删除</button>
        </div>
      </div>
    `).addClass('open');

    $modalOverlay.find('#xd-npc-del-close, #xd-npc-del-cancel').on('click', closeXdModal);
    $modalOverlay.find('#xd-npc-del-confirm').on('click', async () => {
      const curList = (Array.isArray(getCurrentNpcList()) ? getCurrentNpcList() : []).map(it => ({ ...it }));
      if (delIdx < 0 || delIdx >= curList.length) {
        closeXdModal();
        return;
      }
      const removedName = curList[delIdx].name;
      curList.splice(delIdx, 1);

      const $btn = $modalOverlay.find('#xd-npc-del-confirm').prop('disabled', true).text('删除中...');
      try {
        await saveNpcListToWorldbook(curList);
        closeXdModal();
        notify('success', `已删除「${removedName}」并同步世界书`, '末日 · 人物');
      } catch (err) {
        $btn.prop('disabled', false).text('确认删除');
        notify('error', `删除同步失败：${err?.message || err}`, '末日 · 人物');
      }
    });
  }

  // 事件绑定
  $container.find('#xd-npc-search-input').on('input', function () {
    npcSearchKeyword = String($parent(this).val() || '');
    renderNpcView();
  });

  $container.find('#xd-npc-search-clear').on('click', () => {
    npcSearchKeyword = '';
    $container.find('#xd-npc-search-input').val('');
    renderNpcView();
  });

  $container.find('#xd-npc-add-btn').on('click', () => openNpcEditModal(-1));

  $container.find('#xd-npc-refresh-btn').on('click', async () => {
    try {
      await loadNpcFromWorldbook();
      notify('success', '已从世界书重新同步人物面板', '末日 · 人物');
    } catch (err) {
      notify('error', `刷新人物失败：${err?.message || err}`, '末日 · 人物');
    }
  });

  $container.find('#xd-npc-list').on('click', '.xd-npc-icon-btn.edit', function (e) {
    e.stopPropagation();
    const idx = Number($parent(this).data('npc-idx'));
    if (Number.isFinite(idx)) openNpcEditModal(idx);
  });

  $container.find('#xd-npc-list').on('click', '.xd-npc-icon-btn.del', function (e) {
    e.stopPropagation();
    const idx = Number($parent(this).data('npc-idx'));
    if (Number.isFinite(idx)) openNpcDeleteConfirmModal(idx);
  });

  return { renderNpcView };
}
