import { Head } from "@/components/display";
import { StaffList } from "@/components/staff";
import { getSettings, getStaff } from "@/lib/data";

export const metadata = { title: "Staf" };
export default async function Page() {
  const [list, s] = await Promise.all([getStaff(), getSettings()]);
  return <><Head title="Staf dan payslip" /><StaffList list={list} hasLogo={Boolean(s.logo_path)} /></>;
}
