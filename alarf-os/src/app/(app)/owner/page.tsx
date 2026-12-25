import { Head } from "@/components/display";
import { Owners } from "@/components/owners";
import { getOwners, getProjects } from "@/lib/data";

export const metadata = { title: "Owners" };
export default async function Page() {
  const [owners, projects] = await Promise.all([getOwners(), getProjects()]);
  return <><Head title="House owners" /><Owners list={owners.map((o) => ({ ...o, deals: projects.filter((p) => p.owner_id === o.id).map(({ id, no, name, deal_price }) => ({ id, no, name, deal_price })) }))} /></>;
}
