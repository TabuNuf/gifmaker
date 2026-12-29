// The export of the open project: one run at a time, saved as it goes.
import { FitSearch } from '../fit/index.js';
import { refuse } from './probing.js';

export class Exporting {
  #encoder;
  #output;
  #saving;
  #onChange;
  #onStart;
  #onEnd;
  #run = null;

  // `onStart` and `onEnd` are told when a run starts and ends, `onChange` of every step and of its end.
  constructor({ encoder, output, saving, onStart, onEnd, onChange }) {
    this.#encoder = encoder;
    this.#output = output;
    this.#saving = saving;
    this.#onChange = onChange;
    this.#onStart = onStart;
    this.#onEnd = onEnd;
  }

  get running() {
    return this.#run !== null;
  }

  // Runs on the clips as they are now; later edits wait for the next export.
  async start(open, clipId = null) {
    if (!open || this.running) return;
    const run = open.exportRun({
      clipId,
      fitSearch: new FitSearch({ encoder: this.#encoder }),
      output: this.#output,
      onChange: () => this.#moved(),
    });
    if (!run) return;
    this.#run = run;
    this.#onStart();
    try {
      await run.start();
    } finally {
      this.#run = null;
      this.#onEnd();
      this.#moved();
      await this.#saving.flush();
    }
  }

  cancel() {
    this.#run?.cancel();
  }

  // The open project stays open while its files are made.
  refuseWhileRunning() {
    if (this.running) throw refuse('recording.exporting');
  }

  #moved() {
    this.#saving.touch();
    this.#onChange();
  }
}
