import type { Metadata } from "next";
import { LeadForm } from "@/components/leads/lead-form";
import { PageHeader } from "@/components/shared/display";

export const metadata: Metadata = { title: "Add lead" };
export default function NewLeadPage() {
  return (
    <>
      <PageHeader title="Add lead" description="Fields marked * are required. The lead ID is assigned when you save." />
      <LeadForm />
    </>
  );
}
