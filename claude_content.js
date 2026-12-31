// Scrollbar for Claude Navigation Script
// Supports claude.ai conversation turns, hover preview, and click-to-jump
(function () {
    'use strict';

    if (document.getElementById('yw-claude-turn-rail')) return;

    const RAIL_ID = 'yw-claude-turn-rail';
    const PREVIEW_ID = 'yw-claude-turn-preview';
    const STYLE_ID = 'yw-claude-turn-nav-style';

    let rail = null;
    let preview = null;
    let previewUser = null;
    let previewAssistant = null;
    let previewIndex = null;

    let turns = [];
    let turnSignature = '';
    let activeIndex = -1;
    let rebuildTimer = null;
    let hideTimer = null;
    let activeRAF = null;
    let currentChatPath = location.pathname;

    /******************************************************************
     * CSS 样式 (融入 Claude 的暖色/深色雅致风格)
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
                color: #706f6e;
                transition: opacity 150ms ease, color 150ms ease;
            }
            @media (prefers-color-scheme: dark) {
                #${RAIL_ID} .yw-nav-controls {
                    color: #b4b0a7;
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
                color: #da7756;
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
                background: rgba(140, 130, 120, 0.38);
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
                background: rgba(60, 50, 40, 0.75);
            }

            @media (prefers-color-scheme: dark) {
                #${RAIL_ID} .yw-turn-bar {
                    background: rgba(210, 200, 190, 0.35);
                }
                #${RAIL_ID} .yw-turn-bar:hover,
                #${RAIL_ID} .yw-turn-bar:focus-visible {
                    background: rgba(240, 230, 220, 0.85);
                }
            }

            #${RAIL_ID} .yw-turn-bar.yw-active {
                width: 36px;
                background: #da7756; /* Claude 标志性陶土橙高亮 */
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
                background: rgba(255, 253, 250, 0.96);
                color: #2c2523;
                border: 1px solid rgba(80, 60, 40, 0.12);
                box-shadow:
                    0 10px 35px rgba(50, 30, 20, 0.12),
                    0 2px 8px rgba(50, 30, 20, 0.05);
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
                    background: rgba(38, 36, 33, 0.96);
                    color: #ece8e1;
                    border: 1px solid rgba(255, 250, 240, 0.12);
                    box-shadow: 0 10px 35px rgba(0, 0, 0, 0.45);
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
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 12px;
                line-height: 1.5;
                font-weight: 600;
                letter-spacing: 0.02em;
                color: #da7756;
                background: rgba(218, 119, 86, 0.12);
            }

            #${PREVIEW_ID} .yw-preview-user {
                margin: 0;
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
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
                font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
                font-size: 13.5px;
                line-height: 1.55;
                font-weight: 400;
                opacity: 0.84;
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
            rail.setAttribute('aria-label', 'Claude conversation navigator');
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
            previewUser = preview.querySelector('.yw-preview-user');
            previewAssistant = preview.querySelector('.yw-preview-assistant');
        }
    }

    /******************************************************************
     * DOM 采集与解析 (适配 Claude.ai)
     ******************************************************************/
    function cleanText(str) {
        if (!str) return '';
        return str
            .replace(/[\u200B-\u200D\uFEFF]/g, '')
            .replace(/[^\S\r\n]+/g, ' ')   // 仅将水平空白（空格/制表符）折叠为单空格，保留回车和换行
            .replace(/\n\s+/g, '\n')       // 消除换行后多余的空行前导空格
            .replace(/\n{3,}/g, '\n\n')    // 最多保留两个连续换行（段落间距）
            .trim();
    }

    function getUserTextFromNode(userNode) {
        if (!userNode) return '';
        const textTarget = userNode.querySelector(
            '.font-user-message, [data-testid="user-message"], p, .whitespace-pre-wrap'
        ) || userNode;

        return cleanText(textTarget.innerText || textTarget.textContent || '');
    }

    function getAssistantTextFromNode(assistantNode) {
        if (!assistantNode) return '';
        const textTarget = assistantNode.querySelector(
            '.font-claude-response, .font-claude-message, .standard-markdown, .progressive-markdown, .markdown, .prose'
        ) || assistantNode;

        return cleanText(textTarget.innerText || textTarget.textContent || '');
    }

    // 选择器集中管理：Claude 改版时只需要改这里
    const USER_SELECTORS = [
        '[data-testid="user-message"]',
        '[data-testid="human-message"]',
        '[data-testid="message-human"]',
        '.font-user-message'
    ].join(',');

    const ASSISTANT_SELECTORS = [
        '.font-claude-response',
        '.font-claude-message',
        '[data-testid="ai-message"]',
        '[data-testid="assistant-message"]',
        '[data-testid="message-assistant"]'
    ].join(',');

    // 去重（只保留最外层）并按文档顺序排序，避免嵌套命中造成重复/错位
    function uniqueOutermost(nodes) {
        const list = nodes.filter(n => !nodes.some(o => o !== n && o.contains(n)));
        return list.sort((a, b) =>
            (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) ? -1 : 1
        );
    }

    let warnedEmpty = false;

    function collectDomTurns() {
        const userNodes = uniqueOutermost(Array.from(document.querySelectorAll(USER_SELECTORS)));
        const assistantNodes = uniqueOutermost(Array.from(document.querySelectorAll(ASSISTANT_SELECTORS)));

        if (userNodes.length === 0) {
            if (!warnedEmpty && /^\/chat\//.test(location.pathname)) {
                warnedEmpty = true;
                console.warn('[Claude Nav] 没找到用户消息节点，请检查 USER_SELECTORS 是否与当前 DOM 匹配');
            }
            return [];
        }
        warnedEmpty = false;

        const collected = [];
        for (let i = 0; i < userNodes.length; i++) {
            const userEl = userNodes[i];
            const nextUser = userNodes[i + 1] || null;

            // 取「在本条用户消息之后、下一条用户消息之前」的第一个回复节点
            const assistantEl = assistantNodes.find(a => {
                const afterUser = userEl.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_FOLLOWING;
                const beforeNext = !nextUser ||
                    (nextUser.compareDocumentPosition(a) & Node.DOCUMENT_POSITION_PRECEDING);
                return afterUser && beforeNext;
            }) || null;

            const userText = getUserTextFromNode(userEl);
            const assistantText = assistantEl ? getAssistantTextFromNode(assistantEl) : '';

            collected.push({
                index: i,
                userNode: userEl,
                assistantNode: assistantEl,
                userText: userText || `Query ${i + 1}`,
                assistantText: assistantText
            });
        }
        return collected;
    }

    /******************************************************************
     * 全量对话数据：Claude 只会把视口附近的消息渲染到 DOM（虚拟列表），
     * 所以从接口拿完整对话，再把当前挂载的 DOM 节点按文本匹配回去
     ******************************************************************/
    let apiTurns = [];
    let apiConvId = null;
    let apiBusy = false;
    let apiLastFetch = 0;
    let apiMiss = 0;
    let orgId = null;
    let nodeIndexCache = new WeakMap();
    let seeking = false;
    let seekToken = 0;

    const sleep = (ms) => new Promise(r => setTimeout(r, ms));
    const norm = (str) => cleanText(str).slice(0, 40).toLowerCase();

    function getConvId() {
        const m = location.pathname.match(/\/chat\/([0-9a-fA-F-]{36})/);
        return m ? m[1] : null;
    }

    async function ensureOrgId() {
        if (orgId) return orgId;
        const m = document.cookie.match(/(?:^|;\s*)lastActiveOrg=([^;]+)/);
        if (m) {
            orgId = decodeURIComponent(m[1]);
            return orgId;
        }
        const res = await fetch('/api/organizations', { credentials: 'include' });
        const list = await res.json();
        orgId = list && list[0] && list[0].uuid;
        return orgId;
    }

    function messageText(m) {
        if (m.text) return m.text.trim();
        if (Array.isArray(m.content)) {
            return m.content
                .filter(c => c.type === 'text' && c.text)
                .map(c => c.text.trim())
                .join('\n\n');
        }
        return '';
    }

    async function fetchApiTurns() {
        const convId = getConvId();
        if (!convId || apiBusy) return;
        apiBusy = true;
        apiLastFetch = Date.now();
        const prevCount = apiTurns.length;
        try {
            const org = await ensureOrgId();
            const res = await fetch(
                `/api/organizations/${org}/chat_conversations/${convId}?tree=True&rendering_mode=messages&render_all_tools=true`,
                { credentials: 'include' }
            );
            if (!res.ok) throw new Error('HTTP ' + res.status);
            const data = await res.json();
            if (convId !== getConvId()) return; // 期间已切换对话

            const list = [];
            (data.chat_messages || []).forEach(m => {
                if (m.sender === 'human') {
                    list.push({ user: messageText(m) || `Query ${list.length + 1}`, assistant: '' });
                } else if (m.sender === 'assistant' && list.length) {
                    const t = messageText(m);
                    if (t) list[list.length - 1].assistant = t;
                }
            });

            if (list.length) {
                apiTurns = list;
                apiMiss = (list.length !== prevCount || !prevCount) ? 0 : apiMiss + 1;
            } else {
                apiMiss++;
            }
        } catch (err) {
            apiMiss++;
            console.info('[Claude Nav] 接口获取失败，退回 DOM 模式：', err);
        } finally {
            apiBusy = false;
            turnSignature = '';   // 强制重新渲染
            renderTurns();
        }
    }

    function maybeRefreshApi() {
        const convId = getConvId();
        if (!convId) {
            apiTurns = [];
            return;
        }
        if (convId !== apiConvId) {
            apiConvId = convId;
            apiTurns = [];
            apiMiss = 0;
            apiLastFetch = 0;
        }

        let need = apiTurns.length === 0;
        if (!need && turns.length) need = getMountedMap().unmatched > 0;
        if (!need) return;

        const wait = Math.min(30000, 3000 * Math.pow(2, apiMiss));
        if (Date.now() - apiLastFetch < wait) return;
        fetchApiTurns();
    }

    // 当前挂载在 DOM 里的消息 -> 在完整 turns 里的下标
    function getMountedMap() {
        const dom = collectDomTurns();
        const map = new Map();
        let pointer = 0;
        let unmatched = 0;

        for (const d of dom) {
            let found = nodeIndexCache.has(d.userNode) ? nodeIndexCache.get(d.userNode) : -1;

            if (found < 0) {
                const key = norm(getUserTextFromNode(d.userNode));
                if (key) {
                    for (let i = pointer; i < turns.length; i++) {
                        const k = norm(turns[i].user);
                        if (k && (k.startsWith(key) || key.startsWith(k))) {
                            found = i;
                            break;
                        }
                    }
                }
            }

            if (found >= 0) {
                nodeIndexCache.set(d.userNode, found);
                map.set(found, { userNode: d.userNode, assistantNode: d.assistantNode });
                pointer = found + 1;
            } else {
                unmatched++;
            }
        }
        return { map, unmatched };
    }

    function findScroller(el) {
        let n = el.parentElement;
        while (n && n !== document.body) {
            const st = getComputedStyle(n);
            if (/(auto|scroll)/.test(st.overflowY) && n.scrollHeight > n.clientHeight + 10) return n;
            n = n.parentElement;
        }
        return document.scrollingElement || document.documentElement;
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
        maybeRefreshApi();

        const source = apiTurns.length
            ? apiTurns
            : collectDomTurns().map(t => ({ user: t.userText, assistant: t.assistantText }));
        const signature = source.map(t => t.user.slice(0, 30)).join('|');

        if (signature === turnSignature && source.length === turns.length) {
            return;
        }

        turns = source;
        turnSignature = signature;
        nodeIndexCache = new WeakMap();
        activeIndex = -1;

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
            bar.setAttribute('aria-label', `Jump to #${idx + 1}: ${turn.user.slice(0, 40)}`);

            bar.addEventListener('mouseenter', () => showPreview(idx, bar));
            bar.addEventListener('mouseleave', scheduleHidePreview);
            bar.addEventListener('click', (e) => {
                e.stopPropagation();
                jumpToTurn(idx);
            });

            rail.appendChild(bar);
        });

        if (existingControls) {
            rail.prepend(existingControls);
        }

        // 安装拖拽与离线导出
        if (window.__YW_NAV_SHARED__) {
            window.__YW_NAV_SHARED__.setupRailControls({
                rail,
                preview,
                platformName: 'Claude',
                accentColor: '#da7756',
                getTurnsData: () => turns.map((t, i) => {
                    const hit = getMountedMap().map.get(i);
                    let assistantContent = t.assistant;
                    if (hit && hit.assistantNode) {
                        const richEl = hit.assistantNode.querySelector(
                            '.font-claude-response, .font-claude-message, .standard-markdown, .progressive-markdown, .markdown, .prose'
                        ) || hit.assistantNode;
                        if (richEl && richEl.innerHTML) {
                            assistantContent = richEl.innerHTML;
                        }
                    }
                    return {
                        user: (hit && getUserTextFromNode(hit.userNode)) || t.user,
                        assistant: assistantContent || (hit && hit.assistantNode && getAssistantTextFromNode(hit.assistantNode)) || t.assistant
                    };
                }),
                getConversationTitle: () => document.title.replace(/\s*-\s*Claude.*$/i, '').trim() || 'Claude 对话记录'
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

        const hit = getMountedMap().map.get(index);
        const userText = (hit && getUserTextFromNode(hit.userNode)) || turn.user;
        const assistantText =
            (hit && hit.assistantNode && getAssistantTextFromNode(hit.assistantNode)) || turn.assistant;

        previewIndex.textContent = `${index + 1} / ${turns.length}`;
        previewUser.textContent = userText || '（用户提问）';
        previewAssistant.textContent = assistantText || '（Claude 正在回答…）';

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
    async function jumpToTurn(index) {
        if (!turns[index]) return;
        const token = ++seekToken;
        seeking = true;
        setActive(index);

        let landed = false;
        try {
            for (let attempt = 0; attempt < 60; attempt++) {
                if (token !== seekToken) return;

                const { map } = getMountedMap();
                const hit = map.get(index);
                if (hit) {
                    hit.userNode.scrollIntoView({ behavior: 'smooth', block: 'start', inline: 'nearest' });
                    landed = true;
                    return;
                }

                if (!map.size) {
                    await sleep(120);
                    continue;
                }

                // 目标还没渲染：朝目标方向滚动，让虚拟列表把它挂载出来
                const idxs = Array.from(map.keys());
                const minI = Math.min(...idxs);
                const maxI = Math.max(...idxs);
                const dir = index < minI ? -1 : 1;
                const nearest = dir < 0 ? minI : maxI;
                const scroller = findScroller(map.get(nearest).userNode);
                const avgTurnH = scroller.scrollHeight / Math.max(1, turns.length);
                const step = Math.max(
                    scroller.clientHeight * 0.8,
                    Math.abs(index - nearest) * avgTurnH * 0.5
                );
                scroller.scrollBy({ top: dir * step, behavior: 'auto' });
                await sleep(120);
            }
        } finally {
            if (landed) {
                setTimeout(() => { if (token === seekToken) seeking = false; }, 900);
            } else if (token === seekToken) {
                seeking = false;
            }
        }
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
        if (!turns.length || seeking) return;

        const { map } = getMountedMap();
        if (!map.size) return;

        const threshold = window.innerHeight * 0.35 + 100;
        let best = -1;
        let firstMounted = Infinity;

        map.forEach((m, idx) => {
            firstMounted = Math.min(firstMounted, idx);
            if (m.userNode.getBoundingClientRect().top <= threshold) {
                best = Math.max(best, idx);
            }
        });

        // 所有已挂载消息都在视口下方：说明当前位置在它们之前
        if (best < 0) best = Math.max(0, firstMounted - 1);
        setActive(best);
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
            apiTurns = [];
            apiConvId = null;
            activeIndex = -1;
            seekToken++;
            seeking = false;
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
