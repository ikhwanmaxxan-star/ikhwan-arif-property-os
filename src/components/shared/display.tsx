import Link from "next/link";
import { shown } from "@/lib/constants";
import { cn } from "@/lib/utils";

export function PageHeader({ title, description, children }: { title: React.ReactNode; description?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <header className="dark page-band mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 rounded-2xl px-5 py-5 text-foreground sm:px-7 sm:py-6">
      <div className="min-w-0">
        <h1 className="text-xl font-bold tracking-tight text-balance break-words sm:text-2xl">{title}</h1>
        {description && <div className="mt-1 text-sm text-muted-foreground">{description}</div>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function Panel({ title, action, children, className, bodyClass }: { title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string; bodyClass?: string }) {
  return (
    <section className={cn("rounded-xl border bg-card", className)}>
      {title && (
        <div className="flex min-h-12 items-center justify-between gap-3 border-b px-5 py-2">
          <h2 className="text-sm font-semibold">{title}</h2>
          {action}
        </div>
      )}
      <div className={cn("p-5", bodyClass)}>{children}</div>
    </section>
  );
}

export const PanelLink = ({ href, children }: { href: string; children: React.ReactNode }) => (
  <Link href={href} className="text-[13px] font-medium text-brand hover:underline">{children}</Link>
);

export function EmptyState({ icon: Icon, title, description, children, compact }: { icon: React.ComponentType<{ className?: string }>; title: string; description?: string; children?: React.ReactNode; compact?: boolean }) {
  return (
    <div className={cn("flex flex-col items-center justify-center gap-1 text-center", compact ? "py-6" : "rounded-xl border bg-card px-6 py-16")}>
      <Icon className="mb-2 size-6 text-muted-foreground/60" />
      <p className="text-sm font-medium">{title}</p>
      {description && <p className="max-w-sm text-sm text-muted-foreground">{description}</p>}
      {children && <div className="mt-4 flex flex-wrap justify-center gap-2">{children}</div>}
    </div>
  );
}

// Colour is reserved for state that needs a decision; everything else stays neutral.
const TONES = {
  green: "bg-ok-soft text-ok",
  amber: "bg-warn-soft text-warn",
  red: "bg-bad-soft text-bad",
  blue: "bg-info-soft text-info",
  navy: "bg-primary text-primary-foreground",
  grey: "bg-secondary text-muted-foreground",
};
const TONE_OF: Record<string, keyof typeof TONES> = {
  Available: "green", Active: "green", Verified: "green", Converted: "green", Completed: "green",
  Pending: "amber", Reserved: "amber", Warm: "amber", "In Progress": "amber", "Follow-Up Required": "amber", Medium: "amber",
  Expired: "red", Overdue: "red", Hot: "red", High: "red",
  New: "blue", Contacted: "blue", Qualified: "blue", "Viewing Arranged": "blue", Negotiation: "blue",
  Sold: "navy", Rented: "navy", Published: "green", "Ready to Advertise": "blue",
  "COA Allowed": "green", Allowed: "green", "No COA": "red", "Not Allowed": "red",
  "Subject to Discussion": "amber", "Pending Approval": "amber", Connected: "green", "Waiting for you": "amber", Saved: "blue", Closed: "navy", Auction: "amber", Booked: "amber", "Ask first": "blue", "New Project": "blue", "Recheck Required": "amber", "High confidence": "green", "Medium confidence": "blue", "Low confidence": "amber", Accepted: "green",
};
export function StatusBadge({ value, className }: { value: string; className?: string }) {
  return (
    <span className={cn("inline-flex h-5.5 shrink-0 items-center rounded-md px-2 text-xs font-medium whitespace-nowrap", TONES[TONE_OF[value] ?? "grey"], className)}>
      {shown(value)}
    </span>
  );
}

export function DetailList({ items, className, blank = "–" }: { items: [string, React.ReactNode][]; className?: string; blank?: string }) {
  return (
    <dl className={cn("grid grid-cols-2 gap-x-6 gap-y-4", className)}>
      {items.map(([k, v]) => (
        <div key={k} className="min-w-0">
          <dt className="text-xs text-muted-foreground">{k}</dt>
          <dd className="mt-0.5 text-sm break-words">{v === null || v === undefined || v === "" || v === "–" ? blank : v}</dd>
        </div>
      ))}
    </dl>
  );
}

export function Pagination({ page, count, size, params, base }: { page: number; count: number; size: number; params: Record<string, string | string[] | undefined>; base: string }) {
  const pages = Math.ceil(count / size);
  if (pages <= 1) return null;
  const href = (n: number) => {
    const u = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => typeof v === "string" && k !== "page" && u.set(k, v));
    if (n > 1) u.set("page", String(n));
    return `${base}?${u}`;
  };
  const cls = "rounded-md border bg-card px-3 py-1.5 text-sm font-medium hover:bg-accent";
  return (
    <nav aria-label="Pages" className="mt-5 flex items-center justify-between gap-3">
      <p className="text-sm text-muted-foreground">Page {page} of {pages}</p>
      <div className="flex gap-2">
        {page > 1 && <Link className={cls} href={href(page - 1)}>Previous</Link>}
        {page < pages && <Link className={cls} href={href(page + 1)}>Next</Link>}
      </div>
    </nav>
  );
}
