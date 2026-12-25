"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return <div className="panel px-6 py-14 text-center"><p className="wide text-xl font-semibold">This page could not be opened</p><p className="mt-1 mb-5 text-dim">Your records are not affected. Check your internet and try again.</p><button className="btn btn-main" onClick={reset}>Try again</button></div>;
}
