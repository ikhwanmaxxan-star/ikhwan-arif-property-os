"use client";

import { createContext, useContext, useId, useState, useTransition } from "react";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { shown } from "@/lib/constants";
import type { Result } from "@/lib/types";
import { cn } from "@/lib/utils";

const ErrorsContext = createContext<Record<string, string>>({});
type Errors = Record<string, string>;

export const readForm = (form: HTMLFormElement) => Object.fromEntries(new FormData(form)) as Record<string, unknown>;

/** Runs a server action with a pending flag, inline field errors and toasts. */
export function useFormAction() {
  const [pending, start] = useTransition();
  const [errors, setErrors] = useState<Errors>({});
  function run<T>(action: () => Promise<Result<T>>, onSuccess?: (data: T) => void | Promise<void>) {
    start(async () => {
      try {
        const r = await action();
        if (r.ok) {
          setErrors({});
          await onSuccess?.(r.data);
          return;
        }
        setErrors(r.fieldErrors ?? {});
        toast.error(r.error);
        const first = Object.keys(r.fieldErrors ?? {})[0];
        if (first)
          requestAnimationFrame(() => {
            const el = document.querySelector<HTMLElement>(`[name="${CSS.escape(first)}"]:not([type="hidden"])`);
            el?.focus();
            el?.scrollIntoView({ block: "center" });
          });
      } catch (e) {
        // Next.js signals redirects by throwing; let those through.
        if (e && typeof e === "object" && "digest" in e && String(e.digest).startsWith("NEXT_")) throw e;
        console.error(e);
        toast.error("Could not reach the server. Check your connection and try again.");
      }
    });
  }
  return { pending, errors, setErrors, run };
}

export const FormErrors = ({ errors, children }: { errors: Errors; children: React.ReactNode }) => (
  <ErrorsContext.Provider value={errors}>{children}</ErrorsContext.Provider>
);

type FieldProps = { name: string; label: string; required?: boolean; hint?: React.ReactNode; className?: string };

function Field({ name, label, required, hint, className, children }: FieldProps & { children: (a: { id: string; "aria-invalid"?: true; "aria-describedby"?: string; name: string }) => React.ReactNode }) {
  const id = useId();
  const error = useContext(ErrorsContext)[name];
  return (
    <div className={cn("min-w-0 space-y-1.5", className)}>
      <Label htmlFor={id} className="text-[13px]">
        {label}
        {required && <span className="-ml-1 text-destructive" aria-hidden>*</span>}
      </Label>
      {children({ id, name, ...(error ? { "aria-invalid": true as const } : {}), ...(error || hint ? { "aria-describedby": `${id}-d` } : {}) })}
      {(error || hint) && (
        <p id={`${id}-d`} className={cn("text-xs", error ? "text-destructive" : "text-muted-foreground")}>{error ?? hint}</p>
      )}
    </div>
  );
}

export function TextField({ prefix, suffix, className, hint, label, name, required, ...props }: FieldProps & Omit<React.ComponentProps<"input">, "prefix" | "name"> & { prefix?: string; suffix?: string }) {
  return (
    <Field {...{ name, label, required, hint, className }}>
      {(a) =>
        prefix || suffix ? (
          <div className="relative">
            {prefix && <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-sm text-muted-foreground">{prefix}</span>}
            <Input {...a} {...props} className={cn("bg-card", prefix && "pl-10", suffix && "pr-14")} />
            {suffix && <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center text-xs text-muted-foreground">{suffix}</span>}
          </div>
        ) : (
          <Input {...a} {...props} className="bg-card" />
        )
      }
    </Field>
  );
}

export const MoneyField = (p: React.ComponentProps<typeof TextField>) => <TextField prefix="RM" inputMode="decimal" autoComplete="off" {...p} />;

export function AreaField({ className, hint, label, name, required, ...props }: FieldProps & Omit<React.ComponentProps<"textarea">, "name">) {
  return (
    <Field {...{ name, label, required, hint, className }}>
      {(a) => <Textarea {...a} rows={3} {...props} className="bg-card" />}
    </Field>
  );
}

export function SelectField({ options, placeholder, className, hint, label, name, required, ...props }: FieldProps & { options: readonly string[]; placeholder?: string } & Omit<React.ComponentProps<"select">, "size" | "name">) {
  return (
    <Field {...{ name, label, required, hint, className }}>
      {(a) => (
        <div className="[&>div]:w-full">
          <NativeSelect {...a} {...props} className="bg-card">
            {placeholder !== undefined && <option value="">{placeholder}</option>}
            {options.map((o) => <option key={o} value={o}>{shown(o)}</option>)}
          </NativeSelect>
        </div>
      )}
    </Field>
  );
}

export function SubmitButton({ pending, children, ...props }: { pending: boolean } & React.ComponentProps<typeof Button>) {
  return (
    <Button type="submit" disabled={pending} aria-busy={pending} {...props}>
      {pending && <Loader2 className="animate-spin" />}
      {children}
    </Button>
  );
}
