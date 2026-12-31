// Shared Drag, Position Memory and Offline HTML Export Module
(function (global) {
    'use strict';

    const STORAGE_KEY_RATIO = 'yw-scrollbar-nav-pos-ratio';
    const STORAGE_KEY_XY = 'yw-scrollbar-nav-pos-xy';

    /**
     * 读取保存的 2D 位置比率 { xRatio, yRatio }（默认 null 表示右侧垂直居中）
     */
    function getSavedPosXY() {
        try {
            const raw = localStorage.getItem(STORAGE_KEY_XY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed && typeof parsed.xRatio === 'number' && typeof parsed.yRatio === 'number') {
                    return {
                        xRatio: Math.max(0, Math.min(1, parsed.xRatio)),
                        yRatio: Math.max(0, Math.min(1, parsed.yRatio))
                    };
                }
            }
            const legacy = parseFloat(localStorage.getItem(STORAGE_KEY_RATIO));
            if (!isNaN(legacy) && legacy >= 0.05 && legacy <= 0.95) {
                return { xRatio: null, yRatio: legacy };
            }
        } catch (e) {}
        return null;
    }

    /**
     * 保存 2D 位置比率
     */
    function setSavedPosXY(pos) {
        try {
            if (!pos) {
                localStorage.removeItem(STORAGE_KEY_XY);
                localStorage.removeItem(STORAGE_KEY_RATIO);
                return;
            }
            localStorage.setItem(STORAGE_KEY_XY, JSON.stringify({
                xRatio: Number(pos.xRatio.toFixed(4)),
                yRatio: Number(pos.yRatio.toFixed(4))
            }));
        } catch (e) {}
    }

    /**
     * 兼容旧接口
     */
    function getSavedPosRatio() {
        const xy = getSavedPosXY();
        return xy && typeof xy.yRatio === 'number' ? xy.yRatio : 0.5;
    }

    /**
     * 将坐标或比率应用到轨道（支持全屏任意 2D 位置）
     */
    function applyPosXY(rail, pos) {
        if (!rail) return;
        if (!pos) {
            rail.style.left = '';
            rail.style.right = '';
            rail.style.bottom = '';
            rail.style.top = '50%';
            rail.style.transform = 'translateY(-50%)';
            rail.style.alignItems = '';
            return;
        }
        if (pos.xRatio === null || typeof pos.xRatio !== 'number') {
            rail.style.left = '';
            rail.style.right = '';
            rail.style.bottom = '';
            rail.style.top = `${(pos.yRatio * 100).toFixed(2)}%`;
            rail.style.transform = 'translateY(-50%)';
            rail.style.alignItems = '';
            return;
        }
        const winW = window.innerWidth || 1200;
        const winH = window.innerHeight || 800;
        const rect = rail.getBoundingClientRect();
        const railW = Math.max(rect.width || 44, 32);
        const railH = Math.max(rect.height || 120, 44);
        const pad = 6;
        const maxLeft = Math.max(pad, winW - railW - pad);
        const maxTop = Math.max(pad, winH - railH - pad);
        const left = pad + pos.xRatio * Math.max(0, maxLeft - pad);
        const top = pad + pos.yRatio * Math.max(0, maxTop - pad);

        rail.style.right = 'auto';
        rail.style.bottom = 'auto';
        rail.style.left = `${Math.round(left)}px`;
        rail.style.top = `${Math.round(top)}px`;
        rail.style.transform = 'none';
        rail.style.alignItems = (left + railW / 2 < winW / 2) ? 'flex-start' : 'flex-end';
    }

    /**
     * 根据轨道当前位置智能定位预览卡片（在左侧还是右侧显示）
     */
    function positionPreview(rail, preview, topPx) {
        if (!preview) return;
        if (typeof topPx === 'number' && !isNaN(topPx)) {
            preview.style.top = `${Math.round(topPx)}px`;
        }
        if (!rail) return;
        const railRect = rail.getBoundingClientRect();
        const winW = window.innerWidth || 1200;
        const gap = 12;
        const previewW = preview.offsetWidth || 380;
        preview.style.right = 'auto';
        if (railRect.left + railRect.width / 2 < winW / 2) {
            const left = Math.min(winW - previewW - 12, railRect.right + gap);
            preview.style.left = `${Math.max(12, Math.round(left))}px`;
        } else {
            const left = Math.max(12, railRect.left - previewW - gap);
            preview.style.left = `${Math.round(left)}px`;
        }
    }

    /**
     * 为 Rail 安装可拖动 Handle 和离线下载按钮
     */
    function setupRailControls(options) {
        const {
            rail,
            preview,
            platformName = 'AI',
            accentColor = '#1a73e8',
            capturePageStyles = false,
            getTurnsData, // 返回 [{ user: string, assistant: string }]
            getConversationTitle = () => document.title || `${platformName} Conversation`
        } = options;

        if (!rail) return;

        // 注入自包含的控制手柄与下载按钮样式（确保无论在任何平台都不会被隐形或未加载样式覆盖）
        if (!document.getElementById('yw-nav-controls-style')) {
            const cStyle = document.createElement('style');
            cStyle.id = 'yw-nav-controls-style';
            cStyle.textContent = `
                .yw-nav-controls {
                    display: flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    gap: 6px !important;
                    margin-bottom: 6px !important;
                    opacity: 0.7 !important;
                    color: inherit !important;
                    transition: opacity 150ms ease !important;
                    z-index: 10 !important;
                    flex: 0 0 auto !important;
                }
                .yw-nav-controls:hover,
                #rail:hover .yw-nav-controls,
                #yw-claude-turn-rail:hover .yw-nav-controls,
                #yw-gemini-turn-rail:hover .yw-nav-controls,
                #yw-grok-turn-rail:hover .yw-nav-controls {
                    opacity: 1 !important;
                }
                .yw-nav-handle,
                .yw-nav-export-btn {
                    display: flex !important;
                    align-items: center !important;
                    justify-content: center !important;
                    width: 20px !important;
                    height: 20px !important;
                    border-radius: 4px !important;
                    cursor: pointer !important;
                    color: #888 !important;
                    background: rgba(128, 128, 128, 0.12) !important;
                    transition: all 120ms ease !important;
                    box-sizing: border-box !important;
                }
                @media (prefers-color-scheme: dark) {
                    .yw-nav-handle,
                    .yw-nav-export-btn {
                        color: #bbb !important;
                        background: rgba(255, 255, 255, 0.12) !important;
                    }
                }
                .yw-nav-handle {
                    cursor: move !important;
                    touch-action: none !important;
                }
                .yw-nav-handle:hover,
                .yw-nav-export-btn:hover {
                    background: rgba(128, 128, 128, 0.28) !important;
                    color: ${accentColor} !important;
                    transform: scale(1.12) !important;
                }
                body.yw-nav-dragging,
                body.yw-nav-dragging * {
                    cursor: grabbing !important;
                    user-select: none !important;
                }
            `;
            (document.head || document.documentElement).appendChild(cStyle);
        }

        // 恢复持久化位置
        applyPosXY(rail, getSavedPosXY());

        if (!rail.__ywResizeBound) {
            rail.__ywResizeBound = true;
            window.addEventListener('resize', () => {
                const saved = getSavedPosXY();
                if (saved) applyPosXY(rail, saved);
            });
        }

        let controls = rail.querySelector('.yw-nav-controls');
        if (!controls) {
            // 创建顶部控制器容器
            controls = document.createElement('div');
            controls.className = 'yw-nav-controls';

            // 1. 拖拽手柄
            const handle = document.createElement('div');
            handle.className = 'yw-nav-handle';
            handle.setAttribute('title', '按住可自由拖动到屏幕任意位置，双击恢复默认');
            
            const svgNS = 'http://www.w3.org/2000/svg';
            const handleSvg = document.createElementNS(svgNS, 'svg');
            handleSvg.setAttribute('viewBox', '0 0 24 24');
            handleSvg.setAttribute('width', '13');
            handleSvg.setAttribute('height', '13');
            handleSvg.setAttribute('fill', 'currentColor');
            const handlePath = document.createElementNS(svgNS, 'path');
            handlePath.setAttribute('d', 'M9 5h2v2H9V5zm4 0h2v2h-2V5zm-4 6h2v2H9v-2zm4 0h2v2h-2v-2zm-4 6h2v2H9v-2zm4 0h2v2h-2v-2z');
            handleSvg.appendChild(handlePath);
            handle.appendChild(handleSvg);

            // 2. 离线保存按钮
            const exportBtn = document.createElement('div');
            exportBtn.className = 'yw-nav-export-btn';
            exportBtn.setAttribute('title', '离线导出当前完整对话（生成单文件 HTML，断网/离线在 Chrome 中即可阅读）');
            
            const exportSvg = document.createElementNS(svgNS, 'svg');
            exportSvg.setAttribute('viewBox', '0 0 24 24');
            exportSvg.setAttribute('width', '13');
            exportSvg.setAttribute('height', '13');
            exportSvg.setAttribute('fill', 'none');
            exportSvg.setAttribute('stroke', 'currentColor');
            exportSvg.setAttribute('stroke-width', '2.2');
            exportSvg.setAttribute('stroke-linecap', 'round');
            exportSvg.setAttribute('stroke-linejoin', 'round');

            const exportPath = document.createElementNS(svgNS, 'path');
            exportPath.setAttribute('d', 'M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4');
            const exportPolyline = document.createElementNS(svgNS, 'polyline');
            exportPolyline.setAttribute('points', '7 10 12 15 17 10');
            const exportLine = document.createElementNS(svgNS, 'line');
            exportLine.setAttribute('x1', '12');
            exportLine.setAttribute('y1', '15');
            exportLine.setAttribute('x2', '12');
            exportLine.setAttribute('y2', '3');

            exportSvg.appendChild(exportPath);
            exportSvg.appendChild(exportPolyline);
            exportSvg.appendChild(exportLine);
            exportBtn.appendChild(exportSvg);

            controls.appendChild(handle);
            controls.appendChild(exportBtn);

            // === 2D 自由拖拽逻辑实现 ===
            let isDragging = false;
            let startX = 0;
            let startY = 0;
            let origLeft = 0;
            let origTop = 0;
            let railW = 44;
            let railH = 120;

            const calcClampedXY = (clientX, clientY) => {
                const winW = window.innerWidth || 1200;
                const winH = window.innerHeight || 800;
                const pad = 6;
                const maxLeft = Math.max(pad, winW - railW - pad);
                const maxTop = Math.max(pad, winH - railH - pad);
                const nextLeft = Math.max(pad, Math.min(maxLeft, origLeft + (clientX - startX)));
                const nextTop = Math.max(pad, Math.min(maxTop, origTop + (clientY - startY)));
                return {
                    left: nextLeft,
                    top: nextTop,
                    xRatio: maxLeft > pad ? (nextLeft - pad) / (maxLeft - pad) : 1,
                    yRatio: maxTop > pad ? (nextTop - pad) / (maxTop - pad) : 0.5
                };
            };

            handle.addEventListener('mousedown', (e) => {
                if (e.button !== 0) return; // 仅左键
                e.preventDefault();
                e.stopPropagation();

                const rect = rail.getBoundingClientRect();
                railW = Math.max(rect.width || 44, 32);
                railH = Math.max(rect.height || 120, 44);
                origLeft = rect.left;
                origTop = rect.top;
                startX = e.clientX;
                startY = e.clientY;
                isDragging = true;
                document.body.classList.add('yw-nav-dragging');

                const onMouseMove = (ev) => {
                    if (!isDragging) return;
                    const pos = calcClampedXY(ev.clientX, ev.clientY);
                    applyPosXY(rail, { xRatio: pos.xRatio, yRatio: pos.yRatio });
                };

                const onMouseUp = (ev) => {
                    if (!isDragging) return;
                    isDragging = false;
                    document.body.classList.remove('yw-nav-dragging');
                    window.removeEventListener('mousemove', onMouseMove);
                    window.removeEventListener('mouseup', onMouseUp);

                    const pos = calcClampedXY(ev.clientX, ev.clientY);
                    const xy = { xRatio: pos.xRatio, yRatio: pos.yRatio };
                    setSavedPosXY(xy);
                    applyPosXY(rail, xy);
                };

                window.addEventListener('mousemove', onMouseMove);
                window.addEventListener('mouseup', onMouseUp);
            });

            // 双击恢复默认位置
            handle.addEventListener('dblclick', (e) => {
                e.preventDefault();
                e.stopPropagation();
                setSavedPosXY(null);
                applyPosXY(rail, null);
            });

            // === 离线导出逻辑实现 ===
            exportBtn.addEventListener('click', async (e) => {
                e.preventDefault();
                e.stopPropagation();

                const originalTitle = exportBtn.getAttribute('title') || '导出离线档案';
                exportBtn.style.opacity = '0.35';
                exportBtn.style.pointerEvents = 'none';
                exportBtn.setAttribute('title', '正在准备全量离线文档...');

                try {
                    const rawTurns = typeof getTurnsData === 'function' ? await getTurnsData() : [];
                    if (!rawTurns || rawTurns.length === 0) {
                        alert('当前暂无可保存的对话回合！');
                        return;
                    }

                    const title = typeof getConversationTitle === 'function' ? await getConversationTitle() : '';
                    const capturedStyles = capturePageStyles ? await collectHostPageStyles() : null;
                    generateOfflineHtmlFile(rawTurns, title, platformName, accentColor, capturedStyles);
                } catch (err) {
                    console.error('[Export Error]', err);
                    alert('导出失败，请重试：' + (err.message || err));
                } finally {
                    exportBtn.style.opacity = '';
                    exportBtn.style.pointerEvents = '';
                    exportBtn.setAttribute('title', originalTitle);
                }
            });
        }

        // 无论如何保证 controls 位于 rail 最前面
        if (rail.firstChild !== controls) {
            rail.prepend(controls);
        }
    }

    /**
     * 抓取宿主页面（如 ChatGPT）的完整样式表与主题变量，确保导出的离线 HTML 样式 100% 一致
     */
    async function collectHostPageStyles() {
        const cssChunks = [];
        const fallbackLinks = [];
        const seenHrefs = new Set();

        for (const sheet of Array.from(document.styleSheets || [])) {
            try {
                const ownerId = sheet.ownerNode && sheet.ownerNode.id;
                if (ownerId && ownerId.startsWith('yw-')) continue;
                if (sheet.href) {
                    if (seenHrefs.has(sheet.href)) continue;
                    seenHrefs.add(sheet.href);
                }
                const rules = sheet.cssRules;
                if (rules && rules.length > 0) {
                    let text = '';
                    for (let i = 0; i < rules.length; i++) {
                        text += rules[i].cssText + '\n';
                    }
                    if (text.trim()) cssChunks.push(text);
                }
            } catch (e) {
                if (sheet.href) {
                    try {
                        const resp = await fetch(sheet.href, { mode: 'cors' });
                        if (resp.ok) {
                            const cssText = await resp.text();
                            if (cssText.trim()) {
                                cssChunks.push(cssText);
                                continue;
                            }
                        }
                    } catch (fetchErr) {}
                    fallbackLinks.push(sheet.href);
                }
            }
        }

        return {
            htmlClass: document.documentElement.className || '',
            htmlStyle: document.documentElement.getAttribute('style') || '',
            bodyClass: document.body ? (document.body.className || '') : '',
            cssText: cssChunks.join('\n').replace(/<\/style/gi, '<\\/style'),
            fallbackLinks
        };
    }

    /**
     * 生成并触发下载包含内嵌 Scrollbar 的离线单文件 HTML
     */
    function generateOfflineHtmlFile(turns, conversationTitle, platformName, accentColor, capturedStyles) {
        const safeTitle = (conversationTitle || `${platformName} 对话记录`)
            .replace(/[\\/:*?"<>|]/g, '_')
            .slice(0, 80);

        const now = new Date();
        const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

        function escapeHtml(text) {
            if (!text) return '';
            return String(text)
                .replace(/&/g, '&amp;')
                .replace(/</g, '&lt;')
                .replace(/>/g, '&gt;')
                .replace(/"/g, '&quot;')
                .replace(/'/g, '&#39;');
        }

        // 自包含轻量 Markdown 格式化器（运行在插件环境，非模板字符串内，保证零转义报错）
        function renderMarkdownToHtml(md) {
            if (!md) return '';

            // 判定是否为浏览器 DOM 序列化的富文本 HTML（已无 markdown 原始语法标记）
            const hasRawMarkdownSyntax = /(?:^|\n)(?:#{1,6}\s|```|\|[^\n]+\|[ \t]*\n[ \t]*\|[\s:-]+\|)/.test(md);
            if (!hasRawMarkdownSyntax && /<\/(p|pre|table|ul|ol|h[1-6]|blockquote|div)>/i.test(md) && (md.includes('class=') || md.includes('data-'))) {
                return md;
            }

            const codeBlocks = [];
            // 1. 抽取多行代码块并生成精致卡片外框
            let text = md.replace(/```([a-zA-Z0-9_-]*)\r?\n([\s\S]*?)```/g, function(match, lang, code) {
                const id = 'YWOFFLINECODEBLOCKX' + codeBlocks.length + 'ENDYW';
                const langLabel = (lang || 'Code').toUpperCase();
                codeBlocks.push(
                    '<div class="code-block" style="border: 1px solid var(--code-border); border-radius: 8px; overflow: hidden; margin: 1.2em 0; background: var(--code-bg);">' +
                        '<div class="code-block-decoration" style="display: flex; justify-content: space-between; padding: 6px 14px; background: rgba(0,0,0,0.04); font-size: 11px; font-weight: 600; color: var(--text-secondary); text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid var(--code-border);">' +
                            '<span>' + escapeHtml(langLabel) + '</span>' +
                        '</div>' +
                        '<pre style="margin: 0 !important; padding: 12px 14px !important; background: transparent !important; border: none !important; overflow-x: auto; font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 13px; line-height: 1.55;"><code>' +
                            escapeHtml(code.replace(/\r?\n$/, '')) +
                        '</code></pre>' +
                    '</div>'
                );
                return id;
            });

            const inlineCodes = [];
            // 2. 抽取行内代码
            text = text.replace(/`([^`\r\n]+)`/g, function(match, code) {
                const id = 'YWOFFLINEINLINECODEX' + inlineCodes.length + 'ENDYW';
                inlineCodes.push('<code>' + escapeHtml(code) + '</code>');
                return id;
            });

            // 3. 抽取数学公式块与行内公式
            const mathBlocks = [];
            text = text.replace(/\$\$([\s\S]*?)\$\$/g, function(match, eq) {
                const id = 'YWOFFLINEMATHBLOCKX' + mathBlocks.length + 'ENDYW';
                mathBlocks.push(
                    '<div class="math-block" style="text-align: center; font-style: italic; padding: 12px 16px; background: var(--code-bg); border-radius: 8px; margin: 1.2em 0; font-family: Cambria, \'Times New Roman\', serif; font-size: 15px; overflow-x: auto;">' +
                        escapeHtml(eq.trim()) +
                    '</div>'
                );
                return id;
            });

            const mathInlines = [];
            text = text.replace(/(?<!\\)\$([^\$\r\n]+?)\$/g, function(match, eq) {
                const id = 'YWOFFLINEMATHINLINEX' + mathInlines.length + 'ENDYW';
                mathInlines.push(
                    '<span class="math-inline" style="font-style: italic; font-family: Cambria, \'Times New Roman\', serif; padding: 0 3px;">' +
                        escapeHtml(eq.trim()) +
                    '</span>'
                );
                return id;
            });

            // 4. 转义普通文本的 HTML 实体
            text = escapeHtml(text);

            // 5. 解析 Markdown 表格
            text = text.replace(/((?:(?:^|\n)[ \t]*\|[^\n]+\|[ \t]*)+(?:\n|$))/g, function(tableBlock) {
                const lines = tableBlock.trim().split(/\r?\n/).map(l => l.trim()).filter(Boolean);
                if (lines.length < 2) return tableBlock;

                // 检验第二行是否为分隔符行 (如 | --- | :---: | ---: |)
                const delimiterLine = lines[1];
                if (!/^[ \t]*\|(?:[ \t]*:?-+:?[ \t]*\|)+[ \t]*$/.test(delimiterLine)) {
                    return tableBlock;
                }

                const parseRow = function(line) {
                    return line.replace(/^[ \t]*\|/, '').replace(/\|[ \t]*$/, '').split('|').map(c => c.trim());
                };

                const headers = parseRow(lines[0]);
                let tableHtml = '<div class="table-frame" style="overflow-x:auto;margin:1.2em 0;"><table class="markdown-table" style="border-collapse:collapse;width:100%;"><thead><tr>';
                headers.forEach(function(h) {
                    tableHtml += '<th style="border:1px solid var(--table-border);padding:8px 12px;background:color-mix(in srgb,var(--text-secondary) 10%,transparent);font-weight:600;text-align:left;">' + h + '</th>';
                });
                tableHtml += '</tr></thead><tbody>';

                for (let r = 2; r < lines.length; r++) {
                    const cells = parseRow(lines[r]);
                    tableHtml += '<tr>';
                    headers.forEach(function(_, cIdx) {
                        const cellVal = cells[cIdx] || '';
                        tableHtml += '<td style="border:1px solid var(--table-border);padding:8px 12px;text-align:left;">' + cellVal + '</td>';
                    });
                    tableHtml += '</tr>';
                }
                tableHtml += '</tbody></table></div>';
                return '\n\n' + tableHtml + '\n\n';
            });

            // 6. 解析多级标题 (# H1 ~ ###### H6)
            text = text.replace(/^######[ \t]+(.*)$/gim, '<h6>$1</h6>');
            text = text.replace(/^#####[ \t]+(.*)$/gim, '<h5>$1</h5>');
            text = text.replace(/^####[ \t]+(.*)$/gim, '<h4>$1</h4>');
            text = text.replace(/^###[ \t]+(.*)$/gim, '<h3>$1</h3>');
            text = text.replace(/^##[ \t]+(.*)$/gim, '<h2>$1</h2>');
            text = text.replace(/^#[ \t]+(.*)$/gim, '<h1>$1</h1>');

            // 7. 强调 (粗体、斜体、删除线)
            text = text.replace(/\*\*\*([^*]+)\*\*\*/g, '<strong><em>$1</em></strong>');
            text = text.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
            text = text.replace(/__([^_]+)__/g, '<strong>$1</strong>');
            text = text.replace(/\*([^*\r\n]+)\*/g, '<em>$1</em>');
            text = text.replace(/_([^_\r\n]+)_/g, '<em>$1</em>');
            text = text.replace(/~~([^~]+)~~/g, '<del>$1</del>');

            // 8. Markdown 链接
            text = text.replace(/\[([^\]]+)\]\((https?:\/\/[^\s\)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer" style="color:var(--accent);text-decoration:underline;">$1</a>');

            // 9. 任务列表与复选框 (- [ ] / - [x])
            text = text.replace(/^[*-][ \t]+\[([ xX])\][ \t]+(.*)$/gim, function(m, checked, label) {
                const isChecked = checked.toLowerCase() === 'x';
                return '<div class="Container-tuMRJ8" style="display:flex;align-items:flex-start;gap:8px;margin:6px 0;">' +
                    '<input type="checkbox" ' + (isChecked ? 'checked' : '') + ' disabled style="margin-top:4px;" />' +
                    '<span>' + label + '</span>' +
                '</div>';
            });

            // 10. 引用块与分割线
            text = text.replace(/^>[ \t]+(.*)$/gim, '<blockquote>$1</blockquote>');
            text = text.replace(/^(?:---|_{3,}|\*{3,})$/gim, '<hr>');

            // 11. 普通列表项解析与容器包裹（严格区分有序列表与无序列表）
            text = text.replace(/^[*-][ \t]+(.*)$/gim, '<li data-t="ul">$1</li>');
            text = text.replace(/^\d+\.[ \t]+(.*)$/gim, '<li data-t="ol">$1</li>');
            text = text.replace(/((?:<li data-t="ul">.*<\/li>\s*)+)/gim, function(m) {
                return '<ul>' + m.replace(/ data-t="ul"/g, '') + '</ul>';
            });
            text = text.replace(/((?:<li data-t="ol">.*<\/li>\s*)+)/gim, function(m) {
                return '<ol>' + m.replace(/ data-t="ol"/g, '') + '</ol>';
            });

            // 12. 段落与换行切分
            const chunks = text.split(/\r?\n\r?\n+/);
            text = chunks.map(function(c) {
                const trimmed = c.trim();
                if (!trimmed) return '';
                if (/^<(h[1-6]|ul|ol|blockquote|pre|hr|div|table)/i.test(trimmed)) {
                    return trimmed;
                }
                return '<p>' + trimmed.replace(/\r?\n/g, '<br>') + '</p>';
            }).join('');

            // 13. 还原行内代码、数学公式和代码块占位符
            inlineCodes.forEach(function(ic, i) {
                text = text.replace('YWOFFLINEINLINECODEX' + i + 'ENDYW', ic);
            });
            mathInlines.forEach(function(mi, i) {
                text = text.replace('YWOFFLINEMATHINLINEX' + i + 'ENDYW', mi);
            });
            mathBlocks.forEach(function(mb, i) {
                text = text.replace('YWOFFLINEMATHBLOCKX' + i + 'ENDYW', mb);
            });
            codeBlocks.forEach(function(cb, i) {
                text = text.replace('YWOFFLINECODEBLOCKX' + i + 'ENDYW', cb);
            });

            return text;
        }

        const widgets = platformName === 'ChatGPT' ? global.__YW_OFFLINE_WIDGETS__ : null;
        function cleanSnapshot(html) {
            const tpl = document.createElement('template');
            tpl.innerHTML = html;
            tpl.content.querySelectorAll('script, object, embed, base, meta, link, template').forEach(el => el.remove());
            tpl.content.querySelectorAll('*').forEach(el => {
                for (const attr of [...el.attributes]) {
                    if (/^on/i.test(attr.name) || /^(?:javascript|vbscript):/i.test(attr.value.replace(/[\s\x00-\x1f]/g,''))) el.removeAttribute(attr.name);
                }
                if (el.localName === 'iframe') el.setAttribute('sandbox', 'allow-scripts');
            });
            return tpl.innerHTML;
        }

        const cardsHtml = turns.map((t, idx) => {
            const index = idx + 1;
            const turnId = `turn-${index}`;
            const userContent = escapeHtml(t.user || `Query ${index}`);
            const raw = t.assistant || '';
            const dom = t.isDom ?? (raw !== t.dilSource && /<(?:div|section|article|p|svg)\b[^>]*(?:class|data-|role)/i.test(raw));
            const {blocks, parts} = widgets ? widgets.extract(t.dilSource || (dom ? '' : raw)) : {blocks: [], parts: []};
            const rendered = !dom && blocks.length ? parts.map(part => typeof part === 'string' ?
                renderMarkdownToHtml(part) : '<div class="yw-dil-mount" data-dil-idx="' + part.index + '"></div>').join('') :
                dom ? raw : renderMarkdownToHtml(raw);
            const assistantContent = widgets ? cleanSnapshot(rendered) : rendered;
            const dilJsonTag = blocks.length ? '<script type="application/json" class="yw-dil-sources">' +
                JSON.stringify(blocks).replace(/</g, '\\u003c') + '</script>' : '';
            return `
        <div class="turn-card" id="${turnId}">
            <div class="turn-index-badge">#${index} / ${turns.length}</div>
            <div class="query-box">${userContent}</div>
            <div class="response-box markdown prose w-full">${assistantContent}</div>${dilJsonTag}
        </div>`;
        }).join('\n');

        const railBarsHtml = turns.map((t, idx) => {
            const index = idx + 1;
            return `        <button type="button" class="turn-bar" data-target="turn-${index}" aria-label="Jump to #${index}"></button>`;
        }).join('\n');

        const hostHtmlClass = capturedStyles?.htmlClass ? ` class="${escapeHtml(capturedStyles.htmlClass)}"` : '';
        const hostHtmlStyle = capturedStyles?.htmlStyle ? ` style="${escapeHtml(capturedStyles.htmlStyle)}"` : '';
        const hostBodyClass = capturedStyles?.bodyClass ? ` class="${escapeHtml(capturedStyles.bodyClass)}"` : '';
        const hostFallbackLinksHtml = (capturedStyles?.fallbackLinks || [])
            .map(href => `    <link rel="stylesheet" href="${escapeHtml(href)}">`)
            .join('\n');
        const hostCapturedStyleTag = capturedStyles?.cssText
            ? `    <style id="yw-captured-host-styles">\n${capturedStyles.cssText}\n    </style>`
            : '';

        const htmlContent = `<!DOCTYPE html>
<html lang="zh-CN"${hostHtmlClass}${hostHtmlStyle}>
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${escapeHtml(safeTitle)} - 离线档案</title>
${hostFallbackLinksHtml}
${hostCapturedStyleTag}
    <style>
        :root {
            --bg-color: #f7f7f8;
            --chat-bg: #ffffff;
            --text-color: #1f1f1f;
            --text-secondary: #65676b;
            --border-color: rgba(0, 0, 0, 0.08);
            --accent: ${accentColor};
            --user-bg: #f0f4f9;
            --code-bg: #f3f3f3;
            --code-border: #e5e5e5;
            --quote-border: #cbd5e1;
            --table-border: #e2e8f0;
        }
        @media (prefers-color-scheme: dark) {
            :root {
                --bg-color: #131314;
                --chat-bg: #1e1f20;
                --text-color: #e3e3e3;
                --text-secondary: #9aa0a6;
                --border-color: rgba(255, 255, 255, 0.1);
                --user-bg: #282a2c;
                --code-bg: #18191a;
                --code-border: #2d2e30;
                --quote-border: #475569;
                --table-border: #334155;
            }
        }
        * { box-sizing: border-box; }
        html, body {
            overflow: auto !important;
            height: auto !important;
            min-height: 100vh !important;
            position: static !important;
            margin: 0 !important;
            padding: 0 !important;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            background-color: var(--bg-color) !important;
            color: var(--text-color) !important;
            line-height: 1.68;
            scroll-behavior: smooth;
        }
        .response-box img {
            max-width: 100%;
        }
        .response-box [data-yw-selected="true"] {
            border-color: var(--accent) !important;
            background: color-mix(in srgb, var(--accent) 8%, transparent) !important;
        }
        .response-box [data-yw-selected="true"] .yw-radio-dot,
        .response-box [role="radio"][aria-checked="true"] .yw-radio-dot {
            background: var(--accent) !important;
            border-color: var(--accent) !important;
            box-shadow: inset 0 0 0 3px var(--chat-bg);
        }
        header {
            position: sticky;
            top: 0;
            background: var(--chat-bg);
            border-bottom: 1px solid var(--border-color);
            padding: 14px 24px;
            z-index: 100;
            display: flex;
            justify-content: space-between;
            align-items: center;
            backdrop-filter: blur(12px);
        }
        .header-title {
            font-size: 17px;
            font-weight: 600;
            white-space: nowrap;
            overflow: hidden;
            text-overflow: ellipsis;
            max-width: 60vw;
        }
        .header-meta {
            font-size: 13px;
            color: var(--text-secondary);
        }
        .container {
            max-width: 860px;
            margin: 0 auto;
            padding: 30px 20px 100px;
        }
        .turn-card {
            margin-bottom: 36px;
            background: var(--chat-bg);
            border-radius: 16px;
            padding: 24px 28px;
            border: 1px solid var(--border-color);
            box-shadow: 0 2px 10px rgba(0,0,0,0.03);
            scroll-margin-top: 80px;
            overflow-x: hidden;
        }
        .turn-index-badge {
            display: inline-block;
            font-size: 12px;
            font-weight: 700;
            color: var(--accent);
            background: color-mix(in srgb, var(--accent) 15%, transparent);
            padding: 2px 10px;
            border-radius: 999px;
            margin-bottom: 12px;
        }
        .query-box {
            font-weight: 600;
            font-size: 16px;
            padding: 14px 18px;
            background: var(--user-bg);
            border-radius: 12px;
            border-left: 4px solid var(--accent);
            margin-bottom: 20px;
            white-space: pre-wrap;
            word-break: break-word;
            line-height: 1.5;
        }
        /* 回复 Markdown 渲染样式 */
        .response-box {
            font-size: 15px;
            color: var(--text-color);
            line-height: 1.72;
            word-break: break-word;
            max-width: 100%;
            overflow-x: auto;
        }
        .response-box > * {
            max-width: 100%;
        }
        .response-box p {
            margin: 0.85em 0;
        }
        .response-box p:first-child { margin-top: 0; }
        .response-box p:last-child { margin-bottom: 0; }
        .response-box h1, .response-box h2, .response-box h3, .response-box h4 {
            margin: 1.25em 0 0.5em;
            line-height: 1.35;
            color: var(--text-color);
            font-weight: 700;
        }
        .response-box h1 { font-size: 1.5em; border-bottom: 1px solid var(--border-color); padding-bottom: 0.3em; }
        .response-box h2 { font-size: 1.3em; border-bottom: 1px solid var(--border-color); padding-bottom: 0.2em; }
        .response-box h3 { font-size: 1.15em; }
        .response-box h4 { font-size: 1.05em; }
        .response-box strong, .response-box b {
            font-weight: 700;
            color: var(--text-color);
        }
        .response-box em, .response-box i {
            font-style: italic;
        }
        .response-box blockquote {
            margin: 1em 0;
            padding: 8px 16px;
            border-left: 4px solid var(--accent);
            background: color-mix(in srgb, var(--accent) 5%, transparent);
            border-radius: 0 8px 8px 0;
            color: var(--text-secondary);
        }
        .response-box ul, .response-box ol {
            padding-left: 24px;
            margin: 0.8em 0;
        }
        .response-box li {
            margin: 0.35em 0;
        }
        .response-box hr {
            border: 0;
            height: 1px;
            background: var(--border-color);
            margin: 24px 0;
        }
        .response-box pre {
            background: var(--code-bg);
            border: 1px solid var(--code-border);
            border-radius: 8px;
            padding: 14px 16px;
            overflow-x: auto;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-size: 13.5px;
            line-height: 1.5;
            margin: 1em 0;
        }
        .response-box pre code {
            background: transparent;
            padding: 0;
            border-radius: 0;
            font-size: inherit;
            color: inherit;
        }
        .response-box code {
            background: var(--code-bg);
            border: 1px solid var(--code-border);
            padding: 2px 6px;
            border-radius: 4px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-size: 13.5px;
        }
        /* ==========================================================================
           ChatGPT DIL 架构图、流程卡片与富文本保真支持
           ========================================================================== */
        :root {
            --color-border: rgba(0, 0, 0, 0.12);
            --color-border-subtle: rgba(0, 0, 0, 0.08);
            --color-surface: #ffffff;
            --color-surface-secondary: #f4f6f8;
            --color-surface-tertiary: #ebeef2;
            --color-text-prose: #1f1f1f;
            --color-text-secondary: #65676b;
            --color-text-success: #10a37f;
            --radius-sm: 4px;
            --radius-md: 8px;
            --radius-lg: 12px;
            --radius-xl: 16px;
            --radius-2xl: 20px;
            --spacing: 0.25rem;
            --gray-75: #f0f2f5;
        }
        @media (prefers-color-scheme: dark) {
            :root {
                --color-border: rgba(255, 255, 255, 0.15);
                --color-border-subtle: rgba(255, 255, 255, 0.08);
                --color-surface: #202123;
                --color-surface-secondary: #2a2b32;
                --color-surface-tertiary: #343541;
                --color-text-prose: #ececf1;
                --color-text-secondary: #9aa0a6;
                --color-text-success: #10a37f;
                --gray-75: #2f3037;
            }
        }
        [data-d-component="box"] {
            display: flex;
            box-sizing: border-box;
        }
        [data-d-direction="col"] {
            flex-direction: column;
        }
        [data-d-direction="row"] {
            flex-direction: row;
        }
        [data-d-align="center"] {
            align-items: center;
        }
        [data-d-align="start"] {
            align-items: flex-start;
        }
        [data-d-justify="center"] {
            justify-content: center;
        }
        [data-d-justify="between"] {
            justify-content: space-between;
        }
        [data-d-component="row"] {
            display: flex;
            flex-direction: row;
            align-items: center;
            box-sizing: border-box;
        }
        [data-d-component="grid"] {
            display: grid !important;
            box-sizing: border-box;
        }
        [data-d-component="grid-item"] {
            display: flex;
            flex-direction: column;
            box-sizing: border-box;
        }
        [data-d-component="icon"] {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            flex-shrink: 0;
        }

        /* 核心修复：防止段落默认外边距撑爆 DIL 卡片与单元格内部紧凑布局 */
        [data-d-component="box"] p,
        [data-d-component="row"] p,
        [data-d-component="grid-item"] p,
        [data-d-component="list-item"] p {
            margin: 0 !important;
        }

        /* 粗体、强调与文字样式（完美还原 ChatGPT data-d 属性） */
        [data-d-default-strong],
        [data-d-weight="semibold"],
        [data-d-weight="bold"],
        .response-box b,
        .response-box strong {
            font-weight: 700 !important;
            color: var(--text-color);
        }
        [data-d-weight="medium"] {
            font-weight: 600 !important;
        }
        [data-d-size="3xs"], [data-d-size="2xs"] {
            font-size: 11px !important;
        }
        [data-d-size="xs"] {
            font-size: 12px !important;
        }
        [data-d-size="sm"] {
            font-size: 13.5px !important;
        }
        [data-d-size="md"] {
            font-size: 15px !important;
        }
        [data-d-size="lg"] {
            font-size: 17px !important;
        }
        [data-d-size="xl"] {
            font-size: 20px !important;
        }

        /* 标题规范 */
        [data-d-component="title"],
        .response-box h1,
        .response-box h2,
        .response-box h3,
        .response-box h4,
        .response-box h5,
        .response-box h6 {
            font-weight: 700 !important;
            line-height: 1.35;
            color: var(--text-color);
        }
        [data-d-component="title"][data-d-size="lg"],
        .response-box h2 {
            font-size: 20px !important;
            margin: 26px 0 12px !important;
        }
        [data-d-component="title"][data-d-size="md"],
        .response-box h3 {
            font-size: 17px !important;
            margin: 20px 0 10px !important;
        }
        [data-d-component="title"][data-d-size="sm"],
        .response-box h4 {
            font-size: 15px !important;
            margin: 16px 0 8px !important;
        }

        /* 说明副标题 Caption */
        [data-d-component="caption"] {
            font-size: 12.5px !important;
            color: var(--text-secondary) !important;
            line-height: 1.4;
            display: block;
        }

        /* 流程图下箭头与连接线间距 */
        [data-d-component="row"][data-d-justify="center"],
        [data-d-auto-spacing][data-d-justify="center"] {
            margin: 4px 0 !important;
            color: var(--text-secondary);
        }

        /* 复选框与初始化清单 */
        .Checkbox-HGrYIk, [data-d-component="checkbox"], button[role="checkbox"] {
            width: 18px !important;
            height: 18px !important;
            min-width: 18px !important;
            border-radius: 4px !important;
            border: 1.5px solid var(--color-border) !important;
            background: transparent !important;
            cursor: default;
            padding: 0 !important;
            margin: 3px 8px 0 0 !important;
            position: relative;
            outline: none;
            flex-shrink: 0;
        }
        .Container-tuMRJ8, [data-has-label] {
            display: flex !important;
            flex-direction: row !important;
            align-items: flex-start !important;
            gap: 8px;
            margin: 8px 0;
        }
        .RoundLabel-eYI7eg, .Label-ormz6U {
            cursor: default;
            display: inline-block;
            flex: 1;
        }

        /* 徽标、外链引用 Badge */
        [data-d-component="badge"] {
            display: inline-flex !important;
            align-items: center !important;
            border-radius: 9999px !important;
            border: 1px solid var(--color-border-subtle) !important;
            background: var(--color-surface-secondary) !important;
            padding: 2px 8px !important;
            gap: 4px;
            font-size: 11px;
            vertical-align: middle;
            margin: 0 4px;
        }
        [data-d-component="favicon"] img {
            width: 12px;
            height: 12px;
            border-radius: 2px;
            display: inline-block;
            vertical-align: middle;
        }
        [data-d-component="divider"] {
            height: 1px;
            width: 100%;
            background: var(--color-border-subtle);
            margin: 12px 0;
        }

        /* 列表组件 */
        [data-d-component="list"] {
            list-style: disc;
            padding-left: 20px;
            margin: 8px 0;
        }
        [data-d-component="list"][data-d-marker="number"] {
            list-style: decimal;
        }
        [data-d-component="list-item"] {
            margin-bottom: 6px;
        }

        /* 行内代码 */
        [data-d-component="code"], .Code-kbs71c {
            background: var(--code-bg);
            border: 1px solid var(--code-border);
            padding: 2px 6px;
            border-radius: 4px;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-size: 13px;
        }

        /* 保留原版小工具与代码块的复制/交互按钮，仅在需要时提供视觉兜底 */
        .response-box button[disabled] {
            opacity: 0.55;
            cursor: not-allowed;
        }
        /* 离线 DIL 响应式小工具样式 */
        .yw-dil-card {
            border: 1px solid var(--border-color);
            border-radius: 16px;
            padding: 18px 20px;
            margin: 14px 0;
            background: var(--chat-bg);
            display: flex;
            flex-direction: column;
            gap: 12px;
        }
        .yw-dil-box {
            display: flex;
            flex-direction: column;
            gap: 8px;
        }
        .yw-dil-row {
            display: flex;
            flex-direction: row;
            align-items: center;
            gap: 10px;
            flex-wrap: wrap;
        }
        .yw-dil-grid {
            display: grid;
            gap: 14px;
        }
        .yw-dil-title {
            font-weight: 700;
            line-height: 1.3;
            color: var(--text-color);
        }
        .yw-dil-caption {
            font-size: 13px;
            color: var(--text-secondary);
        }
        .yw-dil-input, .yw-dil-textarea {
            width: 100%;
            padding: 10px 14px;
            border-radius: 12px;
            border: 1px solid var(--border-color);
            background: var(--bg-color);
            color: var(--text-color);
            font-size: 14.5px;
            font-family: inherit;
            outline: none;
            box-sizing: border-box;
        }
        .yw-dil-input:focus, .yw-dil-textarea:focus {
            border-color: var(--accent);
        }
        .yw-dil-slider-wrap {
            display: flex;
            flex-direction: column;
            gap: 6px;
            width: 100%;
        }
        .yw-dil-slider {
            width: 100%;
            accent-color: var(--accent);
            cursor: pointer;
        }
        .yw-dil-slider-marks {
            display: flex;
            justify-content: space-between;
            font-size: 12px;
            color: var(--text-secondary);
        }
        .yw-dil-btn {
            display: inline-flex;
            align-items: center;
            justify-content: center;
            gap: 6px;
            padding: 8px 16px;
            border-radius: 999px;
            border: 1px solid var(--border-color);
            background: var(--bg-color);
            color: var(--text-color);
            font-size: 13.5px;
            font-weight: 500;
            cursor: pointer;
            transition: all 120ms ease;
        }
        .yw-dil-btn:hover:not(:disabled) {
            background: color-mix(in srgb, var(--accent) 12%, transparent);
            border-color: var(--accent);
        }
        .yw-dil-tabs {
            display: inline-flex;
            gap: 4px;
            padding: 3px;
            border-radius: 999px;
            background: var(--bg-color);
            border: 1px solid var(--border-color);
            align-self: flex-start;
        }
        .yw-dil-tab {
            padding: 6px 14px;
            border-radius: 999px;
            border: none;
            background: transparent;
            color: var(--text-secondary);
            font-size: 13.5px;
            font-weight: 500;
            cursor: pointer;
        }
        .yw-dil-tab.active {
            background: var(--chat-bg);
            color: var(--text-color);
            box-shadow: 0 1px 3px rgba(0,0,0,0.08);
        }
        .yw-dil-divider {
            height: 1px;
            width: 100%;
            background: var(--border-color);
            margin: 4px 0;
        }
        .yw-chart-tooltip {
            position: fixed;
            z-index: 3000;
            pointer-events: none;
            background: var(--chat-bg);
            color: var(--text-color);
            border: 1px solid var(--border-color);
            box-shadow: 0 6px 20px rgba(0,0,0,0.14);
            border-radius: 8px;
            padding: 6px 10px;
            font-size: 12.5px;
            font-weight: 600;
            display: none;
            white-space: nowrap;
        }

        /* ==========================================================================
           Claude 富文本代码块、表格与暗黑模式适配
           ========================================================================== */
        div[role="group"][aria-label*="代码"], .group\/copy {
            background: var(--code-bg) !important;
            border: 1px solid var(--code-border) !important;
            border-radius: 8px !important;
            overflow: hidden !important;
            margin: 1.2em 0 !important;
        }
        div[role="group"][aria-label*="代码"] pre {
            background: transparent !important;
            border: none !important;
            margin: 0 !important;
            padding: 14px 16px !important;
            border-radius: 0 !important;
        }
        div[role="group"][aria-label*="代码"] pre,
        div[role="group"][aria-label*="代码"] code {
            color: var(--text-color) !important;
        }
        .code-block__code, pre[class*="code-block"] {
            background: var(--code-bg);
            border: 1px solid var(--code-border);
            border-radius: 8px;
            padding: 14px 16px;
            overflow-x: auto;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-size: 13.5px;
            line-height: 1.55;
            margin: 1.2em 0;
        }
        .code-block__code code {
            background: transparent !important;
            border: none !important;
            padding: 0 !important;
            font-size: inherit;
        }
        .text-secondary, [class*="text-secondary"] {
            color: var(--text-secondary) !important;
        }
        .font-small, [class*="font-small"] {
            font-size: 11.5px !important;
            font-weight: 600;
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        .md-table-scroll {
            overflow-x: auto;
            margin: 1.2em 0;
            border-radius: 8px;
            border: 1px solid var(--table-border);
        }
        .md-table-scroll table {
            margin: 0 !important;
            border: none !important;
        }

        /* ==========================================================================
           Gemini 深度保真与交互杂质净化
           ========================================================================== */
        gem-icon-button,
        gem-popover,
        follow-up,
        .follow-up-container,
        elicitations,
        .elicitations-container,
        .table-footer,
        .hide-from-message-actions,
        .code-block-decoration .buttons {
            display: none !important;
        }
        code-block, .code-block, .formatted-code-block-internal-container {
            display: block;
            background: var(--code-bg);
            border: 1px solid var(--code-border);
            border-radius: 8px;
            margin: 1.2em 0;
            overflow: hidden;
        }
        .code-block-decoration {
            display: flex;
            justify-content: space-between;
            align-items: center;
            padding: 8px 16px;
            background: rgba(0, 0, 0, 0.04);
            border-bottom: 1px solid var(--code-border);
            font-size: 12px;
            font-weight: 600;
            color: var(--text-secondary);
            text-transform: uppercase;
            letter-spacing: 0.5px;
        }
        @media (prefers-color-scheme: dark) {
            .code-block-decoration {
                background: rgba(255, 255, 255, 0.04);
            }
        }
        .code-block pre, pre.code-container {
            margin: 0 !important;
            padding: 14px 16px !important;
            background: transparent !important;
            border: none !important;
            overflow-x: auto;
            font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
            font-size: 13.5px;
            line-height: 1.55;
        }
        .code-block code {
            background: transparent !important;
            border: none !important;
            padding: 0 !important;
            color: inherit !important;
        }
        sources-carousel-inline, source-inline-chip {
            display: inline-flex;
            align-items: center;
            margin: 2px 4px;
            vertical-align: middle;
        }
        .source-label-container {
            display: inline-block;
            font-size: 11px;
            padding: 1px 6px;
            border-radius: 4px;
            background: var(--code-bg);
            border: 1px solid var(--code-border);
            color: var(--text-secondary);
        }
        .source-footnote, sup.superscript {
            font-size: 11px;
            color: var(--accent);
            font-weight: 600;
            margin-left: 2px;
        }
        .table-block, .table-content table, table[data-path-to-node], .response-box table {
            border-collapse: collapse;
            width: 100%;
            margin: 1.2em 0;
        }
        .table-block th, .table-block td, table[data-path-to-node] th, table[data-path-to-node] td, .response-box th, .response-box td {
            border: 1px solid var(--table-border);
            padding: 8px 14px;
            text-align: left;
        }
        .table-block th, table[data-path-to-node] th, .response-box th {
            background: color-mix(in srgb, var(--text-secondary) 10%, transparent);
            font-weight: 600;
        }

        /* ==========================================================================
           离线右侧浮动导航 Scrollbar (支持自由拖拽与记忆)
           ========================================================================== */
        #offline-rail {
            position: fixed;
            right: 14px;
            top: 50%;
            transform: translateY(-50%);
            width: 44px;
            max-height: 72vh;
            display: flex;
            flex-direction: column;
            align-items: flex-end;
            gap: 8px;
            overflow-y: auto;
            overflow-x: visible;
            padding: 8px 2px 8px 8px;
            z-index: 2000;
            scrollbar-width: none;
            user-select: none;
        }
        #offline-rail::-webkit-scrollbar { display: none; }
        #offline-rail .yw-nav-controls {
            display: flex;
            align-items: center;
            justify-content: flex-end;
            width: 100%;
            margin-bottom: 4px;
            opacity: 0.65;
            color: var(--text-secondary);
            transition: opacity 150ms ease;
        }
        #offline-rail:hover .yw-nav-controls {
            opacity: 1;
        }
        #offline-rail .yw-nav-handle {
            display: flex;
            align-items: center;
            justify-content: center;
            width: 20px;
            height: 20px;
            border-radius: 4px;
            cursor: grab;
            color: inherit;
            transition: background-color 120ms ease;
        }
        #offline-rail .yw-nav-handle:hover {
            background: rgba(120, 120, 120, 0.15);
        }
        body.yw-nav-dragging,
        body.yw-nav-dragging * {
            cursor: grabbing !important;
            user-select: none !important;
        }
        .turn-bar {
            appearance: none;
            display: block;
            width: 16px;
            height: 4px;
            border: 0;
            border-radius: 999px;
            background: rgba(130, 130, 130, 0.4);
            cursor: pointer;
            transition: all 120ms ease;
            outline: none;
            position: relative;
        }
        .turn-bar::before {
            content: '';
            position: absolute;
            top: 50%;
            right: 0;
            width: 40px;
            height: 18px;
            transform: translateY(-50%);
        }
        .turn-bar:hover {
            width: 28px;
            background: rgba(100, 100, 100, 0.8);
        }
        .turn-bar.active {
            width: 36px;
            background: var(--accent);
        }
        /* 预览卡片 */
        #offline-preview {
            position: fixed;
            right: 66px;
            top: 50%;
            width: min(420px, calc(100vw - 100px));
            max-height: 360px;
            padding: 16px;
            border-radius: 16px;
            background: var(--chat-bg);
            color: var(--text-color);
            border: 1px solid var(--border-color);
            box-shadow: 0 10px 30px rgba(0,0,0,0.15);
            backdrop-filter: blur(16px);
            opacity: 0;
            visibility: hidden;
            transform: translateX(5px);
            transition: opacity 120ms ease, transform 120ms ease;
            z-index: 2100;
            pointer-events: none;
        }
        #offline-preview.visible {
            opacity: 1;
            visibility: visible;
            transform: translateX(0);
        }
        .preview-badge {
            font-size: 12px;
            font-weight: 700;
            color: var(--accent);
            background: color-mix(in srgb, var(--accent) 15%, transparent);
            padding: 2px 8px;
            border-radius: 999px;
            display: inline-block;
            margin-bottom: 8px;
        }
        .preview-user {
            font-size: 14.5px;
            font-weight: 600;
            display: -webkit-box;
            -webkit-box-orient: vertical;
            -webkit-line-clamp: 3;
            overflow: hidden;
            margin-bottom: 8px;
        }
        .preview-assistant {
            font-size: 13.5px;
            opacity: 0.85;
            display: -webkit-box;
            -webkit-box-orient: vertical;
            -webkit-line-clamp: 6;
            overflow: hidden;
        }
    ${widgets ? widgets.css : ''}
    </style>
</head>
<body${hostBodyClass}>
    <header>
        <div class="header-title">${escapeHtml(safeTitle)}</div>
        <div class="header-meta">来自 ${escapeHtml(platformName)} · 存档于 ${timeStr}</div>
    </header>

    <div class="container" id="cards-container">
${cardsHtml}
    </div>

    <div id="offline-rail">
        <div class="yw-nav-controls">
            <div class="yw-nav-handle" title="按住可自由拖动到屏幕任意位置，双击恢复默认" aria-label="Drag rail">
                <svg width="12" height="12" viewBox="0 0 16 16" fill="currentColor">
                    <circle cx="5" cy="3" r="1.5"/><circle cx="11" cy="3" r="1.5"/>
                    <circle cx="5" cy="8" r="1.5"/><circle cx="11" cy="8" r="1.5"/>
                    <circle cx="5" cy="13" r="1.5"/><circle cx="11" cy="13" r="1.5"/>
                </svg>
            </div>
        </div>
${railBarsHtml}
    </div>

    <div id="offline-preview">
        <div class="preview-badge" id="prev-badge"></div>
        <div class="preview-user" id="prev-user"></div>
        <div class="preview-assistant" id="prev-assistant"></div>
    </div>

    <script>
        (function() {
            var STORAGE_KEY_XY = 'yw-scrollbar-nav-pos-xy';
            var STORAGE_KEY_RATIO = 'yw-scrollbar-nav-pos-ratio';
            var rail = document.getElementById('offline-rail');
            var handle = rail.querySelector('.yw-nav-handle');
            var preview = document.getElementById('offline-preview');
            var prevBadge = document.getElementById('prev-badge');
            var prevUser = document.getElementById('prev-user');
            var prevAssistant = document.getElementById('prev-assistant');
            var bars = document.querySelectorAll('.turn-bar');
            var cards = document.querySelectorAll('.turn-card');
            var hideTimer = null;

            function getSavedPosXY() {
                try {
                    var raw = localStorage.getItem(STORAGE_KEY_XY);
                    if (raw) {
                        var parsed = JSON.parse(raw);
                        if (parsed && typeof parsed.xRatio === 'number' && typeof parsed.yRatio === 'number') {
                            return {
                                xRatio: Math.max(0, Math.min(1, parsed.xRatio)),
                                yRatio: Math.max(0, Math.min(1, parsed.yRatio))
                            };
                        }
                    }
                    var v = parseFloat(localStorage.getItem(STORAGE_KEY_RATIO));
                    if (!isNaN(v) && v >= 0.05 && v <= 0.95) return { xRatio: null, yRatio: v };
                } catch (e) {}
                return null;
            }

            function setSavedPosXY(pos) {
                try {
                    if (!pos) {
                        localStorage.removeItem(STORAGE_KEY_XY);
                        localStorage.removeItem(STORAGE_KEY_RATIO);
                        return;
                    }
                    localStorage.setItem(STORAGE_KEY_XY, JSON.stringify({
                        xRatio: Number(pos.xRatio.toFixed(4)),
                        yRatio: Number(pos.yRatio.toFixed(4))
                    }));
                } catch (e) {}
            }

            function applyPosXY(pos) {
                if (!pos) {
                    rail.style.left = '';
                    rail.style.right = '';
                    rail.style.bottom = '';
                    rail.style.top = '50%';
                    rail.style.transform = 'translateY(-50%)';
                    rail.style.alignItems = '';
                    return;
                }
                if (pos.xRatio === null || typeof pos.xRatio !== 'number') {
                    rail.style.left = '';
                    rail.style.right = '';
                    rail.style.bottom = '';
                    rail.style.top = (pos.yRatio * 100).toFixed(2) + '%';
                    rail.style.transform = 'translateY(-50%)';
                    rail.style.alignItems = '';
                    return;
                }
                var winW = window.innerWidth || 1200;
                var winH = window.innerHeight || 800;
                var rect = rail.getBoundingClientRect();
                var railW = Math.max(rect.width || 44, 32);
                var railH = Math.max(rect.height || 120, 44);
                var pad = 6;
                var maxLeft = Math.max(pad, winW - railW - pad);
                var maxTop = Math.max(pad, winH - railH - pad);
                var left = pad + pos.xRatio * Math.max(0, maxLeft - pad);
                var top = pad + pos.yRatio * Math.max(0, maxTop - pad);
                rail.style.right = 'auto';
                rail.style.bottom = 'auto';
                rail.style.left = Math.round(left) + 'px';
                rail.style.top = Math.round(top) + 'px';
                rail.style.transform = 'none';
                rail.style.alignItems = (left + railW / 2 < winW / 2) ? 'flex-start' : 'flex-end';
            }

            applyPosXY(getSavedPosXY());

            // 2D 自由拖动逻辑
            var isDragging = false;
            var startX = 0;
            var startY = 0;
            var origLeft = 0;
            var origTop = 0;
            var railW = 44;
            var railH = 120;

            function calcClampedXY(cx, cy) {
                var winW = window.innerWidth || 1200;
                var winH = window.innerHeight || 800;
                var pad = 6;
                var maxLeft = Math.max(pad, winW - railW - pad);
                var maxTop = Math.max(pad, winH - railH - pad);
                var nextLeft = Math.max(pad, Math.min(maxLeft, origLeft + (cx - startX)));
                var nextTop = Math.max(pad, Math.min(maxTop, origTop + (cy - startY)));
                return {
                    xRatio: maxLeft > pad ? (nextLeft - pad) / (maxLeft - pad) : 1,
                    yRatio: maxTop > pad ? (nextTop - pad) / (maxTop - pad) : 0.5
                };
            }

            if (handle) {
                handle.addEventListener('mousedown', function(e) {
                    if (e.button !== 0) return;
                    e.preventDefault();
                    e.stopPropagation();

                    var rect = rail.getBoundingClientRect();
                    railW = Math.max(rect.width || 44, 32);
                    railH = Math.max(rect.height || 120, 44);
                    origLeft = rect.left;
                    origTop = rect.top;
                    startX = e.clientX;
                    startY = e.clientY;
                    isDragging = true;
                    document.body.classList.add('yw-nav-dragging');

                    var onMouseMove = function(ev) {
                        if (!isDragging) return;
                        applyPosXY(calcClampedXY(ev.clientX, ev.clientY));
                    };

                    var onMouseUp = function(ev) {
                        if (!isDragging) return;
                        isDragging = false;
                        document.body.classList.remove('yw-nav-dragging');
                        window.removeEventListener('mousemove', onMouseMove);
                        window.removeEventListener('mouseup', onMouseUp);
                        var xy = calcClampedXY(ev.clientX, ev.clientY);
                        setSavedPosXY(xy);
                        applyPosXY(xy);
                    };

                    window.addEventListener('mousemove', onMouseMove);
                    window.addEventListener('mouseup', onMouseUp);
                });

                handle.addEventListener('dblclick', function(e) {
                    e.preventDefault();
                    e.stopPropagation();
                    setSavedPosXY(null);
                    applyPosXY(null);
                });
            }

            // 密度自适应
            function updateRailDensity() {
                var total = bars.length;
                if (total <= 0) return;
                var maxAvailable = window.innerHeight * 0.72;
                var barH = 4;
                var gap = 8;
                var req = total * barH + (total - 1) * gap;
                if (req > maxAvailable) {
                    gap = Math.max(2, Math.floor((maxAvailable - total * barH) / (total - 1)));
                    rail.style.gap = gap + 'px';
                }
            }
            updateRailDensity();
            window.addEventListener('resize', function() {
                updateRailDensity();
                var saved = getSavedPosXY();
                if (saved) applyPosXY(saved);
            });

            // 悬浮预览与点击跳转
            bars.forEach(function(bar) {
                var targetId = bar.getAttribute('data-target');
                var card = document.getElementById(targetId);

                bar.addEventListener('mouseenter', function() {
                    if (hideTimer) clearTimeout(hideTimer);
                    if (card) {
                        var badgeEl = card.querySelector('.turn-index-badge');
                        var queryEl = card.querySelector('.query-box');
                        var respEl = card.querySelector('.response-box');

                        prevBadge.textContent = badgeEl ? badgeEl.textContent : '';
                        prevUser.textContent = queryEl ? queryEl.textContent.slice(0, 150) : '';
                        prevAssistant.textContent = respEl ? respEl.textContent.slice(0, 300) : '';

                        var rect = bar.getBoundingClientRect();
                        var top = Math.min(Math.max(20, rect.top - 40), window.innerHeight - 340);
                        preview.style.top = top + 'px';

                        var railRect = rail.getBoundingClientRect();
                        var winW = window.innerWidth || 1200;
                        var previewW = preview.offsetWidth || 420;
                        preview.style.right = 'auto';
                        if (railRect.left + railRect.width / 2 < winW / 2) {
                            preview.style.left = Math.min(winW - previewW - 12, railRect.right + 12) + 'px';
                        } else {
                            preview.style.left = Math.max(12, railRect.left - previewW - 12) + 'px';
                        }
                        preview.classList.add('visible');
                    }
                });

                bar.addEventListener('mouseleave', function() {
                    hideTimer = setTimeout(function() {
                        preview.classList.remove('visible');
                    }, 120);
                });

                bar.addEventListener('click', function() {
                    if (card) {
                        card.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }
                });
            });

            function updateActive() {
                var center = window.innerHeight * 0.35;
                var activeId = '';
                cards.forEach(function(card) {
                    var rect = card.getBoundingClientRect();
                    if (rect.top <= center + 100) {
                        activeId = card.id;
                    }
                });
                bars.forEach(function(b) {
                    if (b.getAttribute('data-target') === activeId) {
                        b.classList.add('active');
                    } else {
                        b.classList.remove('active');
                    }
                });
            }

            window.addEventListener('scroll', updateActive);
            updateActive();

            // ==================================================================
            // 离线交互小工具运行时（问卷/测验、计算器、选项卡、折叠面板、复制）
            // ==================================================================
            function safeEvalMath(expr) {
                var clean = String(expr || '')
                    .replace(/[×✕✖]/g, '*')
                    .replace(/[÷➗]/g, '/')
                    .replace(/[−－]/g, '-')
                    .replace(/＋/g, '+')
                    .replace(/(\\d+(?:\\.\\d+)?)%/g, '($1*0.01)')
                    .replace(/[^0-9+\\-*/().%\\s]/g, '');
                if (!clean || !/[0-9]/.test(clean)) return '0';
                try {
                    var tokens = clean.match(/(?:\\d+(?:\\.\\d*)?|\\.\\d+)|[^\\s]/g);
                    var at = 0;
                    function primary() {
                        var t = tokens[at++];
                        if (t === '+' || t === '-') return (t === '-' ? -1 : 1) * primary();
                        if (t === '(') {
                            var value = addition();
                            if (tokens[at++] !== ')') throw Error('parentheses');
                            return value;
                        }
                        if (!isFinite(Number(t))) throw Error('number');
                        return Number(t);
                    }
                    function product() {
                        var x = primary();
                        while (tokens[at] === '*' || tokens[at] === '/') {
                            x = tokens[at++] === '*' ? x * primary() : x / primary();
                        }
                        return x;
                    }
                    function addition() {
                        var x = product();
                        while (tokens[at] === '+' || tokens[at] === '-') {
                            x = tokens[at++] === '+' ? x + product() : x - product();
                        }
                        return x;
                    }
                    var res = addition();
                    if (at !== tokens.length) return 'Error';
                    if (typeof res === 'number' && isFinite(res)) {
                        return String(Math.round(res * 1e10) / 1e10);
                    }
                    return 'Error';
                } catch (e) {
                    return 'Error';
                }
            }

            function hydrateCalculators(root) {
                var containers = Array.from(root.querySelectorAll('div, section, form')).reverse();
                containers.forEach(function(box) {
                    if (box.dataset.ywCalcHydrated || box.querySelector('[data-yw-calc-hydrated]')) return;
                    var btns = Array.from(box.querySelectorAll('button'));
                    if (btns.length < 10 || btns.length > 40) return;
                    var labels = btns.map(function(b) { return (b.textContent || '').trim(); });
                    var digitCount = labels.filter(function(l) { return /^[0-9]$/.test(l); }).length;
                    var hasEq = labels.indexOf('=') !== -1;
                    var hasOp = labels.some(function(l) { return ['+', '-', '−', '－', '＋', '*', '/', '×', '÷', '✕', '✖', '➗'].indexOf(l) !== -1; });
                    if (digitCount < 8 || (!hasEq && !hasOp)) return;

                    box.dataset.ywCalcHydrated = '1';
                    var display = box.querySelector('input, [role="textbox"], output');
                    if (!display) {
                        var candidates = Array.from(box.querySelectorAll('div, span, p')).filter(function(el) {
                            if (el.querySelector('button') || el.children.length > 0) return false;
                            var txt = (el.textContent || '').trim();
                            return /^[0-9.+\\-−－＋*/×÷✕✖➗()\\s]{1,32}$/.test(txt);
                        });
                        display = candidates[0] || null;
                    }
                    if (!display) {delete box.dataset.ywCalcHydrated; return;}

                    var expr = '';
                    var getDisp = function() {
                        return display.tagName === 'INPUT' ? display.value : display.textContent;
                    };
                    var setDisp = function(val) {
                        if (display.tagName === 'INPUT') display.value = val;
                        else display.textContent = val;
                    };

                    btns.forEach(function(btn) {
                        btn.addEventListener('click', function(ev) {
                            ev.preventDefault();
                            var key = (btn.textContent || '').trim();
                            if (/^(C|AC|CE|清除)$/i.test(key)) {
                                expr = '';
                                setDisp('0');
                            } else if (key === '⌫' || /^DEL$/i.test(key)) {
                                expr = expr.slice(0, -1);
                                setDisp(expr || '0');
                            } else if (key === '=') {
                                var result = safeEvalMath(expr || getDisp());
                                expr = result === 'Error' ? '' : result;
                                setDisp(result);
                            } else if (key === '+/-' || key === '±') {
                                var cur = expr || getDisp() || '0';
                                if (cur.charAt(0) === '-') expr = cur.slice(1);
                                else if (cur !== '0') expr = '-' + cur;
                                setDisp(expr || '0');
                            } else if (/^[0-9.+\\-−－＋*/×÷✕✖➗()%]$/.test(key)) {
                                if (expr === '0' && /^[0-9]$/.test(key)) expr = key;
                                else expr += key;
                                setDisp(expr);
                            }
                        });
                    });
                });
            }

            function findCounterNode(card) {
                var walker = document.createTreeWalker(card, NodeFilter.SHOW_TEXT, null);
                var node;
                while ((node = walker.nextNode())) {
                    if (/\\b\\d+\\s*\\/\\s*\\d+\\b/.test(node.nodeValue)) {
                        return node;
                    }
                }
                return null;
            }

            function hydrateQuizzes(root) {
                var cards = root.querySelectorAll('div, section');
                cards.forEach(function(card) {
                    if (card.dataset.ywQuizHydrated || card.querySelector('input, textarea, select, [data-yw-calc-hydrated]') || card.querySelector('svg.recharts-surface, [data-d-component="slider"]')) return;
                    var counterNode = findCounterNode(card);
                    if (!counterNode) return;
                    var m = counterNode.nodeValue.match(/(\\d+)\\s*\\/\\s*(\\d+)/);
                    if (!m) return;
                    var totalQ = parseInt(m[2], 10);
                    if (totalQ < 1 || totalQ > 50) return;

                    var buttons = Array.from(card.querySelectorAll('button:not([data-testid*="action"])')).filter(function(b) {
                        return !/复制|下载|copy|download/i.test(b.textContent+' '+(b.getAttribute('aria-label')||''));
                    });
                    if (buttons.length < totalQ) return;
                    // 排除包含更小独立计数器子卡片的外层容器
                    var nestedWithCounter = Array.from(card.children).some(function(ch) {
                        return ch.querySelector && findCounterNode(ch) && ch.querySelectorAll('button').length >= totalQ;
                    });
                    if (nestedWithCounter) return;

                    card.dataset.ywQuizHydrated = '1';
                    var groups = [];
                    buttons.forEach(function(btn) {
                        var txt = (btn.textContent || '').trim();
                        if (/^(重置|Reset|清空|再试一次|Clear)$/i.test(txt)) {
                            btn.addEventListener('click', function() {
                                groups.forEach(function(g) {
                                    g.forEach(function(b) {
                                        b.removeAttribute('data-yw-selected');
                                        if (b.hasAttribute('aria-checked')) b.setAttribute('aria-checked', 'false');
                                    });
                                });
                                counterNode.nodeValue = counterNode.nodeValue.replace(/\\d+\\s*\\/\\s*\\d+/, '0 / ' + totalQ);
                            });
                            return;
                        }
                        var groupParent = btn.closest('[role="radiogroup"]') || btn.parentElement;
                        if (!groupParent) return;
                        if (!groupParent.dataset.ywGroupIdx) {
                            groupParent.dataset.ywGroupIdx = String(groups.length);
                            groups.push([]);
                        }
                        var idx = parseInt(groupParent.dataset.ywGroupIdx, 10);
                        groups[idx].push(btn);

                        // 标记圆形单选指示器以便选中态高亮
                        var dot = btn.querySelector('.rounded-full, [class*="rounded-full"]');
                        if (dot) dot.classList.add('yw-radio-dot');
                    });

                    var updateCount = function() {
                        var answered = 0;
                        groups.forEach(function(g) {
                            var hasSel = g.some(function(b) {
                                return b.getAttribute('data-yw-selected') === 'true' || b.getAttribute('aria-checked') === 'true';
                            });
                            if (hasSel) answered++;
                        });
                        counterNode.nodeValue = counterNode.nodeValue.replace(/\\d+\\s*\\/\\s*\\d+/, answered + ' / ' + totalQ);
                    };

                    groups.forEach(function(g) {
                        g.forEach(function(btn) {
                            btn.addEventListener('click', function(ev) {
                                ev.preventDefault();
                                g.forEach(function(sibling) {
                                    sibling.removeAttribute('data-yw-selected');
                                    if (sibling.hasAttribute('aria-checked')) sibling.setAttribute('aria-checked', 'false');
                                });
                                btn.setAttribute('data-yw-selected', 'true');
                                if (btn.hasAttribute('aria-checked')) btn.setAttribute('aria-checked', 'true');
                                updateCount();
                            });
                        });
                    });
                });

                // 兜底：独立 [role="radio"] / [role="radiogroup"]
                root.querySelectorAll('[role="radio"]').forEach(function(radio) {
                    if (radio.dataset.ywRadioBound || radio.closest('[data-yw-quiz-hydrated]')) return;
                    radio.dataset.ywRadioBound = '1';
                    var dot = radio.querySelector('.rounded-full, [class*="rounded-full"]');
                    if (dot) dot.classList.add('yw-radio-dot');
                    radio.addEventListener('click', function(ev) {
                        ev.preventDefault();
                        var grp = radio.closest('[role="radiogroup"]') || radio.parentElement;
                        if (grp) {
                            grp.querySelectorAll('[role="radio"]').forEach(function(r) {
                                r.setAttribute('aria-checked', 'false');
                                r.removeAttribute('data-yw-selected');
                            });
                        }
                        radio.setAttribute('aria-checked', 'true');
                        radio.setAttribute('data-yw-selected', 'true');
                    });
                });
            }

            function hydrateTabsAndAccordions(root) {
                root.querySelectorAll('[role="tablist"]').forEach(function(tablist) {
                    var tabs = Array.from(tablist.querySelectorAll('[role="tab"]'));
                    var container = tablist.parentElement || root;
                    var panels = Array.from(container.querySelectorAll('[role="tabpanel"]'));
                    tabs.forEach(function(tab, i) {
                        tab.addEventListener('click', function(ev) {
                            ev.preventDefault();
                            tabs.forEach(function(t) { t.setAttribute('aria-selected', 'false'); });
                            tab.setAttribute('aria-selected', 'true');
                            var targetId = tab.getAttribute('aria-controls');
                            panels.forEach(function(p, pi) {
                                var match = targetId ? p.id === targetId : pi === i;
                                p.style.display = match ? '' : 'none';
                                p.hidden = !match;
                            });
                        });
                    });
                });

                root.querySelectorAll('button[aria-expanded]:not([aria-haspopup])').forEach(function(btn) {
                    btn.addEventListener('click', function() {
                        var expanded = btn.getAttribute('aria-expanded') === 'true';
                        btn.setAttribute('aria-expanded', expanded ? 'false' : 'true');
                        var targetId = btn.getAttribute('aria-controls');
                        var panel = targetId ? document.getElementById(targetId) : btn.nextElementSibling;
                        if (panel) {
                            panel.style.display = expanded ? 'none' : '';
                            panel.hidden = expanded;
                        }
                    });
                });
            }

            function hydrateCopyButtons(root) {
                var copyTextToClipboard = function(text) {
                    if (!text) return Promise.resolve(false);
                    if (navigator.clipboard && navigator.clipboard.writeText) {
                        return navigator.clipboard.writeText(text).then(function() { return true; }).catch(function() {
                            return fallbackCopy(text);
                        });
                    }
                    return Promise.resolve(fallbackCopy(text));
                };
                var fallbackCopy = function(text) {
                    try {
                        var ta = document.createElement('textarea');
                        ta.value = text;
                        ta.style.position = 'fixed';
                        ta.style.opacity = '0';
                        document.body.appendChild(ta);
                        ta.select();
                        var ok = document.execCommand('copy');
                        document.body.removeChild(ta);
                        return ok;
                    } catch (e) {
                        return false;
                    }
                };
                var flashCopied = function(btn) {
                    if (btn.dataset.ywFlashing) return;
                    btn.dataset.ywFlashing = '1';
                    var prevHtml = btn.innerHTML;
                    var textNodes = [];
                    var w = document.createTreeWalker(btn, NodeFilter.SHOW_TEXT, null);
                    var n;
                    while ((n = w.nextNode())) {
                        if (n.nodeValue && n.nodeValue.trim()) textNodes.push(n);
                    }
                    if (textNodes.length > 0) {
                        var lastNode = textNodes[textNodes.length - 1];
                        var origText = lastNode.nodeValue;
                        lastNode.nodeValue = ' 已复制 ✓';
                        setTimeout(function() {
                            lastNode.nodeValue = origText;
                            delete btn.dataset.ywFlashing;
                        }, 1400);
                    } else {
                        btn.setAttribute('title', '已复制');
                        setTimeout(function() {
                            delete btn.dataset.ywFlashing;
                        }, 1400);
                    }
                };

                root.querySelectorAll('button').forEach(function(btn) {
                    if (btn.dataset.ywCopyBound || btn.closest('[data-client-defined-widget="visualization"]')) return;
                    var txt = (btn.textContent || '').trim();
                    var aria = (btn.getAttribute('aria-label') || '').trim();
                    var testid = (btn.getAttribute('data-testid') || '').trim();
                    var isCopyBtn = /复制|copy/i.test(txt) || /复制|copy/i.test(aria) || /copy/i.test(testid);
                    if (!isCopyBtn) return;

                    btn.dataset.ywCopyBound = '1';
                    btn.addEventListener('click', function(ev) {
                        ev.preventDefault();
                        ev.stopPropagation();

                        var textToCopy = '';
                        // 1. 代码块复制
                        var codeBox = btn.closest('pre, .code-block, div[role="group"], .formatted-code-block-internal-container');
                        if (codeBox) {
                            var codeEl = codeBox.querySelector('code, pre');
                            if (codeEl) textToCopy = codeEl.textContent || '';
                        }

                        // 2. 小工具卡片内复制（包含输入框/文本域工作表或输出框）
                        if (!textToCopy) {
                            var card = btn.closest('[data-d-component="card"], [data-dil-card], .Card-d-root, div[class*="border"][class*="rounded"]') || btn.parentElement;
                            if (card) {
                                var fields = Array.from(card.querySelectorAll('input, textarea'));
                                if (fields.length > 0) {
                                    var lines = [];
                                    fields.forEach(function(f, idx) {
                                        var val = (f.value || '').trim();
                                        var label = '';
                                        var box = f.closest('[data-d-component="box"], div');
                                        if (box) {
                                            var lbl = box.querySelector('label, strong, [data-d-component="title"], [data-d-component="caption"]');
                                            if (lbl && lbl !== f) label = (lbl.textContent || '').trim();
                                        }
                                        if (val) lines.push((label ? label + ': ' : '') + val);
                                    });
                                    if (lines.length > 0) textToCopy = lines.join('\\n\\n');
                                }
                                if (!textToCopy) {
                                    textToCopy = (card.innerText || card.textContent || '').trim();
                                }
                            }
                        }

                        if (textToCopy) {
                            copyTextToClipboard(textToCopy).then(function(ok) {
                                if (ok) flashCopied(btn);
                            });
                        }
                    });
                });
            }

            document.querySelectorAll('.response-box').forEach(function(box) {
                hydrateCalculators(box);
                hydrateQuizzes(box);
                hydrateTabsAndAccordions(box);
                hydrateCopyButtons(box);


            });
        })();
    </script>
    ${widgets ? widgets.script(cardsHtml.includes('class="yw-dil-sources"')) : ''}
</body>
</html>`;

        const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${safeTitle}.html`;
        document.body.appendChild(a);
        a.click();
        setTimeout(() => {
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
        }, 1000);
    }

    // 导出给各平台脚本使用
    global.__YW_NAV_SHARED__ = {
        setupRailControls,
        generateOfflineHtmlFile,
        collectHostPageStyles,
        getSavedPosRatio,
        applyPosRatio: applyPosXY,
        applyPosXY,
        positionPreview
    };
})(window);
