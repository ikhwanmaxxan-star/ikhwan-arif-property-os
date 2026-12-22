import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { MasterForm } from "@/components/master/master-form";
import type { MasterOptions } from "@/components/master/master-filters";
import { PageHeader } from "@/components/shared/display";
import { requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Edit listing" };

export default async function EditListingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { supabase } = await requireUser();
  const [{ data, error }, options] = await Promise.all([supabase.from("master_listings").select("*").eq("id", id).maybeSingle(), supabase.rpc("master_filter_options")]);
  if (error) throw new Error(error.message);
  if (!data) notFound();
  if (data.property_id) redirect(`/properties/${data.property_id}/edit`);
  const o = options.data as unknown as MasterOptions | null;
  return (
    <>
      <PageHeader title={`Edit ${data.code}`} description={data.title} />
      <MasterForm listing={data} areas={o?.areas ?? []} sources={o?.sources ?? []} />
    </>
  );
}
