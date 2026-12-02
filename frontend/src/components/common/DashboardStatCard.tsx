"use client";

interface DashboardStatCardProps {
  label: string;
  value: string | number;
  helperText?: string;
  icon: React.ReactNode;
  accent?: "navy" | "emerald" | "amber" | "rose";
}

export function DashboardStatCard({
  label,
  value,
  helperText,
  icon,
  accent = "navy",
}: DashboardStatCardProps) {
  const accentStyles: Record<NonNullable<DashboardStatCardProps["accent"]>, string> = {
    navy: "bg-[#0f294a]/10 text-[#0f294a]",
    emerald: "bg-emerald-50 text-emerald-700",
    amber: "bg-amber-50 text-amber-700",
    rose: "bg-rose-50 text-rose-700",
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium uppercase tracking-wide text-slate-500">
            {label}
          </p>
          <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
          {helperText && (
            <p className="mt-1 text-xs text-slate-600">{helperText}</p>
          )}
        </div>
        <div
          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${accentStyles[accent]}`}
        >
          {icon}
        </div>
      </div>
    </div>
  );
}
