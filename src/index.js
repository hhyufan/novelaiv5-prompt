import { plugin } from '@mokidown/sdk';
import { policy } from './services/presentation.js';
import { files } from './features/files.js';
import { events } from './features/events.js';
import { preview } from './features/preview.jsx';

export default plugin(policy, files, events, preview);
