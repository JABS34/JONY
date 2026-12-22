'use strict';
// Archivo JSON con escritura atomica (temporal + rename) y todas las escrituras en serie.
const fs = require('fs/promises');
const path = require('path');

class JsonFile {
  // normalize(raw) -> datos validos; defaults() -> datos iniciales
  constructor(file, { normalize, defaults, label }) {
    this.file = file;
    this.normalize = normalize;
    this.defaults = defaults;
    this.label = label || path.basename(file);
    this.queue = Promise.resolve();
  }

  async read() {
    await this.queue;
    const data = await this.load();
    if (!data.repaired) return data;
    // Se inventaron ids (por ejemplo, archivo editado a mano): se guardan ya, para que no cambien en cada lectura.
    return this.mutate((d) => d);
  }

  async load() {
    let text;
    try {
      text = await fs.readFile(this.file, 'utf8');
    } catch (err) {
      if (err && err.code === 'ENOENT') return this.defaults();
      throw err;
    }
    try {
      return this.normalize(JSON.parse(text.replace(/^\uFEFF/, '')));
    } catch {
      // Archivo danado: se conserva una copia y se empieza limpio.
      const ext = path.extname(this.file);
      const backup = path.join(path.dirname(this.file), path.basename(this.file, ext) + '.danado-' + Date.now() + ext);
      console.warn(this.label + ' estaba danado; se guardo una copia en ' + backup);
      try { await fs.rename(this.file, backup); } catch { /* sin permisos: se ignora */ }
      return this.defaults();
    }
  }

  async save(data) {
    await fs.mkdir(path.dirname(this.file), { recursive: true });
    const tmp = this.file + '.' + process.pid + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(data, null, 2), 'utf8');
    try {
      for (let attempt = 0; ; attempt++) {
        try {
          await fs.rename(tmp, this.file);
          return;
        } catch (err) {
          // En Windows un antivirus puede bloquear el archivo un instante.
          if (attempt < 4 && err && (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EACCES')) {
            await new Promise((r) => setTimeout(r, 40 * (attempt + 1)));
          } else {
            throw err;
          }
        }
      }
    } catch (err) {
      try { await fs.unlink(tmp); } catch { /* ya no esta */ }
      throw err;
    }
  }

  mutate(fn) {
    const run = this.queue.then(async () => {
      const data = await this.load();
      const result = await fn(data);
      await this.save(data);
      return result;
    });
    this.queue = run.then(() => undefined, () => undefined);
    return run;
  }
}

module.exports = { JsonFile };
