import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { getSession } from "./session";

/**
 * The real authorization check. Call it in every admin page,
 * Server Action and Route Handler. proxy.ts only does an optimistic redirect.
 */
export const requireAdmin = cache(async () => {
  const session = await getSession();
  if (!session.isAdmin) redirect("/admin/login");
  return session;
});
