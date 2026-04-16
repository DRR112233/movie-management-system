# 观影助手 - Chrome/Edge 浏览器扩展

> 🎬 **毕业设计项目** - 一款自动记录和管理您观影历史的智能浏览器扩展

## 📌 项目简介

**观影助手** 是一款 Chrome/Edge 浏览器扩展，能够自动从各大视频平台（腾讯视频、爱奇艺、优酷、芒果 TV）抓取您的观看记录，并通过 **TMDB API** 和 **大模型** 自动匹配影视元数据（海报、简介、演员、评分等），让您轻松管理和统计个人观影数据。

### ✨ 主要功能

- 🔄 **自动数据抓取** - 一键抓取腾讯视频、爱奇艺、优酷、芒果 TV 的观看历史
- 🎯 **智能元数据匹配** - 支持 TMDB API / 国内大模型（通义千问等）/ 混合模式
- 🖼️ **双界面主题** - **经典（四季）** 玻璃拟态风与 **Gallery** 极简展卷风；弹窗与影视库页均可切换，偏好保存在本地（`ui_mode_popup` / `ui_mode_visual`）
- 📊 **可视化统计分析** - 平台占比、类型分布、演员/导演排行、观看时长统计；Gallery 下 **Exhibition Stats** 与设计页统计能力对齐（含与大模型联动的智能推荐）
- 🌏 **平台中文展示** - 影视库、弹窗、图表等处将 `tencent` 等 slug 统一显示为「腾讯视频」等中文名
- ⭐ **用户评分收藏** - 自动保存个人评分和影评
- 🤖 **智能推荐** - 基于观影偏好由后台统一逻辑生成推荐（统计页与 Gallery 统计区共用同一套消息与 API）
- ⚙️ **Gallery 设置面板** - 在 Gallery 影视库打开设置时，弹窗样式与 Gallery 主题一致（逻辑与经典设置相同）
- 📤 **数据导出** - 支持导出 CSV 备份

## 🏗️ 系统架构

```
┌─────────────────────────────────────────────────────────────┐
│                    观影助手 Chrome 扩展 (MV3)                 │
├─────────────────────────────────────────────────────────────┤
│  ┌─────────────┐    ┌─────────────┐    ┌─────────────────┐ │
│  │  Popup      │    │  Options    │    │  Visual 影视库   │ │
│  │ 经典/Gallery│    │  扩展设置页  │    │ 经典四季/Gallery│ │
│  └──────┬──────┘    └──────┬──────┘    └────────┬────────┘ │
│         └──────────────────┼────────────────────┘          │
│                            ▼                               │
│  ┌─────────────────────────────────────────────────────┐   │
│  │           Background Service Worker (background.js)   │   │
│  │  tmdb.js │ llm-meta.js │ Chrome Storage │ 消息路由    │   │
│  └─────────────────────────────────────────────────────┘   │
│                            │                               │
│  ┌─────────────────────────┴─────────────────────────────┐   │
│  │              Content Script（支持站点历史页抓取）       │   │
│  └───────────────────────────────────────────────────────┘   │
└─────────────────────────────────────────────────────────────┘
```

## 🛠️ 技术栈

| 技术 | 版本 | 用途 |
|------|------|------|
| **Vite** | 6.x | 构建（popup / options / visual 分目标输出为 IIFE） |
| **React** | 19.x | 用户界面 |
| **TypeScript** | 5.x | 类型安全 |
| **Tailwind CSS** | 4.x | 样式（四季主题变量 + Gallery 独立排版） |
| **Motion** | - | 动画 |
| **Recharts** | 3.x | 统计图表 |
| **Lucide React** | - | 图标 |
| **Chrome Extensions API** | MV3 | `storage` / `scripting` / `runtime` 消息 |

## 📦 项目结构（摘要）

```
├── src/
│   ├── popup/           # 扩展弹窗（Classic + GalleryPopup）
│   ├── options/         # 选项页 OptionsApp
│   ├── visual/          # 影视库（VisualApp、LibraryView、StatsView、VisualSettingsModal…）
│   ├── gallery/         # Gallery 主题（GalleryDashboard、GalleryLibrary、GalleryStats…）
│   ├── components/      # 共享组件（SeasonalDecor 等）
│   ├── context/         # ThemeProvider、ChromeStorageProvider
│   ├── lib/             # utils、platformLabels（平台 slug → 中文名）等
│   └── types/           # TypeScript 类型
├── scripts/build-extension.mjs   # 构建流水线：清空 dist → 三页分别 vite build → 复制清单与脚本
├── background.js        # Service Worker（消息、TMDB 批量匹配、推荐等）
├── content_script.js    # 内容脚本
├── tmdb.js / llm-meta.js
├── manifest.json
└── dist/                # ⚠️ 加载扩展时选此目录（非项目根目录）
```

## 🚀 快速开始

### 安装依赖

```bash
npm install
```

### 开发模式（浏览器预览多页，便于调试 UI）

```bash
npm run dev
```

### 构建可安装的扩展

```bash
npm run build
```

构建产物在 **`dist/`**。修改源码后需 **重新执行 `npm run build`**，然后在 `chrome://extensions` **重新加载扩展**，否则仍为旧版。

### 类型检查

```bash
npm run lint
```

### 加载扩展（Chrome / Edge）

1. 执行 `npm run build`
2. 打开 `chrome://extensions/` 或 `edge://extensions/`
3. 启用「开发者模式」→「加载已解压的扩展程序」→ 选择 **`dist`** 文件夹

## 📖 功能详解

### 界面模式

| 入口 | 说明 |
|------|------|
| **弹窗** | 标题区可切换 **Gallery** / **经典**；Gallery 外围为纯白底与圆角卡片风格 |
| **影视库（Visual）** | 右上角在 **Gallery** 与 **经典界面** 间切换；Gallery 内含 Collection / Exhibition Stats、TMDB 匹配、设置（Gallery 皮肤）等 |

数据与设置逻辑共用同一套 Chrome storage，仅 UI 不同。

### 🔍 数据抓取

| 平台 | 支持状态 | 数据提取 |
|------|---------|---------|
| 腾讯视频 | ✅ 完整支持 | 标题、集数、进度、缩略图 |
| 爱奇艺 | ✅ 支持 | 标题、进度、缩略图 |
| 优酷 | ⚠️ 基础支持 | 标题、进度 |
| 芒果 TV | ⚠️ 基础支持 | 标题、进度 |

### 🎯 元数据匹配

- **仅 TMDB** / **仅大模型** / **混合**（TMDB 优先，失败用大模型）
- 批量匹配进度通过 `chrome.storage` 的 `tmdb_progress` 等与前端同步；后台对异步消息有单次回复保护，避免 `sendResponse` 与通道不匹配。

### 📊 统计与智能推荐

- **经典** 影视库 →「统计」标签：**StatsView**（四季皮肤图表 + 底部智能推荐）
- **Gallery** →「Exhibition Stats」：**GalleryStats**（版式不同，智能推荐与经典页相同：调用 `GET_RECOMMENDATIONS`、海报 `GET_POSTER_FOR_TITLE`）
- 总览含观看时长、平台占比等；平台名称在界面中以中文展示

### ⚙️ 配置说明

- **元数据提供方**、**TMDB 代理 URL**、**API Key / Access Token**、**大模型** 等：在 **选项页** 或 **影视库内设置**（经典 / Gallery 样式）中填写。
- **TMDB 代理**：若本地访问 TMDB 不稳，可用自建反向代理；可参考仓库内 `tmdb-proxy-example.js`。
- 更多细节（限速、补缺合并、芒果标题预处理、CSV 列说明等）与此前版本一致，仍适用于当前构建。

## ❓ 常见问题 (FAQ)

### Q: 控制台出现 `runtime.lastError` / message channel closed？

**A:** 多为扩展 **热重载** 或 **异步回复超时** 导致。请重新 **`npm run build`** 并 **重新加载扩展**；若仍频繁出现，可确认仅打开一个影视库标签页后再试。

### Q: 改了代码但界面没变？

**A:** 必须 **`npm run build`**，并在 `chrome://extensions` **重新加载** 指向 **`dist`** 的扩展。

### Q: TMDB 或推荐失败？

**A:** 检查网络、API Key、代理与大模型配置；参见上文「配置说明」与错误提示文案。

### Q: 数据会上传吗？

**A:** **不会**。记录默认在本地 `chrome.storage.local`；仅在你使用匹配、推荐等功能时才会请求 TMDB / 大模型。

## 💡 技术要点（摘要）

- **确定性去重**：记录 ID 与 URL 去重，避免重复抓取。
- **元数据降级**：TMDB → 大模型补缺；写入时与已有 `tmdb_meta` **合并**，只填缺项。
- **批量匹配**：后台分批 + 进度写入 storage；Service Worker 侧注意同步/异步 `sendResponse` 规范。
- **内容脚本**：在支持站点解析观看列表 DOM（具体规则见 `content_script.js`）。

## 🔧 维护与收尾建议（可选）

以下为交付或长期维护时的检查项，可按需处理：

1. **调试埋点**：源码中若有向 `127.0.0.1` 发起的 `fetch`（agent log），正式发包前可删除或改为环境开关；`manifest.json` 里对应的 `host_permissions` 也可一并收紧。
2. **版本号**：发布前同步更新 `manifest.json` 的 `version` 与 `package.json` 的 `version`。
3. **提交前**：执行 `npm run lint` 与 `npm run build`，确认 `dist` 能完整加载。
4. **隐私与权限**：`manifest` 中 `host_permissions` 较宽（含通配）时，若上架商店需在说明中解释用途；仅自用可保持现状以便 TMDB/代理灵活配置。

## 📄 许可证

本项目仅用于毕业设计演示和学习交流，请勿用于商业用途。

## 👤 作者

毕业设计作品 - 2026

---

**⭐ 如果这个项目对您有帮助，欢迎 Star！**
