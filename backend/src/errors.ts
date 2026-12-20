export class WosError extends Error {
  constructor(
    public readonly code:
      | "not_found"
      | "forbidden"
      | "invalid_state"
      | "validation"
      | "insufficient_evidence"
      | "demonstration_blocked",
    message: string,
  ) {
    super(message);
    this.name = "WosError";
  }
}
