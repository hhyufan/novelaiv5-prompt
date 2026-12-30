import { plugin } from '@mokidown/sdk';
import { policy, files } from './presentation.js';
import { preview } from './preview.js';

export default plugin(policy, files, preview);
