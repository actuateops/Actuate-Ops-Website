// The back office (and its public pages: invoices, passes, portals,
// booking), started by src/main.tsx on every address that isn't the
// client's website. Its styles load with it, so the website never gets them.

import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "react-router";
import { router } from "./router.tsx";
import { ApiError } from "../lib/api.ts";
import "../styles/app.css";

export function startBackOffice(root: HTMLElement): void {
  const queryClient = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 15_000,
        retry: (count, err) => count < 2 && !(err instanceof ApiError && [400, 401, 403, 404, 409].includes(err.status)),
        refetchOnWindowFocus: true,
      },
    },
  });
  createRoot(root).render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </StrictMode>,
  );
}
