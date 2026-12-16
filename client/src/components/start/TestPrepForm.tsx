import { useEffect, useState } from "react";
import { useLocation } from "wouter";
import PasteBox, { type PasteInput } from "@/components/test-prep/PasteBox";
import { startStudySet } from "@/lib/testPrepSets";

/** Test prep start form (paste questions), used on /test-prep and the home page. */
export default function TestPrepForm() {
  const [, setLocation] = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [prefill, setPrefill] = useState("");

  useEffect(() => {
    try {
      const p = sessionStorage.getItem("testprep:prefill");
      if (p) { setPrefill(p); sessionStorage.removeItem("testprep:prefill"); }
    } catch {}
  }, []);

  async function start(input: PasteInput) {
    setBusy(true);
    setError(null);
    try {
      setLocation(`/test-prep/${await startStudySet(input)}`);
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  }

  return (
    <div>
      <PasteBox onSubmit={start} busy={busy} initialText={prefill} />
      {error && <p role="alert" className="mt-3 text-sm text-destructive">{error}</p>}
    </div>
  );
}
