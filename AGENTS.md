# AGENTS.md

Guidance for ZCode agents working in this repository.

## What this is

**网页标注助手 / Web Annotator** — a Chrome/Edge browser extension (Manifest V3) for highlighting, tagging, and commenting on selected text on any web page, with export to JSON / Markdown. Pure vanilla JavaScript, **no build step, no bundler, no `package.json`, no TypeScript**. Edits land directly in the source files that are loaded by the browser.

The project is Chinese-first: UI strings, comments, commit messages, and docs are in Chinese. Match this when editing.

## Architecture

Three runtime contexts communicate via `chrome.runtime` / `chrome.tabs` messages. There is **no shared module** — each context is a standalone file with its own globals.

| Context | File | Responsibility |
|---------|------|----------------|
| Background service worker | `background.js` | Context menus, message routing, export (JSON/Markdown), file download, bulk storage ops |
| Content script | `content/content.js` (+ `content/content.css`) | Selection toolbar, highlight apply/restore, hover bubble, edit/delete menu, sidebar list |
| Popup | `popup/popup.html` / `popup.js` / `popup.css` | Management panel: counts, page list, export triggers, clear |
| Config | `manifest.json` | MV3 manifest; defines permissions, content-script injection, web-accessible resources |

### Message protocol (the contract between contexts)

Messages are plain objects with an `action` string. Two channels:

- **popup ⇄ background** via `chrome.runtime.sendMessage` — handled in `background.js` `onMessage`. Actions: `exportAll`, `exportPage`, `download`, `getAllPages`, `clearAll`, `clearPage`.
- **background/popup → content** via `chrome.tabs.sendMessage` — handled in `content.js` `onMessage`. Actions: `toggleSidebar`, `getAnnotations`, `flashAnnotation`, `quickTag`, `clearAllOnPage`, `ping`.

When adding a new action, update **both** the sender and the receiver, and keep the action name identical on both sides. Async handlers must `return true` from the listener to keep the `sendResponse` channel open (see existing patterns in `background.js`).

`background.js` has a `sendToContent()` helper that **lazily injects** `content/content.js` + `content/content.css` via `chrome.scripting` if the content script isn't ready yet (e.g. on pages loaded before install). Reuse it — don't call `chrome.tabs.sendMessage` directly for context-menu flows.

### Storage contract

All annotation data lives in `chrome.storage.local`, keyed by URL:

- Key format: `wa:<url>` (the `STORAGE_PREFIX = 'wa:'` constant — duplicated in `background.js` and `content.js`).
- Value: an **array of annotation objects**.

Annotation object shape (`content.js` `createAnnotation`):
```js
{
  id: 'wa_<base36>',
  url, domain, title,          // page context
  selectedText: string,
  note: string,                 // optional comment, max 500 chars (MAX_NOTE_LEN)
  tag: 'important'|'question'|'quote'|'todo'|'custom'|null,
  color: string|null,
  style: 'highlight'|'underline',
  createdAt: number, updatedAt: number,   // Date.now() ms
  selector: { startPath, startOffset, endPath, endOffset }  // XPath-based, for restore
}
```

Highlight restore uses **XPath + offset** from `selector`. On dynamic SPA pages the DOM may shift and restore can fail — this is a documented known limitation, not a bug.

### Duplicated constants (important gotcha)

`TAGS` and `STORAGE_PREFIX` are **defined independently in both `background.js` and `content.js`**. If you change a tag color/name/icon, edit **both files** or they drift. The tag set is: `important` (★), `question` (?), `quote` (❝), `todo` (✓), `custom` (✦).

### Content-script re-injection guard

`content.js` guards against double-injection with `window.__waInjected`. If you reload/restructure the IIFE, preserve this guard or duplicate toolbars/highlights will appear.

## Commands

There is no build, test, lint, or typecheck step. To verify changes:

1. **Load/reload the unpacked extension** in `chrome://extensions` (Developer mode → Load unpacked → this folder).
2. **Reload** with the ↻ button after any edit; service workers also need a restart via the "Service Worker" link on the extensions page.
3. **Manual test**: open an `http(s)` page, select text, exercise the toolbar, hover bubble, sidebar, popup export, and right-click menu.

There are no automated tests. For GUI verification in this workspace, the `web-gui-tester` skill can drive the extension's popup/extension pages.

## Conventions

- **No third-party dependencies.** Everything is browser-native. Don't add a framework or npm package without explicit user request.
- **Single-IIFE per file.** `content.js` wraps everything in `(function(){ 'use strict'; ... })()`. Match this structure when extending it.
- **CSS class prefix `wa-`** (e.g. `wa-highlight`, `wa-toolbar`, `wa-toast`) and idempotent helpers (`showToast` removes the previous toast first) — to coexist safely on arbitrary host pages. Keep the prefix; host-page CSS collisions are a real risk.
- **Chinese comments and strings.** Header block comments follow the `/* ===…=== */` section style used throughout. Keep comments in Chinese.
- **MV3 service worker constraints.** No DOM, no `window`, no long-lived in-memory state (workers get killed). All persistence goes through `chrome.storage` or message payloads.
- **`chrome://` / `edge://` pages are unsupported** (can't inject). `isTabValid()` in `background.js` filters these — extend it if adding flows that touch the tab.

## Things to read before sensitive edits

- `README.md` — full feature list, tag/color table, export-format examples, known limitations. The authoritative product spec.
- `manifest.json` — permissions and `web_accessible_resources` must cover any new host-page assets or the extension silently fails.
