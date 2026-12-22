"use client";

import { useRouter } from "next/navigation";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { Button } from "@/components/ui/button";
import { clearDemo } from "@/lib/actions/demo";

export function ClearDemo() {
  const router = useRouter();
  return <ConfirmDelete title="Delete all demo records?" description="The fictional listings and buyers are deleted, together with anything you added in Demo Mode. Your real records stay as they are." action={clearDemo} success="Demo records deleted" onDone={() => router.refresh()}
    trigger={<Button size="sm" variant="outline" className="bg-card text-destructive">Delete demo records</Button>} />;
}
