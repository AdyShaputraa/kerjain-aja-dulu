export type InvalidMoveBoundsReason =
  "anchor_not_found" | "anchor_in_other_collection" | "self_reference" | "inverted_bounds";

export class InvalidMoveBoundsError extends Error {
  readonly reason: InvalidMoveBoundsReason;

  constructor(reason: InvalidMoveBoundsReason) {
    super(`Invalid move bounds: ${reason}`);
    this.name = "InvalidMoveBoundsError";
    this.reason = reason;
  }
}
