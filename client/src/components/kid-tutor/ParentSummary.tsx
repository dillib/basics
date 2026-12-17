import { useState } from "react";
import { Check, Loader2, Mail } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/**
 * "Email this to a parent" on a finished session. The address is used once
 * to send the summary and isn't stored (server/kid-tutor/summary-email.ts).
 */
export default function ParentSummary({ sessionId }: { sessionId: string }) {
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`/api/kid-tutor/${encodeURIComponent(sessionId)}/summary`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || "Couldn't send it. Please try again.");
      setSent(true);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (sent) {
    return (
      <p role="status" className="mt-3 flex items-center gap-2 text-sm font-medium text-primary">
        <Check className="h-4 w-4" /> Sent. Check your inbox.
      </p>
    );
  }

  if (!open) {
    return (
      <Button variant="outline" size="sm" className="mt-3" onClick={() => setOpen(true)} data-testid="button-email-parent">
        <Mail className="mr-2 h-4 w-4" /> Email this to a parent
      </Button>
    );
  }

  return (
    <form onSubmit={send} className="mt-3 space-y-2" aria-label="Email this summary to a parent">
      <div className="flex gap-2">
        <Input
          type="email"
          required
          autoFocus
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="Parent's email"
          aria-label="Parent's email"
          data-testid="input-parent-email"
        />
        <Button type="submit" disabled={busy || !email.trim()} data-testid="button-send-summary">
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">For grown-ups. We send this one email and don't save the address.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </form>
  );
}
