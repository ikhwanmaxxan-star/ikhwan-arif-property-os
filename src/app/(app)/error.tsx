"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-3 text-center">
      <h1 className="text-lg font-semibold">This page could not load</h1>
      <p className="max-w-sm text-sm text-muted-foreground">Your records are safe. Check your connection, then try again.</p>
      <Button onClick={() => retry()}>Try again</Button>
    </div>
  );
}
