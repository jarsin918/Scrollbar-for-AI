// Scrollbar for Gemini Navigation Script
// Supports gemini.google.com conversation turns, hover preview, and click-to-jump
(function () {
    'use strict';

    if (document.getElementById('yw-gemini-turn-rail')) return;

    const RAIL_ID = 'yw-gemini-turn-rail';
    const PREVIEW_ID = 'yw-gemini-turn-preview';
    const STYLE_ID = 'yw-gemini-turn-nav-style';

    let rail = null;
    let preview = null;
    let previewIndex = null;
    let previewUser = null;
    let previewAssistant = null;

    let turns = [];
    let turnSignature = '';
    let activeIndex = -1;
    let rebuildTimer = null;
    let hideTimer = null;
    let activeRAF = null;
    let currentChatPath = location.pathname;

    /******************************************************************
     * CSS 样式 (保持与 ChatGPT 版一致的现代化微光与极简风格)
     ******************************************************************/
    function installStyles() {
        if (document.getElementById(STYLE_ID)) return;

        const style = document.createElement('style');
        style.id = STYLE_ID;

        style.textContent = `
            #${RAIL_ID} {
                position: fixed;
                right: 14px;
                top: 50%;
                transform: translateY(-50%);
                width: 44px;
                max-height: 72vh;
                --yw-nav-hit-width: 44px;
                display: flex;
                flex-direction: column;
                align-items: flex-end;
                gap: var(--yw-nav-gap, 8px);
                overflow-y: auto;
                overflow-x: visible;
                padding: 8px 2px 8px 8px;
                margin: 0;
                z-index: 2147483646;
                scrollbar-width: none;
                pointer-events: auto;
            }

            #${RAIL_ID}::-webkit-scrollbar {
                display: none;
            }

            /* 顶部控制栏（手柄 + 离线下载） */
            #${RAIL_ID} .yw-nav-controls {
                display: flex;
                align-items: center;
                gap: 6px;
                margin-bottom: 4px;
                opacity: 0.65;
                color: #5f6368;
                transition: opacity 150ms ease, color 150ms ease;
            }
            @media (prefers-color-scheme: dark) {
                #${RAIL_ID} .yw-nav-controls {
                    color: #bdc1c6;
                }
            }
            #${RAIL_ID}:hover .yw-nav-controls {
                opacity: 1;
            }
            #${RAIL_ID} .yw-nav-handle,
            #${RAIL_ID} .yw-nav-export-btn {
                display: flex;
                align-items: center;
                justify-content: center;
                width: 20px;
                height: 20px;
                border-radius: 4px;
                cursor: pointer;
                color: inherit;
                transition: background-color 120ms ease, transform 120ms ease;
            }
            #${RAIL_ID} .yw-nav-handle {
                cursor: grab;
            }
            body.yw-nav-dragging,
            body.yw-nav-dragging * {
                cursor: grabbing !important;
                user-select: none !important;
            }
            #${RAIL_ID} .yw-nav-handle:hover,
            #${RAIL_ID} .yw-nav-export-btn:hover {
                background: rgba(120, 120, 120, 0.25);
                transform: scale(1.12);
                color: #1a73e8;
            }

            #${RAIL_ID} .yw-turn-bar {
                appearance: none;
                -webkit-appearance: none;
                display: block;
                flex: 0 0 auto;
                position: relative;
                overflow: visible;
                box-sizing: border-box;
                width: 16px;
                height: var(--yw-nav-bar-height, 4px);
                min-height: 0;
                margin: 0 0 0 auto;
                padding: 0;
                border: 0;
                border-radius: 999px;
                background: rgba(120, 120, 120, 0.38);
                transform: translateY(var(--yw-nav-bar-offset, 0px));
                cursor: pointer;
                transition:
                    width 120ms ease,
                    background-color 120ms ease,
                    opacity 120ms ease;
                outline: none;
            }

            #${RAIL_ID} .yw-turn-bar::before {
                content: '';
                position: absolute;
                top: 50%;
                right: 0;
                width: var(--yw-nav-hit-width, 44px);
                height: calc(100% + var(--yw-nav-gap, 8px));
                transform: translateY(-50%);
                pointer-events: auto;
            }

            #${RAIL_ID} .yw-turn-bar:hover,
            #${RAIL_ID} .yw-turn-bar:focus-visible {
                width: 29px;
                background: rgba(31, 31, 31, 0.75);
            }

            @media (prefers-color-scheme: dark) {
                #${RAIL_ID} .yw-turn-bar {
                    background: rgba(200, 200, 200, 0.35);
                }
                #${RAIL_ID} .yw-turn-bar:hover,
                #${RAIL_ID} .yw-turn-bar:focus-visible {
                    background: rgba(230, 230, 230, 0.85);
                }
            }

            #${RAIL_ID} .yw-turn-bar.yw-active {
                width: 36px;
                background: #1a73e8; /* Google 经典蓝指示高亮 */
            }

            #${RAIL_ID} .yw-turn-bar.yw-active:hover {
                width: 38px;
            }

            #${PREVIEW_ID} {
                position: fixed;
                right: 66px;
                top: 50%;
                width: min(440px, calc(100vw - 110px));
                max-height: min(390px, 70vh);
                box-sizing: border-box;
                padding: 16px 18px 17px;
                border-radius: 18px;
                background: rgba(255, 255, 255, 0.96);
                color: #1f1f1f;
                border: 1px solid rgba(0, 0, 0, 0.1);
                box-shadow:
                    0 10px 35px rgba(0, 0, 0, 0.12),
                    0 2px 8px rgba(0, 0, 0, 0.05);
                backdrop-filter: blur(18px);
                -webkit-backdrop-filter: blur(18px);
                opacity: 0;
                visibility: hidden;
                transform: translateX(5px);
                transition:
                    opacity 100ms ease,
                    transform 100ms ease,
                    visibility 100ms ease;
                z-index: 2147483647;
                pointer-events: none;
            }

            @media (prefers-color-scheme: dark) {
                #${PREVIEW_ID} {
                    background: rgba(30, 31, 32, 0.96);
                    color: #e3e3e3;
                    border: 1px solid rgba(255, 255, 255, 0.12);
                    box-shadow: 0 10px 35px rgba(0, 0, 0, 0.4);
                }
            }

            #${PREVIEW_ID}.yw-visible {
                opacity: 1;
                visibility: visible;
                transform: translateX(0);
            }

            #${PREVIEW_ID} .yw-preview-index {
                display: inline-block;
                margin: 0 0 8px;
                padding: 2px 9px;
                border-radius: 999px;
                font-family: 'Google Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 12px;
                line-height: 1.5;
                font-weight: 600;
                letter-spacing: 0.02em;
                color: #1a73e8;
                background: rgba(26, 115, 232, 0.12);
            }

            @media (prefers-color-scheme: dark) {
                #${PREVIEW_ID} .yw-preview-index {
                    color: #8ab4f8;
                    background: rgba(138, 180, 248, 0.15);
                }
            }

            #${PREVIEW_ID} .yw-preview-user {
                margin: 0;
                font-family: 'Google Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 15px;
                line-height: 1.48;
                font-weight: 600;
                color: inherit;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
                display: -webkit-box;
                -webkit-box-orient: vertical;
                -webkit-line-clamp: 3;
                overflow: hidden;
            }

            #${PREVIEW_ID} .yw-preview-assistant {
                margin-top: 9px;
                font-family: 'Google Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 13.5px;
                line-height: 1.55;
                font-weight: 400;
                opacity: 0.82;
                color: inherit;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
                display: -webkit-box;
                -webkit-box-orient: vertical;
                -webkit-line-clamp: 7;
                overflow: hidden;
            }

            @media (max-width: 800px) {
                #${RAIL_ID} {
                    right: 6px;
                    width: 38px;
                    --yw-nav-hit-width: 38px;
                }
                #${PREVIEW_ID} {
                    right: 51px;
                    width: min(380px, calc(100vw - 72px));
                }
            }
        `;

        (document.head || document.documentElement).appendChild(style);
    }

    /******************************************************************
     * UI 初始化
     ******************************************************************/
    function ensureUI() {
        installStyles();

        rail = document.getElementById(RAIL_ID);
        if (!rail) {
            rail = document.createElement('div');
            rail.id = RAIL_ID;
            rail.setAttribute('aria-label', 'Gemini conversation navigator');
            document.body.appendChild(rail);
        }

        preview = document.getElementById(PREVIEW_ID);
        if (!preview) {
            preview = document.createElement('div');
            preview.id = PREVIEW_ID;

            previewIndex = document.createElement('div');
            previewIndex.className = 'yw-preview-index';

            previewUser = document.createElement('div');
            previewUser.className = 'yw-preview-user';

            previewAssistant = document.createElement('div');
            previewAssistant.className = 'yw-preview-assistant';

            preview.appendChild(previewIndex);
            preview.appendChild(previewUser);
            preview.appendChild(previewAssistant);
            document.body.appendChild(preview);
        } else {
            previewIndex = preview.querySelector('.yw-preview-index');
            if (!previewIndex) {
                previewIndex = document.createElement('div');
                previewIndex.className = 'yw-preview-index';
                preview.prepend(previewIndex);
            }
            previewUser = preview.querySelector('.yw-preview-user');
            previewAssistant = preview.querySelector('.yw-preview-assistant');
        }
    }

    /******************************************************************
     * DOM 采集与回合匹配 (适配 Gemini 自定义组件结构)
     ******************************************************************/
    function cleanText(str) {
        if (!str) return '';
        return str
            .replace(/[\u200B-\u200D\uFEFF]/g, '')
            .replace(/\s+/g, ' ')
            .trim();
    }

    function getUserTextFromNode(userNode) {
        if (!userNode) return '';
        try {
            // 克隆节点避免直接修改真实页面 DOM
            const clone = userNode.cloneNode(true);

            // 移除干扰标签：按钮、图标、屏幕阅读器隐藏文本、重试/编辑按钮等
            const junks = clone.querySelectorAll(
                'button, gem-icon-button, [role="button"], mat-icon, gem-icon, ' +
                '.sr-only, .screen-reader-only, .visually-hidden, [aria-hidden="true"], ' +
                '.edit-button, .user-query-actions, .actions'
            );
            junks.forEach(el => el.remove());

            // 优先匹配主文本内容区域
            const textTarget = clone.querySelector(
                '.query-content, .query-text, [data-test-id="query-text"], .text-container, p, [role="paragraph"]'
            ) || clone;

            let raw = textTarget.innerText || textTarget.textContent || '';
            let text = cleanText(raw);

            // 1. 去除无障碍朗读前缀（如 "你说 "、"You said:" 等）
            text = text.replace(/^(你说|You said|User)[:：\s]*/i, '').trim();

            // 2. 检查是否有折叠省略摘要后紧跟完整文本的情况（如 "问题开头是真… 问题开头是真是假？详细请问"）
            const ellipsisMatch = text.match(/^(.+?)[…\.]{1,3}\s+(.+)$/);
            if (ellipsisMatch) {
                const prefix = ellipsisMatch[1].trim();
                const rest = ellipsisMatch[2].trim();
                if (rest.startsWith(prefix.slice(0, Math.min(prefix.length, 12)))) {
                    text = rest;
                }
            }

            // 3. 检查是否出现前半段和后半段完全相同（双倍渲染）的情况
            const halfLen = Math.floor(text.length / 2);
            for (let offset = 0; offset <= 4; offset++) {
                const h1 = text.slice(0, halfLen - offset).trim();
                const h2 = text.slice(halfLen - offset).trim();
                if (h1 && h1 === h2) {
                    text = h1;
                    break;
                }
            }

            return text;
        } catch (e) {
            return cleanText(userNode.innerText || userNode.textContent || '');
        }
    }

    function getAssistantTextFromNode(assistantNode) {
        if (!assistantNode) return '';
        // 避开 thinking/reasoning 折叠区或底部 actions
        const textTarget = assistantNode.querySelector(
            '.model-response-text, message-content, .markdown, [data-test-id="model-response-text"]'
        ) || assistantNode;

        return cleanText(textTarget.innerText || textTarget.textContent || '');
    }

    function collectTurns() {
        const collected = [];

        // 策略 1: 查找 Gemini 常用的 <user-query> 标签组件
        let userNodes = Array.from(document.querySelectorAll('user-query, [data-message-author="user"]'));

        // 策略 2: 降级回退 (如果 Google 更新了元素名)
        if (userNodes.length === 0) {
            userNodes = Array.from(document.querySelectorAll(
                '.user-query, .query-container, [data-test-id="user-query"]'
            ));
        }

        for (let i = 0; i < userNodes.length; i++) {
            const userEl = userNodes[i];
            // 查找对应的回复节点 (通常紧随在后，或者在其父容器后)
            let assistantEl = null;

            // 1. 尝试同级后续兄弟寻找 model-response
            let next = userEl.nextElementSibling;
            while (next) {
                if (next.matches('model-response, [data-message-author="model"], .model-response, [data-test-id="model-response"]')) {
                    assistantEl = next;
                    break;
                }
                if (next.querySelector('model-response, [data-message-author="model"], .model-response')) {
                    assistantEl = next.querySelector('model-response, [data-message-author="model"], .model-response');
                    break;
                }
                // 如果碰到了下一个 user-query，终止查找
                if (next.matches('user-query, [data-message-author="user"]') || next.querySelector('user-query')) {
                    break;
                }
                next = next.nextElementSibling;
            }

            // 2. 尝试从祖先容器查找相邻组件
            if (!assistantEl) {
                const parentRow = userEl.closest('.conversation-container, .chat-turn, [data-test-id="conversation-turn"]');
                if (parentRow) {
                    assistantEl = parentRow.querySelector('model-response, [data-message-author="model"], .model-response');
                }
            }

            const userText = getUserTextFromNode(userEl);
            const assistantText = assistantEl ? getAssistantTextFromNode(assistantEl) : '';
            let assistantHtml = '';
            if (assistantEl) {
                const richEl = assistantEl.querySelector(
                    '.model-response-text, message-content, .markdown, [data-test-id="model-response-text"]'
                ) || assistantEl;
                if (richEl && richEl.innerHTML) {
                    assistantHtml = richEl.innerHTML;
                }
            }

            collected.push({
                index: i,
                userNode: userEl,
                assistantNode: assistantEl,
                userText: userText || `Query ${i + 1}`,
                assistantText: assistantText,
                assistantHtml: assistantHtml
            });
        }

        return collected;
    }

    /******************************************************************
     * 密度自适应
     ******************************************************************/
    function updateRailDensity() {
        if (!rail) return;
        const total = turns.length;
        if (total <= 0) return;

        const maxAvailableHeight = window.innerHeight * 0.72;
        let gap = 8;
        let barHeight = 4;

        let requiredHeight = total * barHeight + (total - 1) * gap;
        if (requiredHeight > maxAvailableHeight) {
            gap = Math.max(3, Math.floor((maxAvailableHeight - total * barHeight) / (total - 1)));
            requiredHeight = total * barHeight + (total - 1) * gap;
            if (requiredHeight > maxAvailableHeight) {
                barHeight = Math.max(2, Math.floor((maxAvailableHeight - (total - 1) * gap) / total));
            }
        }

        rail.style.setProperty('--yw-nav-gap', `${gap}px`);
        rail.style.setProperty('--yw-nav-bar-height', `${barHeight}px`);
    }

    /******************************************************************
     * 渲染右侧导航条
     ******************************************************************/
    function renderTurns() {
        ensureUI();

        const latestTurns = collectTurns();
        const signature = latestTurns.map(t => `${t.userText.slice(0, 30)}_${Boolean(t.assistantNode)}`).join('|');

        if (signature === turnSignature && latestTurns.length === turns.length) {
            return;
        }

        turns = latestTurns;
        turnSignature = signature;

        if (turns.length < 1) {
            rail.style.display = 'none';
            if (preview) preview.classList.remove('yw-visible');
            return;
        }

        rail.style.display = 'flex';
        // 保留顶部控制栏（手柄和离线保存按钮），只清空导航条
        const existingControls = rail.querySelector('.yw-nav-controls');
        rail.replaceChildren();

        turns.forEach((turn, idx) => {
            const bar = document.createElement('button');
            bar.className = 'yw-turn-bar';
            bar.type = 'button';
            bar.setAttribute('aria-label', `Jump to #${idx + 1}: ${turn.userText.slice(0, 40)}`);

            bar.addEventListener('mouseenter', () => showPreview(idx, bar));
            bar.addEventListener('mouseleave', scheduleHidePreview);
            bar.addEventListener('click', (e) => {
                e.stopPropagation();
                jumpToTurn(idx);
            });

            rail.appendChild(bar);
        });

        // 重新把 controls 置于顶部
        if (existingControls) {
            rail.prepend(existingControls);
        }

        // 安装拖拽与离线导出
        if (window.__YW_NAV_SHARED__) {
            window.__YW_NAV_SHARED__.setupRailControls({
                rail,
                preview,
                platformName: 'Gemini',
                accentColor: '#1a73e8',
                getTurnsData: () => turns.map(t => {
                    let assistantHtml = '';
                    if (t.assistantNode) {
                        const richEl = t.assistantNode.querySelector('.model-response-text, message-content, .markdown, [data-test-id="model-response-text"]') || t.assistantNode;
                        if (richEl && richEl.innerHTML) {
                            assistantHtml = richEl.innerHTML;
                        }
                    }
                    return {
                        user: (t.userNode && getUserTextFromNode(t.userNode)) || t.userText,
                        assistant: assistantHtml || t.assistantHtml || (t.assistantNode && getAssistantTextFromNode(t.assistantNode)) || t.assistantText || ''
                    };
                }),
                getConversationTitle: () => document.title.replace(/\s*-\s*Gemini.*$/i, '').trim() || 'Gemini 对话记录'
            });
        }

        updateRailDensity();
        updateActiveTurn();
    }

    /******************************************************************
     * 预览浮窗控制
     ******************************************************************/
    function showPreview(index, bar) {
        if (hideTimer) {
            clearTimeout(hideTimer);
            hideTimer = null;
        }

        const turn = turns[index];
        if (!turn) return;

        // 重新拉取最新渲染出来的文本（防止正在打字输出）
        const userText = getUserTextFromNode(turn.userNode) || turn.userText;
        const assistantText = getAssistantTextFromNode(turn.assistantNode) || turn.assistantText;

        if (previewIndex) {
            previewIndex.textContent = `${index + 1} / ${turns.length}`;
        }
        previewUser.textContent = userText || '（用户输入）';
        previewAssistant.textContent = assistantText || '（思考中 / 正在回复…）';

        // 垂直定位对齐当前的 bar
        const barRect = bar.getBoundingClientRect();
        const previewTop = Math.min(
            Math.max(20, barRect.top - 40),
            window.innerHeight - 380
        );

        preview.style.top = `${previewTop}px`;
        if (window.__YW_NAV_SHARED__ && typeof window.__YW_NAV_SHARED__.positionPreview === 'function') {
            window.__YW_NAV_SHARED__.positionPreview(rail, preview, previewTop);
        }
        preview.classList.add('yw-visible');
    }

    function scheduleHidePreview() {
        if (hideTimer) clearTimeout(hideTimer);
        hideTimer = setTimeout(() => {
            if (preview) preview.classList.remove('yw-visible');
        }, 120);
    }

    /******************************************************************
     * 跳转至该轮对话
     ******************************************************************/
    function jumpToTurn(index) {
        const turn = turns[index];
        if (!turn || !turn.userNode) return;

        const target = turn.userNode;
        target.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
            inline: 'nearest'
        });

        setActive(index);
    }

    function setActive(index) {
        if (activeIndex === index) return;
        activeIndex = index;

        if (!rail) return;
        const bars = rail.querySelectorAll('.yw-turn-bar');
        bars.forEach((bar, idx) => {
            if (idx === index) {
                bar.classList.add('yw-active');
            } else {
                bar.classList.remove('yw-active');
            }
        });
    }

    /******************************************************************
     * 滚动联动高亮 (Active Bar 计算)
     ******************************************************************/
    function updateActiveTurn() {
        if (!turns.length) return;

        const viewportCenter = window.innerHeight * 0.35;
        let bestIndex = 0;
        let minDistance = Infinity;

        turns.forEach((turn, idx) => {
            if (!turn.userNode || !turn.userNode.isConnected) return;
            const rect = turn.userNode.getBoundingClientRect();
            const dist = Math.abs(rect.top - viewportCenter);

            if (rect.top <= viewportCenter + 100) {
                bestIndex = idx;
            }
        });

        setActive(bestIndex);
    }

    function scheduleActiveUpdate() {
        if (activeRAF !== null) return;
        activeRAF = requestAnimationFrame(() => {
            activeRAF = null;
            updateActiveTurn();
        });
    }

    /******************************************************************
     * 路由监听 & 变更检测
     ******************************************************************/
    function checkUrlChange() {
        if (location.pathname !== currentChatPath) {
            currentChatPath = location.pathname;
            turns = [];
            turnSignature = '';
            if (rail) rail.replaceChildren();
            renderTurns();
        }
    }

    function observeChanges() {
        // 监听 URL 变化
        window.addEventListener('popstate', checkUrlChange);
        window.addEventListener('hashchange', checkUrlChange);

        for (const method of ['pushState', 'replaceState']) {
            const original = history[method];
            history[method] = function (...args) {
                const res = original.apply(this, args);
                setTimeout(checkUrlChange, 100);
                return res;
            };
        }

        // 监听 DOM 变化
        const observer = new MutationObserver(() => {
            if (rebuildTimer) clearTimeout(rebuildTimer);
            rebuildTimer = setTimeout(() => {
                renderTurns();
            }, 300);
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        // 捕获所有可能内部容器的滚动
        document.addEventListener('scroll', scheduleActiveUpdate, true);
        window.addEventListener('resize', () => {
            updateRailDensity();
            scheduleActiveUpdate();
        });

        // 兜底定时刷新
        setInterval(renderTurns, 2500);
    }

    /******************************************************************
     * 启动
     ******************************************************************/
    function init() {
        ensureUI();
        renderTurns();
        observeChanges();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init, { once: true });
    } else {
        init();
    }
})();
