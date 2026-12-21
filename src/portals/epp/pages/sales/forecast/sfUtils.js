/* Sales Forecast helpers. */

/*
 * Upload (old salesforecast_sv.php?upload): a CSV of Item Code, Quantity. As the old upload, rows without a quantity
 * above 0 are skipped (so a heading row is too). Returns [{ itemCode, quantity, line }].
 */
export const parseSfCsv = (text) =>
  String(text || "")
    .replace(/^\uFEFF/, "")
    .split(/\r?\n/)
    .map((raw, i) => {
      const [itemCode = "", quantity = ""] = raw.split(",").map((c) => c.replace(/^"|"$/g, "").trim());
      return { itemCode: itemCode.toUpperCase(), quantity, line: i + 1 };
    })
    .filter((r) => r.itemCode && Number(r.quantity) > 0);
