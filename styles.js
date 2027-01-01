export function getWidgetCss({ CONTAINER_ID, LOGO_IMG_URL, BG_IMG_URL, panelSizeConfig }) {
  return `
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
      max-height: 320px;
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

    /* 图纸制作 & 合并通用弹窗 */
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

    /* 通用头部、按钮、预设列表、设置区 */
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
    
        #${CONTAINER_ID} .xd-mod-entry-btn,
    #${CONTAINER_ID} .xd-mod-card {
      width: 100% !important;
      box-sizing: border-box !important;
      margin: 0 !important;
      flex-shrink: 0 !important;
      display: flex !important;
      align-items: center !important;
      justify-content: space-between !important;
      gap: 10px !important;
      padding: 11px 12px !important;
      border-radius: 10px !important;
      border: 1px solid rgba(139, 90, 43, 0.22) !important;
      background: rgba(255, 250, 242, 0.85) !important;
      color: #4a3525 !important;
      font-family: inherit !important;
      font-size: 12.5px !important;
      line-height: 1.3 !important;
      text-align: left !important;
      box-shadow: none !important;
      cursor: pointer !important;
      transition: background 0.15s ease, border-color 0.15s ease !important;
    }
    #${CONTAINER_ID} .xd-mod-entry-btn:hover,
    #${CONTAINER_ID} .xd-mod-card:hover {
      background: rgba(255, 246, 232, 0.98) !important;
      border-color: rgba(181, 93, 61, 0.45) !important;
    }
    #${CONTAINER_ID} .xd-mod-entry-left,
    #${CONTAINER_ID} .xd-mod-card-body {
      flex: 1;
      min-width: 0;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    #${CONTAINER_ID} .xd-mod-entry-right {
      display: flex;
      align-items: center;
      gap: 6px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-mod-entry-title,
    #${CONTAINER_ID} .xd-mod-card-title {
      font-size: 12.5px;
      font-weight: 700;
      color: #4a3525;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    #${CONTAINER_ID} .xd-mod-entry-desc,
    #${CONTAINER_ID} .xd-mod-card-desc {
      font-size: 11px;
      color: #7c6756;
      line-height: 1.4;
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }
    #${CONTAINER_ID} .xd-mod-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
    }
    #${CONTAINER_ID} .xd-mod-card-badge {
      flex-shrink: 0;
      font-size: 10.5px;
      font-weight: 600;
      padding: 2px 7px;
      border-radius: 999px;
      background: rgba(181, 93, 61, 0.12);
      color: #9e4b2e;
    }
    #${CONTAINER_ID} .xd-mod-arrow {
      flex-shrink: 0;
      font-size: 18px;
      line-height: 1;
      font-weight: 700;
      color: #9e7b5e;
    }
    #${CONTAINER_ID} .xd-mod-toolbar {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 6px;
      padding: 8px 0 6px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-mod-tool-btn {
      padding: 6px 4px !important;
      font-size: 11px !important;
      white-space: nowrap;
      text-align: center;
    }
    #${CONTAINER_ID} .xd-set-fold {
      width: 100%;
      flex-shrink: 0;
      border-radius: 10px;
      border: 1px solid rgba(139, 90, 43, 0.22);
      background: rgba(255, 250, 242, 0.85);
      transition: border-color 0.15s ease, background 0.15s ease;
    }
    #${CONTAINER_ID} .xd-set-fold[open] {
      background: rgba(255, 252, 246, 0.94);
      border-color: rgba(181, 93, 61, 0.38);
    }
    #${CONTAINER_ID} .xd-set-fold > summary {
      list-style: none;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 11px 12px;
      cursor: pointer;
      user-select: none;
      font-size: 12.5px;
      font-weight: 700;
      color: #4a3525;
      border-radius: 10px;
    }
    #${CONTAINER_ID} .xd-set-fold > summary::-webkit-details-marker {
      display: none;
    }
    #${CONTAINER_ID} .xd-set-fold-arrow {
      flex-shrink: 0;
      font-size: 13px;
      color: #9e7b5e;
      transition: transform 0.18s ease;
    }
    #${CONTAINER_ID} .xd-set-fold[open] > summary .xd-set-fold-arrow {
      transform: rotate(180deg);
    }
    #${CONTAINER_ID} .xd-set-fold-body {
      padding: 10px 12px 12px;
      border-top: 1px solid rgba(139, 90, 43, 0.14);
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
        #${CONTAINER_ID} .xd-set-fold-body .xd-kw-code {
      user-select: all;
    }

    /* ================= 扭蛋机独立页（透明透出最底层背景） ================= */
    #${CONTAINER_ID} .xd-gacha-stage {
      flex: 1;
      width: 100%;
      height: 100%;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 4px 2px 6px;
      box-sizing: border-box;
      overflow: hidden;
      background: transparent;
    }
    #${CONTAINER_ID} .xd-gacha-topbar {
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-gacha-coin-pill {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      padding: 4px 11px;
      border-radius: 999px;
      background: rgba(255, 248, 238, 0.88);
      border: 1.5px solid #7d5949;
      box-shadow: 0 3px 8px rgba(74, 48, 36, 0.18);
      font-family: monospace, sans-serif;
      font-size: 14px;
      font-weight: 900;
      color: #a15235;
    }
    #${CONTAINER_ID} .xd-gacha-top-actions {
      display: flex;
      align-items: center;
      gap: 6px;
    }
    #${CONTAINER_ID} .xd-gacha-chip-btn {
      padding: 5px 10px !important;
      border-radius: 999px !important;
      border: 1.5px solid #7d5949 !important;
      background: rgba(116, 84, 69, 0.9) !important;
      color: #fff6ec !important;
      font-size: 11.5px !important;
      font-weight: 700 !important;
      cursor: pointer;
      box-shadow: 0 3px 8px rgba(74, 48, 36, 0.22);
      transition: transform 0.14s ease, filter 0.14s ease;
    }
    #${CONTAINER_ID} .xd-gacha-chip-btn:hover { filter: brightness(1.08); }
    #${CONTAINER_ID} .xd-gacha-chip-btn:active { transform: scale(0.95); }

    #${CONTAINER_ID} .xd-gacha-pending-bar {
      display: none;
      width: 100%;
      padding: 6px 10px !important;
      border-radius: 10px !important;
      border: 1.5px dashed #b9752b !important;
      background: rgba(255, 245, 222, 0.94) !important;
      color: #874c15 !important;
      font-size: 11.5px !important;
      font-weight: 800 !important;
      cursor: pointer;
      flex-shrink: 0;
      text-align: center;
    }
    #${CONTAINER_ID} .xd-gacha-pending-bar.visible { display: block; }

    #${CONTAINER_ID} .xd-gacha-machine-box {
      position: relative;
      flex: 1;
      min-height: 0;
      width: 100%;
      display: flex;
      align-items: center;
      justify-content: center;
      overflow: hidden;
    }
    #${CONTAINER_ID} .xd-gacha-machine-img {
      max-width: 86%;
      max-height: 100%;
      width: auto;
      height: auto;
      object-fit: contain;
      filter: drop-shadow(0 10px 18px rgba(68, 44, 33, 0.28));
      user-select: none;
      pointer-events: none;
      transition: transform 0.2s ease;
    }
    #${CONTAINER_ID} .xd-gacha-machine-img.shaking {
      animation: xdGachaShake 0.45s ease-in-out infinite;
    }
    @keyframes xdGachaShake {
      0%, 100% { transform: translate(0, 0) rotate(0deg); }
      20% { transform: translate(-3px, -2px) rotate(-2.2deg); }
      40% { transform: translate(3px, 1px) rotate(2.2deg); }
      60% { transform: translate(-2px, 2px) rotate(-1.5deg); }
      80% { transform: translate(2px, -1px) rotate(1.5deg); }
    }
    #${CONTAINER_ID} .xd-gacha-running-bar {
      position: absolute;
      bottom: 8px;
      left: 50%;
      transform: translateX(-50%);
      display: none;
      align-items: center;
      gap: 8px;
      padding: 5px 12px;
      border-radius: 999px;
      background: rgba(94, 65, 53, 0.92);
      border: 1.5px solid #f0d7c1;
      color: #fff8f0;
      font-size: 12px;
      font-weight: 700;
      box-shadow: 0 6px 16px rgba(56, 36, 28, 0.36);
      white-space: nowrap;
    }
    #${CONTAINER_ID} .xd-gacha-running-bar.visible { display: inline-flex; }
    #${CONTAINER_ID} .xd-gacha-abort-btn {
      padding: 2px 8px !important;
      border-radius: 999px !important;
      border: 1px solid #ffd5cc !important;
      background: #c6533e !important;
      color: #fff !important;
      font-size: 11px !important;
      font-weight: 700 !important;
      cursor: pointer;
    }

    #${CONTAINER_ID} .xd-gacha-btn-row {
      width: 100%;
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 10px;
      padding: 2px 4px 4px;
      box-sizing: border-box;
      flex-shrink: 0;
    }
    #${CONTAINER_ID} .xd-gacha-img-btn {
      padding: 0 !important;
      border: none !important;
      background: transparent !important;
      cursor: pointer;
      display: flex;
      align-items: center;
      justify-content: center;
      transition: transform 0.14s ease, filter 0.14s ease, opacity 0.18s ease;
    }
    #${CONTAINER_ID} .xd-gacha-img-btn img {
      width: 100%;
      height: auto;
      display: block;
      object-fit: contain;
      filter: drop-shadow(0 4px 8px rgba(72, 46, 34, 0.28));
      pointer-events: none;
      user-select: none;
    }
    #${CONTAINER_ID} .xd-gacha-img-btn:hover:not(:disabled) {
      transform: translateY(-2px) scale(1.02);
      filter: brightness(1.04);
    }
    #${CONTAINER_ID} .xd-gacha-img-btn:active:not(:disabled) {
      transform: scale(0.95);
    }
    #${CONTAINER_ID} .xd-gacha-img-btn.is-disabled,
    #${CONTAINER_ID} .xd-gacha-img-btn:disabled {
      opacity: 0.48;
      filter: grayscale(0.45);
      cursor: not-allowed;
    }

    /* ================= 扭蛋结果小卡片弹窗与滑动轮播 ================= */
    #${CONTAINER_ID} .xd-gacha-res-subbar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      flex-shrink: 0;
    }
        #${CONTAINER_ID} .xd-gacha-carousel-wrap {
      position: relative;
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 7px;
      padding: 18px 10px;
      border-radius: 18px;
      background: radial-gradient(ellipse at center, rgba(102, 74, 62, 0.24) 0%, rgba(102, 74, 62, 0.1) 100%);
      touch-action: pan-y;
      transition: background 0.25s ease;
    }
    #${CONTAINER_ID} .xd-gacha-carousel-wrap.rarity-high {
      background: radial-gradient(ellipse at center, rgba(112, 68, 168, 0.24) 0%, rgba(86, 56, 120, 0.1) 100%);
    }
    #${CONTAINER_ID} .xd-gacha-carousel-wrap.rarity-top {
      background: radial-gradient(ellipse at center, rgba(196, 134, 24, 0.28) 0%, rgba(116, 76, 36, 0.12) 100%);
    }
    #${CONTAINER_ID} .xd-gacha-nav-arrow {
      width: 28px !important;
      height: 54px !important;
      border-radius: 10px !important;
      border: 1.5px solid #c9ae9a !important;
      background: rgba(255, 248, 240, 0.92) !important;
      color: #6b493c !important;
      font-size: 20px !important;
      font-weight: 900 !important;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      flex-shrink: 0;
      padding: 0 !important;
      z-index: 2;
    }
    #${CONTAINER_ID} .xd-gacha-nav-arrow:disabled {
      opacity: 0.32;
      cursor: default;
    }
    #${CONTAINER_ID} .xd-gacha-card {
      flex: 1;
      min-width: 0;
      min-height: 224px;
      border-radius: 18px;
      padding: 12px 13px;
      box-sizing: border-box;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      gap: 9px;
      position: relative;
      overflow: hidden;
    }
    #${CONTAINER_ID} .xd-gacha-card.rarity-common {
      background: linear-gradient(160deg, #ffffff 0%, #f7eee4 100%);
      border: 2px solid rgba(255, 255, 255, 0.92);
      box-shadow: 0 0 12px 2px rgba(255, 255, 255, 0.82), 0 0 22px 4px rgba(255, 252, 245, 0.45);
      animation: xdGachaGlowWhite 2.8s ease-in-out infinite alternate;
    }
    #${CONTAINER_ID} .xd-gacha-card.rarity-high {
      background: linear-gradient(160deg, #fcf8ff 0%, #eadbfb 100%);
      border: 2px solid #9c6be0;
      box-shadow: 0 0 14px 3px rgba(164, 104, 252, 0.62), 0 0 28px 6px rgba(138, 76, 224, 0.32);
      animation: xdGachaGlowPurple 2.2s ease-in-out infinite alternate;
    }
    #${CONTAINER_ID} .xd-gacha-card.rarity-top {
      background: linear-gradient(155deg, #fffef2 0%, #fde6a8 52%, #f6ce6b 100%);
      border: 2.2px solid #e09a1e;
      box-shadow: 0 0 16px 4px rgba(255, 200, 48, 0.85), 0 0 34px 8px rgba(238, 158, 20, 0.48), inset 0 0 14px rgba(255, 252, 224, 0.85);
      animation: xdGachaGlowGold 1.9s ease-in-out infinite alternate;
    }
    #${CONTAINER_ID} .xd-gacha-card.rarity-top::after {
      content: '';
      position: absolute;
      top: -40%;
      left: -80%;
      width: 55%;
      height: 180%;
      background: linear-gradient(105deg, rgba(255, 255, 255, 0) 0%, rgba(255, 252, 224, 0.58) 50%, rgba(255, 255, 255, 0) 100%);
      transform: rotate(18deg);
      pointer-events: none;
      animation: xdGachaGoldSweep 2.6s ease-in-out infinite;
    }
    @keyframes xdGachaGlowWhite {
      from { box-shadow: 0 0 9px 1px rgba(255, 255, 255, 0.65), 0 0 18px 2px rgba(255, 252, 245, 0.32); }
      to { box-shadow: 0 0 15px 3px rgba(255, 255, 255, 0.95), 0 0 26px 6px rgba(255, 252, 245, 0.58); }
    }
    @keyframes xdGachaGlowPurple {
      from { box-shadow: 0 0 11px 2px rgba(164, 104, 252, 0.5), 0 0 22px 4px rgba(138, 76, 224, 0.24); }
      to { box-shadow: 0 0 18px 4px rgba(176, 114, 255, 0.85), 0 0 34px 8px rgba(145, 80, 238, 0.48); }
    }
    @keyframes xdGachaGlowGold {
      from { box-shadow: 0 0 14px 3px rgba(255, 198, 46, 0.72), 0 0 28px 6px rgba(238, 158, 20, 0.38), inset 0 0 12px rgba(255, 252, 224, 0.75); }
      to { box-shadow: 0 0 22px 6px rgba(255, 214, 72, 0.98), 0 0 42px 11px rgba(242, 166, 24, 0.62), inset 0 0 18px rgba(255, 253, 232, 0.95); }
    }
    @keyframes xdGachaGoldSweep {
      0% { left: -85%; }
      55%, 100% { left: 145%; }
    }

    #${CONTAINER_ID} .xd-gacha-card-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
      flex-wrap: wrap;
    }
    #${CONTAINER_ID} .xd-gacha-rarity-pill {
      font-size: 11px;
      font-weight: 900;
      padding: 2px 8px;
      border-radius: 999px;
      line-height: 1.35;
    }
    #${CONTAINER_ID} .xd-gacha-rarity-pill.rarity-common {
      background: #ead9ca;
      color: #6b4e3f;
      border: 1px solid #c9b09c;
    }
    #${CONTAINER_ID} .xd-gacha-rarity-pill.rarity-high {
      background: linear-gradient(135deg, #8b63bd 0%, #6f49a1 100%);
      color: #fff;
    }
    #${CONTAINER_ID} .xd-gacha-rarity-pill.rarity-top {
      background: linear-gradient(135deg, #e09b24 0%, #b87114 100%);
      color: #fffdf5;
      box-shadow: 0 2px 6px rgba(184, 113, 20, 0.35);
    }
    #${CONTAINER_ID} .xd-gacha-cat-pill {
      font-size: 10.5px;
      font-weight: 700;
      padding: 2px 7px;
      border-radius: 8px;
      background: rgba(255, 252, 246, 0.85);
      border: 1px solid rgba(154, 118, 102, 0.45);
      color: #64473a;
    }
    #${CONTAINER_ID} .xd-gacha-card-center {
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
      gap: 4px;
      padding: 4px 0;
    }
    #${CONTAINER_ID} .xd-gacha-card-icon {
      width: 48px;
      height: 48px;
      border-radius: 14px;
      background: rgba(255, 252, 247, 0.85);
      border: 1.5px solid rgba(168, 130, 108, 0.45);
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 24px;
    }
    #${CONTAINER_ID} .xd-gacha-card-name {
      font-size: 16px;
      font-weight: 900;
      color: #4f352a;
      word-break: break-word;
    }
    #${CONTAINER_ID} .xd-gacha-card-qty {
      font-family: monospace, sans-serif;
      font-size: 13px;
      font-weight: 800;
      color: #a65436;
      background: rgba(255, 252, 246, 0.82);
      padding: 1px 10px;
      border-radius: 999px;
      border: 1px solid rgba(176, 134, 112, 0.45);
    }
    #${CONTAINER_ID} .xd-gacha-card-recipe {
      font-size: 11px;
      line-height: 1.45;
      color: #5b4034;
      background: rgba(255, 252, 246, 0.78);
      border: 1px dashed rgba(166, 122, 98, 0.6);
      border-radius: 9px;
      padding: 5px 8px;
      word-break: break-word;
    }
    #${CONTAINER_ID} .xd-gacha-recipe-lbl { font-weight: 800; color: #8c4d35; }
    #${CONTAINER_ID} .xd-gacha-card-desc {
      font-size: 11.5px;
      line-height: 1.5;
      color: #694c3f;
      background: rgba(255, 252, 247, 0.65);
      border-radius: 9px;
      padding: 6px 9px;
    }
    #${CONTAINER_ID} .xd-gacha-card-counter {
      text-align: center;
      font-size: 10.5px;
      font-weight: 700;
      color: #8f6f60;
    }
    #${CONTAINER_ID} .xd-gacha-dots {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 6px;
      padding: 6px 0 2px;
      flex-wrap: wrap;
    }
    #${CONTAINER_ID} .xd-gacha-dot {
      width: 9px !important;
      height: 9px !important;
      padding: 0 !important;
      border-radius: 999px !important;
      border: none !important;
      cursor: pointer;
      transition: all 0.16s ease;
      opacity: 0.52;
    }
    #${CONTAINER_ID} .xd-gacha-dot.rarity-common { background: #b59784 !important; }
    #${CONTAINER_ID} .xd-gacha-dot.rarity-high { background: #8c63bf !important; }
    #${CONTAINER_ID} .xd-gacha-dot.rarity-top { background: #d99118 !important; }
    #${CONTAINER_ID} .xd-gacha-dot.active {
      width: 22px !important;
      opacity: 1;
    }

    #${CONTAINER_ID} .xd-gacha-grid-list {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: 4px;
    }
    #${CONTAINER_ID} .xd-gacha-mini-card {
      padding: 8px 10px;
      border-radius: 12px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 4px;
    }
    #${CONTAINER_ID} .xd-gacha-mini-card.rarity-common {
      background: #fffcf8;
      border: 1.4px solid #dfd0c3;
      box-shadow: 0 0 8px rgba(255, 255, 255, 0.85), 0 2px 6px rgba(102, 72, 58, 0.1);
    }
    #${CONTAINER_ID} .xd-gacha-mini-card.rarity-high {
      background: #f5ecff;
      border: 1.5px solid #9f72d4;
      box-shadow: 0 0 10px rgba(159, 114, 212, 0.38);
    }
    #${CONTAINER_ID} .xd-gacha-mini-card.rarity-top {
      background: #fff3cf;
      border: 1.7px solid #dc971e;
      box-shadow: 0 0 12px rgba(242, 174, 32, 0.52);
    }
    #${CONTAINER_ID} .xd-gacha-mini-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 6px;
    }
    #${CONTAINER_ID} .xd-gacha-mini-name {
      font-size: 13px;
      font-weight: 800;
      color: #543a2f;
    }
    #${CONTAINER_ID} .xd-gacha-mini-qty {
      font-family: monospace, sans-serif;
      font-size: 11.5px;
      color: #a65436;
    }
    #${CONTAINER_ID} .xd-gacha-mini-desc {
      font-size: 11px;
      color: #7c5e50;
      line-height: 1.4;
    }
    /* ================= 人物面板 ================= */
    #${CONTAINER_ID} .xd-npc-list {
      flex: 1;
      min-height: 0;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 9px;
      padding: 2px 2px 8px;
    }

    #${CONTAINER_ID} .xd-npc-empty {
      margin: auto 0;
      padding: 28px 16px;
      text-align: center;
      color: #7c6756;
      font-size: 12.5px;
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 6px;
    }

    #${CONTAINER_ID} .xd-npc-empty-icon {
      font-size: 28px;
      opacity: 0.75;
    }

    #${CONTAINER_ID} .xd-npc-empty-sub {
      font-size: 11px;
      color: #9a8573;
      line-height: 1.5;
      max-width: 240px;
    }

    #${CONTAINER_ID} .xd-npc-card {
      background: rgba(255, 251, 244, 0.86);
      border: 1px solid rgba(182, 152, 114, 0.35);
      border-radius: 12px;
      padding: 10px 11px;
      box-shadow: 0 2px 6px rgba(96, 72, 46, 0.07);
      display: flex;
      flex-direction: column;
      gap: 7px;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    #${CONTAINER_ID} .xd-npc-card:hover {
      border-color: rgba(182, 140, 88, 0.65);
      box-shadow: 0 3px 10px rgba(96, 72, 46, 0.12);
    }

    #${CONTAINER_ID} .xd-npc-card-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      border-bottom: 1px dashed rgba(182, 152, 114, 0.3);
      padding-bottom: 6px;
    }

    #${CONTAINER_ID} .xd-npc-name {
      font-size: 14px;
      font-weight: 700;
      color: #4a3525;
      word-break: break-all;
    }

    #${CONTAINER_ID} .xd-npc-actions {
      display: flex;
      align-items: center;
      gap: 4px;
      flex-shrink: 0;
    }

    #${CONTAINER_ID} .xd-npc-icon-btn {
      width: 26px;
      height: 26px;
      border-radius: 7px;
      border: 1px solid rgba(182, 152, 114, 0.35);
      background: rgba(255, 255, 255, 0.78);
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-size: 12px;
      padding: 0;
      transition: transform 0.12s ease, background 0.12s ease;
    }

    #${CONTAINER_ID} .xd-npc-icon-btn:hover {
      background: #fff3df;
      transform: translateY(-1px);
    }

    #${CONTAINER_ID} .xd-npc-icon-btn.del:hover {
      background: #fdecec;
      border-color: rgba(201, 74, 74, 0.45);
    }

    #${CONTAINER_ID} .xd-npc-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    #${CONTAINER_ID} .xd-npc-tag {
      font-size: 11px;
      line-height: 1.35;
      padding: 3px 8px;
      border-radius: 999px;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      max-width: 100%;
      word-break: break-word;
    }

    #${CONTAINER_ID} .xd-npc-tag strong {
      font-weight: 700;
      opacity: 0.85;
      flex-shrink: 0;
    }

    #${CONTAINER_ID} .xd-npc-tag.rel {
      background: rgba(235, 206, 158, 0.38);
      color: #6b491f;
      border: 1px solid rgba(196, 154, 92, 0.35);
    }

    #${CONTAINER_ID} .xd-npc-tag.will {
      background: rgba(188, 214, 232, 0.38);
      color: #2b4e6b;
      border: 1px solid rgba(116, 160, 196, 0.35);
    }

    #${CONTAINER_ID} .xd-npc-details {
      display: flex;
      flex-direction: column;
      gap: 4px;
      font-size: 12px;
      line-height: 1.5;
      color: #4f4136;
    }

    #${CONTAINER_ID} .xd-npc-row {
      display: flex;
      align-items: flex-start;
      gap: 6px;
    }

    #${CONTAINER_ID} .xd-npc-field-label {
      flex-shrink: 0;
      font-size: 10.5px;
      font-weight: 700;
      color: #7c644f;
      background: rgba(182, 152, 114, 0.16);
      padding: 1px 6px;
      border-radius: 5px;
      margin-top: 2px;
    }

    #${CONTAINER_ID} .xd-npc-field-val {
      flex: 1;
      word-break: break-word;
    }

        #${CONTAINER_ID} .xd-npc-modal {
      width: min(92%, 360px);
      background: linear-gradient(180deg, #fffcf6 0%, #f8efe0 100%);
      border: 1.5px solid rgba(182, 145, 98, 0.55);
      border-radius: 16px;
      box-shadow: 0 14px 36px rgba(45, 28, 12, 0.32);
      overflow: hidden;
      display: flex;
      flex-direction: column;
    }

    #${CONTAINER_ID} .xd-npc-modal-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      padding: 12px 14px;
      background: rgba(235, 215, 184, 0.45);
      border-bottom: 1px solid rgba(182, 152, 114, 0.3);
      font-size: 14px;
      font-weight: 700;
      color: #4a3525;
    }

    #${CONTAINER_ID} .xd-npc-modal-close {
      width: 28px;
      height: 28px;
      border-radius: 50%;
      border: 1px solid rgba(182, 152, 114, 0.4);
      background: rgba(255, 255, 255, 0.85);
      color: #6b5340;
      font-size: 16px;
      line-height: 1;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      justify-content: center;
      padding: 0;
      flex-shrink: 0;
    }

    #${CONTAINER_ID} .xd-npc-modal-close:hover {
      background: #f3e2c7;
      color: #3d2a1c;
    }

    #${CONTAINER_ID} .xd-npc-form {
      display: flex;
      flex-direction: column;
      gap: 10px;
      padding: 12px 14px;
      max-height: 62vh;
      overflow-y: auto;
    }

    #${CONTAINER_ID} .xd-npc-form-row {
      display: flex;
      flex-direction: column;
      gap: 4px;
      width: 100%;
    }

    #${CONTAINER_ID} .xd-npc-form-row label {
      font-size: 12px;
      font-weight: 700;
      color: #5c4534;
    }

    #${CONTAINER_ID} .xd-npc-input,
    #${CONTAINER_ID} .xd-npc-textarea {
      width: 100%;
      box-sizing: border-box;
      background: #ffffff;
      border: 1px solid rgba(182, 152, 114, 0.5);
      border-radius: 10px;
      padding: 8px 10px;
      font-size: 13px;
      line-height: 1.5;
      color: #3a2b20;
      font-family: inherit;
      outline: none;
      transition: border-color 0.15s ease, box-shadow 0.15s ease;
    }

    #${CONTAINER_ID} .xd-npc-textarea {
      resize: vertical;
      min-height: 54px;
    }

    #${CONTAINER_ID} .xd-npc-input:focus,
    #${CONTAINER_ID} .xd-npc-textarea:focus {
      border-color: #b87c4b;
      box-shadow: 0 0 0 2px rgba(184, 124, 75, 0.18);
    }

    #${CONTAINER_ID} .xd-npc-modal-footer {
      display: flex;
      gap: 10px;
      padding: 10px 14px 12px;
      background: rgba(235, 215, 184, 0.25);
      border-top: 1px solid rgba(182, 152, 114, 0.25);
    }

    #${CONTAINER_ID} .xd-npc-danger-btn {
      background: linear-gradient(135deg, #d95b5b, #b83b3b) !important;
      color: #fff !important;
    }

  `;
}


