"use server";

import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/actions/auth-guard";

export type SocialPlatform = "instagram" | "tiktok" | "facebook" | "community";
export type SocialProspect = {
  id: string;
  platform: SocialPlatform;
  name: string;
  handle: string;
  profileUrl: string;
  city: string;
  niche: string;
  audienceSize: number;
  averageViews: number;
  engagementRate: number;
  notes: string;
  status: "A_ETUDIER" | "A_CONTACTER" | "CONTACTE" | "PARTENAIRE" | "ECARTE";
  score: number;
  scoreReasons: string[];
  updatedAt: string;
};

const prefix = "social_prospect_";
const platforms: SocialPlatform[] = ["instagram", "tiktok", "facebook", "community"];
const statuses: SocialProspect["status"][] = ["A_ETUDIER", "A_CONTACTER", "CONTACTE", "PARTENAIRE", "ECARTE"];
const safeText = (v: unknown, max: number) => (typeof v === "string" ? v.trim().replace(/[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}/g, "[e-mail retiré]").replace(/(?:\+?\d[\d\s().-]{7,}\d)/g, "[numéro retiré]").slice(0, max) : "");
const safeCount = (v: unknown, max: number) => typeof v === "number" && Number.isFinite(v) ? Math.max(0, Math.min(max, Math.round(v))) : 0;

function scoreProspect(input: Pick<SocialProspect, "platform" | "city" | "niche" | "audienceSize" | "averageViews" | "engagementRate">) {
  let score = 0;
  const reasons: string[] = [];
  if (/sénégal|senegal|dakar|thiès|thies|saint-louis|kaolack|ziguinchor|touba|diourbel/i.test(input.city)) { score += 20; reasons.push("Zone Sénégal renseignée (+20)"); }
  if (input.niche.trim()) { score += 20; reasons.push("Thématique de contenu renseignée (+20)"); }
  const size = input.audienceSize;
  if (size >= 1_000 && size <= 100_000) { score += 20; reasons.push("Taille d’audience compatible avec un partenariat ciblé (+20)"); }
  else if (size > 100_000) { score += 12; reasons.push("Grande portée potentielle (+12)"); }
  else if (size > 0) { score += 8; reasons.push("Audience de proximité à développer (+8)"); }
  if (input.averageViews > 0 && input.audienceSize > 0) {
    const rate = input.averageViews / input.audienceSize;
    const pts = Math.min(20, Math.round(rate * 30)); score += pts;
    reasons.push(`Vues observées / audience : ${Math.round(rate * 100)} % (+${pts})`);
  }
  if (input.engagementRate > 0) {
    const pts = Math.min(20, Math.round(input.engagementRate * 3)); score += pts;
    reasons.push(`Engagement public saisi : ${input.engagementRate} % (+${pts})`);
  }
  if (input.platform === "community") reasons.push("Communauté : vérifier la pertinence et les règles de publication avant approche");
  return { score: Math.min(score, 100), reasons };
}

function validProfileUrl(platform: SocialPlatform, value: string) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:") return false;
    const host = url.hostname.toLowerCase().replace(/^www\./, "");
    const hostMatches = platform === "instagram" ? host === "instagram.com" : platform === "tiktok" ? host === "tiktok.com" : host === "facebook.com" || host === "fb.com";
    return hostMatches && url.pathname.length > 1;
  } catch { return false; }
}

export async function listSocialProspects(): Promise<SocialProspect[]> {
  await requireAdmin("marketing", "read");
  const rows = await prisma.setting.findMany({ where: { key: { startsWith: prefix } } });
  const candidates = rows.flatMap(({ value }) => {
    try { const candidate = JSON.parse(value) as SocialProspect; return [candidate]; }
    catch { return []; }
  });
  return candidates.sort((a, b) => b.score - a.score || b.updatedAt.localeCompare(a.updatedAt));
}

export async function getSocialVisitSummary(): Promise<{ source: string; visits: number }[]> {
  await requireAdmin("marketing", "read");
  const since = new Date(Date.now() - 90 * 24 * 60 * 60 * 1000);
  const rows = await prisma.shopEvent.groupBy({ by: ["source"], where: { kind: "visite", source: { in: ["facebook", "instagram", "tiktok", "whatsapp"] }, createdAt: { gte: since } }, _count: { _all: true } });
  return rows.map(({ source, _count }) => ({ source: source ?? "autre", visits: _count._all }));
}

export async function saveSocialProspect(raw: Omit<SocialProspect, "id" | "score" | "scoreReasons" | "updatedAt">): Promise<SocialProspect> {
  await requireAdmin("marketing", "write");
  const platform = platforms.includes(raw.platform) ? raw.platform : "instagram";
  const profileUrl = safeText(raw.profileUrl, 400);
  if (!validProfileUrl(platform, profileUrl)) throw new Error("Collez le lien public du profil ou de la communauté, correspondant au réseau choisi.");
  const metrics = {
    platform,
    city: safeText(raw.city, 80),
    niche: safeText(raw.niche, 120),
    audienceSize: safeCount(raw.audienceSize, 100_000_000),
    averageViews: safeCount(raw.averageViews, 1_000_000_000),
    engagementRate: Math.min(100, Math.max(0, Number.isFinite(raw.engagementRate) ? raw.engagementRate : 0)),
  };
  const scored = scoreProspect(metrics);
  const candidate: SocialProspect = {
    id: crypto.randomUUID(), ...metrics,
    name: safeText(raw.name, 100) || safeText(raw.handle, 100) || new URL(profileUrl).hostname,
    handle: safeText(raw.handle, 100), profileUrl,
    notes: safeText(raw.notes, 800), status: "A_ETUDIER",
    score: scored.score, scoreReasons: scored.reasons, updatedAt: new Date().toISOString(),
  };
  await prisma.setting.create({ data: { key: `${prefix}${candidate.id}`, value: JSON.stringify(candidate) } });
  return candidate;
}

export async function updateSocialProspectStatus(id: string, status: SocialProspect["status"]) {
  await requireAdmin("marketing", "write");
  const safeId = safeText(id, 60);
  if (!/^[\w-]+$/.test(safeId) || !statuses.includes(status)) throw new Error("Statut ou prospect invalide.");
  const key = `${prefix}${safeId}`;
  const row = await prisma.setting.findUnique({ where: { key } });
  if (!row) throw new Error("Ce prospect n’existe plus.");
  const candidate = JSON.parse(row.value) as SocialProspect;
  const updated = { ...candidate, status, updatedAt: new Date().toISOString() };
  await prisma.setting.update({ where: { key }, data: { value: JSON.stringify(updated) } });
  return updated;
}
