import { Loader2 } from "lucide-react";

export default function JournalWhatsAppLoading() {
  return (
    <div className="max-w-5xl space-y-5" role="status" aria-live="polite">
      <div className="flex items-center gap-3 rounded-2xl border border-navy/15 bg-white px-5 py-4 shadow-2xs">
        <Loader2 size={20} className="shrink-0 animate-spin text-navy" />
        <div>
          <p className="text-sm font-semibold text-navy">
            Chargement du journal et du diagnostic WhatsApp…
          </p>
          <p className="text-xs text-navy/65">
            Récupération de l&apos;historique des envois et des statuts Meta.
          </p>
        </div>
      </div>

      <div className="h-44 animate-pulse rounded-2xl border border-line bg-white p-5" />
      <div className="h-64 animate-pulse rounded-2xl border border-line bg-white p-5" />
    </div>
  );
}
