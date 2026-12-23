import type { Status } from "@/widgets/ops-eng/schemas";

export type { Status };

export type DataSource = "AX" | "FAA" | "WMS" | "K3" | "PGA" | "Ops.Eng";

export interface LogistikWidgetData {
  value: number;
  unit: string;
  monthly: { label: string; value: number }[];
  target?: number | null;
  status: Status;
  pic: string;
  source: DataSource[];
  isDummy: boolean;
  updatedAt: string;
}
