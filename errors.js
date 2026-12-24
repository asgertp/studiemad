// Fejl, der vises for brugeren. status er HTTP-koden, når appen kører med server.
export class PlanError extends Error {
  constructor(message, status = 502) { super(message); this.status = status; }
}
