import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { PropertyForm } from "@/components/properties/property-form";
import { PageHeader } from "@/components/shared/display";
import { signImages } from "@/lib/queries";
import { getProfile, requireUser } from "@/lib/supabase/server";
import { uuid } from "@/lib/validation";

export const metadata: Metadata = { title: "Edit property" };

export default async function EditPropertyPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const { supabase } = await requireUser();
  const [{ data: property, error }, { data: images }, loan, options] = await Promise.all([
    supabase.from("properties").select("*").eq("id", id).maybeSingle(),
    supabase.from("property_images").select("id, is_main, storage_path").eq("property_id", id).order("is_main", { ascending: false }).order("sort_order"),
    getProfile(),
    supabase.rpc("property_filter_options"),
  ]);
  if (error) throw new Error(error.message);
  if (!property) notFound();
  return (
    <>
      <PageHeader title={`Edit ${property.code}`} description={property.title} />
      <PropertyForm property={property} images={await signImages(images ?? [])} areas={(options.data as { areas: string[] } | null)?.areas ?? []} loan={loan} />
    </>
  );
}
