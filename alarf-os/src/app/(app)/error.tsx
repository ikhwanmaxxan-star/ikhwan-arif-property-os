"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="panel px-6 py-14 text-center"><p className="wide text-xl font-semibold">Halaman ini tak dapat dibuka</p><p className="mt-1 mb-5 text-dim">Rekod kau tidak terjejas. Semak internet dan cuba lagi.</p><button className="btn btn-main" onClick={reset}>Cuba lagi</button></div>;
}
