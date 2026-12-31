# MokiDown Plugin: NovelAI V5 Prompt Workshop

MokiDown SDK 2.5 plugin for `.naiv5` files. Run `npm test` and `npm run build` from this folder. The JavaScript entry uses SDK composition (`-l js`). Each activation creates fresh state with `service()`. The file list, configuration handlers and native view share a single presentation policy. Document changes use `editor.editDocument` with the current checksum.

This repository contains the plugin source only. It does not ship generated plugin packages or explicit sample media.

> 18+ / content warning: the plugin can display prompt files whose metadata is rated `R-18` or `R-18G`. Users are responsible for the content they open and for configuring the visibility limit.

## 宿主绘制

使用支持 SDK 2.1 的 MokiDown。插件负责解析 `.naiv5` 语法与筛选规则，`ui.highlight` 选取宿主高亮角色，`ui.dye` 生成薄涂片段和图例，`ui.mask` 与 `ui.empty` 生成图片遮罩和空状态。自定义插图由插件提供。查看[扩展名与预览](https://www.miaogu.xyz/docs/plugins/file-view.html)和[薄涂示例](https://www.miaogu.xyz/docs/plugins/component-block-legend.html)。

## Features

- `.naiv5` file extension with a dedicated file icon and syntax highlighting
- NovelAI V5 prompt parsing: commands, parameters, positive/negative prompts, character sections and notes
- Markdown-style preview for prompt breakdowns and example-image tables
- Thin-wash dye legend shared with the editor
- Per-file and per-image age ratings: `G`, `R-12`, `R-15`, `R-18`, `R-18G`
- Local image gallery with rating filtering
- Drag-free editing of ratings, captions and notes from the preview

## Rating syntax

```text
@rating: G
@rating: R-12
@rating: R-15
@rating: R-18
@rating: R-18G
```

Star suffixes control forced visibility:

| Rating | File | Images |
|---|---|---|
| `R-18*` | Always visible | Still filtered by the configured limit |
| `R-18**` | Always visible | Forced visible up to `R-18` |
| `R-18G*` | Always visible | Still filtered by the configured limit |
| `R-18G**` | Always visible | Forced visible up to `R-18G` |

Images carry their own rating in the alt text:

```markdown
![caption | rating:R-18](assets/example.jpg)
```

## Visibility, search & tag directives

```text
@visibility: search-only
@search: tags
@tags: 温室, 夜景
```

Place these lines within the first 4096 bytes, before the first prompt or image. Save the file and search for `温室` in the file list. The row appears while the query matches and disappears when you close search. With `@search: tags`, an empty `@tags:` has no searchable values. A filename or title alone will not match. The current rating filter still applies.

- `@visibility: always` (default): shown in explorer/library browsing and search (subject to `@rating`).
- `@visibility: search-only`: hidden from normal browsing; only surfaced when searching.
- `@visibility: hidden`: hidden from both normal browsing and search.
- `@search`: restricts which fields match during search (`tags`, `filename`, `title`, `prompt`, `note`), `none` to exclude from search, or `all` (default).
- `@tags`: comma-separated tags displayed in preview and searchable via `@search`.

## Install

1. Build or obtain a `.mokiplugin.json` package.
2. Open MokiDown.
3. Go to **Settings → Service plugins → Import plugin package**.
4. Select the package and enable the plugin.

The default rating limit is `R-15`. Change it in **Settings → Service plugins → NovelAI V5 Prompt Workshop → Configure**.

## Development

Use Node.js 22.13 or later from this directory. The lockfile pins the public SDK and build tools.

```sh
npm ci
npm run check
npm test
npm run build
npm run dev
```

[Plugin guide and playground](https://www.miaogu.xyz/docs/plugins/)

## Repository layout

```text
manifest.json          plugin manifest
package.json           local development metadata
src/index.js           plugin composition and activation order
src/services/          shared rating policy and view refresh
src/features/          file list, language, icon and event registrations
src/features/preview.jsx  view registration and preview snapshots
src/features/actions.js   validate actions, submit edits and refresh the edited view
src/views/PromptView.jsx  JSX components for metadata, prompts, gallery and notes
src/domain/parser.mjs  format parsing, rating rules and image edits
src/assets/            light and dark illustrations for blocked previews
docs/rules/            NovelAI V5 prompt-writing rules used by this project
```

## Permissions

The manifest requests:

```text
editor.read, editor.write, ui.fileIcons, ui.filePresentation,
ui.notifications, languages, ui.customEditors,
clipboard.write
```

The plugin runs in MokiDown's sandboxed plugin host. It does not access the network directly.

## License

No standalone license is declared for this repository. The MokiDown SDK it depends on is GPL-3.0-only.
