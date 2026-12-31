import { ui } from '@mokidown/sdk';
import blockedLight from '../assets/blocked-light.webp';
import blockedDark from '../assets/blocked-dark.webp';
import {
  DYE_LEGEND_MAP,
  buildImageGalleryItems,
  mergePromptSections,
  parseNaiv5Document,
  ratingBadge,
  tokenizePromptText,
} from '../domain/parser.mjs';

const BLOCKED_ART = { light: blockedLight, dark: blockedDark };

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

/** 标题与检索范围只在分级允许的情况下展示，避免泄漏被屏蔽的元数据。 */
function Metadata({ parsed, title }) {
  const blocks = [];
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
  return blocks;
}

/** 每组提示词独立生成代码块，图例按整份文档去重。 */
function PromptSection({ prompt, title: sectionTitle, usedLegend }) {
  const paramCodes = Object.entries(prompt.params || {})
    .filter(([, v]) => v !== undefined && v !== '')
    .map(([k, v]) => `${PARAM_LABELS[k] || k}: ${v === 'true' ? '开' : v}`);

  const children = [];
  if (paramCodes.length) {
    children.push({ type: 'inlineCodes', items: paramCodes });
  }
  const { positive, negative } = mergePromptSections(prompt);
  for (const [title, text] of [
    ['正向提示词', positive],
    ['负向提示词', negative],
  ]) {
    if (!text) continue;
    const { tokens, legend } = tokenizePromptText(text);
    legend.forEach((mark) => usedLegend.add(mark));
    children.push({ type: 'codeBlock', title, text, tokens, copyable: true });
  }
  if ('description' in prompt && prompt.description) {
    children.push({ type: 'codeBlock', title: '描述', text: prompt.description, copyable: true });
  }

  return { type: 'section', title: sectionTitle, children };
}

/** 交给宿主绘制图库，使用原始行号绑定编辑、删除和图片分级操作。 */
function Gallery({ images, limit }) {
  return {
    type: 'imageGallery',
    id: 'examplesGallery',
    items: buildImageGalleryItems(images, limit),
    ratingActionId: 'updateImageRating',
    deleteActionId: 'deleteImage',
    dropActionId: 'dropImage',
  };
}

/** 备注使用宿主的可编辑文本块，保留原有回写操作标识。 */
function Note({ value }) {
  return { type: 'textarea', id: 'updateNote', value, rows: 1 };
}

/** 按本次文档快照拼装宿主界面，先处理屏蔽状态，再解析正文。 */
export function PromptView({ document, visibility }) {
  const { rating, hidden, imageRatingLimit } = visibility;
  const content = document.content ?? '';
  const title = (document.name || 'NovelAI V5').replace(/\.naiv5$/i, '');
  const heading = {
    type: 'heading',
    level: 1,
    text: title,
    align: 'center',
    badge: ratingBadge(rating),
  };
  if (hidden) {
    return {
      blocks: [
        heading,
        ui.empty('该文件的分级超过当前显示上限。', {
          title: '文档内容已屏蔽',
          art: BLOCKED_ART,
        }),
      ],
    };
  }
  if (!content.trim()) {
    return { blocks: [heading, ui.empty('直接粘贴提示词文本与图片到编辑区即可预览')], legend: [] };
  }

  const parsed = parseNaiv5Document(content);
  const usedLegend = new Set();
  const blocks = (
    <>
      {heading}
      <Metadata parsed={parsed} title={title} />
      {parsed.prompts.map((prompt, index) => (
        <PromptSection
          prompt={prompt}
          title={parsed.prompts.length > 1 ? '提示词 #' + (index + 1) : '提示词'}
          usedLegend={usedLegend}
        />
      ))}
      {parsed.images.length > 0 && <Gallery images={parsed.images} limit={imageRatingLimit} />}
      {Boolean(parsed.note) && <Note value={parsed.note} />}
    </>
  );
  const legend = Object.values(DYE_LEGEND_MAP).filter((mark) => usedLegend.has(mark));
  return { blocks, legend };
}
