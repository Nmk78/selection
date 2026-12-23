"use client";

import {
  CalendarDays,
  KeyRound,
  LayoutDashboard,
  Megaphone,
  MessageCircleHeart,
  MonitorPlay,
  ShieldCheck,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { focusRing } from "./shared";

export const ADMIN_TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "agenda", label: "Agenda board", icon: MonitorPlay },
  { id: "candidates", label: "Candidates", icon: UsersRound },
  { id: "keys", label: "Keys", icon: KeyRound },
  { id: "cheers", label: "Cheers", icon: MessageCircleHeart },
  { id: "announcements", label: "Announcements", icon: Megaphone },
  { id: "events", label: "Events", icon: CalendarDays },
  { id: "admins", label: "Admins", icon: ShieldCheck },
] as const;

export type AdminTab = (typeof ADMIN_TABS)[number]["id"];

export function isAdminTab(value: string | null): value is AdminTab {
  return ADMIN_TABS.some((t) => t.id === value);
}

// Left sidebar on desktop, a sticky row of scrollable tabs on phones.
export default function AdminNav({
  current,
  onSelect,
  badges,
  eventTitle,
}: {
  current: AdminTab;
  onSelect: (tab: AdminTab) => void;
  badges?: Partial<Record<AdminTab, React.ReactNode>>;
  /** Live event's title; undefined while loading, null when there is none. */
  eventTitle?: string | null;
}) {
  return (
    <>
      {/* Phones and tablets */}
      <nav
        aria-label="Admin sections"
        className="sticky top-14 z-30 -mx-4 md:top-16 border-b border-gray-200 bg-white px-4 sm:-mx-6 sm:px-6 lg:hidden"
      >
        <ul className="-mb-px flex gap-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {ADMIN_TABS.map((t) => (
            <li key={t.id} className="shrink-0">
              <button
                type="button"
                onClick={() => onSelect(t.id)}
                aria-current={current === t.id ? "page" : undefined}
                className={cn(
                  focusRing,
                  // Inset ring: the scrolling tab row would clip an outer one
                  "flex h-12 items-center gap-1.5 border-b-2 px-2.5 text-sm transition-colors focus-visible:ring-inset focus-visible:ring-offset-0",
                  current === t.id
                    ? "border-candidate-male-600 font-medium text-candidate-male-700"
                    : "border-transparent text-gray-600 hover:border-candidate-male-200 hover:text-candidate-male-700"
                )}
              >
                {t.label}
                {badges?.[t.id]}
              </button>
            </li>
          ))}
        </ul>
      </nav>

      {/* Desktop */}
      <nav aria-label="Admin sections" className="hidden lg:block">
        <div className="sticky top-24">
          <div className="mb-4 rounded-lg border border-candidate-male-100 bg-gradient-to-br from-candidate-male-50 to-candidate-female-50 px-3 py-2.5">
            <p className="text-xs font-medium text-candidate-male-700">Live event</p>
            {eventTitle === undefined ? (
              <span className="mt-1 block h-4 w-32 animate-pulse rounded bg-white/70" />
            ) : (
              <p className={cn("mt-0.5 break-words text-sm font-semibold", eventTitle ? "text-gray-900" : "text-gray-500")}>
                {eventTitle ?? "None"}
              </p>
            )}
          </div>
          <ul className="space-y-0.5">
            {ADMIN_TABS.map((t) => {
              const Icon = t.icon;
              return (
                <li key={t.id}>
                  <button
                    type="button"
                    onClick={() => onSelect(t.id)}
                    aria-current={current === t.id ? "page" : undefined}
                    className={cn(
                      "group relative flex h-10 w-full items-center gap-2.5 rounded-md px-3 text-left text-sm transition-colors",
                      focusRing,
                      current === t.id
                        ? "bg-candidate-male-50 font-medium text-candidate-male-800 before:absolute before:inset-y-2 before:left-0 before:w-[3px] before:rounded-full before:bg-candidate-male-600"
                        : "text-gray-600 hover:bg-candidate-male-50/60 hover:text-candidate-male-800"
                    )}
                  >
                    <Icon
                      className={cn(
                        "h-4 w-4 shrink-0",
                        current === t.id ? "text-candidate-male-600" : "text-gray-400 group-hover:text-candidate-male-600"
                      )}
                    />
                    <span className="flex-1">{t.label}</span>
                    {badges?.[t.id]}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </nav>
    </>
  );
}
