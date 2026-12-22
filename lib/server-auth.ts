// Server-side check that a request comes from a signed-in Convex admin.
// The browser sends its Convex auth token as `Authorization: Bearer <token>`
// (see lib/useAdminAuthHeaders.ts); we ask Convex whether that user is an admin.
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";

export async function isAdminRequest(req: Request): Promise<boolean> {
  const header = req.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice("Bearer ".length).trim() : "";
  if (!token) return false;

  const client = new ConvexHttpClient(process.env.NEXT_PUBLIC_CONVEX_URL!);
  client.setAuth(token);
  try {
    return await client.query(api.users.isAdmin, {});
  } catch {
    return false;
  }
}
