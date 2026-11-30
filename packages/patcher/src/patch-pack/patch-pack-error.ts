/** Why an adaptation pack cannot be built, read or used. */
export type PatchPackProblem =
  /** tuning/release-channels.jsonc is invalid. */
  | 'tuning'
  /** No signing key, or a key of the wrong kind. */
  | 'key'
  /** The signature does not match the pack. */
  | 'signature'
  /** The zip, its manifest or a file in it is malformed or not allowed. */
  | 'contents'
  /** The pack is larger than the limits allow. */
  | 'size';

export class PatchPackError extends Error {
  readonly problem: PatchPackProblem;

  constructor(problem: PatchPackProblem, message: string) {
    super(message);
    this.name = 'PatchPackError';
    this.problem = problem;
  }
}
