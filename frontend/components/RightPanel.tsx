"use client";
import { useI18n } from "@/lib/i18n";
import type { Tab } from "@/lib/types";

const TABS: Tab[] = ["src", "notes", "studio"];

export default function RightPanel({ tab, setTab, children }: { tab: Tab; setTab: (t: Tab) => void; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      <div role="tablist" className="seg mb-3 shrink-0">
        {TABS.map((id) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)} className="truncate">{t.tabs[id]}</button>
        ))}
      </div>
      <div role="tabpanel" className="min-h-0 flex-1 overflow-y-auto overscroll-contain pr-0.5">{children}</div>
    </>
  );
}
