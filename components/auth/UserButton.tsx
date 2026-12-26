"use client";

import { useAuthActions } from "@convex-dev/auth/react";
import { useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { useState, useRef, useEffect } from "react";
import { LogOut, ChevronDown, Settings } from "lucide-react";
import { useRouter } from "@/i18n/routing";
import { cn } from "@/lib/utils";

export default function UserButton() {
  const { signOut } = useAuthActions();
  const user = useQuery(api.users.current);
  const canOpenDashboard = useQuery(api.users.isAdmin);
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const handleSignOut = async () => {
    await signOut();
    setIsOpen(false);
    router.push("/");
  };

  if (!user) return null;

  const initials = user.name
    ? user.name
        .split(" ")
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2)
    : user.email?.charAt(0).toUpperCase() || "U";

  const isAdmin = canOpenDashboard === true;

  return (
    <div className="relative" ref={dropdownRef}>
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-expanded={isOpen}
        aria-haspopup="menu"
        aria-label={user.name || user.email || "User"}
        className="flex h-11 items-center gap-1 rounded-md px-1 text-gray-500 transition-colors hover:text-gray-900"
      >
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-gray-100 text-xs font-medium text-gray-700">
          {initials}
        </span>
        <ChevronDown className={cn("hidden h-3.5 w-3.5 transition-transform min-[390px]:block", isOpen && "rotate-180")} />
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div
            role="menu"
            className="absolute right-0 z-50 mt-1 w-64 max-w-[calc(100vw-2rem)] rounded-lg border border-gray-200 bg-white py-1 shadow-lg"
          >
            <div className="border-b border-gray-100 px-4 py-3">
              <p className="truncate text-sm font-medium text-gray-900">
                {user.name || "User"}
              </p>
              <p className="truncate text-sm text-gray-500">{user.email}</p>
              {isAdmin && (
                <p className="mt-1 text-xs text-gray-500">Administrator</p>
              )}
            </div>

            {isAdmin && (
              <button
                type="button"
                role="menuitem"
                onClick={() => {
                  setIsOpen(false);
                  router.push("/admin");
                }}
                className="flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900"
              >
                <Settings className="h-4 w-4 text-gray-400" />
                Dashboard
              </button>
            )}

            <button
              type="button"
              role="menuitem"
              onClick={handleSignOut}
              className="flex min-h-11 w-full items-center gap-3 px-4 text-left text-sm text-gray-700 transition-colors hover:bg-gray-50 hover:text-gray-900"
            >
              <LogOut className="h-4 w-4 text-gray-400" />
              Sign Out
            </button>
          </div>
        </>
      )}
    </div>
  );
}
