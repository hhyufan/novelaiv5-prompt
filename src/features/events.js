import { on } from '@mokidown/sdk';
import { policy, matches } from '../services/presentation.js';

export const events = [
  on('configurationChanged', ({ get }, config) => get(policy).configure(config)),
  on('didSave', ({ get }, { name, path }) => {
    if (matches(name || path)) return get(policy).refreshList();
  }),
  on('documentsChanged', ({ get }, documents) => get(policy).prune(documents)),
];
