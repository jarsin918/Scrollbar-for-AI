# Scrollbar for AI v1.5.0 (Google Chrome Extension)

A **Google Chrome Extension (Manifest V3)** that adds a **freely draggable conversation scrollbar**, **hover previews**, **one-click offline HTML export**, and **working offline interactive widgets** for **ChatGPT, Gemini, Claude, and Grok**.

一款适用于 **ChatGPT / Gemini / Claude / Grok** 的 **Google Chrome 扩展程序（Manifest V3）**：支持全屏自由拖动对话导航条、悬停预览与点击跳转、**一键离线导出单文件 HTML**，并且**导出后的离线小工具依然可以直接使用**。

---

## Key Features | 核心功能

### 1. Freely Draggable Scrollbar & Quick Jump | 自由拖动导航条与快速跳转
- **2D Free Dragging**: Drag the navigation rail anywhere on your screen (left, right, top, bottom) — not locked to the right edge. Position is remembered automatically, and double-clicking the handle resets it.
- **Hover Preview & Click-to-Jump**: Hover any turn bar to preview the prompt and response (auto-flips left/right based on rail position), and click to jump smoothly to that turn.
- **Multi-Platform Support**: Works on `chatgpt.com`, `gemini.google.com`, `claude.ai`, `grok.com`, and `x.com/i/grok`.

### 2. One-Click Offline HTML Export | 一键下载离线完整对话
- **Single-File Offline Archive**: Click the download icon on the rail to export the entire conversation as a standalone `.html` file that opens cleanly in Chrome even without internet.
- **High-Fidelity Styling**: Captures page stylesheets, theme variables, code blocks, tables, math formulas, images, `<canvas>` snapshots, and embedded `<iframe>` (`srcdoc`) content.
- **Built-in Offline Scrollbar**: The exported `.html` file includes its own draggable `#offline-rail` scrollbar and hover preview card.

### 3. Interactive Offline Widgets & Charts | 离线小工具照样可用
Unlike ordinary static exports, exported ChatGPT HTML files include an **offline interactive runtime** so mini-tools inside the conversation still work offline:
- **DIL Calculators, Sliders & Tabs**: Live `useState` re-rendering for `<input>`, `<textarea>`, `<slider>`, and `<tabs>` (e.g., currency/ratio calculators, word audits, thinking canvases).
- **Keypad Calculators**: Interactive `0–9` and math operator button calculators.
- **Quizzes & Questionnaires**: Clickable option buttons with live answered-count tracking (`X / N`) and reset support.
- **Copy Buttons**: Original copy buttons (`复制` / code copy / worksheet copy) remain visible and copy directly to your clipboard.
- **Interactive SVG Charts**: Hover or click data points on exported SVG line charts to inspect exact X/Y values.

---

## Installation (Chrome / Edge) | 安装方法

1. Download or clone this repository (or download the release `.zip` and extract it).
2. Open `chrome://extensions/` in Google Chrome (or `edge://extensions/` in Microsoft Edge).
3. Enable **Developer mode** (开发者模式) in the top-right corner.
4. Click **Load unpacked** (加载已解压的扩展程序) and select the folder containing `manifest.json`.
5. Refresh your ChatGPT / Gemini / Claude / Grok tab.

---

## Files | 文件结构

- `manifest.json` — Chrome Extension Manifest V3 configuration
- `shared_nav.js` — Shared 2D draggable rail controls, host style capture, offline HTML generator, and offline interactive widget runtime
- `content.js` — ChatGPT navigation, virtualization caching, API + DOM hybrid extraction
- `gemini_content.js` — Gemini navigation & export integration
- `claude_content.js` — Claude navigation & export integration
- `grok_content.js` — Grok navigation & export integration
- `icons/` — Extension icons (`16`, `32`, `48`, `128`)

---

## Attribution & Privacy | 致谢与隐私说明

- **Privacy**: All conversation processing and HTML export happen locally in your browser. No third-party servers, analytics, or external data collection.
- **Attribution**: Originally adapted from Fucose's *ChatGPT Conversation Navigator v0.3.7* (`https://gist.github.com/Fucose/fc9f1963666d75e7f93a5edceae137c7`), extended with Manifest V3 packaging, multi-platform support, 2D draggable controls, offline HTML export, and the offline interactive widget runtime.
