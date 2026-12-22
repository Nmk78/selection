"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { ChevronDown, ChevronUp, Megaphone, Pencil, Plus, Trash2 } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { cn } from "@/lib/utils";
import { ConfirmDialog, Dot, EmptyHint, ErrorNote, SectionHeader, SkeletonRows, serverMessage } from "./shared";

interface Announcement {
  _id: Id<"announcements">;
  message: string;
  type: "info" | "important" | "warning" | "success";
  active: boolean;
  createdAt: number;
  updatedAt: number;
}

const typeDot: Record<Announcement["type"], string> = {
  important: "bg-red-500",
  warning: "bg-amber-500",
  success: "bg-green-500",
  info: "bg-candidate-male-500",
};

interface AnnouncementsManagerProps {
  onEdit?: (announcement: Announcement) => void;
  onCreate?: () => void;
}

export default function AnnouncementsManager({ onEdit, onCreate }: AnnouncementsManagerProps) {
  const [expandedHistory, setExpandedHistory] = useState<Id<"announcements"> | null>(null);
  const [toDelete, setToDelete] = useState<Announcement | null>(null);
  const [toHide, setToHide] = useState<Announcement | null>(null);
  const [error, setError] = useState<string | null>(null);

  const announcements = useQuery(api.announcements.getAll);
  const deleteAnnouncement = useMutation(api.announcements.remove);
  const updateAnnouncement = useMutation(api.announcements.update);

  const history = useQuery(
    api.announcements.getHistory,
    expandedHistory ? { announcementId: expandedHistory } : "skip"
  );

  const activate = async (id: Id<"announcements">) => {
    setError(null);
    try {
      await updateAnnouncement({ id, active: true });
      toast({ title: "Announcement shown", description: "It's on the site banner now." });
    } catch (err) {
      setError(serverMessage(err, "Couldn't update the announcement."));
    }
  };

  const liveCount = announcements?.filter((a) => a.active).length ?? 0;

  return (
    <div className="space-y-5">
      <SectionHeader
        icon={Megaphone}
        title="Announcements"
        description={
          announcements === undefined
            ? "Messages shown in the banner at the top of the site."
            : liveCount === 0
              ? "Nothing is on the site banner right now."
              : `${liveCount} showing on the site banner now.`
        }
      >
        {onCreate && (
          <Button onClick={onCreate} className="h-11 sm:h-10">
            <Plus className="h-4 w-4" />
            New announcement
          </Button>
        )}
      </SectionHeader>

      {error && <ErrorNote>{error}</ErrorNote>}

      {announcements === undefined ? (
        <SkeletonRows rows={3} className="[&>div]:h-24" />
      ) : announcements.length === 0 ? (
        <EmptyHint
          title="No announcements yet"
          description="Post one to show a message to everyone at the top of the site, e.g. when voting opens."
        >
          {onCreate && (
            <Button variant="outline" className="h-11 sm:h-10" onClick={onCreate}>
              <Plus className="h-4 w-4" />
              New announcement
            </Button>
          )}
        </EmptyHint>
      ) : (
        <ul className="space-y-2">
          {announcements.map((announcement) => (
            <li
              key={announcement._id}
              className={cn(
                "rounded-lg border bg-white",
                announcement.active ? "border-candidate-male-200 shadow-sm shadow-candidate-male-50" : "border-gray-200"
              )}
            >
              <div className="p-3 sm:p-4">
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-gray-500">
                  <span className="inline-flex items-center gap-1.5">
                    <Dot className={typeDot[announcement.type] ?? "bg-gray-400"} />
                    {announcement.type ? announcement.type.charAt(0).toUpperCase() + announcement.type.slice(1) : "Info"}
                  </span>
                  <span className={cn(announcement.active ? "font-medium text-green-700" : "")}>
                    {announcement.active ? "On the site now" : "Hidden"}
                  </span>
                  <span>Updated {new Date(announcement.updatedAt).toLocaleString()}</span>
                </div>
                <p
                  className={cn(
                    "mt-1.5 whitespace-pre-line break-words text-sm",
                    announcement.active ? "text-gray-900" : "text-gray-500"
                  )}
                >
                  {announcement.message}
                </p>
              </div>
              <div className="flex items-center justify-between gap-2 border-t border-gray-100 px-1 sm:px-2">
                <label className="flex h-11 cursor-pointer items-center gap-2 px-2 text-sm text-gray-700">
                  <Switch
                    checked={announcement.active}
                    onCheckedChange={(on) => (on ? activate(announcement._id) : setToHide(announcement))}
                    aria-label={announcement.active ? "Hide from site" : "Show on site"}
                  />
                  {announcement.active ? "Shown" : "Hidden"}
                </label>
                <div className="flex">
                  <Button
                    variant="ghost"
                    className="h-11 px-2 text-gray-500 hover:bg-candidate-male-50 hover:text-candidate-male-700 sm:px-3"
                    onClick={() => setExpandedHistory(expandedHistory === announcement._id ? null : announcement._id)}
                    aria-expanded={expandedHistory === announcement._id}
                  >
                    History
                    {expandedHistory === announcement._id ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 text-gray-500 hover:bg-candidate-male-50 hover:text-candidate-male-700"
                    onClick={() => onEdit?.(announcement)}
                    aria-label="Edit announcement"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-11 w-11 text-red-600 hover:bg-red-50 hover:text-red-700"
                    onClick={() => setToDelete(announcement)}
                    aria-label="Delete announcement"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>
              {expandedHistory === announcement._id && (
                <div className="border-t border-gray-100 px-3 py-3 sm:px-4">
                  <p className="mb-2 text-xs font-medium text-gray-500">Shown / hidden history</p>
                  {history === undefined ? (
                    <SkeletonRows rows={2} className="[&>div]:h-6" />
                  ) : history.length === 0 ? (
                    <p className="text-xs text-gray-500">No changes recorded yet.</p>
                  ) : (
                    <div className="max-h-48 divide-y divide-gray-100 overflow-y-auto">
                      {history.map((entry) => (
                        <div key={entry._id} className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-0.5 py-1.5 text-xs">
                          <div className="flex min-w-0 flex-1 items-center gap-2">
                            <span className="inline-flex shrink-0 items-center gap-1.5 text-gray-900">
                              <Dot className={entry.action === "activated" ? "bg-green-500" : "bg-gray-300"} />
                              {entry.action === "activated" ? "Shown" : "Hidden"}
                            </span>
                            <span className="truncate text-gray-500">by {entry.userName}</span>
                          </div>
                          <span className="shrink-0 tabular-nums text-gray-400">{new Date(entry.timestamp).toLocaleString()}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmDialog
        open={!!toHide}
        onOpenChange={(o) => !o && setToHide(null)}
        title="Hide this announcement?"
        confirmLabel="Hide"
        onConfirm={async () => {
          if (!toHide) return;
          await updateAnnouncement({ id: toHide._id, active: false });
          toast({ title: "Announcement hidden" });
        }}
        description={<p>It disappears from the site banner straight away. You can show it again later.</p>}
      />

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        destructive
        title="Delete this announcement?"
        confirmLabel="Delete"
        onConfirm={async () => {
          if (!toDelete) return;
          await deleteAnnouncement({ id: toDelete._id });
          toast({ title: "Announcement deleted" });
        }}
        description={
          <>
            <p className="line-clamp-3 rounded-md border border-gray-200 px-3 py-2 text-gray-700">{toDelete?.message}</p>
            <p>
              {toDelete?.active ? "It is on the site now and will disappear. " : ""}
              The message and its history are removed. This can&apos;t be undone.
            </p>
          </>
        }
      />
    </div>
  );
}
