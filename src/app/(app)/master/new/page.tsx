import type { Metadata } from "next";
import { MasterForm } from "@/components/master/master-form";
import type { MasterOptions } from "@/components/master/master-filters";
import { PageHeader } from "@/components/shared/display";
import { requireUser } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Add to Master List" };

export default async function NewListingPage() {
  const { supabase } = await requireUser();
  const { data } = await supabase.rpc("master_filter_options");
  const o = data as unknown as MasterOptions | null;
  return (
    <>
      <PageHeader title="Add to Master List" description="For other agents' and owners' listings. Your own listings from My Listings appear here automatically." />
      <MasterForm areas={o?.areas ?? []} sources={o?.sources ?? []} />
    </>
  );
}
