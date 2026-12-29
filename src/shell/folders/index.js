// Where the app keeps its files. GIFMAKER_HOME moves all of them, so checks never touch real ones.
import { join, resolve } from 'node:path';

export function chooseFolders(env, defaults) {
  if (!env.GIFMAKER_HOME) return { ...defaults };
  const home = resolve(env.GIFMAKER_HOME);
  return { data: join(home, 'data'), cache: join(home, 'cache'), downloads: join(home, 'Downloads') };
}
