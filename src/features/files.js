import { NAIV5_FILE_ICON_SVG } from './icon.mjs';
import { naiv5LanguageDefinition } from './language.mjs';
import { evaluateFilePresentation } from '../domain/parser.mjs';
import { policy, FILE_PRESENTATION_ID, extensions } from '../services/presentation.js';

export const files = [
  ({ api, get }) =>
    api.filePresentation.register({ id: FILE_PRESENTATION_ID, extensions }, (items) =>
      items.map((entry) => evaluateFilePresentation(entry, get(policy).maxRatingLevel)),
    ),
  ({ api }) => api.languages.register(naiv5LanguageDefinition),
  async ({ api }) => {
    await api.fileIcons.set('novelaiv5.icon', { extensions, svg: NAIV5_FILE_ICON_SVG });
  },
];
