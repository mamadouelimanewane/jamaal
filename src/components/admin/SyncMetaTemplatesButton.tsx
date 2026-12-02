"use client";

import { useTransition } from "react";
import { useRouter } from "next/navigation";
import { RefreshCw } from "lucide-react";

export function SyncMetaTemplatesButton({ label = "Synchroniser Meta" }: { label?: string }) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();

  return (
    <button
      type="button"
      disabled={pending}
      onClick={() => {
        startTransition(() => {
          router.replace(`/admin/whatsapp?sync=1&t=${Date.now()}`);
          router.refresh();
        });
      }}
      className="inline-flex items-center gap-1.5 rounded-full border border-line bg-white px-4 py-2 text-xs font-semibold text-navy transition hover:bg-cream disabled:cursor-wait disabled:opacity-70"
    >
      <RefreshCw size={13} className={pending ? "animate-spin" : ""} />
      <span>{pending ? "Synchronisation en cours…" : label}</span>
    </button>
  );
}
