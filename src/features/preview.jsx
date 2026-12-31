import { view } from '@mokidown/sdk';
import { policy, VIEW_ID, extensions, matches } from '../services/presentation.js';
import { PromptView } from '../views/PromptView.jsx';
import { actions } from './actions.js';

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
  actions,
});
