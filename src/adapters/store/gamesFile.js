// The games and their saved squares, all in one file.
import { join } from 'node:path';
import { VersionedFile } from './versionedFile.js';

export class GamesFile extends VersionedFile {
  constructor({ folder }) {
    super({ file: join(folder, 'games.json'), foreign: 'games.foreign' });
  }
}
