import { describe, expect, it, vi } from "vitest";
vi.mock("next/image", () => ({ default: () => null, getImageProps: () => ({ props: { src: "" } }) }));
vi.mock("@/convex/_generated/api", () => ({ api: {} }));
import { type AgendaCandidate, codeOf, peopleOf } from "@/components/agenda/useAgendaCandidates";
import { newItem } from "@/lib/agenda";

const c = (gender: "male" | "female", place: number, number?: number): AgendaCandidate => ({
  _id: `${gender}${place}`, name: `${gender} ${place}`, major: "", gender, profileImage: "", place, number,
});
const round = (list: AgendaCandidate[], group: "all" | "male" | "finalists" = "all", finalists: string[] = []) =>
  peopleOf(newItem({ middle: "candidates", group }), { list, finalists }).map((p) => codeOf(p) || p.name);

describe("selection round order", () => {
  it("writes codes with three digits", () => {
    expect([codeOf(c("male", 1, 1)), codeOf(c("female", 1, 12)), codeOf(c("male", 2, 123)), codeOf(c("male", 3))]).toEqual(["KS001", "QS012", "KS123", ""]);
  });
  it("goes KS001, QS001, KS002, QS002 until everyone is shown", () => {
    const list = [c("female", 1, 2), c("male", 1, 2), c("male", 2, 1), c("female", 2, 1), c("male", 3, 3)];
    expect(round(list)).toEqual(["KS001", "QS001", "KS002", "QS002", "KS003"]);
    expect(round(list, "male")).toEqual(["KS001", "KS002", "KS003"]);
    expect(round(list, "finalists", ["female1", "male2"])).toEqual(["KS001", "QS002"]);
  });
  it("puts those without a number last, still taking turns", () => {
    expect(round([c("male", 1), c("female", 1), c("male", 2, 5), c("male", 3), c("female", 2)])).toEqual(["KS005", "male 1", "female 1", "female 2", "male 3"]);
  });
});
