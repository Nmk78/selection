import { describe, expect, it } from "vitest";
import { command, goTo, moveItem, moveSlide, newAgenda, newItem, parseAgenda, readAgendaFile, slideAt, step, toggleBoard, withItems, writeAgendaFile, type Agenda } from "@/lib/agenda";

const make = () =>
  newAgenda("Event", [
    newItem({ title: "Opening", middle: "agenda" }),
    newItem({ title: "Song" }),
    newItem({ title: "Round", middle: "candidates", group: "finalists", seconds: 5 }),
    newItem({ title: "Dance" }),
  ]);
const at = (a: Agenda) => `${a.items.find((i) => i.id === a.pos.id)!.title}:${a.pos.phase}`;

describe("agenda steps", () => {
  it("shows the board before and after every middle part", () => {
    let a = make();
    const seen = [at(a)];
    for (let n = step(a, 1); n !== a; n = step(a, 1)) seen.push(at((a = n)));
    expect(seen).toEqual([
      "Opening:start", "Song:start", "Song:middle", "Song:end", "Round:start", "Round:middle", "Round:end", "Dance:start", "Dance:middle", "Dance:end",
    ]);
  });

  it("interrupts with the board and carries on in the same middle", () => {
    const playing = goTo(make(), make().items[0].id);
    const song = step(step(playing, 1), 1);
    expect(at(song)).toBe("Song:middle");
    const board = toggleBoard(song);
    expect(at(board)).toBe("Song:end");
    expect(at(toggleBoard(board))).toBe("Song:middle");
    // No restart order was given, so the player just carries on
    expect(toggleBoard(board).command).toEqual(song.command);
  });

  it("keeps each round's place while the board is up, and plays again after a pause", () => {
    const a = make();
    const round = moveSlide(goTo(a, a.items[2].id, "middle"), a.items[2].id, 3);
    const back = toggleBoard(toggleBoard({ ...round, playing: false }));
    expect(back.slides[a.items[2].id]).toBe(3);
    expect(back.playing).toBe(true);
  });

  it("has no middle to open in an agenda-only section", () => {
    expect(at(toggleBoard(make()))).toBe("Opening:start");
  });

  it("moves sections without losing the current one", () => {
    const a = step(make(), 1);
    const m = moveItem(a, a.items[3].id, 0);
    expect(m.items.map((i) => i.title)).toEqual(["Dance", "Opening", "Song", "Round"]);
    expect(at(m)).toBe("Song:start");
  });

  it("hands over when the current section is removed or loses its middle", () => {
    const a = step(step(make(), 1), 1);
    expect(at(withItems(a, a.items.filter((i) => i.title !== "Song")))).toBe("Round:start");
    expect(at(withItems(a, a.items.map((i) => ({ ...i, middle: "agenda" as const }))))).toBe("Song:start");
  });

  it("numbers orders so each is followed once", () => {
    expect(command(command(make(), "skip"), "restart").command).toEqual({ n: 2, type: "restart" });
  });

  it("wraps candidates both ways", () => {
    expect([slideAt(0, 3), slideAt(4, 3), slideAt(-1, 3), slideAt(5, 0)]).toEqual([0, 1, 2, 0]);
  });
});

describe("agenda file", () => {
  it("reads sections, with the logo and video as the usual middle", () => {
    const { title, items } = readAgendaFile('\uFEFF{"title":"ကြိုဆိုပွဲ","sections":[{"title":" အဖေ ","by":"A"},{"title":"R","middle":"candidates","candidates":"finalists","seconds":0}]}');
    expect(title).toBe("ကြိုဆိုပွဲ");
    expect(items[0]).toMatchObject({ title: "အဖေ", by: "A", middle: "video" });
    expect(items[1]).toMatchObject({ middle: "candidates", group: "finalists", seconds: 0 });
  });

  it("lets a section show only the logo", () => {
    const [item] = readAgendaFile('[{"title":"Song","middle":"logo"}]').items;
    expect(item.middle).toBe("logo");
    const a = step(newAgenda("", [item]), 1);
    expect(a.pos.phase).toBe("middle");
    expect(step(a, 1).pos.phase).toBe("end");
  });

  it("says what is wrong and where", () => {
    expect(() => readAgendaFile("{oops")).toThrow(/valid JSON/);
    expect(() => readAgendaFile("null")).toThrow(/sections/);
    expect(() => readAgendaFile('{"sections":[]}')).toThrow(/sections/);
    expect(() => readAgendaFile('[{"title":"A"},{"by":"x"}]')).toThrow(/Section 2 has no "title"/);
    expect(() => readAgendaFile('[{"title":"A","middle":"dance"}]')).toThrow(/"A".*"middle"/);
    expect(() => readAgendaFile('[{"title":"A","middle":"candidates","candidates":"top5"}]')).toThrow(/"candidates"/);
  });

  it("saves a file it can read back", () => {
    const back = readAgendaFile(writeAgendaFile(make()));
    expect(back.items.map((i) => [i.title, i.middle])).toEqual(make().items.map((i) => [i.title, i.middle]));
    expect(back.items[2]).toMatchObject({ group: "finalists", seconds: 5 });
  });
});

describe("saved agenda", () => {
  it("survives broken or partial data", () => {
    expect(parseAgenda("{oops")).toBeNull();
    expect(parseAgenda('{"items":[]}')).toBeNull();
    expect(parseAgenda("{}")).toBeNull();
    const a = { ...step(step(make(), 1), 1), playing: false };
    expect(parseAgenda(JSON.stringify(a))).toEqual(a);
    expect(parseAgenda(JSON.stringify({ items: a.items, pos: { id: "gone", phase: "middle" } }))!.pos).toEqual({ id: a.items[0].id, phase: "start" });
  });
});
