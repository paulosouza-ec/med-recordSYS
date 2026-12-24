"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AuthGate } from "@/components/auth-gate";
import { ProntuarioWorkspace } from "@/components/prontuario-workspace";

interface AuthMeResponse {
  user: {
    userId: string;
    email: string;
    name: string;
  } | null;
  googleClientId: string;
}

export default function HomePage() {
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery<AuthMeResponse>({
    queryKey: ["auth-me"],
    queryFn: async () => {
      const res = await fetch("/api/auth/me");
      if (!res.ok) throw new Error("Falha ao verificar sessão.");
      return res.json();
    },
  });

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    queryClient.setQueryData<AuthMeResponse>(["auth-me"], (old) => ({
      user: null,
      googleClientId: old?.googleClientId || "",
    }));
    queryClient.removeQueries({
      predicate: (query) => query.queryKey[0] !== "auth-me",
    });
  }

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-sm text-muted-foreground">
        Carregando ProntoFlow...
      </div>
    );
  }

  if (!data?.user) {
    return (
      <AuthGate
        googleClientId={data?.googleClientId || ""}
        onAuthenticated={() =>
          queryClient.invalidateQueries({ queryKey: ["auth-me"] })
        }
      />
    );
  }

  return <ProntuarioWorkspace user={data.user} onLogout={handleLogout} />;
}
