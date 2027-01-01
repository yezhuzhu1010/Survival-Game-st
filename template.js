export function getWidgetHtml({
  CONTAINER_ID,
  escapeHtml,
  ACTIVATION_KEYWORD,
  BLOCK_KEYWORD,
  DISASSEMBLE_ACTIVATION_KEYWORD,
  DISASSEMBLE_BLOCK_KEYWORD,
  GACHA_ACTIVATION_KEYWORD,
  GACHA_BLOCK_KEYWORD,
  INVENTORY_ENTRY_NAME,
  VEHICLE_ITEMS_ENTRY_NAME,
  panelSizeConfig
}) {
  return `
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
            <button class="xd-nav-btn" data-tab="gacha">
              <span class="xd-nav-icon">🎁</span><span>扭蛋机</span>
            </button>
            <button class="xd-nav-btn" data-tab="workbench">
              <span class="xd-nav-icon">🔨</span><span>工作台</span>
            </button>
            <button class="xd-nav-btn" data-tab="npc">
              <span class="xd-nav-icon">👥</span><span>人物</span>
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

<!-- 视图2.2：扭蛋机（透出脚本最底层默认背景） -->
          <div class="xd-view-layer hidden" id="xd-view-gacha">
            <div class="xd-gacha-stage">
              <div class="xd-gacha-topbar">
                <div class="xd-gacha-coin-pill">
                  <span>🪙</span>
                  <span id="xd-gacha-coins-val">0</span>
                </div>
                                <div class="xd-gacha-top-actions">
                  <button type="button" class="xd-gacha-chip-btn" id="xd-gacha-refresh-btn" title="同步最新求生币">刷新余额</button>
                </div>
              </div>

              <button type="button" class="xd-gacha-pending-bar" id="xd-gacha-pending-bar">
                <span id="xd-gacha-pending-text">🎁 有待确认入库的扭蛋结果，点击继续领取</span>
              </button>

              <div class="xd-gacha-machine-box">
                <img id="xd-gacha-machine-img" class="xd-gacha-machine-img" alt="末日扭蛋机" draggable="false" />
                <div class="xd-gacha-running-bar" id="xd-gacha-running-bar">
                  <span>扭蛋运转中...</span>
                  <button type="button" class="xd-gacha-abort-btn" id="xd-gacha-abort-btn">⏹ 中断</button>
                </div>
              </div>

              <div class="xd-gacha-btn-row">
                <button type="button" class="xd-gacha-img-btn" id="xd-gacha-pull-1" title="消耗 50 求生币抽一次">
                  <img alt="抽一次 ×50" draggable="false" />
                </button>
                <button type="button" class="xd-gacha-img-btn" id="xd-gacha-pull-10" title="消耗 490 求生币抽十次">
                  <img alt="抽十次 ×490" draggable="false" />
                </button>
              </div>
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
                <button type="button" class="xd-seg-tab-btn" data-subtab="cooking">🍳 料理台</button>
                <button type="button" class="xd-seg-tab-btn" data-subtab="disassemble">♻️ 分解台</button>
              </div>

              <!-- 子视图A：制作台 -->
              <div id="xd-wb-craft-pane" class="xd-inv-grid"></div>
              <!-- 子视图A2：料理台 -->
           <div id="xd-wb-cooking-pane" class="xd-inv-grid" style="display:none;"></div>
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
          <!-- 视图2.8：人物 -->
          <div class="xd-view-layer hidden" id="xd-view-npc">
            <div class="xd-glass-sheet">
              <div class="xd-sheet-header">
                <span class="xd-sheet-title">👥 人物</span>
                <div class="xd-header-right">
                  <button class="nb-back-btn" id="xd-npc-refresh-btn" type="button" title="从世界书重新读取人物列表">🔄 刷新</button>
                  <button class="nb-back-btn" id="xd-npc-add-btn" type="button" title="手动添加一位人物">＋ 添加</button>
                </div>
              </div>

              <div class="xd-inv-search-bar">
                <input type="text" class="xd-inv-search-input" id="xd-npc-search-input" placeholder="🔍 搜索人物姓名、背景、性格或关系..." autocomplete="off" />
                <button type="button" class="xd-inv-search-clear" id="xd-npc-search-clear" title="清空搜索">×</button>
              </div>

              <div class="xd-inv-meta-bar">
                <span id="xd-npc-book-label">同步世界书：未检测</span>
                <span id="xd-npc-count-badge">共 0 人</span>
              </div>

              <div class="xd-npc-list" id="xd-npc-list"></div>
            </div>
          </div>
                    <!-- 视图3：系统设置 -->
          <div class="xd-view-layer hidden" id="xd-view-settings">
            <div class="xd-glass-sheet">

                            <div id="xd-settings-main-subview" style="display:flex; flex-direction:column; width:100%; height:100%; overflow:hidden;">
                <div class="xd-sheet-header">
                  <span class="xd-sheet-title">⚙️ 系统设置</span>
                </div>
                <div class="set-scroll">

                  <!-- 入口1：模块提示词设置（点击进入子页） -->
                  <button type="button" class="xd-mod-entry-btn" id="set-open-module-presets-btn">
                    <div class="xd-mod-entry-left">
                      <span class="xd-mod-entry-title">🧩 模块提示词设置</span>
                    </div>
                    <div class="xd-mod-entry-right">
                      <span class="xd-kw-stat-pill" id="xd-mod-entry-badge">共 1 个模块</span>
                      <span class="xd-mod-arrow">›</span>
                    </div>
                  </button>

                  <!-- 折叠2：世界书绑定 -->
                  <details class="xd-set-fold">
                    <summary>
                      <span>📚 世界书绑定</span>
                      <span class="xd-set-fold-arrow">▾</span>
                    </summary>
                    <div class="xd-set-fold-body">
                      <div class="set-row">
                        <label>目标世界书（选中后自动保存，供脚本扫描与物资同步）</label>
                        <select class="set-select" id="set-target-worldbook">
                          <option value="">-- 自动读取当前生效的全部世界书（聊天/角色/全局） --</option>
                        </select>
                      </div>
                    </div>
                  </details>

                  <!-- 折叠3：关键词选择 -->
                  <details class="xd-set-fold">
                    <summary>
                      <span>🔑 关键词选择</span>
                      <span class="xd-set-fold-arrow">▾</span>
                    </summary>
                    <div class="xd-set-fold-body">
                      <div class="set-row-inline">
                        <span style="font-size:11px; color:#7c6756;">点击下方关键词可快速选中复制</span>
                        <button class="nb-back-btn xd-refresh-wb-stats-btn" type="button">🔄 刷新统计</button>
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
                      <div class="xd-kw-readonly-card">
                        <div class="xd-kw-row-top">
                          <span class="xd-kw-title">🎁 扭蛋机提示词调用关键词（固定不可修改）</span>
                          <span class="xd-kw-stat-pill xd-stat-gacha-act-text">共 0 条 · 激活状态 0 条</span>
                        </div>
                        <span class="xd-kw-code">${escapeHtml(GACHA_ACTIVATION_KEYWORD)}</span>
                        <div class="set-hint">
                          点击扭蛋抽奖时，额外读取所有已开启且含此关键词的世界书条目（平时在世界书设为绿灯即可）。
                        </div>
                      </div>

                      <div class="xd-kw-readonly-card block-card">
                        <div class="xd-kw-row-top">
                          <span class="xd-kw-title">⛔ 扭蛋机屏蔽关键词（固定不可修改）</span>
                          <span class="xd-kw-stat-pill xd-stat-gacha-blk-text">共 0 条 · 激活状态 0 条</span>
                        </div>
                        <span class="xd-kw-code">${escapeHtml(GACHA_BLOCK_KEYWORD)}</span>
                        <div class="set-hint">
                          调用扭蛋机 API 时，只要世界书条目关键词包含此词，即使已开启或正文已激活也<strong>绝不发送</strong>。
                        </div>
                      </div>
                    </div>
                  </details>

                  <!-- 折叠4：API 接口设置 -->
                  <details class="xd-set-fold">
                    <summary>
                      <span>🔌 API 接口设置</span>
                      <span class="xd-set-fold-arrow">▾</span>
                    </summary>
                    <div class="xd-set-fold-body">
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
                  </details>

                  <!-- 折叠5：展开面板尺寸设置 -->
                  <details class="xd-set-fold">
                    <summary>
                      <span>📐 展开面板尺寸</span>
                      <span class="xd-set-fold-arrow">▾</span>
                    </summary>
                    <div class="xd-set-fold-body">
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
                  </details>

                  <button class="set-btn" id="set-save-all">💾 保存全部设置</button>
                </div>
              </div>


              <!-- 设置子页1：模块列表（提示词设置） -->
              <div id="xd-mod-list-subview" class="xd-sub-view">
                <div class="xd-sheet-header">
                  <button type="button" class="nb-back-btn" id="xd-mod-back-settings-btn">&lt; 返回设置</button>
                  <span class="xd-sheet-title">🧩 提示词设置</span>
                  <div></div>
                </div>
                <div class="set-scroll" id="xd-mod-list-box" style="gap: 8px;"></div>
              </div>

              <!-- 设置子页2：单个模块的提示词条目列表 -->
              <div id="xd-mod-detail-subview" class="xd-sub-view">
                <div class="xd-sheet-header">
                  <button type="button" class="nb-back-btn" id="xd-mod-back-list-btn">&lt; 返回</button>
                  <span class="xd-sheet-title" id="xd-mod-detail-title">模块提示词</span>
                  <div></div>
                </div>
                <div class="xd-mod-toolbar">
                  <button type="button" class="xd-tool-btn xd-mod-tool-btn" id="xd-mod-item-add-btn">+ 添加</button>
                  <button type="button" class="xd-tool-btn xd-mod-tool-btn" id="xd-mod-reset-btn">↺ 恢复默认</button>
                  <button type="button" class="xd-tool-btn xd-mod-tool-btn" id="xd-mod-import-btn">📥 导入</button>
                  <button type="button" class="xd-tool-btn xd-mod-tool-btn" id="xd-mod-export-btn">📤 导出</button>
                  <input type="file" id="xd-mod-import-file" accept=".json" style="display:none;" />
                </div>
                <div class="xd-prompt-list" id="xd-mod-prompt-list" style="flex:1; min-height:0; overflow-y:auto;"></div>
              </div>

              <!-- 设置子页3：模块条目编辑器 -->
              <div id="xd-mod-edit-subview" class="xd-sub-view">
                <div class="xd-sheet-header">
                  <button type="button" class="nb-back-btn" id="xd-mod-edit-back-btn">&lt; 返回列表</button>
                  <span class="xd-sheet-title" id="xd-mod-edit-view-title">编辑条目</span>
                  <div></div>
                </div>
                <div class="set-scroll" style="gap: 8px;">
                  <div class="xd-card">
                    <label class="xd-label">条目名称</label>
                    <input type="text" class="set-input" id="xd-mod-edit-name" placeholder="输入条目名称..." />
                  </div>
                  <div class="xd-card" id="xd-mod-edit-role-box">
                    <label class="xd-label">作用角色 (Role)</label>
                    <select class="set-select" id="xd-mod-edit-role">
                      <option value="system">系统 (system)</option>
                      <option value="user">用户 (user)</option>
                      <option value="assistant">AI助手 (assistant)</option>
                    </select>
                  </div>
                  <div class="xd-card" id="xd-mod-edit-injection-box">
                    <label class="xd-label">插入位置 (Injection Position)</label>
                    <select class="set-select" id="xd-mod-edit-inj-pos">
                      <option value="0">相对位置 (Relative)</option>
                      <option value="1">聊天内深度插入 (@D / In-Chat)</option>
                    </select>
                    <div id="xd-mod-edit-depth-row" style="display:none; gap:8px; margin-top:4px;">
                      <div style="flex:1; display:flex; flex-direction:column; gap:3px;">
                        <label class="xd-label">插入深度 (@D)</label>
                        <input type="number" min="0" step="1" class="set-input" id="xd-mod-edit-inj-depth" value="4" />
                      </div>
                      <div style="flex:1; display:flex; flex-direction:column; gap:3px;">
                        <label class="xd-label">排序权重 (Order)</label>
                        <input type="number" step="1" class="set-input" id="xd-mod-edit-inj-order" value="100" />
                      </div>
                    </div>
                  </div>
                  <div class="xd-card" id="xd-mod-edit-marker-info" style="display:none;">
                    <div class="xd-label">酒馆原生占位符说明</div>
                    <div id="xd-mod-edit-marker-id" style="font-size:10.5px; font-family:monospace, sans-serif; color:#6b5218;"></div>
                    <div id="xd-mod-edit-marker-desc" style="font-size:11px; color:#3a456b; line-height:1.5;"></div>
                  </div>
                  <div class="xd-card" id="xd-mod-edit-macros-box">
                    <div class="xd-label">可用动态宏（点击插入到光标处）：</div>
                    <div id="xd-mod-edit-macros-list" style="display:flex; flex-wrap:wrap; gap:4px; margin-top:2px;"></div>
                  </div>
                  <div class="xd-card" id="xd-mod-edit-content-box" style="flex:1; display:flex; flex-direction:column;">
                    <label class="xd-label">提示词内容 (Content)</label>
                    <textarea class="set-input" id="xd-mod-edit-content" placeholder="输入提示词具体内容..." style="resize:vertical; min-height:150px; font-family:monospace, sans-serif; line-height:1.45;"></textarea>
                  </div>
                  <div style="display:flex; gap:8px; flex-shrink:0; padding-bottom:4px;">
                    <button type="button" class="set-btn secondary" id="xd-mod-edit-cancel-btn" style="flex:1;">取消</button>
                    <button type="button" class="set-btn" id="xd-mod-edit-save-btn" style="flex:1;">保存修改</button>
                  </div>
                </div>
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
}

