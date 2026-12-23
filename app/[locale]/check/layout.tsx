import type { ReactNode } from "react";

// Made on every visit, never from a kept copy: this page works with keys or codes
// in its address, or with a signed-in admin.
export const dynamic = "force-dynamic";

export default function Layout({ children }: { children: ReactNode }) {
  return children;
}
