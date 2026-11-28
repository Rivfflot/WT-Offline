/**
 * Apply the declarative patches under patches/exe/ to aces.exe: locate every site and verify
 * every original byte first, then write. A site that is missing or ambiguous is reported,
 * never guessed. Authoring patches (building signatures, assembling) is development-side
 * work done in tools/.
 */
export { applyWrites } from './apply.ts';
export { loadPatches, type PatchDefinition, type PatchEdit } from './definition.ts';
export { DefinitionError, LocateError, PatchError, PeFormatError, VerifyError } from './errors.ts';
export { PeImage, type Section } from './pe-image.ts';
export { describePlan, planPatches, type PatchFailure, type PatchPlan, type PlannedWrite } from './plan.ts';
