// Save / Hide / Applied marks (table item_status, migration 006).
export type Mark = "saved" | "hidden" | "applied";
export type MarkKind = "job" | "drop" | "flight" | "event";
export type MarkRow = { kind: MarkKind; item_key: string; status: Mark };

// What "applied" means for each kind of item.
export const DONE_LABEL: Record<MarkKind, string> = { job: "Applied", drop: "Entered", flight: "Booked", event: "Going" };

export function toMap(rows: MarkRow[] | null | undefined): Record<string, Mark> {
  return Object.fromEntries((rows ?? []).map((r) => [r.item_key, r.status]));
}
