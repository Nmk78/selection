"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { Check, Loader2, Mail, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Doc } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { ConfirmDialog, EmptyHint, ErrorNote, SectionHeader, SkeletonRows, serverMessage } from "./shared";

// Who may sign in as an admin. An invite is used up when that person signs in.
export default function InviteManager() {
  const [email, setEmail] = useState("");
  const [role] = useState<"admin" | "user">("admin");
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Doc<"invites"> | null>(null);

  const invites = useQuery(api.users.getInvites);
  const createInvite = useMutation(api.users.createInvite);
  const deleteInvite = useMutation(api.users.deleteInvite);

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    setError(null);
    setIsLoading(true);
    try {
      await createInvite({ email, role });
      toast({ title: "Invite created", description: `${email} can now sign in as an admin.` });
      setEmail("");
    } catch (err) {
      setError(serverMessage(err, "Couldn't create the invite."));
    } finally {
      setIsLoading(false);
    }
  };

  const pending = invites?.filter((i) => !i.used) ?? [];
  const used = invites?.filter((i) => i.used) ?? [];

  return (
    <div className="space-y-5">
      <SectionHeader
        icon={ShieldCheck}
        title="Admins"
        description="Invite someone by the email they sign in with. They become an admin on first sign-in."
      />

      <form onSubmit={handleCreateInvite} className="space-y-2">
        <div className="flex flex-col gap-2 sm:flex-row">
          <div className="relative flex-1 sm:max-w-sm">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              type="email"
              placeholder="name@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 border-gray-200 pl-9 sm:h-10"
              disabled={isLoading}
              aria-label="Email to invite"
              required
            />
          </div>
          <Button type="submit" className="h-11 sm:h-10" disabled={isLoading || !email}>
            {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            Invite admin
          </Button>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </form>

      {invites === undefined ? (
        <SkeletonRows rows={3} />
      ) : invites.length === 0 ? (
        <EmptyHint title="No invites yet" description="Invite another organiser above so someone else can run the night with you." />
      ) : (
        <div className="space-y-4">
          {pending.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-gray-900">Waiting to sign in <span className="font-normal text-gray-500">· {pending.length}</span></h3>
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                {pending.map((invite) => (
                  <li key={invite._id} className="flex min-h-12 items-center justify-between gap-2 py-1 pl-3 pr-1 text-sm">
                    <span className="min-w-0 truncate text-gray-900">{invite.email}</span>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 shrink-0 text-red-600 hover:bg-red-50 hover:text-red-700 sm:h-9 sm:w-9"
                      onClick={() => setToDelete(invite)}
                      aria-label={`Cancel invite for ${invite.email}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {used.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-gray-900">Signed in <span className="font-normal text-gray-500">· {used.length}</span></h3>
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                {used.map((invite) => (
                  <li key={invite._id} className="flex min-h-12 items-center gap-2 px-3 py-2 text-sm">
                    <Check className="h-4 w-4 shrink-0 text-green-600" />
                    <span className="min-w-0 truncate text-gray-900">{invite.email}</span>
                    <span className="ml-auto shrink-0 text-xs text-gray-500">{invite.role}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        destructive
        title="Cancel this invite?"
        confirmLabel="Cancel invite"
        onConfirm={async () => {
          if (!toDelete) return;
          await deleteInvite({ inviteId: toDelete._id });
          toast({ title: "Invite cancelled", description: toDelete.email });
        }}
        description={<p>{toDelete?.email} won&apos;t be able to sign in as an admin. You can invite them again later.</p>}
      />
    </div>
  );
}
