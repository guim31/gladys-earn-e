// -----------------------------------------------------------------------------
// Small persistence under /data (the only writable path of the container): the
// meters heard so far (serial, address, model, features) and the index of each
// one at the start of the day, so a restart keeps their devices in the
// Discovery list and the energy of the day. Losing the file loses nothing
// else: the meters are heard again within a minute.
// -----------------------------------------------------------------------------

import { mkdir, readFile, rename, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createLogger } from '@gladysassistant/integration-sdk';

const logger = createLogger({ name: 'earn-e-store' });
const FILE_NAME = 'earn-e-state.json';

export class Store {
  constructor(directory = process.env.EARNE_DATA_DIR || '/data') {
    this.directory = directory;
    this.path = join(directory, FILE_NAME);
    this.pending = null;
    this.writing = null;
    // A failing write is logged once, then again when writing works.
    this.writeFailing = false;
  }

  async load() {
    try {
      const data = JSON.parse(await readFile(this.path, 'utf8'));
      return data && typeof data === 'object' ? data : {};
    } catch (err) {
      if (err.code !== 'ENOENT') {
        logger.warn(`Cannot read ${this.path}: ${err.message}`);
      }
      return {};
    }
  }

  // Writes are coalesced and atomic (temporary file + rename): a crash never
  // leaves half a JSON file behind.
  save(data) {
    this.latest = data;
    if (!this.pending) {
      // Chained after the write in progress, if any: one writer at a time.
      this.pending = (this.writing ?? Promise.resolve()).then(async () => {
        const snapshot = this.latest;
        this.pending = null;
        try {
          await mkdir(this.directory, { recursive: true });
          const temporary = `${this.path}.tmp`;
          await writeFile(temporary, JSON.stringify(snapshot));
          await rename(temporary, this.path);
          if (this.writeFailing) {
            this.writeFailing = false;
            logger.info(`${this.path} written again`);
          }
        } catch (err) {
          if (this.writeFailing) {
            logger.debug(`Cannot write ${this.path}: ${err.message}`);
          } else {
            this.writeFailing = true;
            logger.warn(`Cannot write ${this.path}: ${err.message}`);
          }
        }
      });
      this.writing = this.pending;
    }
    return this.pending;
  }

  /** Resolves once every write requested so far is on disk. */
  flush() {
    return this.writing ?? Promise.resolve();
  }
}
