"use client";

import { useCallback, useRef, useState } from "react";
import CandidateForm from "./CandidateForm";
import { AdminModal, ConfirmDialog } from "./shared";

// Add / edit candidate window. Closing with unsaved changes asks first, since
// a slip of the Escape key would otherwise lose typed details and uploads.
export default function CandidateDialog({
  candidateId,
  onClose,
}: {
  candidateId?: string | null;
  onClose: () => void;
}) {
  const dirty = useRef(false);
  const [askDiscard, setAskDiscard] = useState(false);

  const setDirty = useCallback((d: boolean) => {
    dirty.current = d;
  }, []);

  const requestClose = useCallback(() => {
    if (dirty.current) setAskDiscard(true);
    else onClose();
  }, [onClose]);

  return (
    <AdminModal
      title={candidateId ? "Edit candidate" : "Add candidate"}
      description={candidateId ? undefined : "Fill in the details and add photos. Everything is required except hobbies."}
      onClose={requestClose}
    >
      <CandidateForm
        candidateId={candidateId ?? undefined}
        closeModal={onClose}
        onDirtyChange={setDirty}
      />
      <ConfirmDialog
        open={askDiscard}
        onOpenChange={setAskDiscard}
        title="Discard your changes?"
        description={<p>What you typed and any photos you just uploaded won&apos;t be saved.</p>}
        confirmLabel="Discard"
        destructive
        onConfirm={onClose}
      />
    </AdminModal>
  );
}
