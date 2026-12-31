import { fileURLToPath } from 'node:url';
import { createAppConfig } from '../vite.shared.js';

export default createAppConfig(fileURLToPath(new URL('.', import.meta.url)), '/NagoyaCravings/');
