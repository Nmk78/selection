import { act, render } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { type Agenda, adoptAgenda, goTo, newAgenda, newItem, parseAgenda, saveAgenda, step, updateAgenda } from "@/lib/agenda";
import { type Live, isBehind, joinShared, liveOf, planOf } from "@/lib/agendaShare";

const server: { plan: string | null | undefined; live: Live | null | undefined } = { plan: null, live: null };
const save = vi.fn();
vi.mock("@/convex/_generated/api", () => ({ api: { agenda: { plan: "plan", live: "live", save: "save" }, candidates: { getAll: "all", getFinalistIds: "fin" } } }));
vi.mock("convex/react", () => ({
  useQuery: (q: string) => (q === "plan" ? server.plan : q === "live" ? server.live : undefined),
  useMutation: () => save,
}));
const plain = { query: vi.fn(), mutation: vi.fn(), setAuth: vi.fn() };
vi.mock("convex/browser", () => ({ ConvexHttpClient: class { query = plain.query; mutation = plain.mutation; setAuth = plain.setAuth; } }));
vi.mock("@convex-dev/auth/react", () => ({ useAuthToken: () => "token" }));
vi.mock("next/image", () => ({ default: () => null, getImageProps: () => ({ props: { src: "" } }) }));
import { AgendaHost } from "@/components/agenda/useAgendaSync";
import { forgetServer } from "@/lib/agendaServer";

// Some Node versions hide jsdom's localStorage
const kept = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, String(v)),
  removeItem: (k: string) => void kept.delete(k),
  clear: () => kept.clear(),
});

const make = () => newAgenda("E", [newItem({ title: "A" }), newItem({ title: "B" })]);
const local = () => parseAgenda(localStorage.getItem("pu_agenda_v2"))!;
/** As convex/agenda.ts does it */
const accept = ({ live, plan }: { live: Live; plan?: string }) => {
  if (server.live && live.at <= server.live.at) return { ok: false };
  if (plan !== undefined) server.plan = plan;
  server.live = live;
  return { ok: true };
};
const settle = async (ms = 0) => act(async () => void (await vi.advanceTimersByTimeAsync(ms)));

beforeEach(() => {
  vi.useFakeTimers();
  plain.query.mockReset().mockResolvedValue(null);
  plain.mutation.mockReset().mockRejectedValue(new Error("offline"));
  forgetServer();
  localStorage.clear();
  adoptAgenda({ ...make(), at: 0 });
  localStorage.clear();
  server.plan = null;
  server.live = null;
  save.mockReset().mockImplementation(async (a) => accept(a));
});

describe("sharing the agenda", () => {
  it("counts every change up, and joins back what it sends", () => {
    saveAgenda({ ...make(), videos: [{ id: "v", name: "how.mp4" }] });
    updateAgenda((a) => step(a, 1));
    const a = local();
    expect(a.at).toBe(2);
    expect(planOf(a)).not.toContain("how.mp4");
    expect(joinShared(planOf(a), liveOf(a), a)).toEqual(a);
    expect(joinShared(planOf(a), liveOf(a))!.videos).toEqual([]);
  });

  it("keeps a section's own video on this laptop when another device changes the agenda", () => {
    const a = make();
    a.items[0].video = { id: "own", name: "own.mp4" };
    const other = joinShared(planOf(a), liveOf(a))!;
    expect(other.items[0].video).toBeUndefined();
    const back = joinShared(planOf({ ...other, title: "New" }), { ...liveOf(other), at: 5 }, a)!;
    expect(back.title).toBe("New");
    expect(back.items[0].video).toEqual({ id: "own", name: "own.mp4" });
  });

  it("knows when it is behind", () => {
    const a: Agenda = { ...make(), at: 4, tag: "x" };
    expect(isBehind(null, liveOf(a))).toBe(true);
    expect(isBehind(a, liveOf(a))).toBe(false);
    expect(isBehind(a, { ...liveOf(a), tag: "y" })).toBe(true);
    expect(isBehind(a, { ...liveOf(a), at: 3 })).toBe(false);
  });

  it("sends a press at once, and the running order only when it changed", async () => {
    saveAgenda(make());
    render(<AgendaHost />);
    await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0][0].plan).toBeDefined();
    act(() => updateAgenda((a) => step(a, 1)));
    await settle();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1][0].plan).toBeUndefined();
    expect(server.live!.pos.phase).toBe("middle");
    await settle(5000);
    expect(save).toHaveBeenCalledTimes(2);
  });

  it("without internet keeps working here, then sends only the latest", async () => {
    saveAgenda(make());
    const view = render(<AgendaHost />);
    await settle();
    let back = () => {};
    save.mockImplementationOnce((a) => new Promise((r) => (back = () => r(accept(a)))));
    act(() => updateAgenda((a) => step(a, 1)));
    await settle();
    for (let i = 0; i < 4; i++) act(() => updateAgenda((a) => step(a, 1)));
    await settle(10_000);
    expect(local().pos).toEqual({ id: local().items[1].id, phase: "end" });
    expect(save).toHaveBeenCalledTimes(2);
    back();
    await settle();
    view.rerender(<AgendaHost />);
    await settle();
    expect(save).toHaveBeenCalledTimes(3);
    expect(server.live!.at).toBe(local().at);
  });

  it("tries again after an error", async () => {
    saveAgenda(make());
    save.mockRejectedValueOnce(new Error("down"));
    render(<AgendaHost />);
    await settle();
    expect(server.live).toBeNull();
    await settle(3100);
    await settle();
    expect(server.live!.at).toBe(1);
  });

  it("takes over a newer change from another admin, and never sends an old one", async () => {
    const theirs = goTo({ ...make(), at: 9, tag: "t" }, "none");
    server.plan = planOf(theirs);
    server.live = liveOf(theirs);
    adoptAgenda({ ...make(), at: 3, tag: "old" });
    render(<AgendaHost />);
    await settle(1000);
    expect(local().tag).toBe("t");
    expect(save).not.toHaveBeenCalled();
  });

  it("with a dead live connection, a press still reaches the server by a plain request", async () => {
    saveAgenda(make());
    render(<AgendaHost />);
    await settle();
    save.mockImplementation(() => new Promise(() => {})); // never answers
    plain.mutation.mockImplementation(async (_: unknown, a: { live: Live; plan?: string }) => accept(a));
    act(() => updateAgenda((a) => step(a, 1)));
    await settle(2100);
    expect(server.live!.pos.phase).toBe("middle");
    expect(plain.setAuth).toHaveBeenCalledWith("token");
    const calls = plain.mutation.mock.calls.length;
    await settle(8000);
    expect(plain.mutation.mock.calls.length).toBe(calls); // once is enough
  });

  it("with a dead live connection, still takes in what another admin did", async () => {
    saveAgenda(make());
    render(<AgendaHost />);
    await settle();
    const mine = local();
    const theirs = { ...step(mine, 1), at: mine.at + 5, tag: "t" };
    // The live connection keeps showing the old answer; only a plain request knows
    plain.query.mockImplementation(async (q: string) => (q === "plan" ? planOf(theirs) : liveOf(theirs)));
    await settle(2100);
    expect(local().tag).toBe("t");
    expect(local().pos.phase).toBe("middle");
  });
});
