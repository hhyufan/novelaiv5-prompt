import { definePlugin } from '@mokidown/sdk';
import blockedLight from './assets/blocked-light.webp';
import blockedDark from './assets/blocked-dark.webp';
import { NAIV5_FILE_ICON_SVG } from './icon.mjs';
import { naiv5LanguageDefinition } from './language.mjs';
import {
  DYE_LEGEND_MAP,
  buildImageGalleryItems,
  buildAddImageEdit,
  buildDeleteImageEdit,
  buildUpdateImageEdit,
  buildUpdateNoteEdit,
  evaluateFilePresentation,
  mergePromptSections,
  parseNaiv5Document,
  ratingBadge,
  readFileRating,
  resolveFileRatingVisibility,
  tokenizePromptText,
} from './parser.mjs';

const BLOCKED_ART = { light: blockedLight, dark: blockedDark };
const VIEW_ID = 'novelaiv5.viewer';
const FILE_PRESENTATION_ID = 'novelaiv5.rating';

const PARAM_LABELS = {
  steps: '步数',
  size: '画幅',
  scale: 'Guidance',
  cfg_rescale: 'Rescale',
  sampler: '采样器',
  quality: 'Quality',
  uc_preset: 'UC 预设',
  model: '模型',
  ref: '参考',
  ref_mode: '参考模式',
  same_outfit: '同服装',
  ref_strength: '参考强度',
  no_ref: '无参考图',
};

function isNaiv5Doc(doc) {
  return Boolean(doc?.name && /\.naiv5$/i.test(doc.name));
}

function buildViewModel(doc, { rating, hidden, imageRatingLimit }) {
  const content = doc?.content || '';
  const title = (doc?.name || 'NovelAI V5').replace(/\.naiv5$/i, '');
  const blocks = [{ type: 'heading', level: 1, text: title, align: 'center', badge: ratingBadge(rating) }];
  if (hidden) {
    blocks.push({
      type: 'empty',
      title: '文档内容已屏蔽',
      description: '该文件的分级超过当前显示上限。',
      art: BLOCKED_ART,
    });
    return { blocks };
  }
  const parsed = parseNaiv5Document(content);

  if (parsed.title && parsed.title !== title) blocks.push({ type: 'heading', level: 2, text: parsed.title });
  if (parsed.tags?.length) {
    blocks.push({ type: 'tagList', items: parsed.tags.map((label) => ({ label })) });
  }
  const metaBadges = [];
  if (parsed.visibility && parsed.visibility !== 'always') {
    metaBadges.push(`可见性: ${parsed.visibility === 'search-only' ? '仅搜索可见' : '隐藏'}`);
  }
  if (parsed.search && parsed.search.mode !== 'all') {
    const searchLabel = parsed.search.mode === 'none' ? '禁止搜索' : parsed.search.fields.join(', ');
    metaBadges.push(`检索范围: ${searchLabel}`);
  }
  if (metaBadges.length) {
    blocks.push({ type: 'inlineCodes', items: metaBadges });
  }
  const usedLegendKinds = new Set();

  if (!content.trim()) {
    blocks.push({
      type: 'empty',
      description: '直接粘贴提示词文本与图片到编辑区即可预览',
    });
    return { blocks, legend: [] };
  }

  // 1. Prompt breakdown (reusing MokiDown Markdown H2 / inline code / pre code + thin-wash dye)
  parsed.prompts.forEach((prompt, idx) => {
    const paramCodes = Object.entries(prompt.params || {})
      .filter(([, v]) => v !== undefined && v !== '')
      .map(([k, v]) => `${PARAM_LABELS[k] || k}: ${v === 'true' ? '开' : v}`);

    const children = [];
    if (paramCodes.length) {
      children.push({ type: 'inlineCodes', items: paramCodes });
    }
    const { positive, negative } = mergePromptSections(prompt);
    for (const [title, text] of [['正向提示词', positive], ['负向提示词', negative]]) {
      if (!text) continue;
      const { tokens, usedKinds } = tokenizePromptText(text);
      usedKinds.forEach((kind) => usedLegendKinds.add(kind));
      children.push({ type: 'codeBlock', title, text, tokens, copyable: true });
    }
    if (prompt.description) {
      children.push({ type: 'codeBlock', title: '描述', text: prompt.description, copyable: true });
    }

    blocks.push({
      type: 'section',
      title: parsed.prompts.length > 1 ? `提示词 #${idx + 1}` : '提示词',
      children,
    });
  });

  // 2. Responsive gallery using the editor's Markdown table styles.
  if (parsed.images.length > 0) {
    blocks.push({
      type: 'imageGallery',
      id: 'examplesGallery',
      items: buildImageGalleryItems(parsed.images, imageRatingLimit),
      ratingActionId: 'updateImageRating',
      deleteActionId: 'deleteImage',
      dropActionId: 'dropImage',
    });
  }

  // 3. Bottom custom note blockquote — hidden completely when empty
  if (parsed.note) {
    blocks.push({
      type: 'textarea',
      id: 'updateNote',
      value: parsed.note,
      rows: 1,
    });
  }

  const legend = Object.entries(DYE_LEGEND_MAP)
    .filter(([kind]) => usedLegendKinds.has(kind))
    .map(([, entry]) => entry);

  return { blocks, legend };
}

definePlugin(async (sdk) => {
  let config = (await sdk.configuration.get().catch(() => ({}))) || {};
  const openedDocs = new Map();

  await sdk.fileIcons.set('novelaiv5.icon', {
    extensions: ['naiv5'],
    svg: NAIV5_FILE_ICON_SVG,
  });

  sdk.onDispose(await sdk.languages.register(naiv5LanguageDefinition));
  if (sdk.filePresentation) {
    sdk.onDispose(await sdk.filePresentation.register({ id: FILE_PRESENTATION_ID, extensions: ['naiv5'] }, (files) =>
      files.map((entry) => evaluateFilePresentation(entry, config.maxRatingLevel))));
  }
  const refreshFileList = () => sdk.filePresentation?.refresh(FILE_PRESENTATION_ID).catch(() => {});

  sdk.onDispose(
    await sdk.customEditors.register({
      id: VIEW_ID,
      title: 'NovelAI V5 提示词预览',
      extensions: ['naiv5'],
      kind: 'ui',
    }),
  );

  const renderDoc = async (docOrId, overrideContent = null) => {
    const doc =
      typeof docOrId === 'string'
        ? await sdk.editor.getDocument(docOrId).catch(() => null)
        : docOrId;
    if (!doc || !isNaiv5Doc(doc)) return;
    const effective =
      overrideContent !== null ? { ...doc, content: overrideContent } : doc;
    const rating = readFileRating(effective.content);
    const previous = openedDocs.get(effective.id);
    const visibility = resolveFileRatingVisibility(rating, config.maxRatingLevel);
    const state = { rating, ...visibility };
    openedDocs.set(effective.id, state);
    if (previous && previous.rating !== rating) void refreshFileList();
    const model = buildViewModel(effective, state);
    await sdk.customEditors.setViewModel(VIEW_ID, effective.id, model).catch(() => {});
  };

  const refreshAllOpened = async () => {
    for (const id of [...openedDocs.keys()]) {
      await renderDoc(id);
    }
  };

  sdk.onDispose(
    sdk.configuration.onDidChange((nextConfig) => {
      config = { ...config, ...(nextConfig || {}) };
      void refreshFileList();
      void refreshAllOpened();
    }),
  );
  sdk.onDispose(sdk.editor.onDidSave(({ name, path }) => {
    if (/\.naiv5$/i.test(name || path || '')) void refreshFileList();
  }));

  sdk.onDispose(
    sdk.customEditors.onDidReceiveMessage(async ({ viewId, documentId, payload }) => {
      if (viewId !== VIEW_ID || !payload || typeof payload !== 'object') return;
      try {
        if (payload.type === 'viewReady') {
          await renderDoc(documentId, typeof payload.content === 'string' ? payload.content : null);
          return;
        }
        if (payload.type !== 'uiAction') return;

        const { actionId, value, meta } = payload;

        if (actionId === 'dropImage' && value?.dataUrl) {
          const fresh = await sdk.editor.getDocument(documentId);
          if (!fresh) return;
          const edits = buildAddImageEdit(fresh.content, {
            src: value.dataUrl,
            caption: value.name || 'image.png',
            rating: 'G',
          });
          await sdk.editor.applyEdits(fresh.id, fresh.checksum, edits);
          await renderDoc(documentId);
          return;
        }

        if (actionId === 'updateNote') {
          const fresh = await sdk.editor.getDocument(documentId);
          if (!fresh) return;
          const edits = buildUpdateNoteEdit(fresh.content, value);
          if (edits) {
            await sdk.editor.applyEdits(fresh.id, fresh.checksum, edits);
            await renderDoc(documentId);
          }
          return;
        }

        if (actionId === 'updateImageRating' && Number.isInteger(meta?.lineIndex)) {
          const fresh = await sdk.editor.getDocument(documentId);
          if (!fresh) return;
          const edits = buildUpdateImageEdit(fresh.content, meta.lineIndex, { rating: value });
          if (edits) {
            await sdk.editor.applyEdits(fresh.id, fresh.checksum, edits);
            await renderDoc(documentId);
          }
          return;
        }

        if (actionId === 'deleteImage' && Number.isInteger(meta?.lineIndex)) {
          const fresh = await sdk.editor.getDocument(documentId);
          if (!fresh) return;
          const edits = buildDeleteImageEdit(fresh.content, meta.lineIndex);
          if (edits) {
            await sdk.editor.applyEdits(fresh.id, fresh.checksum, edits);
            await renderDoc(documentId);
          }
        }
      } catch (error) {
        await sdk.notifications.show(String(error?.message || error), { tone: 'error' }).catch(() => {});
      }
    }),
  );

  sdk.onDispose(
    sdk.editor.onDidChangeDocuments((documents) => {
      const ids = new Set(documents.map((doc) => doc.id));
      let closed = false;
      for (const id of openedDocs.keys()) {
        if (!ids.has(id)) {
          openedDocs.delete(id);
          closed = true;
        }
      }
      if (closed) void refreshFileList();
      void sdk.editor.getActiveDocument().then((doc) => doc && renderDoc(doc)).catch(() => {});
    }),
  );

  sdk.onDispose(
    sdk.editor.onDidChangeContent(async ({ documentIds }) => {
      for (const id of documentIds || []) {
        if (openedDocs.has(id)) await renderDoc(id);
      }
    }),
  );

  const initial = await sdk.editor.getActiveDocument().catch(() => null);
  if (initial) await renderDoc(initial);
});
