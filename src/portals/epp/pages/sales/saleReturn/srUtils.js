import { SD_STATUS_BADGE } from "../soDespatch/sdUtils";

/* Sale Return: the status badge's colour (same statuses as SO Despatch). */
export const srBadge = (status) => SD_STATUS_BADGE[status] || "bg-secondary";
