// The event timeline, in order. Imported by both Convex functions and the
// Next.js pages (`@/convex/rounds`), so the two always agree.
//
//   preview            candidates are up, nobody can vote yet
//   first              students vote with their keys
//   firstVotingClosed  student voting closed; finalists are worked out
//   secondPreview      finalists announced
//   second             judges rate the finalists
//   secondVotingClosed judging closed, winners not public yet
//   result             winners published
export const ROUNDS = [
  "preview",
  "first",
  "firstVotingClosed",
  "secondPreview",
  "second",
  "secondVotingClosed",
  "result",
] as const;

export type Round = (typeof ROUNDS)[number];

// Values written by an earlier version of the dev build, still accepted
type LegacyRound = "closed" | "voting" | "judge";
export type StoredRound = Round | LegacyRound;

export function normalizeRound(round?: StoredRound | null): Round {
  if (round === "voting") return "first";
  if (round === "judge") return "second";
  if (!round || round === "closed") return "preview";
  return round;
}

const at = (round?: StoredRound | null) => ROUNDS.indexOf(normalizeRound(round));

/** Students can vote with their keys */
export const isStudentVoting = (round?: StoredRound | null) => normalizeRound(round) === "first";
/** Judges can submit ratings */
export const isJudging = (round?: StoredRound | null) => normalizeRound(round) === "second";
/** Finalists are worked out (admin can see them) */
export const finalistsDecided = (round?: StoredRound | null) => at(round) >= ROUNDS.indexOf("firstVotingClosed");
/** Finalists are public */
export const finalistsAnnounced = (round?: StoredRound | null) => at(round) >= ROUNDS.indexOf("secondPreview");
/** Winners are public */
export const resultsOut = (round?: StoredRound | null) => normalizeRound(round) === "result";
/** An admin may mark the finalists on the home page: only while the judges' round is on */
export const canMarkFinalists = (round?: StoredRound | null) => finalistsAnnounced(round) && !resultsOut(round);
