import type { PluginDocument, PluginUiBlock, PluginUiViewModel } from '@mokidown/sdk';
import blockedLight from './assets/blocked-light.webp';
import blockedDark from './assets/blocked-dark.webp';
import {
  DYE_LEGEND_MAP,
  buildImageGalleryItems,
  mergePromptSections,
  parseNaiv5Document,
  ratingBadge,
  tokenizePromptText,
} from './parser.mjs';

const BLOCKED_ART = { light: blockedLight, dark: blockedDark };

const PARAM_LABELS: Record<string, string> = {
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

interface Visibility {
  rating: string;
  hidden: boolean;
  imageRatingLimit: string;
}

export function buildViewModel(
  doc: PluginDocument,
  { rating, hidden, imageRatingLimit }: Visibility,
): PluginUiViewModel {
  const content = doc?.content || '';
  const title = (doc?.name || 'NovelAI V5').replace(/\.naiv5$/i, '');
  const blocks: PluginUiBlock[] = [
    { type: 'heading', level: 1, text: title, align: 'center', badge: ratingBadge(rating) },
  ];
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

  if (parsed.title && parsed.title !== title)
    blocks.push({ type: 'heading', level: 2, text: parsed.title });
  if (parsed.tags?.length) {
    blocks.push({ type: 'tagList', items: parsed.tags.map((label) => ({ label })) });
  }
  const metaBadges = [];
  if (parsed.visibility && parsed.visibility !== 'always') {
    metaBadges.push(`可见性: ${parsed.visibility === 'search-only' ? '仅搜索可见' : '隐藏'}`);
  }
  if (parsed.search && parsed.search.mode !== 'all') {
    const searchLabel =
      parsed.search.mode === 'none' ? '禁止搜索' : parsed.search.fields.join(', ');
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

    const children: PluginUiBlock[] = [];
    if (paramCodes.length) {
      children.push({ type: 'inlineCodes', items: paramCodes });
    }
    const { positive, negative } = mergePromptSections(prompt);
    for (const [title, text] of [
      ['正向提示词', positive],
      ['负向提示词', negative],
    ]) {
      if (!text) continue;
      const { tokens, usedKinds } = tokenizePromptText(text);
      usedKinds.forEach((kind) => usedLegendKinds.add(kind));
      children.push({ type: 'codeBlock', title, text, tokens, copyable: true });
    }
    if ('description' in prompt && prompt.description) {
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
