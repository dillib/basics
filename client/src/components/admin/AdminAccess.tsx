import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { format } from "date-fns";
import { ShieldCheck, UserPlus, Loader2 } from "lucide-react";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";

// Admin > Access (owner only): who can see this dashboard. Owners come from
// the ADMIN_EMAILS setting on the server and can't be removed here.

interface AdminRow {
  id: string;
  email: string | null;
  firstName: string | null;
  lastName: string | null;
  createdAt: string | null;
  isOwner: boolean;
}

/** "404: {"message":"..."}" -> "..." */
export function errorText(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  const json = raw.replace(/^\d{3}:\s*/, "");
  try {
    const parsed = JSON.parse(json);
    if (typeof parsed?.message === "string") return parsed.message;
  } catch {
    /* not JSON */
  }
  return json || "Something went wrong.";
}

export default function AdminAccess() {
  const { toast } = useToast();
  const [email, setEmail] = useState("");

  const { data: admins, isLoading } = useQuery<AdminRow[]>({ queryKey: ["/api/admin/admins"] });

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["/api/admin/admins"] });
    queryClient.invalidateQueries({
      predicate: (q) => typeof q.queryKey[0] === "string" && q.queryKey[0].startsWith("/api/admin/users"),
    });
  };

  const add = useMutation({
    mutationFn: async (value: string) => apiRequest("POST", "/api/admin/admins", { email: value }),
    onSuccess: () => {
      toast({ title: "Access given", description: `${email.trim()} can now open the admin dashboard.` });
      setEmail("");
      refresh();
    },
    onError: (err) => toast({ title: "Couldn't give access", description: errorText(err), variant: "destructive" }),
  });

  const remove = useMutation({
    mutationFn: async (id: string) => apiRequest("DELETE", `/api/admin/admins/${id}`),
    onSuccess: () => {
      toast({ title: "Access removed" });
      refresh();
    },
    onError: (err) => toast({ title: "Couldn't remove access", description: errorText(err), variant: "destructive" }),
  });

  const name = (a: AdminRow) => `${a.firstName || ""} ${a.lastName || ""}`.trim() || "—";

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <ShieldCheck className="h-5 w-5" />
          Admin access
        </CardTitle>
        <CardDescription>
          People listed here can open this dashboard and see platform metrics. Only you, the owner, can add or
          remove them. They need to sign in to BasicsTutor once with Google before you can add them.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <form
          className="flex flex-col gap-2 sm:flex-row"
          onSubmit={(e) => {
            e.preventDefault();
            if (email.trim()) add.mutate(email.trim());
          }}
        >
          <Input
            type="email"
            placeholder="Their Google email address"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="sm:max-w-sm"
            aria-label="Email address to give admin access"
            data-testid="input-admin-email"
          />
          <Button type="submit" disabled={!email.trim() || add.isPending} data-testid="button-add-admin">
            {add.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserPlus className="mr-2 h-4 w-4" />}
            Give access
          </Button>
        </form>

        {isLoading ? (
          <Skeleton className="h-32 w-full" />
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Name</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Role</TableHead>
                <TableHead>Joined</TableHead>
                <TableHead className="text-right" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {(admins ?? []).map((a) => (
                <TableRow key={a.id} data-testid={`admin-row-${a.id}`}>
                  <TableCell className="font-medium">{name(a)}</TableCell>
                  <TableCell className="text-muted-foreground">{a.email || "N/A"}</TableCell>
                  <TableCell>
                    <Badge variant={a.isOwner ? "default" : "secondary"}>{a.isOwner ? "Owner" : "Admin"}</Badge>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {a.createdAt ? format(new Date(a.createdAt), "MMM d, yyyy") : "N/A"}
                  </TableCell>
                  <TableCell className="text-right">
                    {!a.isOwner && (
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={remove.isPending}
                        onClick={() => {
                          if (window.confirm(`Remove admin access for ${a.email || name(a)}?`)) remove.mutate(a.id);
                        }}
                        data-testid={`button-remove-admin-${a.id}`}
                      >
                        Remove
                      </Button>
                    )}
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
