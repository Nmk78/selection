"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter as useNextRouter, useSearchParams } from "next/navigation";
import { useRouter } from "@/i18n/routing";
import { KeyRound, Loader2 } from "lucide-react";
import { Authenticated, Unauthenticated, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Doc, Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import Container from "@/components/site/Container";
import EmptyState from "@/components/site/EmptyState";
import AdminNav, { type AdminTab, isAdminTab } from "@/components/admin/AdminNav";
import AgendaControl from "@/components/agenda/AgendaControl";
import { AgendaHost } from "@/components/agenda/useAgendaSync";
import { PasscodeProvider } from "@/components/admin/Passcode";
import OverviewSection from "@/components/admin/OverviewSection";
import CandidateManager from "@/components/admin/CandidateManager";
import CandidateDialog from "@/components/admin/CandidateDialog";
import SecretKeyManager from "@/components/admin/SecretKeyManager";
import SecretKeyPrintBtn from "@/components/admin/SecretKeyPrintBtn";
import SiteQrCard from "@/components/admin/SiteQrCard";
import SpecialKeyManager from "@/components/admin/SpecialKeyManager";
import CheerPresetManager from "@/components/admin/CheerPresetManager";
import AnnouncementsManager from "@/components/admin/AnnouncementsManager";
import AnnouncementForm from "@/components/admin/AnnouncementForm";
import ArchiveManager from "@/components/admin/ArchiveManager";
import MetadataForm from "@/components/admin/MetaDataForm";
import InviteManager from "@/components/admin/InviteManager";
import { AdminModal, Dot, EmptyHint, SectionHeader } from "@/components/admin/shared";
import { isJudging, isStudentVoting } from "@/convex/rounds";

interface Metadata {
  _id: Id<"metadata">;
  title: string;
  active: boolean;
  description: string;
  maleForSecondRound: number;
  femaleForSecondRound: number;
  leaderBoardCandidates?: number;
  round?: Doc<"metadata">["round"];
  createdAt: number;
  updatedAt: number;
}

type EditingAnnouncement = {
  _id: Id<"announcements">;
  message: string;
  type: "info" | "important" | "warning" | "success";
  active: boolean;
};

/** The open section lives in ?tab= so refresh and Back keep it. */
function useAdminTab() {
  const params = useSearchParams();
  const pathname = usePathname();
  const router = useNextRouter();
  const raw = params.get("tab");
  const tab: AdminTab = isAdminTab(raw) ? raw : "overview";

  const setTab = useCallback(
    (next: AdminTab) => {
      if (next === tab) return;
      const q = new URLSearchParams(params.toString());
      if (next === "overview") q.delete("tab");
      else q.set("tab", next);
      const qs = q.toString();
      router.push(qs ? `${pathname}?${qs}` : pathname, { scroll: false });
      window.scrollTo({ top: 0 });
    },
    [params, pathname, router, tab]
  );

  return [tab, setTab] as const;
}

function AdminContent() {
  const [tab, setTab] = useAdminTab();

  // null = closed; "new" = add; otherwise the candidate id
  const [candidateDialog, setCandidateDialog] = useState<string | null>(null);
  const [metaDataModal, setMetaDataModal] = useState(false);
  const [editingMetadata, setEditingMetadata] = useState<Metadata | null>(null);
  const [announcementModal, setAnnouncementModal] = useState(false);
  const [editingAnnouncement, setEditingAnnouncement] = useState<EditingAnnouncement | null>(null);
  // Stable objects: the forms reset their fields whenever initialData changes,
  // so a fresh literal on every render would wipe what the admin is typing
  const metaInitial = useMemo(
    () =>
      editingMetadata
        ? {
            _id: editingMetadata._id,
            title: editingMetadata.title,
            description: editingMetadata.description,
            maleForSecondRound: editingMetadata.maleForSecondRound,
            femaleForSecondRound: editingMetadata.femaleForSecondRound,
            leaderBoardCandidates: editingMetadata.leaderBoardCandidates ?? 5,
          }
        : null,
    [editingMetadata]
  );
  const announcementInitial = useMemo(
    () =>
      editingAnnouncement
        ? { message: editingAnnouncement.message, type: editingAnnouncement.type, active: editingAnnouncement.active }
        : null,
    [editingAnnouncement]
  );
  const [resultsVisible, setResultsVisible] = useState(false);

  const user = useQuery(api.users.current);
  const isAdmin = useQuery(api.users.isAdmin);
  const activeRoom = useQuery(api.metadata.getActive);

  const userId = user?._id;
  // A vote (students or judges) is open right now
  const voteOpen = isStudentVoting(activeRoom?.round) || isJudging(activeRoom?.round);

  const closeCandidateDialog = useCallback(() => setCandidateDialog(null), []);
  const closeMetaDataModal = useCallback(() => {
    setMetaDataModal(false);
    setEditingMetadata(null);
  }, []);
  const closeAnnouncementModal = useCallback(() => {
    setAnnouncementModal(false);
    setEditingAnnouncement(null);
  }, []);
  const openNewEvent = () => {
    setEditingMetadata(null);
    setMetaDataModal(true);
  };

  if (user === undefined || isAdmin === undefined) {
    return <DashboardSkeleton />;
  }

  if (!isAdmin) {
    return (
      <Container className="py-16">
        <EmptyState
          className="mx-auto max-w-md"
          title="Access denied"
          description="You don't have admin access. Ask an admin to invite the email you signed in with."
        />
      </Container>
    );
  }

  const noEvent = activeRoom === null;
  const goToEvents = () => setTab("events");

  return (
    <Container className="pb-16">
      <h1 className="sr-only">Admin</h1>
      <AgendaHost />

      <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-10 lg:pt-8">
        <AdminNav
          current={tab}
          onSelect={setTab}
          eventTitle={activeRoom === undefined ? undefined : (activeRoom?.title ?? null)}
          badges={{
            overview: voteOpen ? <Dot className="bg-green-500" /> : undefined,
          }}
        />

        <main className="min-w-0 pt-6 lg:pt-0">
          <PasscodeProvider>
          {tab === "overview" && (
            <OverviewSection
              goTo={setTab}
              onCreateEvent={openNewEvent}
              resultsVisible={resultsVisible}
              setResultsVisible={setResultsVisible}
            />
          )}

          {tab === "agenda" && <AgendaControl />}

          {tab === "candidates" && (
            <CandidateManager
              hasActiveEvent={!noEvent}
              onAdd={() => setCandidateDialog("new")}
              onEdit={(id) => setCandidateDialog(id)}
              onGoToEvents={goToEvents}
            />
          )}

          {tab === "keys" && (
            <div className="space-y-5">
              <SectionHeader
                icon={KeyRound}
                title="Keys"
                description="Voter keys for students, judge codes for judges, and a QR code for the site."
              />
              {noEvent ? (
                <EmptyHint title="No live event" description="Keys and judge codes belong to an event. Make one live first.">
                  <Button variant="outline" className="h-11 sm:h-10" onClick={goToEvents}>
                    Go to Events
                  </Button>
                </EmptyHint>
              ) : userId ? (
                <>
                  <SecretKeyManager printButton={<SecretKeyPrintBtn userId={userId} />} />
                  <SpecialKeyManager userId={userId} eventTitle={activeRoom?.title} />
                </>
              ) : (
                <div className="space-y-3">
                  <div className="h-64 animate-pulse rounded-lg bg-gray-100" />
                  <div className="h-48 animate-pulse rounded-lg bg-gray-100" />
                </div>
              )}
              {/* The site link doesn't depend on an event */}
              <SiteQrCard />
            </div>
          )}

          {tab === "cheers" && <CheerPresetManager />}

          {tab === "announcements" && (
            <AnnouncementsManager
              onCreate={() => {
                setEditingAnnouncement(null);
                setAnnouncementModal(true);
              }}
              onEdit={(announcement) => {
                setEditingAnnouncement({
                  _id: announcement._id,
                  message: announcement.message,
                  type: announcement.type,
                  active: announcement.active,
                });
                setAnnouncementModal(true);
              }}
            />
          )}

          {tab === "events" && (
            <ArchiveManager
              setMetaDataModal={(param, archiveData) => {
                if (param === true) {
                  setEditingMetadata(archiveData || null);
                  setMetaDataModal(true);
                } else {
                  closeMetaDataModal();
                }
              }}
            />
          )}

          {tab === "admins" && <InviteManager />}
          </PasscodeProvider>
        </main>
      </div>

      {candidateDialog && (
        <CandidateDialog
          key={candidateDialog}
          candidateId={candidateDialog === "new" ? null : candidateDialog}
          onClose={closeCandidateDialog}
        />
      )}

      {metaDataModal && (
        <AdminModal
          size="md"
          title={editingMetadata ? "Edit event" : "New event"}
          onClose={closeMetaDataModal}
        >
          <MetadataForm
            closeModal={closeMetaDataModal}
            initialData={metaInitial}
          />
        </AdminModal>
      )}

      {announcementModal && (
        <AdminModal
          size="md"
          title={editingAnnouncement ? "Edit announcement" : "New announcement"}
          onClose={closeAnnouncementModal}
        >
          <AnnouncementForm
            closeModal={closeAnnouncementModal}
            editingId={editingAnnouncement?._id || null}
            initialData={announcementInitial}
          />
        </AdminModal>
      )}
    </Container>
  );
}

function DashboardSkeleton() {
  return (
    <Container className="pb-16" aria-busy="true">
      <div className="lg:grid lg:grid-cols-[200px_minmax(0,1fr)] lg:gap-10 lg:pt-8">
        <div className="hidden space-y-1 lg:block">
          {Array.from({ length: 7 }).map((_, i) => (
            <div key={i} className="h-10 animate-pulse rounded-md bg-gray-50" />
          ))}
        </div>
        <div className="space-y-4 pt-6 lg:pt-0">
          <div className="h-52 animate-pulse rounded-lg bg-gray-100" />
          <div className="grid grid-cols-2 gap-2 lg:grid-cols-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-24 animate-pulse rounded-lg bg-gray-100" />
            ))}
          </div>
          <div className="h-72 animate-pulse rounded-lg bg-gray-100" />
        </div>
      </div>
    </Container>
  );
}

export default function AdminPage() {
  return (
    <>
      <Authenticated>
        {/* useSearchParams needs a Suspense boundary in Next.js 15 */}
        <Suspense fallback={<DashboardSkeleton />}>
          <AdminContent />
        </Suspense>
      </Authenticated>
      <Unauthenticated>
        <UnauthenticatedRedirect />
      </Unauthenticated>
    </>
  );
}

function UnauthenticatedRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.push("/signin");
  }, [router]);

  return (
    <Container>
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3">
        <Loader2 className="h-5 w-5 animate-spin text-gray-400" />
        <p className="text-sm text-gray-500">Redirecting to sign in...</p>
      </div>
    </Container>
  );
}
