import type { Metadata } from "next";
import { PropertyForm } from "@/components/properties/property-form";
import { PageHeader } from "@/components/shared/display";
import { getProfile, requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Add property" };

export default async function NewPropertyPage() {
  const { supabase } = await requireUser();
  const [loan, options] = await Promise.all([getProfile(), supabase.rpc("property_filter_options")]);
  return (
    <>
      <PageHeader title="Add property" description="Fields marked * are required. The property ID is assigned when you save." />
      <PropertyForm areas={(options.data as { areas: string[] } | null)?.areas ?? []} loan={loan} />
    </>
  );
}
