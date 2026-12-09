"use client";

import { MutationCache, QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { logError } from "@/lib/error-log";

export function createQueryClient() {
  return new QueryClient({
    queryCache: new QueryCache({
      onError: (error, query) => {
        const category = query.queryKey[0];
        const known = ["production", "production-history", "notifications", "travo"];
        logError(`Browser: query ${typeof category === "string" && known.includes(category) ? category : "lainnya"} gagal`, error);
      }
    }),
    mutationCache: new MutationCache({ onError: (error) => logError("Browser: perubahan data gagal", error) }),
    defaultOptions: { queries: { staleTime: 30_000, refetchOnWindowFocus: false } }
  });
}

export function QueryProvider({ children }: Readonly<{ children: React.ReactNode }>) {
  const [client] = useState(createQueryClient);
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
