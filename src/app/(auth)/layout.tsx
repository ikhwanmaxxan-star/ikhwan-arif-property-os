import { Logo } from "@/components/layout/nav";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="os-access grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="flex flex-col justify-between bg-sidebar p-6 text-white lg:p-12">
        <Logo />
        <div className="hidden lg:block">
          <p className="text-3xl leading-snug font-semibold tracking-tight">Find the right home<br />for every buyer, fast.</p>
          <p className="mt-4 max-w-sm text-sm text-sidebar-foreground">Your listings, buyers and follow-ups in one private workspace.</p>
        </div>
        <span className="hidden lg:block" />
      </div>
      <main className="flex items-start justify-center px-6 py-10 lg:items-center"><div className="os-signin w-full max-w-md">{children}</div></main>
    </div>
  );
}
