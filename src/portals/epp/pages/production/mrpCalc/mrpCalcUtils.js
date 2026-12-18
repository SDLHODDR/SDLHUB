/* MRP Calculation helpers. */

export const PLAN_TAB = "plan";
export const levelTab = (n) => `lvl${n}`;

// A whole number of up to 14 digits, or blank.
export const isWhole = (v) => String(v ?? "").trim() === "" || /^\d{1,14}$/.test(String(v).trim());

export const toNum = (v) => {
  const n = parseFloat(String(v ?? "").trim());
  return Number.isFinite(n) ? n : 0;
};

export const fmt3 = (v) => (String(v ?? "").trim() === "" ? "" : toNum(v).toFixed(3));

/* The filling plan rows sent by Calculate Plan: a row counts with a filling plan quantity and WO planned above 0. */
export const planErrors = (rows, typed) => {
  const errors = {};
  let any = false;
  for (const r of rows) {
    const t = typed[r.itemCode] || {};
    if (!isWhole(t.fpQty)) errors[r.itemCode] = "Whole number";
    else if (!isWhole(t.batches)) errors[r.itemCode] = "Whole number";
    else if (String(t.fpQty ?? "").trim() !== "" && toNum(t.batches) > 0) {
      if (!t.bomCode) errors[r.itemCode] = "Select a BOM";
      any = true;
    }
  }
  return { errors, any };
};

/* A row's WO Planned is open once it has a filling plan above 0 or a planned value (as the old page). */
export const batchesOpen = (row, t) => toNum(row.batches) > 0 || toNum(t?.fpQty) > 0;
