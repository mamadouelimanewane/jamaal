import { requireAdmin } from "@/lib/actions/auth-guard";
import { getSocialVisitSummary, listSocialProspects } from "@/lib/actions/social-prospecting";
import { SocialProspectingWorkspace } from "@/components/admin/SocialProspectingWorkspace";
import { getAccess } from "@/lib/access";
import { allows } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function SocialProspectingPage() {
  const session = await requireAdmin("marketing", "read");
  const access = await getAccess(session.user.id);
  const [prospects, socialVisits] = await Promise.all([
    listSocialProspects(),
    getSocialVisitSummary(),
  ]);
  return <SocialProspectingWorkspace initialProspects={prospects} socialVisits={socialVisits} canManage={allows(access?.perms ?? null, "marketing", "write")} />;
}
