import test from 'node:test';
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { mountTestPlugin } from './host.mjs';

test('packaged view renders a document and submits an edit bound to its checksum', async (t) => {
  const doc = { id: 'a', name: 'demo.naiv5', content: '@note: before\n', checksum: 'initial' };
  const host = await mountTestPlugin(t, resolve(import.meta.dirname, '..'), (method, args, ui) => {
    if (method === 'configuration.get') return { maxRatingLevel: 'R-15' };
    if (method === 'editor.getDocument') return doc;
    if (method === 'customEditor.register')
      ui(args.id, doc.id, { type: 'viewReady', content: doc.content });
    return true;
  });
  const { viewId, viewModel } = await host.waitFor('customEditor.setViewModel');
  assert.ok(viewModel.blocks.length);
  host.ui(viewId, doc.id, { type: 'uiAction', actionId: 'updateNote', value: 'after' });
  const change = await host.waitFor('editor.applyEdits');
  assert.equal(change.expectedChecksum, doc.checksum);
  assert.equal(change.documentId, doc.id);
  assert.match(change.edits[0].text, /after/);
  await host.waitFor('customEditor.setViewModel');
});

test('configuration and preview share one policy and a fresh activation gets a new cache', async () => {
  const { policy } = await import('../src/services/presentation.js');
  const refreshes = [];
  const api = {
    configuration: { get: async () => ({ maxRatingLevel: 'R-15' }) },
    filePresentation: { refresh: (id) => refreshes.push(id) },
    customEditors: { refreshView: (_view, id) => refreshes.push(id) },
  };
  const state = await policy.create({ api });
  await state.visibility('a', '@rating: G');
  await state.configure({ maxRatingLevel: 'G' });
  assert.equal(state.maxRatingLevel, 'G');
  assert.deepEqual(refreshes, ['novelaiv5.rating', 'a']);
  const next = await policy.create({ api });

  assert.equal(next.maxRatingLevel, 'R-15');
  await state.prune([]);
  await state.configure({ maxRatingLevel: 'R-15' });
  await next.configure({ maxRatingLevel: 'G' });
  assert.deepEqual(refreshes.slice(2), Array(3).fill('novelaiv5.rating'));
});

test('JSX 预览使用编辑快照，分级变化后重新绘制图库与正文', async (t) => {
  const content = [
    '@rating: G',
    '@tags: garden, rain',
    '@note: hello',
    'novelaiv5 draw artist:ink, 2::cloud::',
    '',
    '![cover | rating:R-15](cover.png)',
  ].join('\n');
  const doc = { id: 'gallery', name: 'garden.naiv5', content, checksum: 'initial' };
  const host = await mountTestPlugin(t, resolve(import.meta.dirname, '..'), (method, args, ui) => {
    if (method === 'configuration.get') return { maxRatingLevel: 'G' };
    if (method === 'editor.getDocument') return doc;
    if (method === 'customEditor.register')
      ui(args.id, doc.id, { type: 'viewReady', content: content.replace('hello', 'draft') });
    return true;
  });
  const { viewId, viewModel } = await host.waitFor('customEditor.setViewModel');
  assert.deepEqual(
    viewModel.blocks.map((block) => block.type),
    ['heading', 'tagList', 'section', 'imageGallery', 'textarea'],
  );
  assert.equal(viewModel.blocks.at(-1).value, 'draft');
  assert.equal(viewModel.blocks[3].items[0].src, '');
  assert.equal(viewModel.blocks[3].items[0].redactedLabel, '已过滤');
  assert.ok(viewModel.legend.length > 0);

  host.send({ type: 'event', name: 'configurationChanged', payload: { maxRatingLevel: 'R-15' } });
  const visible = await host.waitFor('customEditor.setViewModel');
  assert.equal(visible.viewModel.blocks[3].items[0].src, 'cover.png');

  host.ui(viewId, doc.id, {
    type: 'viewReady',
    content: content.replace('@rating: G', '@rating: R-18'),
  });
  const hidden = await host.waitFor('customEditor.setViewModel');
  assert.deepEqual(
    hidden.viewModel.blocks.map((block) => block.type),
    ['heading', 'empty'],
  );
  assert.equal(hidden.viewModel.blocks[1].title, '文档内容已屏蔽');
});

test('编辑操作只刷新写入成功的文档，忽略缺少行号的图片操作', async () => {
  const { actions } = await import('../src/features/actions.js');
  const refreshes = [];
  const scope = {
    signal: new AbortController().signal,
    /** 记录触发刷新的目标，确保不会广播到其他预览。 */
    get: () => ({refresh: (id) => refreshes.push(id)}),
    api: {
      editor: {
        /** 用最新文档快照执行编辑回调，模拟没有有效编辑时宿主不写入。 */
        editDocument: async (id, build) => build({id, name: 'test.naiv5', content: '@note: before\n'}),
      },
    },
  };
  await actions.deleteImage(scope, {documentId:'ignored', meta:{}});
  await actions.updateNote(scope, {documentId:'changed', value:'after'});
  assert.deepEqual(refreshes, ['changed']);
});
