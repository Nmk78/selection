import { describe, it, expect } from "vitest";
import { scoreRoom, pickFinalists, scoringRuleOf, JUDGE_ONLY_FROM } from "../convex/scoreCalculation";
import type { Id } from "../convex/_generated/dataModel";

const id = (s: string) => s as Id<"candidates">;
const cand = (s: string, gender: "male" | "female") => ({ _id: id(s), gender });
const vote = (s: string, totalVotes: number, totalRating: number) => ({
  candidateId: id(s),
  totalVotes,
  totalRating,
});

const candidates = [
  cand("m1", "male"), cand("m2", "male"), cand("m3", "male"),
  cand("f1", "female"), cand("f2", "female"), cand("f3", "female"),
];
const room = (scoring?: "combined" | "judgeOnly") => ({
  scoring,
  maleForSecondRound: 2,
  femaleForSecondRound: 2,
});

describe("pickFinalists", () => {
  it("takes the top N per gender by student votes only", () => {
    const votes = [vote("m1", 10, 0), vote("m2", 50, 0), vote("m3", 30, 999), vote("f1", 5, 0), vote("f2", 6, 0), vote("f3", 7, 0)];
    const { topMales, topFemales } = pickFinalists(candidates, votes, room("judgeOnly"));
    expect(topMales.map((c) => c._id)).toEqual(["m2", "m3"]);
    expect(topFemales.map((c) => c._id)).toEqual(["f3", "f2"]);
  });
});

describe("scoreRoom judgeOnly", () => {
  it("ranks finalists by judge rating alone, ignoring how many votes they had", () => {
    // m2 has far more votes, but m3 has the higher judge total -> m3 is King
    const votes = [vote("m1", 10, 0), vote("m2", 90, 40), vote("m3", 30, 60), vote("f1", 5, 0), vote("f2", 6, 0), vote("f3", 7, 0)];
    const males = scoreRoom(room("judgeOnly"), candidates, votes).filter((c) => c.gender === "male");
    expect(males.map((c) => c._id)).toEqual(["m3", "m2", "m1"]);
    expect(males.map((c) => c.isFinalist)).toEqual([true, true, false]);
    expect(males[2].combinedScore).toBe(0);
  });

  it("never lets a non-finalist win, even with judge ratings", () => {
    // m1 missed the final but somehow has ratings; it must still rank last
    const votes = [vote("m1", 1, 500), vote("m2", 90, 10), vote("m3", 30, 20)];
    const males = scoreRoom(room("judgeOnly"), candidates, votes).filter((c) => c.gender === "male");
    expect(males[0]._id).toBe("m3");
    expect(males[males.length - 1]._id).toBe("m1");
  });

  it("breaks equal judge totals by student votes", () => {
    const votes = [vote("m2", 40, 50), vote("m3", 41, 50), vote("m1", 1, 0)];
    const males = scoreRoom(room("judgeOnly"), candidates, votes).filter((c) => c.gender === "male");
    expect(males.map((c) => c._id).slice(0, 2)).toEqual(["m3", "m2"]);
  });
});

describe("scoreRoom combined (old events)", () => {
  it("keeps 60% votes + 40% ratings when no rule is set", () => {
    // m2: votes 100 -> 60 + rating 0 -> 0 = 60; m3: votes 50 -> 30 + rating 100 -> 40 = 70
    const votes = [vote("m1", 0, 0), vote("m2", 100, 0), vote("m3", 50, 10)];
    const males = scoreRoom(room(undefined), candidates, votes).filter((c) => c.gender === "male");
    expect(males[0]._id).toBe("m3");
    expect(males[0].combinedScore).toBeCloseTo(70);
    expect(males.every((c) => c.isFinalist === false)).toBe(true);
  });

  it("treats a missing room as the old rule", () => {
    const votes = [vote("m2", 100, 0), vote("m3", 50, 10)];
    expect(scoreRoom(null, candidates, votes)[0]._id).toBe("m3");
  });
});

describe("scoringRuleOf", () => {
  it("uses judges only for events created from June 2026, 60/40 before", () => {
    expect(scoringRuleOf({ _creationTime: Date.UTC(2025, 11, 30) })).toBe("combined"); // 2025 event
    expect(scoringRuleOf({ _creationTime: Date.UTC(2026, 11, 18) })).toBe("judgeOnly"); // 2026 rehearsal
    expect(scoringRuleOf({ _creationTime: JUDGE_ONLY_FROM })).toBe("judgeOnly");
  });
  it("lets a room's own setting win", () => {
    expect(scoringRuleOf({ scoring: "combined", _creationTime: Date.UTC(2027, 0, 1) })).toBe("combined");
    expect(scoringRuleOf({ scoring: "judgeOnly", _creationTime: 0 })).toBe("judgeOnly");
  });
});
