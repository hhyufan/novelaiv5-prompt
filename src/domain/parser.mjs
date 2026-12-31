import { ui } from '@mokidown/sdk';
export const RATING_LEVELS = ['G', 'R-12', 'R-15', 'R-18', 'R-18G'];
const RATING_COLORS = [ui.palette.green, ui.palette.blue, ui.palette.amber, ui.palette.red, ui.palette.rose];

export const RATING_OPTIONS = [
  { label: 'G · 全年龄', value: 'G' },
  { label: 'R-12', value: 'R-12' },
  { label: 'R-15', value: 'R-15' },
  { label: 'R-18', value: 'R-18' },
  { label: 'R-18G', value: 'R-18G' },
].map((option, index) => ({ ...option, color: RATING_COLORS[index] }));

/** 将文档分级映射到宿主可绘制的徽章。 */
export function ratingBadge(rating) {
  const level = rating.replace(/\*+$/, '');
  const superscript = rating.slice(level.length);
  return {
    text: rating,
    mark: level.replace(/^R-/, ''),
    color: RATING_OPTIONS.find((option) => option.value === level)?.color,
    ...(superscript && { superscript }),
  };
}

export const VISIBILITY_LEVELS = ['always', 'search-only', 'hidden'];
export const SEARCH_FIELDS = ['tags', 'filename', 'title', 'prompt', 'note'];

const SEARCH_FIELD_ALIASES = {
  tags: 'tags',
  tag: 'tags',
  filename: 'filename',
  file: 'filename',
  name: 'filename',
  title: 'title',
  prompt: 'prompt',
  prompts: 'prompt',
  content: 'prompt',
  body: 'prompt',
  note: 'note',
  notes: 'note',
};

const ratingDirective = /^@rating\s*[:：]\s*(.*)$/i;
const visibilityDirective = /^@visibility\s*[:：]\s*(.*)$/i;
const searchDirective = /^@search\s*[:：]\s*(.*)$/i;
const tagsDirective = /^@tags\s*[:：]\s*(.*)$/i;
const titleDirective = /^@title\s*[:：]\s*(.*)$/i;
const noteDirective = /^@note\s*[:：]\s*(.*)$/i;
const quoteNoteDirective = /^>\s*(?:说明|note)\s*[:：]\s*(.*)$/i;
const drawStart = /^(?:novelaiv5(?:[ \t]+draw\b)?|draw\b)(?=\s|$)[ \t]*/i;
const promptField = /^(?:[-*]\s+)?(?:\*\*)?(Character(?:\s+(\d+))?|Description|角色(?:\s*(\d+))?|描述)(?:\*\*)?\s*[:：]\s*(?:\*\*)?(.*)$/i;

/** 规范文件可见性配置，未知取值使用调用方指定的默认值。 */
export function normalizeVisibility(value, fallback = 'always') {
  const raw = String(value || '').trim().toLowerCase().replace(/\s+/g, '');
  if (!raw) return fallback;
  if (raw === 'always' || raw === 'default') return 'always';
  if (raw === 'search-only' || raw === 'search_only' || raw === 'searchonly') return 'search-only';
  if (raw === 'hidden' || raw === 'hide') return 'hidden';
  return fallback;
}

/** 解析可被搜索的字段集合以及全量和禁用模式。 */
export function parseSearchPolicy(value) {
  const raw = String(value || '').trim();
  if (!raw) return { mode: 'all', fields: [...SEARCH_FIELDS] };
  const tokens = raw.split(/[,，\s]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  if (!tokens.length) return { mode: 'all', fields: [...SEARCH_FIELDS] };
  if (tokens.includes('none')) return { mode: 'none', fields: [] };
  if (tokens.includes('all') || tokens.includes('*')) return { mode: 'all', fields: [...SEARCH_FIELDS] };
  const fields = [];
  const seen = new Set();
  for (const token of tokens) {
    const mapped = SEARCH_FIELD_ALIASES[token];
    if (mapped && !seen.has(mapped)) {
      seen.add(mapped);
      fields.push(mapped);
    }
  }
  if (!fields.length) return { mode: 'all', fields: [...SEARCH_FIELDS] };
  return { mode: 'custom', fields };
}

/** 合并标签并按忽略大小写的规则去重，保留原始拼写。 */
export function parseTagsList(value, existing = []) {
  const out = [...existing];
  const seen = new Set(out.map((item) => item.toLowerCase()));
  for (const part of String(value || '').split(/[,，]+/)) {
    const tag = part.trim();
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      out.push(tag);
    }
  }
  return out;
}

/** 提取供文件列表展示和筛选使用的头部指令。 */
export function readFileHeaderMeta(text = '') {
  let rating = 'G';
  let visibility = 'always';
  let search = { mode: 'all', fields: [...SEARCH_FIELDS] };
  let tags = [];
  let title = '';
  let note = '';

  for (const rawLine of String(text || '').slice(0, 4096).replace(/^﻿/, '').split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed) continue;

    const ratingMatch = ratingDirective.exec(trimmed);
    if (ratingMatch) {
      const [, rawRating, stars] = /^(.*?)(\**)$/.exec(ratingMatch[1]);
      const normalized = normalizeRating(rawRating, '');
      rating = normalized ? normalized + (stars.length <= 2 ? stars : '') : 'G';
      continue;
    }

    const visMatch = visibilityDirective.exec(trimmed);
    if (visMatch) {
      visibility = normalizeVisibility(visMatch[1], 'always');
      continue;
    }

    const searchMatch = searchDirective.exec(trimmed);
    if (searchMatch) {
      search = parseSearchPolicy(searchMatch[1]);
      continue;
    }

    const tagsMatch = tagsDirective.exec(trimmed);
    if (tagsMatch) {
      tags = parseTagsList(tagsMatch[1], tags);
      continue;
    }

    const titleMatch = titleDirective.exec(trimmed);
    if (titleMatch) {
      title = titleMatch[1].trim();
      continue;
    }

    const noteMatch = noteDirective.exec(trimmed);
    if (noteMatch) {
      note = noteMatch[1].trim();
      continue;
    }

    const quoteMatch = quoteNoteDirective.exec(trimmed);
    if (quoteMatch && !note) {
      note = quoteMatch[1].trim();
      continue;
    }

    if (drawStart.test(trimmed) || /^!\[|^>>/.test(trimmed)) break;
  }

  return { rating, visibility, search, tags, title, note };
}

/** 只读取文件分级供编辑期间快速判断预览可见性。 */
export function readFileRating(text = '') {
  return readFileHeaderMeta(text).rating;
}

export const RATING_RANK = {
  G: 0,
  'R-12': 1,
  'R-15': 2,
  'R-18': 3,
  'R-18G': 4,
};

/** 将分级别名转换为可比较的标准值。 */
export function normalizeRating(value, fallback = 'G') {
  const raw = String(value || '').trim().toUpperCase().replace(/\s+/g, '');
  if (!raw) return fallback;
  if (raw === 'G' || raw === 'ALL' || raw === 'GENERAL' || raw === 'SFW') return 'G';
  if (raw === 'R-12' || raw === 'R12' || raw === 'PG-13' || raw === 'PG13') return 'R-12';
  if (raw === 'R-15' || raw === 'R15' || raw === 'SENSITIVE') return 'R-15';
  if (raw === 'R-18' || raw === 'R18' || raw === 'NSFW' || raw === 'EXPLICIT' || raw === 'QUESTIONABLE') return 'R-18';
  if (raw === 'R-18G' || raw === 'R18G') return 'R-18G';
  return fallback;
}

/** 判断内容分级是否在当前用户设置的上限内。 */
export function isRatingAllowed(itemRating, maxRatingLevel = 'R-15') {
  const itemRank = RATING_RANK[normalizeRating(itemRating, 'G')] ?? 0;
  const maxRank = RATING_RANK[normalizeRating(maxRatingLevel, 'R-15')] ?? 2;
  return itemRank <= maxRank;
}

/** 分别决定整份文档与图库的显示限制。 */
export function resolveFileRatingVisibility(rating, maxRatingLevel = 'R-15') {
  const level = rating.replace(/\*+$/, '');
  const withinLimit = isRatingAllowed(level, maxRatingLevel);
  return {
    hidden: !withinLimit && rating === level,
    imageRatingLimit: !withinLimit && rating.endsWith('**') ? level : maxRatingLevel,
  };
}

/** 对超过显示上限的图片只提供蒙版取色源，保留回写分级所需的行号。 */
export function buildImageGalleryItems(images, maxRatingLevel) {
  return images.map((image, index) => {
    const visible = isRatingAllowed(image.rating, maxRatingLevel);
    return {
      id: image.id,
      ...(visible ? { src: image.src } : ui.mask('已过滤', image.src)),
      caption: visible ? image.caption || `Image ${index + 1}` : '',
      rating: image.rating,
      ratingOptions: RATING_OPTIONS,
      meta: { lineIndex: image.lineIndex },
    };
  });
}

/** 将图片说明和分级编码为可回写的替代文字。 */
export function formatImageAlt({ caption = '', rating = 'G' }) {
  const cleanCaption = String(caption || '').replace(/[\r\n|[\]]/g, '').trim();
  const cleanRating = normalizeRating(rating, 'G');
  const parts = [];
  if (cleanCaption) parts.push(cleanCaption);
  parts.push(`rating:${cleanRating}`);
  return parts.join(' | ');
}

/** 拆分图片说明与分级，必要时以源文件名补足说明。 */
function parseImageAlt(rawAlt, src = '') {
  const alt = String(rawAlt || '').trim();
  const parts = alt ? alt.split('|').map((s) => s.trim()).filter(Boolean) : [];
  let caption = '';
  let rating = 'G';
  for (const part of parts) {
    if (/^rating\s*:/i.test(part)) {
      rating = normalizeRating(part.slice(part.indexOf(':') + 1), 'G');
    } else if (/^tags\s*:/i.test(part)) {
      // Ignore legacy tags
    } else if (/^(?:G|R-?12|R-?15|R-?18G?|PG-?13)$/i.test(part)) {
      rating = normalizeRating(part, 'G');
    } else if (!caption) {
      caption = part.replace(/\\_/g, '_');
    }
  }
  if (!caption && src && !/^data:/i.test(src)) {
    caption = src.split(/[\\/]/).pop() || '';
  }
  return { caption, rating };
}

/** 解析 Markdown 图片行并记录用于原位修改的文本范围。 */
function parseMarkdownImageLine(rawLine, lineIndex, lineStart, lineEnd) {
  const trimmed = rawLine.trim();
  if (!trimmed.startsWith('![') || !trimmed.endsWith(')')) return null;
  const leadSpaces = rawLine.indexOf('![');
  const sep = rawLine.indexOf('](', leadSpaces + 2);
  if (sep < 0) return null;
  const closeParen = rawLine.lastIndexOf(')');
  if (closeParen <= sep + 2) return null;
  const altRaw = rawLine.slice(leadSpaces + 2, sep);
  const src = rawLine.slice(sep + 2, closeParen).trim().replace(/^<(.+)>$/, '$1');
  if (!src) return null;
  const meta = parseImageAlt(altRaw, src);
  return {
    id: `img-${lineIndex}`,
    kind: 'markdown',
    lineIndex,
    lineStart,
    lineEnd,
    altStart: lineStart + leadSpaces + 2,
    altEnd: lineStart + sep,
    src,
    rating: meta.rating,
    caption: meta.caption,
  };
}

/** 兼容旧版示例图行，保留原行号用于修改与删除。 */
function parseLegacyExampleLine(rawLine, lineIndex, lineStart, lineEnd) {
  const trimmed = rawLine.trim();
  if (!trimmed.startsWith('>>')) return null;
  const segments = trimmed.slice(2).split('|').map((s) => s.trim());
  let src = '';
  let rating = 'G';
  let caption = '';
  for (const segment of segments) {
    const colon = segment.indexOf(':');
    if (colon <= 0) continue;
    const key = segment.slice(0, colon).trim().toLowerCase();
    const val = segment.slice(colon + 1).trim();
    if (key === 'image') src = val;
    else if (key === 'rating') rating = normalizeRating(val, 'G');
    else if (key === 'caption') caption = val;
  }
  if (!src) return null;
  if (!caption && !/^data:/i.test(src)) caption = src.split(/[\\/]/).pop() || '';
  return {
    id: `img-${lineIndex}`,
    kind: 'legacy',
    lineIndex,
    lineStart,
    lineEnd,
    src,
    rating,
    caption,
  };
}

/** 分离绘图命令前缀、参数和提示词正文。 */
export function parseBotCommandLine(line, { stripCommand = true } = {}) {
  let rest = String(line || '').trim();
  if (stripCommand) rest = rest.replace(drawStart, '').trim();
  const params = {};
  let negative = '';

  const negPatterns = [
    /(?:^|\s)(?:-n|--uc|--negative)\s+"([^"]*)"\s*$/i,
    /(?:^|\s)(?:-n|--uc|--negative)\s+'([^']*)'\s*$/i,
    /(?:^|\s)(?:-n|--uc|--negative)\s+"([^"]*)"/i,
    /(?:^|\s)(?:-n|--uc|--negative)\s+'([^']*)'/i,
  ];
  for (const pat of negPatterns) {
    const m = pat.exec(rest);
    if (m) {
      negative = m[1].trim();
      rest = `${rest.slice(0, m.index)} ${rest.slice(m.index + m[0].length)}`.trim();
      break;
    }
  }
  if (!negative) {
    const unquoted = /(?:^|\s)(?:-n|--uc|--negative)\s+([\s\S]+)$/i.exec(rest);
    if (unquoted) {
      negative = unquoted[1].trim();
      rest = rest.slice(0, unquoted.index).trim();
    }
  }

  let matched = true;
  while (matched) {
    matched = false;
    const flagVal = /^--(steps|size|scale|cfg-rescale|ref|quality|uc-preset|sampler)\s+(\S+)\s*/i.exec(rest);
    if (flagVal) {
      const key = flagVal[1].toLowerCase().replace('-', '_');
      params[key] = flagVal[2];
      rest = rest.slice(flagVal[0].length);
      matched = true;
      continue;
    }
    const boolFlag = /^--(no-ref)\b\s*/i.exec(rest);
    if (boolFlag) {
      params.no_ref = 'true';
      rest = rest.slice(boolFlag[0].length);
      matched = true;
    }
  }

  return {
    params,
    positive: rest.trim(),
    negative,
    characters: [],
  };
}

/** 按绘图区块的字段边界收集参数和正负提示词。 */
function parseDrawBlock(lines) {
  const base = [];
  const characters = [];
  const description = [];
  const negative = [];
  let target = base;
  for (const line of lines) {
    const polarity = /^(?:\*\*)?(Positive(?: Prompt)?|Negative(?: Prompt)?|Undesired Content|正向(?:提示词)?|负向(?:提示词)?|反向(?:提示词)?)(?:\*\*)?\s*[:：]\s*(?:\*\*)?(.*)$/i.exec(line.trim());
    if (polarity) {
      target = /^(?:positive|正向)/i.test(polarity[1]) ? base : negative;
      target.push(polarity[2]);
      continue;
    }
    const field = promptField.exec(line.trim());
    if (!field) {
      const option = /^(?:--[\w-]+|-n)(?:\s|$)/.test(line.trim());
      const undesired = /^(?:-n|--uc|--negative)(?:\s|$)/i.test(line.trim());
      const inCharacter = target !== base && target !== description && target !== negative;
      (option && !(undesired && inCharacter) ? base : target).push(line);
      continue;
    }
    if (/^(?:Description|描述)$/i.test(field[1])) {
      if (description.length) description.push('');
      target = description;
    } else {
      target = [];
      characters.push({ index: Number(field[2] || field[3]) || characters.length + 1, lines: target });
    }
    target.push(field[4]);
  }
  const prompt = parseBotCommandLine(base.join('\n'));
  prompt.negative = joinPromptParts(prompt.negative, negative.join('\n'));
  prompt.characters = characters.map(({ index, lines }) => ({ index, ...parseCharacterText(lines) }));
  return { ...prompt, description: description.join('\n').trim() };
}

/** 合并角色字段的多行正文。 */
function parseCharacterText(lines) {
  const { positive, negative } = parseBotCommandLine(lines.join('\n'), { stripCommand: false });
  return { prompt: positive, ...(negative ? { negative } : {}) };
}

/** 以空行连接非空的提示词片段。 */
const joinPromptParts = (...parts) => parts.map((part) => part?.trim()).filter(Boolean).join('\n\n');

/** 组合主提示词与各角色的正向和负向内容。 */
export function mergePromptSections(prompt) {
  const characters = prompt?.characters || [];
  return {
    positive: joinPromptParts(prompt?.positive, ...characters.map((character) => character.prompt)),
    negative: joinPromptParts(prompt?.negative, ...characters.map((character) => character.negative)),
  };
}

/** 逐行解析文件并保存图片与备注的编辑位置。 */
export function parseNaiv5Document(text = '') {
  const source = String(text || '');
  const lines = source.split(/\r?\n/);
  const rating = readFileRating(source);

  let title = '';
  let visibility = 'always';
  let search = { mode: 'all', fields: [...SEARCH_FIELDS] };
  let tags = [];
  let note = '';
  let noteLine = null;
  const images = [];
  const prompts = [];

  // Structured sections (both [base]/[uc] and ### Base Prompt / ### Undesired Content)
  let inStructured = false;
  let section = '';
  const structuredParams = {};
  const structuredBase = [];
  const structuredUc = [];
  const structuredChars = [];
  let currentChar = null;
  const plainLines = [];
  let drawLines = null;
  /** 提交当前绘图片段，防止下一区块继续复用旧数据。 */
  const flushDraw = () => {
    if (!drawLines) return;
    const prompt = parseDrawBlock(drawLines);
    if (prompt.positive || prompt.negative || prompt.characters.length || prompt.description || Object.keys(prompt.params).length) {
      prompts.push(prompt);
    }
    drawLines = null;
  };

  let offset = 0;
  for (let i = 0; i < lines.length; i++) {
    const rawLine = lines[i];
    const lineStart = offset;
    const lineEnd = lineStart + rawLine.length;
    const sepLen = source.slice(lineEnd, lineEnd + 2) === '\r\n' ? 2 : 1;
    offset = lineEnd + sepLen;

    const trimmed = rawLine.trim();
    if (!trimmed) {
      drawLines?.push('');
      continue;
    }

    // 1. Images (Markdown ![...](...) or legacy >> image:)
    const mdImg = parseMarkdownImageLine(rawLine, i, lineStart, lineEnd);
    if (mdImg) {
      flushDraw();
      images.push(mdImg);
      continue;
    }
    const legImg = parseLegacyExampleLine(rawLine, i, lineStart, lineEnd);
    if (legImg) {
      flushDraw();
      images.push(legImg);
      continue;
    }

    // 2. Single custom user note field (@note: ... or > 说明: ...)
    const noteMatch = /^@note\s*[:：]\s*(.*)$/i.exec(trimmed);
    if (noteMatch) {
      flushDraw();
      note = noteMatch[1].trim();
      noteLine = { lineIndex: i, lineStart, lineEnd };
      continue;
    }
    if (/^>\s*(?:说明|note)\s*[:：]/i.test(trimmed) && !noteLine) {
      note = trimmed.replace(/^>\s*(?:说明|note)\s*[:：]\s*/i, '').trim();
      noteLine = { lineIndex: i, lineStart, lineEnd };
      continue;
    }

    // 3. Metadata directives (@title, @rating, @mode, @tags, @visibility, @search)
    const titleMatch = titleDirective.exec(trimmed);
    if (titleMatch) {
      flushDraw();
      title = titleMatch[1].trim();
      continue;
    }
    const visMatch = visibilityDirective.exec(trimmed);
    if (visMatch) {
      flushDraw();
      visibility = normalizeVisibility(visMatch[1], 'always');
      continue;
    }
    const searchMatch = searchDirective.exec(trimmed);
    if (searchMatch) {
      flushDraw();
      search = parseSearchPolicy(searchMatch[1]);
      continue;
    }
    const tagsMatch = tagsDirective.exec(trimmed);
    if (tagsMatch) {
      flushDraw();
      tags = parseTagsList(tagsMatch[1], tags);
      continue;
    }
    if (/^@(?:rating|mode)\s*[:：]/i.test(trimmed)) continue;

    // 4. Bot command line (`novelaiv5 draw ...` or `novelaiv5 ...`)
    if (drawStart.test(trimmed)) {
      flushDraw();
      drawLines = [trimmed];
      continue;
    }

    // 5. Structured bracket headers or Markdown Prompt Architect headings
    const bracketSec = /^\[(settings|base|uc|notes|examples|character\b([^\]]*))\]$/i.exec(trimmed);
    if (bracketSec) {
      flushDraw();
      inStructured = true;
      const kind = bracketSec[1].toLowerCase();
      currentChar = null;
      if (kind.startsWith('character')) {
        section = 'character';
        const rest = bracketSec[1].slice('character'.length).trim();
        const pos = /\|\s*position\s*:\s*(.+)$/i.exec(rest);
        const idx = /^(\d+)/.exec(rest);
        currentChar = {
          index: idx ? Number(idx[1]) : structuredChars.length + 1,
          position: pos ? pos[1].trim() : '',
          lines: [],
        };
        structuredChars.push(currentChar);
      } else {
        section = kind;
      }
      continue;
    }

    const mdHeading = /^#{1,4}\s+(Base Prompt|Character Prompts|Undesired Content|Recommended Settings|Tuning Notes)\b/i.exec(trimmed);
    if (mdHeading) {
      flushDraw();
      inStructured = true;
      currentChar = null;
      const h = mdHeading[1].toLowerCase();
      if (h.startsWith('base')) section = 'base';
      else if (h.startsWith('character')) section = 'character';
      else if (h.startsWith('undesired')) section = 'uc';
      else if (h.startsWith('recommended')) section = 'settings';
      else section = 'notes';
      continue;
    }

    if (/^(?:`{3,}|~{3,})/.test(trimmed)) {
      if (/^(?:`{3,}|~{3,})\s*$/.test(trimmed)) flushDraw();
      continue;
    }

    if (drawLines) {
      drawLines.push(rawLine);
      continue;
    }

    if (inStructured) {
      if (section === 'settings') {
        const eq = rawLine.indexOf('=');
        if (eq > 0 && !trimmed.startsWith('#')) {
          structuredParams[rawLine.slice(0, eq).trim().toLowerCase()] = rawLine.slice(eq + 1).trim();
        } else {
          const kv = /^-\s+\*\*([^*]+)\*\*\s*[:：]\s*(.+)$/.exec(trimmed);
          if (kv) structuredParams[kv[1].trim().toLowerCase()] = kv[2].replace(/`/g, '').trim();
        }
      } else if (section === 'base') {
        structuredBase.push(rawLine);
      } else if (section === 'character') {
        const charBullet = /^-\s+\*\*Character\s+(\d+)(?:[（(](?:建议位置[:：])?([^）)]+)[）)])?\*\*/i.exec(trimmed);
        if (charBullet) {
          currentChar = { index: Number(charBullet[1]), position: (charBullet[2] || '').trim(), lines: [] };
          structuredChars.push(currentChar);
        } else if (currentChar) {
          currentChar.lines.push(rawLine);
        }
      } else if (section === 'uc') {
        structuredUc.push(rawLine);
      } else if (section === 'notes' && !note) {
        note = trimmed.replace(/^-\s+/, '');
      }
      continue;
    }

    if (trimmed.startsWith('#')) continue;
    plainLines.push(rawLine);
  }
  flushDraw();

  if (inStructured && (structuredBase.length || structuredUc.length || structuredChars.length || Object.keys(structuredParams).length)) {
    const ucText = structuredUc.join('\n').trim();
    prompts.push({
      params: structuredParams,
      positive: structuredBase.join('\n').trim(),
      negative: ucText === '无需额外补充' ? '' : ucText,
      characters: structuredChars.map((c) => ({
        index: c.index,
        position: c.position,
        ...parseCharacterText(c.lines),
      })),
    });
  } else if (!prompts.length && plainLines.length) {
    prompts.push(parseDrawBlock(plainLines));
  }

  return { title, rating, visibility, search, tags, note, noteLine, prompts, images };
}

/** 按搜索选项决定是否区分大小写并匹配查询词。 */
function matchesNeedle(haystack, needle, caseSensitive = false) {
  if (!haystack || !needle) return false;
  return caseSensitive
    ? haystack.includes(needle)
    : haystack.toLowerCase().includes(needle.toLowerCase());
}

/** 根据命中的行识别标题、标签或提示词等字段。 */
function classifyMatchedLine(rawLine) {
  const trimmed = String(rawLine || '').trim();
  if (!trimmed) return { kind: 'other', value: '' };
  const tagsMatch = tagsDirective.exec(trimmed);
  if (tagsMatch) return { kind: 'tags', value: tagsMatch[1] };
  const titleMatch = titleDirective.exec(trimmed);
  if (titleMatch) return { kind: 'title', value: titleMatch[1] };
  const noteMatch = noteDirective.exec(trimmed);
  if (noteMatch) return { kind: 'note', value: noteMatch[1] };
  const quoteMatch = quoteNoteDirective.exec(trimmed);
  if (quoteMatch) return { kind: 'note', value: quoteMatch[1] };
  if (/^@(?:rating|visibility|search|mode)\s*[:：]/i.test(trimmed)) {
    return { kind: 'meta', value: trimmed };
  }
  return { kind: 'prompt', value: trimmed };
}

/** 结合头部指令、分级限制和搜索范围决定列表展示结果。 */
export function evaluateFilePresentation(entry, maxRatingLevel = 'R-15') {
  const header = entry?.header || '';
  const meta = readFileHeaderMeta(header);
  const { hidden: ratingHidden } = resolveFileRatingVisibility(meta.rating, maxRatingLevel);
  if (ratingHidden || meta.visibility === 'hidden') {
    return { hidden: true };
  }

  const badge = ratingBadge(meta.rating);
  const searchCtx = entry?.search;
  const query = String(searchCtx?.query || '').trim();
  if (!query) {
    if (meta.visibility === 'search-only') return { hidden: true };
    return { hidden: false, badge };
  }

  if (meta.search.mode === 'none') {
    return { hidden: true };
  }

  const caseSensitive = Boolean(searchCtx?.caseSensitive);
  if (searchCtx?.mode === 'content') {
    if (meta.search.mode === 'all') {
      return { hidden: false, badge };
    }
    const allowed = new Set(meta.search.fields);
    const headerLines = String(header).replace(/^﻿/, '').split(/\r?\n/);
    const lineNumber = searchCtx?.lineNumber;
    const rawLine = Number.isInteger(lineNumber) && lineNumber >= 1 && lineNumber <= headerLines.length
      ? headerLines[lineNumber - 1]
      : searchCtx?.matchedLine || '';
    const classified = classifyMatchedLine(rawLine);
    const ok =
      classified.kind === 'tags' ? allowed.has('tags') && matchesNeedle(classified.value, query, caseSensitive)
      : classified.kind === 'title' ? allowed.has('title') && matchesNeedle(classified.value, query, caseSensitive)
      : classified.kind === 'note' ? allowed.has('note') && matchesNeedle(classified.value, query, caseSensitive)
      : classified.kind === 'prompt' ? allowed.has('prompt')
      : false;
    return ok ? { hidden: false, badge } : { hidden: true };
  }

  // File / Explorer search mode
  const filenameMatch = searchCtx?.matchedByName !== undefined
    ? Boolean(searchCtx.matchedByName)
    : matchesNeedle(entry?.name || '', query, caseSensitive);
  const tagsMatch = meta.tags.some((tag) => matchesNeedle(tag, query, caseSensitive));
  const titleMatch = matchesNeedle(meta.title, query, caseSensitive);
  const noteMatch = matchesNeedle(meta.note, query, caseSensitive);
  let promptMatch = false;
  if (meta.search.mode === 'all' || meta.search.fields.includes('prompt')) {
    const parsed = parseNaiv5Document(header);
    promptMatch = parsed.prompts.some((p) => {
      const { positive, negative } = mergePromptSections(p);
      return (
        matchesNeedle(positive, query, caseSensitive) ||
        matchesNeedle(negative, query, caseSensitive) ||
        matchesNeedle(p.description, query, caseSensitive)
      );
    });
  }

  if (meta.search.mode === 'all') {
    const ok = filenameMatch || tagsMatch || titleMatch || noteMatch || promptMatch;
    return ok ? { hidden: false, badge } : { hidden: true };
  }

  const allowed = new Set(meta.search.fields);
  const ok =
    (allowed.has('filename') && filenameMatch) ||
    (allowed.has('tags') && tagsMatch) ||
    (allowed.has('title') && titleMatch) ||
    (allowed.has('note') && noteMatch) ||
    (allowed.has('prompt') && promptMatch);
  return ok ? { hidden: false, badge } : { hidden: true };
}

export const DYE_LEGEND_MAP = {
  pos: { color: ui.palette.amber, label: '权重强化' },
  neg: { color: ui.palette.red, label: '负权重' },
  weak: { color: ui.palette.blue, label: '弱化' },
  artist: { color: ui.palette.violet, label: '画师' },
  inter: { color: ui.palette.emerald, label: '互动' },
  text: { color: ui.palette.pink, label: '文字' },
};

/** 按提示词语法分段并保留间隔，薄涂和图例由 SDK 根据命中的类别生成。 */
export function tokenizePromptText(text = '') {
  const str = String(text || '');
  const pattern = /(-\d+(?:\.\d+)?::[^:\n]+::|\d+(?:\.\d+)?::[^:\n]+::|\([^():\n]+:\s*[0-9.]+\)|\bartist:[a-zA-Z0-9_.-]+|\b(?:source|target|mutual)#[a-zA-Z0-9_.-]+|\{[^}\n]+\}|\[[^\]\n]+\]|^Text:.*$)/gm;
  const tokens = [];
  let last = 0;
  for (const m of str.matchAll(pattern)) {
    if (m.index > last) tokens.push({ text: str.slice(last, m.index) });
    const tok = m[0];
    let kind = '';
    if (tok.startsWith('-')) kind = 'neg';
    else if (/^\d/.test(tok) || tok.startsWith('(') || tok.startsWith('{')) kind = 'pos';
    else if (tok.startsWith('artist:')) kind = 'artist';
    else if (/^(?:source|target|mutual)#/.test(tok)) kind = 'inter';
    else if (tok.startsWith('[')) kind = 'weak';
    else if (tok.startsWith('Text:')) kind = 'text';
    tokens.push({ text: tok, kind });
    last = m.index + tok.length;
  }
  if (last < str.length) tokens.push({ text: str.slice(last) });
  return ui.dye(tokens, DYE_LEGEND_MAP);
}

/** 使用解析后的提示词与参数重建可复制的绘图命令。 */
export function buildDrawCommand(prompt, config = {}) {
  const prefix = String(config.botCommandPrefix || 'novelaiv5').trim() || 'novelaiv5';
  const p = prompt?.params || {};
  const flags = [];
  if (p.steps) flags.push(`--steps ${p.steps}`);
  if (p.size) flags.push(`--size ${String(p.size).split('(')[0].trim()}`);
  if (p.scale) flags.push(`--scale ${p.scale}`);
  if (p.cfg_rescale) flags.push(`--cfg-rescale ${p.cfg_rescale}`);
  if (p.no_ref === 'true') flags.push('--no-ref');
  const { positive, negative } = mergePromptSections(prompt);
  const pos = positive.replace(/\s+/g, ' ');
  const neg = negative ? ` -n "${negative.replace(/\s+/g, ' ').replace(/"/g, '\\"')}"` : '';
  return `${prefix} draw${flags.length ? ` ${flags.join(' ')}` : ''}${pos ? ` ${pos}` : ''}${neg}`;
}

/** 定位已有备注或生成新增备注所需的最小编辑。 */
export function buildUpdateNoteEdit(sourceText, nextNote) {
  const source = String(sourceText || '');
  const clean = String(nextNote || '').replace(/\r?\n/g, ' ').trim();
  const parsed = parseNaiv5Document(source);
  if (parsed.noteLine) {
    if (!clean) {
      let from = parsed.noteLine.lineStart;
      let to = parsed.noteLine.lineEnd;
      if (source.slice(to, to + 2) === '\r\n') to += 2;
      else if (source[to] === '\n') to += 1;
      return [{ from, to, text: '' }];
    }
    return [{ from: parsed.noteLine.lineStart, to: parsed.noteLine.lineEnd, text: `@note: ${clean}` }];
  }
  if (!clean) return null;
  const suffix = source.length ? '\n' : '';
  return [{ from: 0, to: 0, text: `@note: ${clean}${suffix}` }];
}

/** 将拖入的图片和分级追加到文档的图库区域。 */
export function buildAddImageEdit(sourceText, { src, caption = '', rating = 'G' }) {
  const source = String(sourceText || '');
  const alt = formatImageAlt({ caption, rating });
  const line = `![${alt}](${src})`;
  const prefix = source.length === 0 ? '' : source.endsWith('\n\n') ? '' : source.endsWith('\n') ? '\n' : '\n\n';
  return [{ from: source.length, to: source.length, text: `${prefix}${line}\n` }];
}

/** 仅更新指定图片行的说明或分级，保留其他内容。 */
export function buildUpdateImageEdit(sourceText, lineIndex, patch) {
  const parsed = parseNaiv5Document(sourceText);
  const target = parsed.images.find((item) => item.lineIndex === lineIndex);
  if (!target) return null;
  const nextCaption = patch.caption !== undefined ? patch.caption : target.caption;
  const nextRating = patch.rating !== undefined ? normalizeRating(patch.rating, 'G') : target.rating;

  if (target.kind === 'markdown') {
    const nextAlt = formatImageAlt({ caption: nextCaption, rating: nextRating });
    return [{ from: target.altStart, to: target.altEnd, text: nextAlt }];
  }
  const parts = [`>> image: ${target.src}`, `rating: ${nextRating}`];
  if (nextCaption) parts.push(`caption: ${nextCaption}`);
  return [{ from: target.lineStart, to: target.lineEnd, text: parts.join(' | ') }];
}

/** 按原始行号删除指定图片，避免误删同地址的其他图片。 */
export function buildDeleteImageEdit(sourceText, lineIndex) {
  const source = String(sourceText || '');
  const parsed = parseNaiv5Document(source);
  const target = parsed.images.find((item) => item.lineIndex === lineIndex);
  if (!target) return null;
  let from = target.lineStart;
  let to = target.lineEnd;
  if (source.slice(to, to + 2) === '\r\n') to += 2;
  else if (source[to] === '\n') to += 1;
  else if (from > 0 && source[from - 1] === '\n') {
    from -= source[from - 2] === '\r' ? 2 : 1;
  }
  return [{ from, to, text: '' }];
}
