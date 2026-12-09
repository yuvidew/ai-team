import { Progress } from "@/components/ui/progress";

/**
 * @component UsageMeter
 * @description One ledger line: a label, the used/limit text and a progress bar.
 * @param label What is measured (e.g. "AI tokens").
 * @param description Short explanation under the label.
 * @param used Amount used so far, already formatted.
 * @param limit Allowance, already formatted.
 * @param percent Used share of the allowance, 0 to 100.
 */
export const UsageMeter = ({
  label,
  description,
  used,
  limit,
  percent,
}: {
  label: string;
  description: string;
  used: string;
  limit: string;
  percent: number;
}) => {
  const clamped = Math.min(100, Math.max(0, percent));

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-4">
        <div className="flex flex-col">
          <span className="text-sm font-medium">{label}</span>
          <span className="text-xs text-muted-foreground">{description}</span>
        </div>
        <span className="shrink-0 text-sm tabular-nums">
          {used} <span className="text-muted-foreground">/ {limit}</span>
        </span>
      </div>
      <Progress value={clamped} aria-label={label} />
      {clamped >= 100 && <span className="text-xs text-destructive">Limit reached</span>}
    </div>
  );
};
