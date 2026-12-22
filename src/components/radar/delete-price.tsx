"use client";

import { Trash2 } from "lucide-react";
import { ConfirmDelete } from "@/components/shared/confirm-delete";
import { Button } from "@/components/ui/button";
import { deleteMarketRecord } from "@/lib/actions/radar";

export const DeleteMarketPrice = ({ id }: { id: string }) => <ConfirmDelete title="Delete this price?" description="Estimates will be worked out again without it." action={() => deleteMarketRecord(id)} success="Price deleted" trigger={<Button variant="ghost" size="icon" aria-label="Delete price" className="shrink-0 text-muted-foreground"><Trash2 /></Button>} />;
