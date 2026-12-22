import { showDate } from "../../attendance/attendanceUtils";

/* Price list helpers (Price List, Special, Derived, Budgeted). */

export const KIND_TYPE = { base: "Base", special: "Special", derived: "Derived", budgeted: "Budgeted" };
export const LIST_TYPE_LABEL = { B: "Batch", L: "List" };
export { showDate };

/** 2-decimal amount ("" stays ""). */
export const amt = (v, dp = 2) => (v === "" || v === null || v === undefined || Number.isNaN(Number(v)) ? "" : Number(v).toFixed(dp));

const MONTHS = { JAN: 1, FEB: 2, MAR: 3, APR: 4, MAY: 5, JUN: 6, JUL: 7, AUG: 8, SEP: 9, OCT: 10, NOV: 11, DEC: 12 };
const pad = (n) => String(n).padStart(2, "0");

/** A CSV date (05-Dec-2026, 05-12-2026, 05/12/2026, 2026-12-05; 2-digit years are 20xx) -> "2026-12-05"; else as given. */
export const csvDate = (raw) => {
  const v = String(raw || "").trim();
  if (!v) return "";
  let m = v.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return `${m[1]}-${pad(m[2])}-${pad(m[3])}`;
  m = v.match(/^(\d{1,2})[-/ .]([A-Za-z]{3})[A-Za-z]*[-/ .](\d{2}|\d{4})$/);
  if (m && MONTHS[m[2].toUpperCase()]) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${pad(MONTHS[m[2].toUpperCase()])}-${pad(m[1])}`;
  }
  m = v.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
  if (m) {
    const y = m[3].length === 2 ? `20${m[3]}` : m[3];
    return `${y}-${pad(m[2])}-${pad(m[1])}`;
  }
  return v;
};

/** One CSV line -> cells (quotes and "" inside quotes handled). */
const csvCells = (line) => {
  const out = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === ",") {
      out.push(cell.trim());
      cell = "";
    } else cell += ch;
  }
  out.push(cell.trim());
  return out;
};

/*
 * CSV columns by kind, as the old pages' files (the upload reads the columns by their heading, so either
 * order works):
 *   base     Item Code, Item Description, List Type, Slab, From Date, To Date, From Lot, To Lot, Rate, Unit
 *   special  Item Series, Item Code, Item Description, Unit, List Type, Slab, From Date, To Date, From Lot, To Lot, Rate
 */
export const CSV_COLUMNS = {
  base: [
    ["itemCode", "Item Code"],
    ["descr", "Item Description"],
    ["listType", "List Type"],
    ["slab", "Slab"],
    ["effFrom", "From Date"],
    ["effTo", "To Date"],
    ["lotFrom", "From Lot"],
    ["lotTo", "To Lot"],
    ["rate", "Rate"],
    ["unit", "Unit"],
  ],
  special: [
    ["itemSer", "Item Series"],
    ["itemCode", "Item Code"],
    ["descr", "Item Description"],
    ["unit", "Unit"],
    ["listType", "List Type"],
    ["slab", "Slab"],
    ["effFrom", "From Date"],
    ["effTo", "To Date"],
    ["lotFrom", "From Lot"],
    ["lotTo", "To Lot"],
    ["rate", "Rate"],
  ],
};

const HEAD_KEYS = [
  ["itemCode", /^item\s*code$/],
  ["itemSer", /^item\s*ser(ies)?$/],
  ["descr", /^item\s*de(s)?cr/],
  ["listType", /^list\s*type$/],
  ["slab", /^slab(\s*no)?$/],
  ["effFrom", /^(from\s*date|eff(ective)?\s*from)$/],
  ["effTo", /^(to\s*date|eff(ective)?\s*to)$/],
  ["lotFrom", /^(from\s*lot|lot\s*(no\s*)?from)$/],
  ["lotTo", /^(to\s*lot|lot\s*(no\s*)?to)$/],
  ["rate", /^rate$/],
  ["unit", /^unit$/],
];

/**
 * Reads a price list CSV. The first line must be the heading (the downloaded file's). Lines without an
 * item code or a rate are skipped (the download has an empty line for an item with no slab).
 * Returns { rows: [{ line, itemCode, itemSer, unit, listType, slab, effFrom, effTo, lotFrom, lotTo, rate }], error }.
 */
export const parsePlCsv = (text, kind) => {
  const lines = String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/);
  const head = csvCells(lines[0] || "").map((h) => h.toLowerCase().replace(/\s+/g, " ").trim());
  const index = {};
  head.forEach((h, i) => {
    const hit = HEAD_KEYS.find(([, re]) => re.test(h));
    if (hit && index[hit[0]] === undefined) index[hit[0]] = i;
  });
  if (index.itemCode === undefined || index.rate === undefined) {
    // No heading: the old files' column order.
    CSV_COLUMNS[kind].forEach(([key], i) => (index[key] = i));
  }
  const missing = ["itemCode", "listType", "effFrom", "rate"].filter((k) => index[k] === undefined);
  if (missing.length) return { rows: [], error: "The file's first line must be the column headings of the downloaded file." };
  const start = head.some((h) => HEAD_KEYS.some(([, re]) => re.test(h))) ? 1 : 0;
  const rows = [];
  for (let i = start; i < lines.length; i += 1) {
    if (!lines[i].trim()) continue;
    const c = csvCells(lines[i]);
    const cell = (k) => (index[k] === undefined ? "" : c[index[k]] || "");
    const itemCode = cell("itemCode").toUpperCase();
    const rate = cell("rate").replace(/,/g, "");
    if (!itemCode || rate === "") continue;
    rows.push({
      line: i + 1,
      itemCode,
      itemSer: cell("itemSer").toUpperCase(),
      unit: cell("unit").toUpperCase(),
      listType: cell("listType").trim().charAt(0).toUpperCase(),
      slab: cell("slab"),
      effFrom: csvDate(cell("effFrom")),
      effTo: csvDate(cell("effTo")),
      lotFrom: cell("lotFrom").toUpperCase(),
      lotTo: cell("lotTo").toUpperCase(),
      rate,
    });
  }
  return { rows, error: rows.length ? "" : "The file has no rows with an item code and a rate." };
};

const csvValue = (v) => {
  const s = String(v ?? "");
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** Saves rows as a CSV file with the kind's columns (dates as dd-Mon-yyyy, list type as Batch / List). */
export const downloadPlCsv = (rows, kind, fileName) => {
  const cols = CSV_COLUMNS[kind];
  const value = (r, key) => {
    if (key === "effFrom" || key === "effTo") return showDate(r[key]);
    if (key === "listType") return LIST_TYPE_LABEL[r.listType] || r.listType || "";
    if (key === "rate") return amt(r.rate);
    return r[key] ?? "";
  };
  const text = [cols.map(([, h]) => h), ...rows.map((r) => cols.map(([k]) => value(r, k)))]
    .map((line) => line.map(csvValue).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob(["\uFEFF", text], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName.replace(/[\\/:*?"<>|]+/g, "-");
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};
