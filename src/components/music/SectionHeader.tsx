import { ArrowRight } from "lucide-react";

interface Props { title: string; subtitle?: string; action?: string; onAction?: () => void; }
export default function SectionHeader({ title, subtitle, action = "View all", onAction }: Props) {
  return (
    <div className="section-header">
      <div><h2>{title}</h2>{subtitle && <p>{subtitle}</p>}</div>
      {onAction && <button className="text-action" onClick={onAction}>{action}<ArrowRight size={15} /></button>}
    </div>
  );
}
