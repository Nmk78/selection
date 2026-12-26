"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Crown, Loader2, Mail, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Doc, Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ConfirmDialog, EmptyHint, ErrorNote, SectionHeader, SkeletonRows, focusRing, serverMessage } from "./shared";

type Faculty = FunctionReturnType<typeof api.faculties.list>[number];
type Admin = FunctionReturnType<typeof api.users.getAdmins>[number];

/** Which faculties someone manages: one button each, on or off */
function FacultyPicker({ faculties, value, onChange, disabled, label }: { faculties: Faculty[]; value: string[]; onChange: (ids: Id<"faculties">[]) => void; disabled?: boolean; label: string }) {
  return (
    <div className="flex flex-wrap gap-1.5" role="group" aria-label={label}>
      {faculties.map((f) => {
        const on = value.includes(f._id);
        return (
          <button
            key={f._id}
            type="button"
            title={f.name}
            aria-pressed={on}
            disabled={disabled}
            onClick={() => onChange(faculties.filter((x) => (x._id === f._id ? !on : value.includes(x._id))).map((x) => x._id))}
            className={cn(
              focusRing,
              "h-11 rounded-md border px-3 text-sm font-medium transition-colors disabled:opacity-60 sm:h-9",
              on ? "border-transparent bg-candidate-male-600 text-white" : "border-gray-200 text-gray-700 hover:border-candidate-male-300"
            )}
          >
            {f.short}
          </button>
        );
      })}
    </div>
  );
}

// Owner only: who can open the dashboard, and for which faculties.
export default function InviteManager() {
  const [email, setEmail] = useState("");
  const [chosen, setChosen] = useState<Id<"faculties">[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [toDelete, setToDelete] = useState<Doc<"invites"> | null>(null);
  const [toRemove, setToRemove] = useState<Admin | null>(null);

  const faculties = useQuery(api.faculties.list);
  const admins = useQuery(api.users.getAdmins);
  const invites = useQuery(api.users.getInvites);
  const createInvite = useMutation(api.users.createInvite);
  const deleteInvite = useMutation(api.users.deleteInvite);
  const setAccess = useMutation(api.users.setAccess);

  const shortOf = (ids?: string[]) => (faculties ?? []).filter((f) => ids?.includes(f._id)).map((f) => f.short).join(", ") || "No faculty";

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email || chosen.length === 0) return;
    setError(null);
    setIsLoading(true);
    try {
      const { invited } = await createInvite({ email, facultyIds: chosen });
      toast({
        title: invited ? "Invite created" : "Access given",
        description: `${email} ${invited ? "can now sign in as" : "is now"} an admin of ${shortOf(chosen)}.`,
      });
      setEmail("");
      setChosen([]);
    } catch (err) {
      setError(serverMessage(err, "Couldn't create the invite."));
    } finally {
      setIsLoading(false);
    }
  };

  const change = async (admin: Admin, ids: Id<"faculties">[]) => {
    // Taking the last one away removes the admin, so that asks first
    if (ids.length === 0) return setToRemove(admin);
    setError(null);
    setSaving(admin._id);
    try {
      await setAccess({ userId: admin._id, facultyIds: ids });
      toast({ title: "Access changed", description: `${admin.email ?? admin.name}: ${shortOf(ids)}` });
    } catch (err) {
      setError(serverMessage(err));
    } finally {
      setSaving(null);
    }
  };

  const pending = invites?.filter((i) => !i.used) ?? [];

  return (
    <div className="space-y-5">
      <SectionHeader
        icon={ShieldCheck}
        title="Admins"
        description="An admin sees and runs only the events of their faculties. Only you, the owner, can invite or change admins."
      />

      <form onSubmit={handleCreateInvite} className="space-y-3 rounded-lg border border-gray-200 p-4">
        <div className="space-y-1.5">
          <label htmlFor="invite-email" className="text-sm font-medium text-gray-900">
            Google email
          </label>
          <div className="relative sm:max-w-sm">
            <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <Input
              id="invite-email"
              type="email"
              placeholder="name@gmail.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-11 border-gray-200 pl-9 sm:h-10"
              disabled={isLoading}
              required
            />
          </div>
        </div>
        <div className="space-y-1.5">
          <p className="text-sm font-medium text-gray-900">Faculty</p>
          <FacultyPicker label="Faculties for the new admin" faculties={faculties ?? []} value={chosen} onChange={setChosen} disabled={isLoading} />
        </div>
        <Button type="submit" className="h-11 w-full sm:h-10 sm:w-auto" disabled={isLoading || !email || chosen.length === 0}>
          {isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
          Invite admin
        </Button>
      </form>
      {error && <ErrorNote>{error}</ErrorNote>}

      {admins === undefined || invites === undefined || faculties === undefined ? (
        <SkeletonRows rows={3} />
      ) : (
        <div className="space-y-4">
          {pending.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-gray-900">Waiting to sign in <span className="font-normal text-gray-500">· {pending.length}</span></h3>
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
                {pending.map((invite) => (
                  <li key={invite._id} className="flex min-h-12 items-center gap-2 py-1 pl-3 pr-1 text-sm">
                    <span className="min-w-0 flex-1 truncate text-gray-900">{invite.email}</span>
                    <span className="shrink-0 text-xs text-gray-500">{shortOf(invite.facultyIds)}</span>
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
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-gray-900">Can open the dashboard <span className="font-normal text-gray-500">· {admins.length}</span></h3>
            {admins.length <= 1 && <EmptyHint title="Only you" description="Invite an admin above so someone can run their faculty's event." className="py-6" />}
            <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
              {admins.map((a) => (
                <li key={a._id} className="flex flex-col gap-2 px-3 py-2.5 text-sm sm:flex-row sm:items-center">
                  <span className="min-w-0 flex-1 truncate text-gray-900">{a.email ?? a.name}</span>
                  {a.isOwner ? (
                    <span className="flex items-center gap-1.5 text-sm font-medium text-candidate-male-700">
                      <Crown className="h-4 w-4" aria-hidden />
                      Owner
                    </span>
                  ) : (
                    <span className="flex items-center justify-between gap-2">
                      <FacultyPicker label={`Faculties for ${a.email ?? a.name}`} faculties={faculties} value={a.facultyIds} onChange={(ids) => void change(a, ids)} disabled={saving === a._id} />
                      <Button variant="ghost" className="h-11 text-red-600 hover:bg-red-50 hover:text-red-700 sm:h-9" onClick={() => setToRemove(a)}>
                        Remove
                      </Button>
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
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
      <ConfirmDialog
        open={!!toRemove}
        onOpenChange={(o) => !o && setToRemove(null)}
        destructive
        title="Remove this admin?"
        confirmLabel="Remove admin"
        onConfirm={async () => {
          if (!toRemove) return;
          await setAccess({ userId: toRemove._id, facultyIds: [] });
          toast({ title: "Admin removed", description: toRemove.email });
        }}
        description={<p>{toRemove?.email ?? toRemove?.name} loses access to the dashboard straight away. Their past work stays.</p>}
      />
    </div>
  );
}
