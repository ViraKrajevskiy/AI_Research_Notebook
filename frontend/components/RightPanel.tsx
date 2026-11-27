"use client";
import { useI18n } from "@/lib/i18n";
import type { Tab } from "@/lib/types";

const TABS: Tab[] = ["src", "notes", "studio"];

export default function RightPanel({ tab, setTab, children }: { tab: Tab; setTab: (t: Tab) => void; children: React.ReactNode }) {
  const { t } = useI18n();
  return (
    <>
      <div role="tablist" className="seg mb-4">
        {TABS.map((id) => (
          <button key={id} role="tab" aria-selected={tab === id} onClick={() => setTab(id)}>{t.tabs[id]}</button>
        ))}
      </div>
      <div role="tabpanel">{children}</div>
    </>
  );
}
