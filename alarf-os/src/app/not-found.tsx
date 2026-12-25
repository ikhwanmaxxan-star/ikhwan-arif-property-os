import Link from "next/link";
export default function NotFound() {
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center"><h1 className="text-2xl font-semibold">Page not found</h1><p className="text-dim">The project may have been deleted.</p><Link href="/projek" className="btn btn-main">See all projects</Link></main>;
}
