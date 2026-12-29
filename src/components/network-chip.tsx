import { NETWORK_LABELS } from "@/lib/networks";
import type { Network } from "@/lib/types";

export function NetworkChip({ network }: { network: string }) {
  const known = network in NETWORK_LABELS;
  const label = known ? NETWORK_LABELS[network as Network] : network;
  return <span className={`network-chip network-${network}`}>{label}</span>;
}
