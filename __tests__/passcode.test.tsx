import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PasscodeProvider, useAskPasscode } from "@/components/admin/Passcode";

const kept = new Map<string, string>();
vi.stubGlobal("localStorage", {
  getItem: (k: string) => kept.get(k) ?? null,
  setItem: (k: string, v: string) => void kept.set(k, v),
  removeItem: (k: string) => void kept.delete(k),
});
const show = vi.fn();
function Btn() {
  const ask = useAskPasscode();
  return <button onClick={() => ask("the results", show)}>Show results</button>;
}
const open = () => fireEvent.click(screen.getByText("Show results"));
const type = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const set = async () => {
  open();
  type("New passcode", "2468");
  type("Passcode again", "2468");
  fireEvent.click(screen.getByText("Save and show"));
  await waitFor(() => expect(show).toHaveBeenCalledTimes(1));
};

beforeEach(() => {
  kept.clear();
  show.mockReset();
  render(<PasscodeProvider><Btn /></PasscodeProvider>);
});

describe("admin passcode", () => {
  it("shows nothing until a passcode is set twice the same", async () => {
    open();
    expect(show).not.toHaveBeenCalled();
    type("New passcode", "2468");
    type("Passcode again", "2469");
    fireEvent.click(screen.getByText("Save and show"));
    await screen.findByText(/aren't the same/);
    expect(show).not.toHaveBeenCalled();
    expect(kept.size).toBe(0);
  });
  it("asks every time, refuses a wrong one, and never stores the passcode itself", async () => {
    await set();
    expect([...kept.values()].join()).not.toContain("2468");
    open();
    expect(show).toHaveBeenCalledTimes(1);
    type("Passcode", "1111");
    fireEvent.click(screen.getByText("Show"));
    await screen.findByText(/Wrong passcode/);
    expect(show).toHaveBeenCalledTimes(1);
    type("Passcode", "2468");
    fireEvent.click(screen.getByText("Show"));
    await waitFor(() => expect(show).toHaveBeenCalledTimes(2));
  });
  it("makes you wait after five wrong tries", async () => {
    await set();
    open();
    for (let i = 0; i < 5; i++) {
      type("Passcode", `wrong${i}`);
      fireEvent.click(screen.getByText("Show"));
      await waitFor(() => expect((screen.getByLabelText("Passcode") as HTMLInputElement).value).toBe(""));
    }
    await screen.findByText(/Too many wrong tries/);
    expect(screen.getByLabelText("Passcode")).toBeDisabled();
    expect(show).toHaveBeenCalledTimes(1);
  });
});
