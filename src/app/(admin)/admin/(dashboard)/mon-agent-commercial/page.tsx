import Link from "next/link";
import { BarChart3, Bot, MessageSquareText, PackageSearch, Sparkles } from "lucide-react";
import { prisma } from "@/lib/prisma";
import { getReseller } from "@/lib/reseller";
import { NotReseller } from "@/components/admin/NotReseller";
import { CommercialCampaignEditor } from "@/components/admin/CommercialCampaignEditor";
import { geminiConfigured } from "@/lib/ai/gemini";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export default async function MyCommercialAgentPage() {
  const me = await getReseller();
  if (!me) return <NotReseller />;
  // Snapshot the seller's rolling activity window for this server-rendered request.
  // eslint-disable-next-line react-hooks/purity
  const since = new Date(Date.now() - 90 * 86_400_000);
  const where = { consultantId: me.id, createdAt: { gte: since }, status: { not: "ANNULEE" as const } };
  const [orders, revenue, items] = await Promise.all([
    prisma.order.count({ where }),
    prisma.order.aggregate({ where, _sum: { total: true } }),
    prisma.orderItem.groupBy({ by: ["productName"], where: { order: where }, _sum: { quantity: true }, orderBy: { _sum: { quantity: "desc" } }, take: 4 }),
  ]);
  const recommendedObjective = items.length ? `Développer mes ventes autour de ${items.slice(0, 2).map((item) => item.productName).join(" et ")}` : "Faire découvrir les produits disponibles de ma boutique et obtenir mes premières commandes";

  return <main className="mx-auto max-w-6xl space-y-6">
    <header>
      <Link href="/admin/mon-marketing" className="text-sm font-semibold text-emerald-800 hover:underline">← Mon marketing</Link>
      <div className="mt-3 flex items-center gap-3"><span className="rounded-2xl bg-emerald-700 p-3 text-white"><Bot size={24} /></span><div><p className="text-xs font-semibold uppercase tracking-[.2em] text-emerald-800">Assistant personnel · vendeur JAMAAL</p><h1 className="font-serif-display text-2xl font-semibold text-navy sm:text-3xl">Mon agent commercial IA</h1></div></div>
      <p className="mt-3 max-w-3xl text-sm leading-6 text-navy/70">Un copilote pour vos ventes : il analyse vos commandes attribuées, vous conseille sur les produits, puis prépare vos textes et supports de campagne.</p>
    </header>

    <section className="grid gap-3 sm:grid-cols-3" aria-label="Votre activité commerciale sur 90 jours">
      {[["Mes commandes", String(orders), BarChart3], ["Mon chiffre d’affaires", `${(revenue._sum.total ?? 0).toLocaleString("fr-FR")} FCFA`, MessageSquareText], ["Produits les plus vendus", items.length ? items.slice(0, 2).map((item) => item.productName).join(" · ") : "À découvrir", PackageSearch]].map(([label, value, Icon]) => {
        const CardIcon = Icon as typeof BarChart3;
        return <article key={String(label)} className="rounded-2xl border border-line bg-white p-4"><div className="flex items-center gap-2 text-emerald-800"><CardIcon size={17} /><span className="text-xs font-semibold uppercase tracking-wide">{String(label)}</span></div><p className="mt-2 text-lg font-semibold text-navy">{String(value)}</p><p className="mt-1 text-xs text-navy/55">Période : 90 derniers jours · vos commandes</p></article>;
      })}
    </section>

    <section className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 sm:p-5"><div className="flex gap-3"><Sparkles className="mt-0.5 shrink-0 text-emerald-800" size={19} /><div><h2 className="text-sm font-semibold text-navy">Votre espace reste personnel</h2><p className="mt-1 text-xs leading-5 text-navy/70">Les analyses de vente portent uniquement sur les commandes attribuées à votre compte. Les noms, numéros et adresses de vos clients ne sont pas envoyés à l’IA. Les supports générés ou téléversés sont visibles dans votre espace vendeur.</p></div></div></section>

    <CommercialCampaignEditor initialDraft={null} initialPrompt="Créer un visuel élégant pour ma boutique JAMAAL, adapté au réseau choisi et au produit sélectionné." objective={recommendedObjective} city={me.city ?? ""} product="" geminiReady={geminiConfigured()} canManageMedia={true} sellerMode />
  </main>;
}
