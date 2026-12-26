// Server-side check that a request comes from a signed-in Convex admin.
// The browser sends its Convex auth token as `Authorization: Bearer <token>`
// (see lib/useAdminAuthHeaders.ts); we ask Convex whether that user is an admin.
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";

/** The Convex client acting as the person who sent this request, or null */
function clientFor(req: Request) {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!token) return null;

  const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);
  client.setAuth(token);
  return client;
}

export async function isAdminRequest(req: Request): Promise<boolean> {
  try {
    return (await clientFor(req)?.query(api.users.isAdmin, {})) ?? false;
  } catch {
    return false;
  }
}

/** Photos of a frozen event, or of another faculty's, can't be deleted */
export async function mayDeleteFiles(req: Request, fileKeys: string[]): Promise<boolean> {
  try {
    return (await clientFor(req)?.query(api.candidates.canDeleteFiles, { fileKeys })) ?? false;
  } catch {
    return false;
  }
}
