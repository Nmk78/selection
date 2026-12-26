import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const answers: Record<string, unknown> = {};
vi.mock("@/convex/_generated/api", () => {
  const names = (prefix: string): unknown => new Proxy({}, { get: (_, k: string) => (prefix ? `${prefix}.${k}` : names(k)) });
  return { api: names("") };
});
vi.mock("convex/react", () => ({ useQuery: (q: string) => answers[q], useMutation: () => vi.fn() }));
import OverviewSection from "@/components/admin/OverviewSection";

const show = (round: string) => {
  answers["metadata.getActive"] = { _id: "r", _creationTime: Date.now(), title: "T", round, active: true, maleForSecondRound: 5, femaleForSecondRound: 5 };
  render(<OverviewSection isOwner goTo={() => {}} onCreateEvent={() => {}} resultsVisible={false} setResultsVisible={() => {}} />);
};
beforeEach(() => {
  answers["secretKeys.getAllSpecial"] = { success: true, data: Array.from({ length: 40 }, (_, i) => `c${i}`), submitted: 10 };
  answers["secretKeys.getAllWithUsage"] = { success: true, data: [] };
  answers["candidates.getAll"] = [];
  answers["announcements.getAll"] = [];
  answers["candidates.getWithStats"] = [];
  answers["candidates.getTies"] = [];
});

describe("judges who submitted", () => {
  it("shows the count while judging, and again before closing", () => {
    show("second");
    expect(screen.getByText("10 judges have submitted")).toBeInTheDocument();
    expect(screen.getByText("/ 40")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Second close|Close Second vote/ }));
    expect(screen.getByText(/10 judges have submitted so far/)).toBeInTheDocument();
  });
  it("says it right for one judge, and stays away before judging", () => {
    answers["secretKeys.getAllSpecial"] = { success: true, data: ["a", "b"], submitted: 1 };
    show("second");
    expect(screen.getByText("1 judge has submitted")).toBeInTheDocument();
  });
  it("isn't shown during student voting", () => {
    show("first");
    expect(screen.queryByText(/judges have submitted/)).toBeNull();
  });
});

describe("finalist badges button", () => {
  const button = () => screen.getByRole("button", { name: /Show finalist badges/ });
  it.each(["preview", "first", "firstVotingClosed", "result"])("is off during %s", (round) => {
    show(round);
    expect(button()).toBeDisabled();
  });
  it.each(["secondPreview", "second", "secondVotingClosed"])("works during %s, after asking", (round) => {
    show(round);
    expect(button()).toBeEnabled();
    fireEvent.click(button());
    expect(screen.getByText("Show who the finalists are?")).toBeInTheDocument();
  });
});
