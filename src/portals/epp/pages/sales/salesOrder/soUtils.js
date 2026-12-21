/* Sales Order helpers. */

export const SO_STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", O: "bg-success", C: "bg-dark", X: "bg-danger" };

/* '' when a whole quantity above 0, else the message. */
export const soQtyError = (value) => {
  const v = String(value ?? "").trim();
  if (!v) return "Please enter the quantity.";
  if (!/^\d{1,10}$/.test(v) || Number(v) <= 0) return "Please enter a whole quantity above 0.";
  return "";
};

/*
 * Upload Item CSV (Item Code, Quantity, Free Quantity[, Offer]): the first row is the heading; rows without a
 * quantity above 0 are skipped (as the old upload). Returns [{ itemCode, quantity, free, offer, line }].
 */
export const parseSoCsv = (text) => {
  const rows = [];
  const lines = String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/);
  lines.forEach((raw, i) => {
    if (i === 0 || !raw.trim()) return;
    const cells = [];
    let cur = "";
    let quoted = false;
    for (const ch of raw) {
      if (ch === '"') quoted = !quoted;
      else if (ch === "," && !quoted) {
        cells.push(cur);
        cur = "";
      } else cur += ch;
    }
    cells.push(cur);
    const [itemCode = "", quantity = "", free = "", offer = ""] = cells.map((c) => c.trim());
    if (!(Number(quantity) > 0)) return;
    rows.push({ itemCode: itemCode.toUpperCase(), quantity, free, offer, line: i + 1 });
  });
  return rows;
};
