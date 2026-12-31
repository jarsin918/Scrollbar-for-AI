// Scrollbar for Grok Navigation Script
// Supports grok.com and x.com/i/grok conversation turns, hover preview, and click-to-jump
(function () {
    'use strict';

    if (document.getElementById('yw-grok-turn-rail')) return;

    const RAIL_ID = 'yw-grok-turn-rail';
    const PREVIEW_ID = 'yw-grok-turn-preview';
    const STYLE_ID = 'yw-grok-turn-nav-style';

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
     * CSS 样式 (融入 Grok/xAI 纯黑与高对比未来感设计)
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
                gap: 5px;
                margin-bottom: 2px;
                opacity: 0.45;
                transition: opacity 150ms ease;
            }
            #${RAIL_ID}:hover .yw-nav-controls {
                opacity: 0.95;
            }
            #${RAIL_ID} .yw-nav-handle,
            #${RAIL_ID} .yw-nav-export-btn {
                display: flex;
                align-items: center;
                justify-content: center;
                width: 18px;
                height: 18px;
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
                transform: scale(1.1);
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
                background: rgba(130, 130, 130, 0.45);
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
                background: rgba(240, 240, 240, 0.85);
            }

            #${RAIL_ID} .yw-turn-bar.yw-active {
                width: 36px;
                background: #ffffff; /* 醒目的白色高亮 */
                box-shadow: 0 0 8px rgba(255, 255, 255, 0.6);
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
                background: rgba(18, 18, 18, 0.95);
                color: #f1f1f1;
                border: 1px solid rgba(255, 255, 255, 0.15);
                box-shadow:
                    0 10px 35px rgba(0, 0, 0, 0.7),
                    0 2px 8px rgba(0, 0, 0, 0.4);
                backdrop-filter: blur(20px);
                -webkit-backdrop-filter: blur(20px);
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
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 12px;
                line-height: 1.5;
                font-weight: 600;
                letter-spacing: 0.02em;
                color: #ffffff;
                background: rgba(255, 255, 255, 0.15);
                border: 1px solid rgba(255, 255, 255, 0.2);
            }

            #${PREVIEW_ID} .yw-preview-user {
                margin: 0;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 15px;
                line-height: 1.48;
                font-weight: 600;
                color: #ffffff;
                white-space: pre-wrap;
                overflow-wrap: anywhere;
                display: -webkit-box;
                -webkit-box-orient: vertical;
                -webkit-line-clamp: 3;
                overflow: hidden;
            }

            #${PREVIEW_ID} .yw-preview-assistant {
                margin-top: 9px;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 13.5px;
                line-height: 1.55;
                font-weight: 400;
                opacity: 0.85;
                color: #d1d1d1;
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
            rail.setAttribute('aria-label', 'Grok conversation navigator');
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
     * DOM 采集与解析 (适配 grok.com 及 x.com/i/grok)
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
        const textTarget = userNode.querySelector('.message-bubble, p, div[dir="auto"]') || userNode;
        return cleanText(textTarget.innerText || textTarget.textContent || '');
    }

    function getAssistantTextFromNode(assistantNode) {
        if (!assistantNode) return '';
        const textTarget = assistantNode.querySelector(
            '.response-content, .markdown, .message-bubble, .prose, div[dir="auto"]'
        ) || assistantNode;
        return cleanText(textTarget.innerText || textTarget.textContent || '');
    }

    function collectTurns() {
        const collected = [];

        // 策略 1: grok.com 常用的 .items-end (用户靠右) 与 .items-start (Grok靠左)
        const userBubbles = Array.from(document.querySelectorAll(
            '.items-end .message-bubble, div[data-testid*="user-message"], [data-message-author="user"]'
        ));

        const assistantBubbles = Array.from(document.querySelectorAll(
            '.items-start .message-bubble, div[data-testid*="assistant-message"], [data-message-author="assistant"], .response-content'
        ));

        // 策略 2: 降级适配 x.com/i/grok 聊天流
        if (userBubbles.length === 0) {
            const allBubbles = Array.from(document.querySelectorAll('.message-bubble, article[data-testid="tweet"]'));
            for (let i = 0; i < allBubbles.length; i++) {
                const b = allBubbles[i];
                // 检查是否右对齐或拥有 user 标识
                const isUser = b.closest('.items-end') || b.parentElement?.classList?.contains('items-end') || (i % 2 === 0);
                if (isUser) {
                    userBubbles.push(b);
                } else {
                    assistantBubbles.push(b);
                }
            }
        }

        for (let i = 0; i < userBubbles.length; i++) {
            const userEl = userBubbles[i];
            const assistantEl = assistantBubbles[i] || null;

            const userText = getUserTextFromNode(userEl);
            const assistantText = assistantEl ? getAssistantTextFromNode(assistantEl) : '';
            let assistantHtml = '';
            if (assistantEl) {
                const richEl = assistantEl.querySelector(
                    '.response-content, .markdown, .prose, [data-testid="message-text"]'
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
                platformName: 'Grok',
                accentColor: '#ffffff',
                getTurnsData: () => turns.map(t => {
                    let assistantHtml = '';
                    if (t.assistantNode) {
                        const richEl = t.assistantNode.querySelector('.response-content, .markdown, .prose, [data-testid="message-text"]') || t.assistantNode;
                        if (richEl && richEl.innerHTML) {
                            assistantHtml = richEl.innerHTML;
                        }
                    }
                    return {
                        user: (t.userNode && getUserTextFromNode(t.userNode)) || t.userText,
                        assistant: assistantHtml || t.assistantHtml || (t.assistantNode && getAssistantTextFromNode(t.assistantNode)) || t.assistantText || ''
                    };
                }),
                getConversationTitle: () => document.title.replace(/\s*-\s*Grok.*$/i, '').trim() || 'Grok 对话记录'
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

        const userText = getUserTextFromNode(turn.userNode) || turn.userText;
        const assistantText = getAssistantTextFromNode(turn.assistantNode) || turn.assistantText;

        if (previewIndex) {
            previewIndex.textContent = `${index + 1} / ${turns.length}`;
        }
        previewUser.textContent = userText || '（用户提问）';
        previewAssistant.textContent = assistantText || '（Grok 正在思考/回答…）';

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

        turns.forEach((turn, idx) => {
            if (!turn.userNode || !turn.userNode.isConnected) return;
            const rect = turn.userNode.getBoundingClientRect();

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

        document.addEventListener('scroll', scheduleActiveUpdate, true);
        window.addEventListener('resize', () => {
            updateRailDensity();
            scheduleActiveUpdate();
        });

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
