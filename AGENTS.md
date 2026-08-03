# AGENTS.md

Guidance for ZCode agents working in this repository.

## What this is

**网页标注助手 / Web Annotator** — a Chrome/Edge browser extension (Manifest V3) for highlighting, tagging, and commenting on selected text on any web page, with export to JSON / Markdown.

Built with **WXT** (Vite-based) + **TypeScript** + **Preact** + **@preact/signals**. There is a build step (`npm run build`), a dev server with HMR (`npm run dev`), and a full test suite (vitest unit + playwright E2E). The MV3 manifest is **generated** by WXT from `wxt.config.ts` + the `entrypoints/` directory — do not hand-edit `manifest.json` (the one under `.output/` is regenerated on every build).

The project is Chinese-first: UI strings, comments, commit messages, and docs are in Chinese. Match this when editing.

## Architecture

Three runtime contexts (WXT "entrypoints") communicate via `chrome.runtime` / `chrome.tabs` messages. Pure logic lives in `lib/`, reactive state in `stores/`, Preact UI in `components/`, and design tokens in `styles/`.

| Concern | File | Responsibility |
|---------|------|----------------|
| Background service worker | `entrypoints/background.ts` | Context menus, message routing, export (JSON/Markdown), file download, bulk storage ops, lazy content-script injection |
| Content script | `entrypoints/content.ts` | Mounts Shadow DOM host, selection listening (debounced), highlight restore, routes background/popup messages |
| Content host (Shadow DOM) | `content/host.tsx` | Preact mount inside a Shadow DOM; wires toolbar/bubble/menu/sidebar components to stores |
| Highlight DOM (light DOM) | `content/highlight-dom.ts` | Applies/restores/flashes `<mark>` highlights in the **host page DOM** (outside Shadow DOM, so they survive in the real page) |
| Popup | `entrypoints/popup/` (`index.html`, `main.tsx`, `Popup.tsx`, `popup.css`) | Management panel: counts, page list, export triggers, clear |
| Pure logic | `lib/` (`types.ts`, `storage.ts`, `annotation.ts`, `markdown.ts`, `xpath.ts`, `geometry.ts`) | Type definitions, storage access, annotation creation, export formatting, XPath/geometry helpers |
| Reactive state | `stores/` (`annotations.ts`, `ui.ts`) | `@preact/signals` stores: annotation list + current range; UI overlay visibility flags |
| Preact components | `components/` (`Toolbar`, `Bubble`, `CommentEditor`, `ContextMenu`, `TagSelector`, `Sidebar`, `Highlight`, `ui/`) | Presentational components; consume stores via props/hooks, emit no side effects beyond callbacks |
| Design tokens | `styles/` (`tokens.css`, `reset.css`) | CSS custom properties (`--wa-color-*`, `--wa-tag-*`); injected into Shadow DOM via `?inline` imports |
| Config | `wxt.config.ts` | WXT config; defines manifest name/permissions/`web_accessible_resources`. The generated manifest lives at `.output/chrome-mv3/manifest.json` |

### Message protocol (the contract between contexts)

Messages are plain objects with an `action` string. Two channels (handlers live in the entrypoints):

- **popup ⇄ background** via `chrome.runtime.sendMessage` — handled in `entrypoints/background.ts` `onMessage`. Actions: `exportAll`, `exportPage`, `download`, `getAllPages`, `clearAll`, `clearPage`.
- **background/popup → content** via `chrome.tabs.sendMessage` — handled in `entrypoints/content.ts` `onMessage`. Actions: `toggleSidebar`, `getAnnotations`, `flashAnnotation`, `quickTag`, `clearAllOnPage`, `ping`.

When adding a new action, update **both** the sender and the receiver, and keep the action name identical on both sides. Async handlers must `return true` from the listener to keep the `sendResponse` channel open (see existing patterns in `entrypoints/background.ts`).

`entrypoints/background.ts` has a `sendToContent()` helper that **lazily injects** the content script via `chrome.scripting` if it isn't ready yet (e.g. on pages loaded before install). Reuse it — don't call `chrome.tabs.sendMessage` directly for context-menu flows.

### Storage contract

All annotation data lives in `chrome.storage.local`, keyed by URL:

- Key format: `wa:<url>` (the `STORAGE_PREFIX = 'wa:'` constant — **single source** in `lib/types.ts`).
- Value: an **array of annotation objects**.

Annotation object shape — the canonical type is `Annotation` in `lib/types.ts`; storage access goes through `lib/storage.ts`, reactive access through `stores/annotations.ts`. Shape:
```ts
{
  id: 'wa_<base36>',
  url, domain, title,          // page context
  selectedText: string,
  note: string,                 // optional comment, max 500 chars (MAX_NOTE_LEN)
  tag: 'important'|'question'|'quote'|'todo'|'custom'|null,
  color: string | null,
  style: 'highlight' | 'underline',
  createdAt: number, updatedAt: number,   // Date.now() ms
  selector: { startPath, startOffset, endPath, endOffset }  // XPath-based, for restore
}
```

Highlight restore uses **XPath + offset** from `selector` (`lib/xpath.ts` + `content/highlight-dom.ts`). On dynamic SPA pages the DOM may shift and restore can fail — this is a documented known limitation, not a bug.

### Constants are single-sourced

`TAGS`, `STORAGE_PREFIX`, and `MAX_NOTE_LEN` are defined **once** in `lib/types.ts`. Import them from there — do **not** redefine them in entrypoints, components, or stores. (An earlier vanilla-JS version of this project duplicated `TAGS` in `background.js` and `content.js`; that drift gotcha is fixed.) The tag set is: `important` (★), `question` (?), `quote` (❝), `todo` (✓), `custom` (✦).

### Content-script re-injection guard

`entrypoints/content.ts` guards against double-injection with `window.__waInjected`. If you reload/restructure the entrypoint, preserve this guard or duplicate Shadow DOM mounts / highlights will appear.

### UI layering (Shadow DOM vs light DOM)

- The toolbar, bubble, context menu, tag selector, sidebar, and comment editor are **Preact components rendered inside a Shadow DOM** (`content/host.tsx`). They are fully isolated from host-page CSS and consume `styles/tokens.css` injected via `?inline` imports.
- The highlight `<mark>` elements live in the **host page DOM** (`content/highlight-dom.ts`), styled by `content/content.css`. They are intentionally outside Shadow DOM so they remain part of the real document (selectable, copyable, exported).
- Don't move highlights into Shadow DOM, and don't move the overlay UI into light DOM — both are deliberate.

## Commands

```bash
npm install          # 安装依赖
npm run dev          # WXT 开发模式(HMR,自动打开带扩展的浏览器)
npm run build        # 生产构建到 .output/chrome-mv3/
npm run zip          # 打包为 Web Store 上传 zip
npm run test         # vitest 单元测试(watch 模式)
npm run test:run     # vitest 单元测试(单次运行)
npm run test:e2e     # playwright E2E(需先 npm run build)
npm run typecheck    # TS 类型检查(先 wxt prepare 再 tsc --noEmit)
```

Manual testing: run `npm run dev` and exercise the flows, or load `.output/chrome-mv3/` (after `npm run build`) via `chrome://extensions` → Developer mode → Load unpacked. After edits to the service worker, restart it from the "Service Worker" link on the extensions page.

For GUI verification in this workspace, the `web-gui-tester` skill can drive the extension's popup/extension pages.

## Conventions

- **Dependencies are intentional, not casual.** Runtime deps: `preact`, `@preact/signals`. Dev/build/test deps: `wxt`, `typescript`, `vitest`, `@testing-library/preact`, `jsdom`, `@playwright/test`, `@types/node`. Don't add a framework or npm package without explicit user request — keep the spirit of "browser-native first."
- **Preact + Signals for UI.** State lives in `stores/` (signals). Components in `components/` are presentational — they take props and consume stores, and emit changes via callbacks. Direct DOM mutation for highlights stays in `content/` (light DOM, not Shadow DOM).
- **CSS class prefix `wa-`** (e.g. `wa-highlight`, `wa-toolbar`, `wa-toast`) and idempotent helpers (`showToast` removes the previous toast first) — to coexist safely on arbitrary host pages. Keep the prefix; host-page CSS collisions are a real risk even with Shadow DOM (the light-DOM marks still need it).
- **Colors are tokens, not literals.** UI colors live in `styles/tokens.css` as `--wa-*` custom properties; tag colors come from `TAGS` in `lib/types.ts` (applied via inline style/props). Do **not** hardcode hex values in `components/`. (Light-DOM highlight CSS in `content/content.css` may use raw values since it can't read Shadow DOM tokens.)
- **Chinese comments and strings.** Header block comments follow the `/* ===…=== */` section style used throughout. Keep comments in Chinese.
- **MV3 service worker constraints.** No DOM, no `window`, no long-lived in-memory state (workers get killed). All persistence goes through `chrome.storage` or message payloads.
- **`chrome://` / `edge://` pages are unsupported** (can't inject). `isTabValid()` in `entrypoints/background.ts` filters these — extend it if adding flows that touch the tab.

## Things to read before sensitive edits

- `README.md` — full feature list, tag/color table, export-format examples, known limitations. The authoritative product spec.
- `wxt.config.ts` — permissions and `web_accessible_resources` must cover any new host-page assets or the extension silently fails.
- `lib/types.ts` — the canonical types and constants (`TAGS`, `STORAGE_PREFIX`, `MAX_NOTE_LEN`, `Annotation`). Edit here, import everywhere.
