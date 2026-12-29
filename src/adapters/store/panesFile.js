// The sizes the main window's areas were dragged to.
import { join } from 'node:path';
import { VersionedFile } from './versionedFile.js';

export class PanesFile extends VersionedFile {
  constructor({ folder }) {
    super({ file: join(folder, 'panes.json'), foreign: 'panes.foreign' });
  }
}
