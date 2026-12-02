import { Loader2 } from "lucide-react";

export default function WhatsAppLoading() {
  return (
    <div className="max-w-6xl space-y-6" role="status" aria-live="polite">
      <div className="flex items-center gap-3 rounded-2xl border border-navy/15 bg-white px-5 py-4 shadow-2xs">
        <Loader2 size={20} className="shrink-0 animate-spin text-navy" />
        <div>
          <p className="text-sm font-semibold text-navy">
            Chargement du module WhatsApp en cours…
          </p>
          <p className="text-xs text-navy/65">
            Synchronisation des données et des modèles approuvés Meta / KwingoChat, veuillez patienter quelques secondes.
          </p>
        </div>
      </div>

      <div className="grid gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className="h-28 animate-pulse rounded-2xl border border-line bg-white/80 p-4"
          >
            <div className="h-3 w-28 rounded bg-navy/10" />
            <div className="mt-4 h-7 w-14 rounded bg-navy/10" />
            <div className="mt-3 h-3 w-36 rounded bg-navy/5" />
          </div>
        ))}
      </div>

      <div className="animate-pulse rounded-2xl border border-line bg-white p-5">
        <div className="h-5 w-64 rounded bg-navy/10" />
        <div className="mt-2 h-3 w-96 max-w-full rounded bg-navy/5" />
        <div className="mt-5 grid gap-3 sm:grid-cols-2">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl border border-line bg-cream/30 p-4" />
          ))}
        </div>
      </div>
    </div>
  );
}
