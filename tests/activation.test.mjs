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
