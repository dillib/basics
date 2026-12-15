import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Copy, Download, Mail } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";

// Admin > Waitlist: everyone who asked to hear about Pro, newest first.

interface WaitlistEntry {
  id: string;
  email: string;
  source: string | null;
  userId: string | null;
  createdAt: string | null;
}

interface WaitlistResponse {
  entries: WaitlistEntry[];
  total: number;
}

const SOURCE_LABELS: Record<string, string> = {
  homepage: "Home page",
  pricing: "Pricing",
  "pricing-page": "Pricing page",
  account: "Account page",
  pro: "Pro",
};

/** CSV cell, guarded against spreadsheet formula injection. */
export function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function waitlistCsv(entries: WaitlistEntry[]): string {
  const rows = entries.map((e) =>
    [e.email, e.source ?? "", e.userId ? "yes" : "no", e.createdAt ?? ""].map(csvCell).join(","),
  );
  return ["email,source,has_account,signed_up_at", ...rows].join("\n");
}

export default function AdminWaitlist() {
  const { toast } = useToast();
  const { data, isLoading } = useQuery<WaitlistResponse>({ queryKey: ["/api/admin/waitlist?limit=1000"] });

  const entries = data?.entries ?? [];

  const copyAll = async () => {
    try {
      await navigator.clipboard.writeText(entries.map((e) => e.email).join(", "));
      toast({ title: "Copied", description: `${entries.length} email${entries.length === 1 ? "" : "s"} copied.` });
    } catch {
      toast({ title: "Couldn't copy", description: "Your browser blocked the clipboard.", variant: "destructive" });
    }
  };

  const download = () => {
    const blob = new Blob([waitlistCsv(entries)], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `waitlist-${format(new Date(), "yyyy-MM-dd")}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-row flex-wrap items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2">
              <Mail className="h-5 w-5" />
              Pro waitlist
            </CardTitle>
            <CardDescription>
              {data ? `${data.total} signup${data.total === 1 ? "" : "s"}, newest first` : "Loading…"}
            </CardDescription>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={copyAll} disabled={!entries.length} data-testid="button-copy-waitlist">
              <Copy className="mr-2 h-4 w-4" />
              Copy all emails
            </Button>
            <Button variant="outline" size="sm" onClick={download} disabled={!entries.length} data-testid="button-download-waitlist">
              <Download className="mr-2 h-4 w-4" />
              Download CSV
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : entries.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">No signups yet.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Email</TableHead>
                <TableHead>Signed up from</TableHead>
                <TableHead>Has an account</TableHead>
                <TableHead>Date</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {entries.map((e) => (
                <TableRow key={e.id} data-testid={`waitlist-row-${e.id}`}>
                  <TableCell className="font-medium">
                    <a href={`mailto:${e.email}`} className="hover:underline">
                      {e.email}
                    </a>
                  </TableCell>
                  <TableCell>
                    <Badge variant="secondary">{SOURCE_LABELS[e.source ?? ""] ?? e.source ?? "—"}</Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{e.userId ? "Yes" : "No"}</TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {e.createdAt ? format(new Date(e.createdAt), "MMM d, yyyy h:mm a") : "N/A"}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </CardContent>
    </Card>
  );
}
