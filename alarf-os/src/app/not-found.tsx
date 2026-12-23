import Link from "next/link";
export default function NotFound() {
  return <main className="flex min-h-dvh flex-col items-center justify-center gap-4 p-6 text-center"><h1 className="text-2xl font-extrabold">Tak jumpa halaman ini</h1><p className="text-dim">Mungkin projek ini dah dipadam.</p><Link href="/projek" className="btn btn-main">Lihat semua projek</Link></main>;
}
