import type { ButtonHTMLAttributes, ReactNode } from "react";

type Variant = "primary" | "secondary" | "danger" | "link";

const VARIANTS: Record<Variant, string> = {
  primary: "bg-orange-700 text-white hover:bg-orange-800 shadow-sm",
  secondary: "bg-white text-stone-900 border-2 border-stone-300 hover:border-stone-500",
  danger: "bg-white text-red-800 border-2 border-red-300 hover:border-red-500",
  link: "min-h-0 px-0 py-1 text-orange-800 underline underline-offset-4 hover:text-orange-950",
};

export function Button({
  variant = "primary",
  className = "",
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type={type}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold transition-colors focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-orange-500 disabled:cursor-not-allowed disabled:opacity-50 ${VARIANTS[variant]} ${className}`}
      {...props}
    />
  );
}

type AlertTone = "info" | "warning" | "error" | "success";

const ALERTS: Record<AlertTone, string> = {
  info: "border-sky-300 bg-sky-50 text-sky-950",
  warning: "border-amber-400 bg-amber-50 text-amber-950",
  error: "border-red-400 bg-red-50 text-red-950",
  success: "border-emerald-400 bg-emerald-50 text-emerald-950",
};

export function Alert({ tone, title, children }: { tone: AlertTone; title?: string; children?: ReactNode }) {
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`rounded-xl border-2 p-4 ${ALERTS[tone]}`}>
      {title && <p className="font-semibold">{title}</p>}
      {children && <div className={title ? "mt-1" : ""}>{children}</div>}
    </div>
  );
}

export function Spinner({ label }: { label: string }) {
  return (
    <div role="status" className="flex items-center gap-3 py-2 text-stone-700">
      <span
        aria-hidden
        className="h-6 w-6 animate-spin rounded-full border-4 border-orange-200 border-t-orange-700"
      />
      <span>{label}</span>
    </div>
  );
}

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <section className={`rounded-2xl bg-white p-5 shadow-sm ring-1 ring-stone-200 ${className}`}>{children}</section>;
}

export function StepTitle({ children, hint }: { children: ReactNode; hint?: ReactNode }) {
  return (
    <div className="mb-4">
      <h2 className="text-2xl font-bold">{children}</h2>
      {hint && <p className="mt-1 text-stone-600">{hint}</p>}
    </div>
  );
}

/** A label styled as a button that opens the camera or photo picker. */
export function PhotoPicker({
  label,
  camera,
  onFile,
  variant = "secondary",
}: {
  label: string;
  camera?: boolean;
  onFile: (file: File) => void;
  variant?: Variant;
}) {
  return (
    <label
      className={`inline-flex min-h-12 cursor-pointer items-center justify-center gap-2 rounded-xl px-5 py-3 text-base font-semibold transition-colors focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-orange-500 ${VARIANTS[variant]}`}
    >
      {label}
      <input
        type="file"
        accept="image/*"
        {...(camera ? { capture: "environment" as const } : {})}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = "";
          if (file) onFile(file);
        }}
      />
    </label>
  );
}
