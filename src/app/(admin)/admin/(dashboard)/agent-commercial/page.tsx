import { requireAdmin } from "@/lib/actions/auth-guard";
import { listCommercialProfiles } from "@/lib/actions/commercial-agent";
import { CommercialAgentWorkspace } from "@/components/admin/CommercialAgentWorkspace";
import { getAccess } from "@/lib/access";
import { allows } from "@/lib/permissions";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function CommercialAgentPage() {
  const session = await requireAdmin("marketing", "read");
  const profiles = await listCommercialProfiles();
  const access = await getAccess(session.user.id);
  return <CommercialAgentWorkspace initialProfiles={profiles} canSaveProfiles={allows(access?.perms ?? null, "marketing", "write")} canViewClients={allows(access?.perms ?? null, "clients", "read")} canViewNetwork={allows(access?.perms ?? null, "revendeurs", "read")} geminiReady={!!process.env.GOOGLE_AI_API_KEY} />;
}
