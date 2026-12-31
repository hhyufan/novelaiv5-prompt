import { view } from '@mokidown/sdk';
import { policy, VIEW_ID, extensions, matches } from '../services/presentation.js';
import { PromptView } from '../views/PromptView.jsx';
import {
  buildAddImageEdit,
  buildDeleteImageEdit,
  buildUpdateImageEdit,
  buildUpdateNoteEdit,
} from '../domain/parser.mjs';

/** 只接受有合法行号的图片操作，防止改动其他行。 */
function hasLine(meta) {
  return (
    !!meta &&
    typeof meta === 'object' &&
    'lineIndex' in meta &&
    typeof meta.lineIndex === 'number' &&
    Number.isSafeInteger(meta.lineIndex) &&
    meta.lineIndex >= 0
  );
}

/** 验证拖入的图片数据及文件名，再交给文档编辑器。 */
function isImage(value) {
  return (
    !!value &&
    typeof value === 'object' &&
    'dataUrl' in value &&
    typeof value.dataUrl === 'string' &&
    /^data:image\/[a-z0-9.+-]+;base64,/i.test(value.dataUrl) &&
    (!('name' in value) || typeof value.name === 'string')
  );
}

/** 每次操作从最新文档生成修改并绑定校验值，成功后仅刷新目标预览。 */
function edit(build) {
  return async ({ api, get, signal }, action) => {
    try {
      const result = await api.editor.editDocument(action.documentId, (doc) =>
        matches(doc.name) ? build(doc.content, action) : null,
      );
      if (result) await get(policy).refresh(action.documentId);
    } catch (error) {
      if (!signal.aborted)
        await api.notifications.show(error instanceof Error ? error.message : String(error), {
          tone: 'error',
        });
    }
  };
}

export const preview = view({
  id: VIEW_ID,
  title: 'NovelAI V5 提示词预览',
  extensions,
  newFileMode: 'edit',
  defaultMode: 'preview',
  /** 优先使用当前编辑快照，分级改变时同步刷新文件列表。 */
  async render({ api, get }, { documentId, content }) {
    const doc = await api.editor.getDocument(documentId);
    if (!doc || !matches(doc.name)) return null;
    const snapshot = { ...doc, content: content ?? doc.content };
    const visibility = await get(policy).visibility(documentId, snapshot.content);
    return <PromptView document={snapshot} visibility={visibility} />;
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
