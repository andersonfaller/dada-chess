// Stockfish (WASM, single thread) in a Web Worker, with serialised searches.
export const LEVELS = [
  null,
  { skill: 0, depth: 1, chaos: 0.3 }, // 1 pip: chance plays along
  { skill: 3, depth: 2, chaos: 0.1 },
  { skill: 6, depth: 5 },
  { skill: 10, depth: 8 },
  { skill: 15, depth: 12 },
  { skill: 20, movetime: 1600 }, // 6 pips: full strength
];

export class Engine {
  constructor(url) {
    this.listeners = new Set();
    this.searchId = 0;
    this.chain = Promise.resolve();
    this.failed = false;
    this.ready = false;
    try {
      this.worker = new Worker(url);
      this.worker.onmessage = (e) => {
        const line = typeof e.data === 'string' ? e.data : String(e.data);
        for (const l of [...this.listeners]) l(line);
      };
      this.worker.onerror = (e) => {
        console.warn('engine error', e.message || e);
        this.failed = true;
        for (const l of [...this.listeners]) l('__error__');
      };
    } catch (err) {
      console.warn('engine unavailable', err);
      this.failed = true;
    }
    this.init = this.failed ? Promise.resolve(false) : this.boot();
  }

  send(cmd) {
    if (this.worker && !this.failed) this.worker.postMessage(cmd);
  }

  waitFor(pred, timeout = 30000) {
    return new Promise((resolve, reject) => {
      const l = (line) => {
        if (line === '__error__') {
          this.listeners.delete(l);
          clearTimeout(t);
          reject(new Error('engine failed'));
        } else if (pred(line)) {
          this.listeners.delete(l);
          clearTimeout(t);
          resolve(line);
        }
      };
      const t = setTimeout(() => {
        this.listeners.delete(l);
        reject(new Error('engine timeout'));
      }, timeout);
      this.listeners.add(l);
    });
  }

  async boot() {
    try {
      this.send('uci');
      await this.waitFor((l) => l === 'uciok', 45000);
      this.send('isready');
      await this.waitFor((l) => l === 'readyok', 45000);
      this.ready = true;
      return true;
    } catch (err) {
      console.warn(err);
      this.failed = true;
      return false;
    }
  }

  newGame() {
    this.cancel();
    this.chain = this.chain.then(async () => {
      if (!(await this.init)) return;
      this.send('ucinewgame');
      this.send('isready');
      await this.waitFor((l) => l === 'readyok', 10000).catch(() => {});
    });
  }

  // Resolves to a UCI move string, or null when cancelled / unavailable.
  bestMove(fen, level) {
    const id = ++this.searchId;
    const cfg = LEVELS[level] || LEVELS[3];
    const job = this.chain.then(async () => {
      if (id !== this.searchId) return null;
      if (!(await this.init)) return null;
      this.send(`setoption name Skill Level value ${cfg.skill}`);
      this.send(`position fen ${fen}`);
      this.searching = true;
      this.send(cfg.movetime ? `go movetime ${cfg.movetime}` : `go depth ${cfg.depth}`);
      let line;
      try {
        line = await this.waitFor((l) => l.startsWith('bestmove'), 60000);
      } catch {
        line = null;
      }
      this.searching = false;
      if (id !== this.searchId || !line) return null;
      const mv = line.split(/\s+/)[1];
      return mv && mv !== '(none)' ? mv : null;
    });
    this.chain = job.catch(() => null);
    return job;
  }

  cancel() {
    this.searchId++;
    if (this.searching) this.send('stop');
  }
}
