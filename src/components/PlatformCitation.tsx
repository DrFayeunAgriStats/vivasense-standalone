import { useState } from "react";
import { DOI, PLATFORM_CITATION, PLATFORM_REFERENCE } from "@/lib/platformCitation";

export function PlatformCitation() {
  const [status, setStatus] = useState("");
  async function copy() {
    try {
      await navigator.clipboard.writeText(PLATFORM_CITATION);
      setStatus("Citation copied.");
    } catch {
      setStatus("Select the reference above to copy it manually.");
    }
  }

  return (
    <section aria-label="Cite VivaSense" className="mt-5 rounded-xl border bg-card p-4 text-left text-sm text-card-foreground print:hidden">
      <details>
        <summary className="cursor-pointer font-semibold text-primary">Cite VivaSense</summary>
        <p className="my-3 select-text break-words leading-relaxed">
          {PLATFORM_REFERENCE} <a className="underline" href={"https://doi.org/" + DOI}>https://doi.org/{DOI}</a>
        </p>
        <div className="flex flex-wrap items-center gap-4 text-primary">
          <button type="button" className="font-medium underline" onClick={copy}>Copy citation</button>
          <a className="underline" download href="/VivaSense-Fayeun-2026.bib">BibTeX</a>
          <a className="underline" download href="/VivaSense-Fayeun-2026.ris">RIS</a>
        </div>
        <span role="status" className="text-xs">{status}</span>
      </details>
      <a href={"https://doi.org/" + DOI} target="_blank" rel="noopener noreferrer"
         className="mt-2 inline-flex overflow-hidden rounded text-xs font-medium text-white">
        <span className="bg-slate-700 px-2 py-1">DOI</span>
        <span className="bg-teal-800 px-2 py-1">{DOI}</span>
      </a>
    </section>
  );
}
