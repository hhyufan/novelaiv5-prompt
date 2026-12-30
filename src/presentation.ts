import { NAIV5_FILE_ICON_SVG } from './icon.mjs';
import { naiv5LanguageDefinition } from './language.mjs';
import { on, service, type PluginFeature } from '@mokidown/sdk';
import { evaluateFilePresentation, normalizeRating } from './parser.mjs';

export const VIEW_ID = 'novelaiv5.viewer';
const FILE_PRESENTATION_ID = 'novelaiv5.rating';
export const extensions = ['naiv5'];
export const matches = (name?: string | null) => /\.naiv5$/i.test(name ?? '');

// 声明顺序决定初始化顺序，配置和每个文档的状态只属于本次会话。
export const policy = service('presentation', async ({ api }) => {
  const { maxRatingLevel } = await api.configuration.get();
  return {
    ratings: new Map<string, string>(),
    maxRatingLevel: normalizeRating(maxRatingLevel, 'R-15'),
    refreshList: () => api.filePresentation.refresh(FILE_PRESENTATION_ID),
    refresh: (id: string) => api.customEditors.refreshView(VIEW_ID, id),
  };
});

export const files: PluginFeature[] = [
  ({ api, get }) =>
    api.filePresentation.register({ id: FILE_PRESENTATION_ID, extensions }, (items) =>
      items.map((entry) => evaluateFilePresentation(entry, get(policy).maxRatingLevel)),
    ),
  ({ api }) => api.languages.register(naiv5LanguageDefinition),
  async ({ api }) => {
    await api.fileIcons.set('novelaiv5.icon', { extensions, svg: NAIV5_FILE_ICON_SVG });
  },
  on('configurationChanged', async ({ get }, config) => {
    const state = get(policy);
    state.maxRatingLevel = normalizeRating(config.maxRatingLevel, 'R-15');
    await Promise.all([state.refreshList(), ...Array.from(state.ratings.keys(), state.refresh)]);
  }),
  on('didSave', ({ get }, { name, path }) => {
    if (matches(name || path)) return get(policy).refreshList();
  }),
  on('documentsChanged', async ({ get }, documents) => {
    const { ratings, refreshList } = get(policy);
    const ids = new Set(documents.filter((doc) => matches(doc.name)).map((doc) => doc.id));
    const before = ratings.size;
    for (const id of ratings.keys()) if (!ids.has(id)) ratings.delete(id);
    if (before !== ratings.size) await refreshList();
  }),
];
