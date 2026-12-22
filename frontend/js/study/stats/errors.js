// Error con un mensaje pensado para mostrarse y decirse en voz alta.
export class StatsError extends Error {
  constructor(message) { super(message); this.name = 'StatsError'; }
}
