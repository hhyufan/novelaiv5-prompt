# MokiDown Plugin: NovelAI V5 Prompt Workshop

MokiDown service plugin for `.naiv5` files.

This repository contains the plugin source only. It does not ship generated plugin packages or explicit sample media.

> 18+ / content warning: the plugin can display prompt files whose metadata is rated `R-18` or `R-18G`. Users are responsible for the content they open and for configuring the visibility limit.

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

## Install

1. Build or obtain a `.mokiplugin.json` package.
2. Open MokiDown.
3. Go to **Settings → Service plugins → Import plugin package**.
4. Select the package and enable the plugin.

The default rating limit is `R-15`. Change it in **Settings → Service plugins → NovelAI V5 Prompt Workshop → Configure**.

## Development

The plugin is an independent repository kept next to MokiDown:

```text
C:\Code\React\
  mokidown\
    plugins\sdk\
  mokidown-plugin\
    novelaiv5-prompt\   ← this repository
```

Install dependencies from the plugin directory:

```sh
npm install
```

Build the plugin package from the MokiDown root:

```sh
cd C:\Code\React\mokidown
npm run plugin:pack -- ../mokidown-plugin/novelaiv5-prompt releases/novelaiv5-prompt
```

For the live plugin development server, see `plugins/SDK.md` in the MokiDown repository.

## Repository layout

```text
manifest.json          plugin manifest
package.json           local development metadata
src/index.mjs          plugin entry point
src/parser.mjs         .naiv5 parsing, rating and image-gallery helpers
src/language.mjs       Monarch language definition
src/icon.mjs           file icon
docs/rules/            NovelAI V5 prompt-writing rules used by this project
```

## Permissions

The manifest requests:

```text
editor.read, editor.write, commands,
ui.statusBar, ui.fileIcons, ui.filePresentation,
ui.notifications, languages, ui.customEditors,
clipboard.write
```

The plugin runs in MokiDown's sandboxed plugin host. It does not access the network directly.

## License

No standalone license is declared for this repository. The MokiDown SDK it depends on is GPL-3.0-only.
