"use client";
import { useQuery } from "@tanstack/react-query";
import { ArrowLeft, Download, Share2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui";

const SIGN_IN = "People need to sign in to open it.";

async function fetchPdf(fileName: string): Promise<File> {
  const res = await fetch("/api/report/pdf");
  if (res.status === 401) location.assign(new URL("/signin", location.origin));
  if (!res.ok) throw new Error("The PDF could not be made. Try again.");
  return new File([await res.blob()], fileName, { type: "application/pdf" });
}
export function ReportToolbar({ fileName, range }: { fileName: string | undefined; range: string | undefined }) {
  // Fetched ahead of the click: browsers only open the share sheet straight after a tap, not after a wait.
  const pdf = useQuery({ queryKey: ["report-pdf", fileName], queryFn: () => fetchPdf(fileName!), enabled: !!fileName, staleTime: 60_000 });
  const [said, setSaid] = useState("");

  const download = async () => {
    setSaid("");
    const file = pdf.data ?? (await pdf.refetch()).data;
    if (!file) return setSaid("The PDF could not be made. Try again.");
    const url = URL.createObjectURL(file), a = document.createElement("a");
    a.href = url; a.download = file.name; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 10_000);
  };
  const share = async () => {
    setSaid("");
    const url = new URL("/report", location.origin).href, title = `Weekly report, ${range}`, file = pdf.data;
    if (navigator.share) try {
      if (file && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title });
      else { await navigator.share({ title, url }); setSaid(`Link shared. ${SIGN_IN}`); }
      return;
    } catch (e) { if (e instanceof DOMException && e.name === "AbortError") return; /* Closed by the person. Anything else falls back to copying. */ }
    try { await navigator.clipboard.writeText(url); setSaid(`Link copied. ${SIGN_IN}`); } catch { setSaid(`Copy this link: ${url} ${SIGN_IN}`); }
  };
  return <div className="print:hidden">
    <div className="flex items-center gap-1.5 sm:gap-2">
      <Link href="/" aria-label="Back to the app" className="inline-flex min-h-11 items-center gap-2 rounded-full px-3 text-sm font-medium text-ink-2 transition-colors hover:bg-surface-2 hover:text-ink sm:px-4"><ArrowLeft className="size-4" aria-hidden /><span className="max-sm:hidden">Back to the app</span><span className="sm:hidden">Back</span></Link>
      <span className="flex-1" />
      <Button onClick={share} disabled={!fileName} className="max-sm:px-3"><Share2 className="size-4 max-[23.5rem]:hidden" aria-hidden />Share</Button>
      <Button variant="primary" onClick={download} disabled={!fileName} className="max-sm:px-3"><Download className="size-4" aria-hidden />Download PDF</Button>
    </div>
    <p role="status" className="min-h-6 break-words pt-1 text-right text-sm text-ink-2">{said}</p>
  </div>;
}
