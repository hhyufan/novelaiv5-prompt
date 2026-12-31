import assert from 'node:assert/strict';
import { test } from 'node:test';
import { naiv5LanguageDefinition } from '../src/features/language.mjs';
import {
  buildImageGalleryItems,
  tokenizePromptText,
  evaluateFilePresentation,
  normalizeVisibility,
  parseNaiv5Document,
  parseSearchPolicy,
  parseTagsList,
} from '../src/domain/parser.mjs';

test('parses and normalizes visibility, search policies and multiple tag headers', () => {
  assert.equal(normalizeVisibility(''), 'always');
  assert.equal(normalizeVisibility('search-only'), 'search-only');
  assert.equal(normalizeVisibility('HIDDEN'), 'hidden');
  assert.deepEqual(parseSearchPolicy(''), { mode: 'all', fields: ['tags', 'filename', 'title', 'prompt', 'note'] });
  assert.deepEqual(parseSearchPolicy('none'), { mode: 'none', fields: [] });
  assert.deepEqual(parseSearchPolicy('tags, title，note'), { mode: 'custom', fields: ['tags', 'title', 'note'] });
  assert.deepEqual(parseTagsList('猫咪, 夜景，雨天, 猫咪'), ['猫咪', '夜景', '雨天']);

  const document = parseNaiv5Document([
    '@title: 雨夜温室',
    '@rating: G',
    '@visibility: search-only',
    '@search: tags, filename, title',
    '@tags: 猫咪, 夜景, 雨天',
    '@tags: 猫咪, 温室',
    '@note: 植物观察',
    '',
    'novelaiv5 draw garden, rain',
  ].join('\n'));
  assert.equal(document.title, '雨夜温室');
  assert.equal(document.rating, 'G');
  assert.equal(document.visibility, 'search-only');
  assert.deepEqual(document.search, { mode: 'custom', fields: ['tags', 'filename', 'title'] });
  assert.deepEqual(document.tags, ['猫咪', '夜景', '雨天', '温室']);
  assert.equal(document.prompts.length, 1);
  assert.equal(document.prompts[0].positive, 'garden, rain');
});

test('search-only documents with a tags-only policy require a non-empty matching tag', () => {
  const header = '@visibility: search-only\n@search: tags\n@tags: ';
  const entry = { name: 'greenhouse.naiv5', header };
  const search = { query: 'greenhouse', mode: 'files', caseSensitive: false, matchedByName: true };
  assert.equal(evaluateFilePresentation({ ...entry, search }).hidden, true);
  const tagged = { ...entry, header: header + '温室, Orchard\n@title: greenhouse' };
  assert.equal(evaluateFilePresentation(tagged).hidden, true);
  assert.equal(evaluateFilePresentation({ ...tagged, search }).hidden, true);
  for (const query of ['温室', 'orchard']) {
    const result = evaluateFilePresentation({ ...tagged, search: { ...search, query, matchedByName: false } });
    assert.equal(result.hidden, false);
  }
});

test('applies document-specific browse, file search and content search rules', () => {
  const header = [
    '@title: 雨夜温室',
    '@rating: G',
    '@visibility: search-only',
    '@search: tags, title',
    '@tags: 猫咪, 夜景',
    '@note: 植物观察',
    'novelaiv5 draw garden, rain',
  ].join('\n');
  const entry = { name: 'garden.naiv5', header };
  const files = (query, matchedByName = false, source = entry) => evaluateFilePresentation({
    ...source,
    search: { query, mode: 'files', caseSensitive: false, matchedByName },
  }, 'R-15');
  const content = (query, lineNumber, matchedLine) => evaluateFilePresentation({
    ...entry,
    search: { query, mode: 'content', caseSensitive: false, lineNumber, matchedLine },
  }, 'R-15');
  assert.equal(evaluateFilePresentation(entry, 'R-15').hidden, true);
  assert.equal(files('garden', true).hidden, true);
  assert.equal(files('猫咪').badge.text, 'G');
  assert.equal(files('温室').hidden, false);
  assert.equal(content('rain', 7, 'novelaiv5 draw garden, rain').hidden, true);
  assert.equal(content('夜景', 5, '@tags: 猫咪, 夜景').hidden, false);

  const hidden = { ...entry, header: '@visibility: hidden\n@tags: 猫咪' };
  assert.equal(evaluateFilePresentation(hidden, 'R-15').hidden, true);
  assert.equal(files('猫咪', false, hidden).hidden, true);
  const browseOnly = { ...entry, header: '@search: none\n@tags: 猫咪' };
  assert.equal(evaluateFilePresentation(browseOnly, 'R-15').hidden, false);
  assert.equal(files('猫咪', false, browseOnly).hidden, true);
});

test('makes the three directive states part of the plugin Monarch grammar', () => {
  const { tokenizer } = naiv5LanguageDefinition.monarch;
  for (const [directive, state, expected] of [
    ['@visibility:', 'visibilityValue', 'search-only'],
    ['@search:', 'searchValue', 'filename'],
    ['@tags:', 'tagsValue', '猫咪'],
  ]) {
    const first = tokenizer.root.find(([expression]) => expression.test(directive));
    assert.equal(first?.[1]?.next, `@${state}`);
    assert.ok(tokenizer[state].some(([expression]) => expression.test(expected)));
  }
});

test('分词和蒙版只描述业务含义，配色交给宿主', () => {
  const source = 'artist:ink, 2::cloud::, 2::light::';
  const { text, tokens, legend } = tokenizePromptText(source);
  assert.equal(text, source);
  assert.equal(tokens[0].dye, 'violet');
  assert.deepEqual(legend.map(item => item.color), ['amber', 'violet']);
  assert.ok(naiv5LanguageDefinition.tokenRules.every(rule => rule.role && !rule.lightForeground && !rule.darkForeground));
  const [masked] = buildImageGalleryItems([{ id: '1', src: 'cover.png', rating: 'R-15' }], 'G');
  assert.equal(masked.src, '');
  assert.equal(masked.redactedLabel, '已过滤');
  assert.equal(masked.redactedColorSource, 'cover.png');
});
