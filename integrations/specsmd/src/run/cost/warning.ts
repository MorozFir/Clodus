import type { RunExec } from "../types.js";

export interface CostWarning {
  readonly bolt: string;
  readonly known_total_usd: number;
  readonly unknown_count: number;
  readonly threshold_usd: number;
  readonly warning: boolean;
  readonly delivery: "sent" | "undelivered" | "unknown";
}

export interface EvaluateBoltCostOptions {
  readonly root: string;
  readonly bolt: string;
  readonly env?: NodeJS.ProcessEnv;
  readonly now?: () => string;
  readonly notify?: (warning: CostWarning) => Promise<void>;
}

export async function evaluateBoltCost(
  _options: EvaluateBoltCostOptions,
): Promise<CostWarning> {
  throw new Error("NotImplementedError");
}

export async function sendCostWarning(_options: {
  readonly root: string;
  readonly owningRun: string | null;
  readonly dispatch?: string;
  readonly warning: CostWarning;
  readonly exec: RunExec;
}): Promise<CostWarning["delivery"]> {
  throw new Error("NotImplementedError");
}
