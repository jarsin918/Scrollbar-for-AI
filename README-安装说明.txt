Scrollbar for Chatgpt — v1.0.0

安装（电脑 Chrome 或 Edge）：
1. 解压整个 ZIP。
2. Chrome 打开 chrome://extensions；Edge 打开 edge://extensions。
3. 开启“开发者模式”。
4. 点击“加载已解压的扩展程序”，选择包含 manifest.json 的 scrollbar-for-chatgpt 文件夹。
5. 刷新 https://chatgpt.com，打开有多轮消息的对话。
6. 在右侧导航条悬停预览，点击跳转到对应消息。

请关闭原来的 Tampermonkey 对话导航脚本，避免重复运行。
如需暂时停用，请在浏览器扩展管理页关闭本扩展，然后刷新 ChatGPT。
Android 版 Chrome 不支持安装桌面扩展，请在电脑上安装。
本扩展尚未上架 Chrome Web Store。

隐私：仅在 chatgpt.com 内处理页面消息；没有联网请求、分析统计或持久化聊天存储。
页面中的对话导航记录保存在内存中，刷新后清除。

来源：Fucose 的 ChatGPT Conversation Navigator v0.3.7。
https://gist.github.com/Fucose/fc9f1963666d75e7f93a5edceae137c7
保留原作者署名。所提供脚本未包含明确许可证；公开发布或商业分发前请确认原作者授权。
改动：Manifest V3 扩展封装、重复初始化保护、扩展名称和图标。
运行于 MAIN world，以保留原脚本对页面 history 路由的监听。
验证：见 VALIDATION.txt。真实账户及所有虚拟化历史场景仍需用户安装后确认。
