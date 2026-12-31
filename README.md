# Scrollbar for AI v1.5.0 (Google Chrome Extension)

[English](README.md) | [简体中文](README.zh-CN.md)

A **Google Chrome Extension (Manifest V3)** that adds a **freely draggable conversation scrollbar**, **hover previews**, **one-click offline HTML export**, and **working offline interactive widgets** for **ChatGPT, Gemini, Claude, and Grok**.

---

## Key Features

### 1. Freely Draggable Scrollbar & Quick Jump
- **2D Free Dragging**: Drag the navigation rail anywhere on your screen (left, right, top, bottom) — not locked to the right edge. Your position is saved automatically, and double-clicking the drag handle resets it.
- **Hover Preview & Click-to-Jump**: Hover any turn bar to preview the prompt and response (auto-flips left/right based on rail position), and click to jump smoothly to that turn.
- **Multi-Platform Support**: Works on `chatgpt.com`, `gemini.google.com`, `claude.ai`, `grok.com`, and `x.com/i/grok`.

### 2. One-Click Offline HTML Export
- **Single-File Offline Archive**: Click the download icon on the rail to export the entire conversation as a standalone `.html` file that opens cleanly in Chrome even without internet.
- **High-Fidelity Styling**: Captures page stylesheets, theme variables, code blocks, tables, math formulas, images, `<canvas>` snapshots, and embedded `<iframe>` (`srcdoc`) content.
- **Built-in Offline Scrollbar**: The exported `.html` file includes its own draggable `#offline-rail` scrollbar and hover preview card.

### 3. Interactive Offline Widgets & Charts
Unlike ordinary static exports, exported ChatGPT HTML files include an **offline interactive runtime** so mini-tools inside the conversation still work offline:
- **DIL Calculators, Sliders & Tabs**: Live `useState` re-rendering for `<input>`, `<textarea>`, `<slider>`, and `<tabs>` (e.g., ratio/currency calculators, word audits, thinking canvases).
- **Keypad Calculators**: Interactive `0–9` and math operator button calculators.
- **Quizzes & Questionnaires**: Clickable option buttons with live answered-count tracking (`X / N`) and reset support.
- **Copy Buttons**: Original copy buttons (`复制` / code copy / worksheet copy) remain visible and copy directly to your clipboard.
- **Interactive SVG Charts**: Hover or click data points on exported SVG line charts to inspect exact X/Y values.

---

## Installation (Chrome / Edge)

1. Download or clone this repository (or download the release `.zip` from **Releases** and extract it).
2. Open `chrome://extensions/` in Google Chrome (or `edge://extensions/` in Microsoft Edge).
3. Enable **Developer mode** in the top-right corner.
4. Click **Load unpacked** and select the folder containing `manifest.json`.
5. Refresh your ChatGPT / Gemini / Claude / Grok tab.

---

## Attribution & Privacy

- **Privacy**: All conversation processing and HTML export happen locally in your browser. No third-party servers, analytics, or external data collection.
- **Attribution**: Originally adapted from Fucose's *ChatGPT Conversation Navigator v0.3.7* (`https://gist.github.com/Fucose/fc9f1963666d75e7f93a5edceae137c7`), extended with Manifest V3 packaging, multi-platform support, 2D draggable controls, offline HTML export, and the offline interactive widget runtime.
