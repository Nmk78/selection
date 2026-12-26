"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { Building2, Pencil, Plus } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { toast } from "@/hooks/use-toast";
import { AdminModal, ErrorNote, SectionHeader, SkeletonRows, serverMessage } from "./shared";

type Faculty = FunctionReturnType<typeof api.faculties.list>[number];

// Owner only: the faculties that run events.
export default function FacultyManager() {
  const faculties = useQuery(api.faculties.list);
  const [open, setOpen] = useState<Faculty | "new" | null>(null);
  return (
    <div className="space-y-5">
      <SectionHeader icon={Building2} title="Faculties" description="Each faculty can have one live event at a time. It shows on the home page once it has one.">
        <Button className="h-11 sm:h-10" onClick={() => setOpen("new")}>
          <Plus className="h-4 w-4" />
          Add faculty
        </Button>
      </SectionHeader>
      {faculties === undefined ? (
        <SkeletonRows rows={2} />
      ) : (
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
          {faculties.map((f) => (
            <li key={f._id} className="flex items-center gap-3 px-3 py-2.5 sm:px-4">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium text-gray-900">{f.short} · {f.name}</p>
                <p className="mt-0.5 text-xs text-gray-500">/f/{f.slug}{f.nameMy ? ` · ${f.nameMy}` : ""}</p>
              </div>
              <Button variant="ghost" className="h-11 text-gray-600 sm:h-9" onClick={() => setOpen(f)} aria-label={`Edit ${f.name}`}>
                <Pencil className="h-4 w-4" />
                Edit
              </Button>
            </li>
          ))}
        </ul>
      )}
      {open && (
        <AdminModal size="md" title={open === "new" ? "Add faculty" : "Edit faculty"} onClose={() => setOpen(null)}>
          <FacultyForm faculty={open === "new" ? undefined : open} onDone={() => setOpen(null)} />
        </AdminModal>
      )}
    </div>
  );
}

function FacultyForm({ faculty, onDone }: { faculty?: Faculty; onDone: () => void }) {
  const [form, setForm] = useState({ name: faculty?.name ?? "", nameMy: faculty?.nameMy ?? "", short: faculty?.short ?? "", slug: faculty?.slug ?? "" });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const create = useMutation(api.faculties.create);
  const update = useMutation(api.faculties.update);
  const field = (key: keyof typeof form, label: string, hint?: string, required = true) => (
    <div className="space-y-1.5">
      <label htmlFor={`faculty-${key}`} className="text-sm font-medium text-gray-900">{label}</label>
      <Input id={`faculty-${key}`} value={form[key]} required={required} disabled={busy} onChange={(e) => setForm({ ...form, [key]: e.target.value })} className="h-11 border-gray-200 sm:h-10" />
      {hint && <p className="text-xs text-gray-500">{hint}</p>}
    </div>
  );
  return (
    <form
      className="space-y-4"
      onSubmit={async (e) => {
        e.preventDefault();
        setBusy(true);
        setError(null);
        try {
          if (faculty) await update({ id: faculty._id, ...form });
          else await create(form);
          toast({ title: faculty ? "Faculty changed" : "Faculty added", description: form.name });
          onDone();
        } catch (err) {
          setError(serverMessage(err));
          setBusy(false);
        }
      }}
    >
      {field("name", "Name", "For example: Faculty of Engineering")}
      {field("nameMy", "Name in Myanmar", "Optional. Shown on the Myanmar site.", false)}
      {field("short", "Short name", "For the buttons on the home page, such as FCE")}
      {field("slug", "Link", `The address is /f/${form.slug || form.short.toLowerCase() || "…"}. An old address keeps working after a change.`, false)}
      {error && <ErrorNote>{error}</ErrorNote>}
      <Button type="submit" disabled={busy} className="h-11 w-full sm:h-10 sm:w-auto">{faculty ? "Save" : "Add faculty"}</Button>
    </form>
  );
}
