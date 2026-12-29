// The export of the open project: one run at a time, saved as it goes.
// When files of it are already there, it asks first what to do with them.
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
  // { open, id, clip, destination, files, total } while an answer is waited for. The id goes up, so no question is taken for another.
  #question = null;
  #asked = 0;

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

  // What a sheet says of it. A question goes with the project it was about.
  facts(open) {
    const { open: about, ...question } = this.#question ?? {};
    return { running: this.running, question: about && about === open ? question : null };
  }

  // Runs on the clips as they are now; later edits wait for the next export.
  // `existing` is the answer for files already there: 'overwrite', 'skip', or null to ask.
  async start(open, { clipId = null, destination = null, existing = null } = {}) {
    if (!open || this.running) return undefined;
    this.#question = null;
    const run = open.exportRun({
      clipId,
      destination,
      fitSearch: new FitSearch({ encoder: this.#encoder }),
      output: this.#output,
      onChange: () => this.#moved(),
    });
    if (!run) return this.#onChange();
    this.#run = run;
    const files = await run.countTaken().catch(() => 0);
    if (files > 0 && existing === null) {
      this.#run = null;
      this.#asked += 1;
      this.#question = { open, id: this.#asked, clip: clipId, destination, files, total: run.rows().length };
      return this.#onChange();
    }
    return this.#perform(open, run, { existing });
  }

  // One PNG of a clip at a time in the recording. A taken name gets a number, so nothing is asked.
  async still(open, { clipId, time }) {
    if (!open || this.running) return undefined;
    this.#question = null;
    const run = open.stillRun({ clipId, time, encoder: this.#encoder, output: this.#output, onChange: () => this.#moved() });
    if (!run) return this.#onChange();
    this.#run = run;
    return this.#perform(open, run);
  }

  async #perform(open, run, choice) {
    open.listRun(run);
    this.#onStart();
    try {
      await run.start(choice);
    } finally {
      this.#run = null;
      this.#onEnd();
      this.#moved();
      await this.#saving.flush();
    }
  }

  // Stops the run, or takes back the question.
  cancel() {
    this.#run?.cancel();
    if (!this.#question) return;
    this.#question = null;
    this.#onChange();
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
