"use client";

import { ConvexAuthProvider } from "@convex-dev/auth/react";
import { ConvexReactClient } from "convex/react";
import { ReactNode, useMemo } from "react";

// Cookie-based storage for auth tokens. Nothing on the server reads these
// cookies (admin API routes get the token as a Bearer header, see
// lib/useAdminAuthHeaders.ts), so they're only a place for the browser to keep
// the Convex Auth tokens between visits. JavaScript has to read them, so they
// can't be HttpOnly; they are SameSite=Lax, and Secure on https so they're
// never sent over plain http.
function cookieAttributes(maxAge: number) {
  const secure = typeof location !== "undefined" && location.protocol === "https:";
  return `path=/; max-age=${maxAge}; SameSite=Lax${secure ? "; Secure" : ""}`;
}

const cookieStorage = {
  getItem: (key: string): string | null => {
    if (typeof document === "undefined") return null;
    const cookies = document.cookie.split("; ");
    const cookie = cookies.find((c) => c.startsWith(`${key}=`));
    if (!cookie) return null;
    return decodeURIComponent(cookie.split("=")[1] || "");
  },
  setItem: (key: string, value: string): void => {
    if (typeof document === "undefined") return;
    const maxAge = 60 * 60 * 24 * 30; // 30 days
    document.cookie = `${key}=${encodeURIComponent(value)}; ${cookieAttributes(maxAge)}`;
  },
  removeItem: (key: string): void => {
    if (typeof document === "undefined") return;
    document.cookie = `${key}=; ${cookieAttributes(0)}`;
  },
};

export default function ConvexClientProvider({
  children,
}: {
  children: ReactNode;
}) {
  const convex = useMemo(
    () => new ConvexReactClient(process.env.NEXT_PUBLIC_CONVEX_URL!),
    []
  );

  return (
    <ConvexAuthProvider client={convex} storage={cookieStorage}>
      {children}
    </ConvexAuthProvider>
  );
}
