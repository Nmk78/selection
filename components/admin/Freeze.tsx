"use client";

import { useState } from "react";
import { useMutation } from "convex/react";
import { Lock, LockOpen } from "lucide-react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { ConfirmDialog } from "./shared";

/** Owner only: freeze an event, or unfreeze it with a reason */
export function FreezeButton({ room }: { room: { _id: Id<"metadata">; title: string; frozen: boolean } }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const freeze = useMutation(api.freeze.freeze);
  const unfreeze = useMutation(api.freeze.unfreeze);
  // Kept while the dialog closes, so its words don't change on the way out
  const [thaw, setThaw] = useState(room.frozen);
  return (
    <>
      <Button
        variant="outline"
        className="h-11 sm:h-9"
        onClick={() => {
          setThaw(room.frozen);
          setReason("");
          setOpen(true);
        }}
      >
        {room.frozen ? <LockOpen className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
        {room.frozen ? "Unfreeze" : "Freeze"}
      </Button>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        destructive={thaw}
        title={thaw ? `Unfreeze "${room.title}"?` : `Freeze "${room.title}"?`}
        confirmLabel={thaw ? "Unfreeze" : "Freeze"}
        onConfirm={async () => {
          if (thaw) await unfreeze({ id: room._id, reason });
          else await freeze({ id: room._id });
          toast({ title: thaw ? "Event unfrozen" : "Event frozen", description: room.title });
        }}
        description={
          thaw ? (
            <>
              <p>Its admins can change it again, including the result. Freeze it again when you are done.</p>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-gray-900">Reason (kept in Activity)</span>
                <Input value={reason} onChange={(e) => setReason(e.target.value)} className="h-11 border-gray-200 sm:h-10" />
              </label>
            </>
          ) : (
            <p>Voting and judging stop, and nothing in it can change until you unfreeze it. Its scores are kept as they are now.</p>
          )
        }
      />
    </>
  );
}

/** At the top of the dashboard while the chosen event is frozen */
export function FrozenNote({ room, isOwner }: { room: { _id: Id<"metadata">; title: string; frozen: boolean }; isOwner: boolean }) {
  if (!room.frozen) return null;
  return (
    <div role="status" className="mb-6 flex flex-col gap-3 rounded-lg border border-candidate-male-200 bg-candidate-male-50 px-4 py-3 sm:flex-row sm:items-center">
      <Lock className="hidden h-5 w-5 shrink-0 text-candidate-male-700 sm:block" aria-hidden />
      <div className="flex-1 text-sm">
        <p className="font-semibold text-gray-900">This event is frozen</p>
        <p className="mt-0.5 text-gray-700">You can look at everything, but nothing in it can change.{!isOwner && " Only the owner can unfreeze it."}</p>
      </div>
      {isOwner && <FreezeButton room={room} />}
    </div>
  );
}
