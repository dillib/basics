import { useQuery } from "@tanstack/react-query";
import { format } from "date-fns";
import { Copy, ShoppingBag } from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";

// Admin > Merch: requests from the /merch page. Separate from the Pro waitlist.

interface MerchSummary {
  total: number;
  byItem: { item: string; name: string; count: number; sizes: Record<string, number> }[];
  requests: { id: string; email: string; item: string; size: string | null; createdAt: string }[];
}

/** Merch requests (/merch): what people want, most-wanted first. */
export default function AdminMerch() {
  const { toast } = useToast();
  const { data, isLoading } = useQuery<MerchSummary>({ queryKey: ["/api/admin/merch"] });
  const names = Object.fromEntries((data?.byItem ?? []).map((b) => [b.item, b.name]));

  const copyFor = async (item: string) => {
    const emails = Array.from(new Set((data?.requests ?? []).filter((r) => r.item === item).map((r) => r.email)));
    try {
      await navigator.clipboard.writeText(emails.join(", "));
      toast({ title: "Copied", description: `${emails.length} email${emails.length === 1 ? "" : "s"} for ${names[item]}.` });
    } catch {
      toast({ title: "Couldn't copy", variant: "destructive" });
    }
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShoppingBag className="h-5 w-5" />
          Merch requests
        </CardTitle>
        <CardDescription>
          {data ? `${data.total} request${data.total === 1 ? "" : "s"} from the /merch page, most-wanted first` : "Loading…"}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <>
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Item</TableHead>
                  <TableHead>Requests</TableHead>
                  <TableHead>Sizes</TableHead>
                  <TableHead className="text-right" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {(data?.byItem ?? []).map((b) => (
                  <TableRow key={b.item} data-testid={`merch-summary-${b.item}`}>
                    <TableCell className="font-medium">{b.name}</TableCell>
                    <TableCell>{b.count}</TableCell>
                    <TableCell className="text-sm text-muted-foreground">
                      {Object.entries(b.sizes).map(([sz, n]) => `${sz}: ${n}`).join(" · ") || "—"}
                    </TableCell>
                    <TableCell className="text-right">
                      {b.count > 0 && (
                        <Button variant="ghost" size="sm" onClick={() => copyFor(b.item)}>
                          <Copy className="mr-2 h-4 w-4" /> Copy emails
                        </Button>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {(data?.requests.length ?? 0) > 0 && (
              <div>
                <h4 className="mb-2 text-sm font-medium text-muted-foreground">Latest requests</h4>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Email</TableHead>
                      <TableHead>Item</TableHead>
                      <TableHead>Size</TableHead>
                      <TableHead>Date</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data!.requests.slice(0, 100).map((r) => (
                      <TableRow key={r.id}>
                        <TableCell className="font-medium">
                          <a href={`mailto:${r.email}`} className="hover:underline">{r.email}</a>
                        </TableCell>
                        <TableCell>{names[r.item] ?? r.item}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{r.size ?? "—"}</TableCell>
                        <TableCell className="text-sm text-muted-foreground">{format(new Date(r.createdAt), "MMM d, yyyy h:mm a")}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}

