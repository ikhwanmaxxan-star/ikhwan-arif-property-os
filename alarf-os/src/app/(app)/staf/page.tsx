import { Head } from "@/components/display";
import { StaffList } from "@/components/staff";
import { getSettings, getStaff } from "@/lib/data";

export const metadata = { title: "Staff" };
export default async function Page() {
  const [list, s] = await Promise.all([getStaff(), getSettings()]);
  return <><Head title="Staff and payslips" /><StaffList list={list} hasLogo={Boolean(s.logo_path)} /></>;
}
