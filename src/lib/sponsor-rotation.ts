/**
 * Parrain attribué automatiquement aux candidats arrivés sans code (site, campagne réseaux sociaux) :
 * à tour de rôle entre les membres actifs qui peuvent encore accueillir quelqu'un dans leur équipe,
 * en commençant par ceux de la même ville. L'admin peut ensuite changer de parrain (Admin › Candidatures).
 */
import { prisma } from "@/lib/prisma";
import { getBusinessModel } from "@/lib/business-model-store";
import { sponsorCapacity } from "@/lib/network";

type Candidate = { id: string; name: string; slug: string; city: string; createdAt: Date };

const fold = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z]/g, "");

/**
 * Ordre de passage : même ville d'abord, puis celui qui a reçu le moins de candidats automatiques
 * ces 90 derniers jours, puis le plus ancien membre. Fonction pure.
 */
export function rotationOrder(candidates: Candidate[], received: Map<string, number>, city: string): Candidate[] {
  const c = fold(city);
  return [...candidates].sort(
    (a, b) =>
      Number(fold(a.city) !== c) - Number(fold(b.city) !== c) ||
      (received.get(a.slug) ?? 0) - (received.get(b.slug) ?? 0) ||
      a.createdAt.getTime() - b.createdAt.getTime()
  );
}

/** Parrain choisi pour un nouveau candidat, ou null si personne ne peut accueillir (l'admin choisira). */
export async function pickAutoSponsor(city: string): Promise<{ id: string; name: string; slug: string } | null> {
  const since = new Date(Date.now() - 90 * 86_400_000);
  const [members, counts, model] = await Promise.all([
    prisma.consultant.findMany({
      where: { active: true, archivedAt: null, slug: { not: null } },
      select: { id: true, name: true, slug: true, city: true, createdAt: true },
    }),
    prisma.consultantApplication.groupBy({ by: ["sponsorCode"], where: { sponsorAuto: true, createdAt: { gte: since } }, _count: { _all: true } }),
    getBusinessModel(),
  ]);
  const received = new Map(counts.filter((c) => c.sponsorCode).map((c) => [c.sponsorCode!, c._count._all]));
  const ordered = rotationOrder(members.filter((m): m is Candidate => !!m.slug), received, city);
  // On vérifie la place disponible dans l'ordre de passage (vendeurs finaux et équipes pleines écartés).
  for (const m of ordered.slice(0, 60)) {
    if ((await sponsorCapacity(m.id, model)).ok) return { id: m.id, name: m.name, slug: m.slug };
  }
  return null;
}
