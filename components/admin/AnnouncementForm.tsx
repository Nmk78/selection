"use client";

import { useState, useEffect } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { toast } from "@/hooks/use-toast";
import { Loader2 } from "lucide-react";
import { Id } from "@/convex/_generated/dataModel";
import { ErrorNote, serverMessage } from "./shared";

interface AnnouncementFormProps {
  closeModal: () => void;
  editingId?: Id<"announcements"> | null;
  initialData?: {
    message: string;
    type: "info" | "important" | "warning" | "success";
    active: boolean;
  } | null;
}

export default function AnnouncementForm({
  closeModal,
  editingId,
  initialData,
}: AnnouncementFormProps) {
  const [message, setMessage] = useState("");
  const [type, setType] = useState<"info" | "important" | "warning" | "success">("info");
  const [active, setActive] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const createAnnouncement = useMutation(api.announcements.create);
  const updateAnnouncement = useMutation(api.announcements.update);

  // Populate form when editing
  useEffect(() => {
    if (initialData) {
      setMessage(initialData.message);
      setType(initialData.type);
      setActive(initialData.active);
    } else {
      setMessage("");
      setType("info");
      setActive(true);
    }
  }, [initialData]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!message.trim()) {
      toast({
        title: "Validation Error",
        description: "Message cannot be empty.",
        variant: "destructive",
      });
      return;
    }

    setError(null);
    setIsLoading(true);
    try {
      if (editingId) {
        await updateAnnouncement({
          id: editingId,
          message: message.trim(),
          type,
          active,
        });
        toast({
          title: "Success",
          description: "Announcement updated successfully.",
        });
      } else {
        await createAnnouncement({
          message: message.trim(),
          type,
          active,
        });
        toast({
          title: "Success",
          description: "Announcement created successfully.",
        });
      }
      closeModal();
    } catch (error) {
      setError(serverMessage(error, "Couldn't save the announcement. Try again."));
    } finally {
      setIsLoading(false);
    }
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case "important":
        return "bg-red-500";
      case "warning":
        return "bg-amber-500";
      case "success":
        return "bg-green-500";
      default:
        return "bg-gray-400";
    }
  };

  return (
    <form onSubmit={handleSubmit} className="mx-auto max-w-2xl space-y-6">
      <div className="space-y-2">
        <Label htmlFor="message" className="text-sm font-normal text-gray-500">
          Message <span className="text-gray-400">*</span>
        </Label>
        <Textarea
          id="message"
          placeholder="Enter announcement message..."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          disabled={isLoading}
          rows={5}
          required
          className="w-full resize-none border-gray-200"
        />
        <p className="text-xs text-gray-400">
          {message.length} characters
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="type" className="text-sm font-normal text-gray-500">
            Type
          </Label>
          <select
            id="type"
            value={type}
            onChange={(e) =>
              setType(e.target.value as "info" | "important" | "warning" | "success")
            }
            disabled={isLoading}
            className="flex h-11 w-full rounded-md border border-gray-200 sm:h-10 bg-white px-3 py-2 text-sm text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
          >
            <option value="info">Info</option>
            <option value="important">Important</option>
            <option value="warning">Warning</option>
            <option value="success">Success</option>
          </select>
        </div>

        <div className="space-y-2">
          <Label htmlFor="active" className="text-sm font-normal text-gray-500">
            Show on site
          </Label>
          <div className="flex h-11 items-center gap-3 rounded-md border border-gray-200 px-3 sm:h-10">
            <Switch
              id="active"
              checked={active}
              onCheckedChange={setActive}
              disabled={isLoading}
            />
            <Label
              htmlFor="active"
              className="cursor-pointer text-sm font-normal text-gray-900"
            >
              {active ? "Shown in the banner" : "Hidden"}
            </Label>
          </div>
        </div>
      </div>

      {message && (
        <div className="space-y-2">
          <p className="text-xs text-gray-500">Preview:</p>
          <div className="rounded-md border border-gray-200 p-3">
            <p className="flex items-center gap-2 text-xs font-medium tracking-wide text-gray-500">
              <span aria-hidden className={`h-1.5 w-1.5 rounded-full ${getTypeColor(type)}`} />
              {type.toUpperCase()}
            </p>
            <p className="mt-1 whitespace-pre-line break-words text-sm text-gray-900">{message}</p>
          </div>
        </div>
      )}

      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="flex flex-col-reverse gap-2 border-t border-gray-200 pt-4 sm:flex-row sm:justify-end">
        <Button
          type="button"
          variant="outline"
          onClick={closeModal}
          disabled={isLoading}
          className="h-11 sm:h-10 sm:min-w-[100px]"
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={isLoading || !message.trim()}
          className="h-11 sm:h-10 sm:min-w-[120px]"
        >
          {isLoading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : editingId ? (
            "Save"
          ) : (
            "Post announcement"
          )}
        </Button>
      </div>
    </form>
  );
}
