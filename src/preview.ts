import { view, type PluginScope, type PluginUiMessage, type TextEdit } from '@mokidown/sdk';
import { policy, VIEW_ID, extensions, matches } from './presentation.js';
import { buildViewModel } from './view.js';
import {
  buildAddImageEdit,
  buildDeleteImageEdit,
  buildUpdateImageEdit,
  buildUpdateNoteEdit,
  readFileRating,
  resolveFileRatingVisibility,
} from './parser.mjs';

type Action = Extract<PluginUiMessage, { type: 'uiAction' }> & { documentId: string };
type EditBuilder = (source: string, action: Action) => TextEdit[] | null;

function hasLine(meta: unknown): meta is { lineIndex: number } {
  return !!meta && typeof meta === 'object' && 'lineIndex' in meta &&
    typeof meta.lineIndex === 'number' && Number.isSafeInteger(meta.lineIndex) && meta.lineIndex >= 0;
}

function isImage(value: unknown): value is { dataUrl: string; name?: string } {
  return !!value && typeof value === 'object' && 'dataUrl' in value &&
    typeof value.dataUrl === 'string' && /^data:image\/[a-z0-9.+-]+;base64,/i.test(value.dataUrl) &&
    (!('name' in value) || typeof value.name === 'string');
}

function edit(build: EditBuilder) {
  return async ({ api, get, signal }: PluginScope, action: Action) => {
    try {
      const result = await api.editor.editDocument(action.documentId, (doc) =>
        matches(doc.name) ? build(doc.content, action) : null,
      );
      if (result) await get(policy).refresh(action.documentId);
    } catch (error) {
      if (!signal.aborted)
        await api.notifications.show(error instanceof Error ? error.message : String(error), { tone: 'error' });
    }
  };
}

export const preview = view({
  id: VIEW_ID,
  title: 'NovelAI V5 提示词预览',
  extensions,
  newFileMode: 'edit',
  defaultMode: 'preview',
  async render({ api, get }, { documentId, content }) {
    const doc = await api.editor.getDocument(documentId);
    if (!doc || !matches(doc.name)) return null;
    const snapshot = { ...doc, content: content ?? doc.content };
    const { ratings, maxRatingLevel, refreshList } = get(policy);
    const rating = readFileRating(snapshot.content);
    const changed = ratings.has(documentId) && ratings.get(documentId) !== rating;
    ratings.set(documentId, rating);
    if (changed) await refreshList();
    const visibility = resolveFileRatingVisibility(rating, maxRatingLevel);
    return buildViewModel(snapshot, { rating, ...visibility });
  },
  actions: {
    dropImage: edit((text, { value }) =>
      isImage(value)
        ? buildAddImageEdit(text, {
            src: value.dataUrl,
            caption: value.name || 'image.png',
            rating: 'G',
          })
        : null,
    ),
    updateNote: edit((text, { value }) =>
      typeof value === 'string' ? buildUpdateNoteEdit(text, value) : null,
    ),
    updateImageRating: edit((text, { meta, value }) =>
      hasLine(meta) && typeof value === 'string'
        ? buildUpdateImageEdit(text, meta.lineIndex, { rating: value })
        : null,
    ),
    deleteImage: edit((text, { meta }) =>
      hasLine(meta) ? buildDeleteImageEdit(text, meta.lineIndex) : null,
    ),
  },
});
