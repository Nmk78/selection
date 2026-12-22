"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ArrowDown, ArrowUp, Loader2, MessageCircleHeart, Pencil, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Doc, Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ConfirmDialog, EmptyHint, ErrorNote, SectionHeader, SkeletonRows, serverMessage } from "./shared";

type Preset = Doc<"cheerPresets"> & { uses: number };

const iconBtn = "h-11 w-11 shrink-0 text-gray-500 hover:bg-candidate-male-50 hover:text-candidate-male-700 sm:h-9 sm:w-9";

// Admin list of the preset cheers visitors can send. Turning one off hides it
// and its cheers; deleting removes it and every cheer sent with it.
export default function CheerPresetManager() {
  const presets = useQuery(api.cheers.listPresetsAdmin);
  const create = useMutation(api.cheers.createPreset);
  const update = useMutation(api.cheers.updatePreset);
  const move = useMutation(api.cheers.movePreset);
  const remove = useMutation(api.cheers.deletePreset);
  const seed = useMutation(api.cheers.seedDefaultPresets);

  const [text, setText] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Id<"cheerPresets"> | null>(null);
  const [editText, setEditText] = useState("");
  const [toDelete, setToDelete] = useState<Preset | null>(null);
  const [toHide, setToHide] = useState<Preset | null>(null);

  const run = async (key: string, fn: () => Promise<unknown>, done?: string) => {
    setBusy(key);
    setError(null);
    try {
      await fn();
      if (done) toast({ title: done });
      return true;
    } catch (e) {
      setError(serverMessage(e, "Couldn't save. Try again."));
      return false;
    } finally {
      setBusy(null);
    }
  };

  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (await run("add", () => create({ text }), "Cheer added")) setText("");
  };

  const saveEdit = async (id: Id<"cheerPresets">) => {
    if (await run(id, () => update({ id, text: editText }), "Cheer updated")) setEditing(null);
  };

  const activeCount = presets?.filter((p) => p.active).length ?? 0;

  return (
    <div className="space-y-5">
      <SectionHeader
        icon={MessageCircleHeart}
        title="Cheers"
        description={
          presets === undefined
            ? "Visitors send these phrases to candidates. Nobody can type their own."
            : `${presets.length} phrases, ${activeCount} shown to visitors. Nobody can type their own.`
        }
      />

      <form onSubmit={add} className="flex flex-col gap-2 sm:flex-row">
        <Input
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="New cheer, e.g. ကံကောင်းပါစေ 🍀"
          maxLength={80}
          aria-label="New cheer"
          className="h-11 border-gray-200 sm:h-10 sm:max-w-md"
        />
        <Button type="submit" className="h-11 sm:h-10" disabled={!!busy || !text.trim()}>
          {busy === "add" && <Loader2 className="h-4 w-4 animate-spin" />}
          Add cheer
        </Button>
      </form>
      {error && <ErrorNote>{error}</ErrorNote>}

      {presets === undefined ? (
        <SkeletonRows rows={4} />
      ) : presets.length === 0 ? (
        <EmptyHint
          title="No cheers yet"
          description="Write your own above, or start with the six starter cheers and edit them."
        >
          <Button
            variant="outline"
            className="h-11 sm:h-10"
            disabled={!!busy}
            onClick={() => run("seed", () => seed({}), "Starter cheers added")}
          >
            {busy === "seed" && <Loader2 className="h-4 w-4 animate-spin" />}
            Add the 6 starter cheers
          </Button>
        </EmptyHint>
      ) : (
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
          {presets.map((p, i) => (
            <li key={p._id} className="px-3 py-2">
              {editing === p._id ? (
                <form
                  className="flex flex-col gap-2 py-1 sm:flex-row"
                  onSubmit={(e) => {
                    e.preventDefault();
                    saveEdit(p._id);
                  }}
                >
                  <Input
                    value={editText}
                    onChange={(e) => setEditText(e.target.value)}
                    maxLength={80}
                    autoFocus
                    aria-label="Edit cheer"
                    className="h-11 border-gray-200 sm:h-9"
                  />
                  <div className="flex gap-2">
                    <Button type="submit" variant="outline" className="h-11 flex-1 sm:h-9" disabled={!!busy || !editText.trim()}>
                      Save
                    </Button>
                    <Button type="button" variant="ghost" className="h-11 flex-1 sm:h-9" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                  </div>
                </form>
              ) : (
                <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-2">
                  <div className="min-w-0 flex-1 py-1">
                    <p className={cn("break-words text-sm", p.active ? "text-gray-900" : "text-gray-400 line-through")}>
                      {p.text}
                    </p>
                    <p className="text-xs text-gray-500">
                      <span className={p.active ? "font-medium text-candidate-male-700" : undefined}>{p.uses} sent</span>{!p.active && " · hidden"}
                    </p>
                  </div>
                  <div className="-ml-2 flex items-center sm:ml-0">
                    <label className="flex h-11 cursor-pointer items-center gap-2 px-2 text-xs text-gray-500 sm:h-9">
                      <Switch
                        checked={p.active}
                        disabled={!!busy}
                        onCheckedChange={(active) =>
                          active ? run(p._id, () => update({ id: p._id, active: true }), "Cheer shown") : setToHide(p)
                        }
                        aria-label={p.active ? "Hide this cheer" : "Show this cheer"}
                      />
                      <span className="sm:hidden">{p.active ? "Shown" : "Hidden"}</span>
                    </label>
                    <span className="flex-1 sm:hidden" />
                    <Button variant="ghost" size="icon" className={iconBtn} disabled={!!busy || i === 0} onClick={() => run(p._id, () => move({ id: p._id, direction: "up" }))} aria-label="Move up">
                      <ArrowUp />
                    </Button>
                    <Button variant="ghost" size="icon" className={iconBtn} disabled={!!busy || i === presets.length - 1} onClick={() => run(p._id, () => move({ id: p._id, direction: "down" }))} aria-label="Move down">
                      <ArrowDown />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={iconBtn}
                      disabled={!!busy}
                      onClick={() => {
                        setEditing(p._id);
                        setEditText(p.text);
                      }}
                      aria-label="Edit"
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className={cn(iconBtn, "text-red-600 hover:bg-red-50 hover:text-red-700")}
                      disabled={!!busy}
                      onClick={() => setToDelete(p)}
                      aria-label="Delete"
                    >
                      {busy === p._id ? <Loader2 className="animate-spin" /> : <Trash2 />}
                    </Button>
                  </div>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        destructive
        title={`Delete "${toDelete?.text ?? ""}"?`}
        confirmLabel="Delete cheer"
        onConfirm={async () => {
          if (!toDelete) return;
          await remove({ id: toDelete._id });
          toast({ title: "Cheer deleted" });
        }}
        description={
          toDelete && toDelete.uses > 0 ? (
            <>
              <p>
                This also deletes the {toDelete.uses} {toDelete.uses === 1 ? "cheer" : "cheers"} people sent with it.
              </p>
              <p>To keep them, turn the cheer off instead.</p>
            </>
          ) : (
            <p>Nobody has sent it yet, so nothing else is lost.</p>
          )
        }
      />

      <ConfirmDialog
        open={!!toHide}
        onOpenChange={(o) => !o && setToHide(null)}
        title={`Hide "${toHide?.text ?? ""}"?`}
        confirmLabel="Hide cheer"
        onConfirm={async () => {
          if (!toHide) return;
          await update({ id: toHide._id, active: false });
          toast({ title: "Cheer hidden" });
        }}
        description={
          <p>
            Visitors can no longer send it
            {toHide && toHide.uses > 0
              ? `, and the ${toHide.uses} ${toHide.uses === 1 ? "cheer" : "cheers"} already sent with it are hidden`
              : ""}
            . Turn it back on any time to show them again.
          </p>
        }
      />
    </div>
  );
}
