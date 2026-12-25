import { printKey, studioKey } from './key.ts';
import { startLive } from './live.ts';
import { ENV_FILE, STORAGE } from './paths.ts';
import { chosenPort } from './server.ts';
import { openStore } from './store.ts';

/** Development: `npm run dev`. */
const key = studioKey(ENV_FILE);
await startLive({ store: await openStore(STORAGE), key: key.key }, chosenPort());
printKey(key, ENV_FILE);
