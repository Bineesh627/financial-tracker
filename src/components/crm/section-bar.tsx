export function SectionBar({ subtitle, actions }: { subtitle?: string; actions?: React.ReactNode }) {
  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
      {subtitle && <p className="max-w-prose text-sm text-muted">{subtitle}</p>}
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
