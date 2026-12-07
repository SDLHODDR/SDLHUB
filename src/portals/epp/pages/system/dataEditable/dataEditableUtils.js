/* Editable screen: column helpers. */

export const NUMERIC = ["NUMBER", "FLOAT"];

/** "VARCHAR2(30)", "NUMBER(10,2)", "DATE". */
export const typeLabel = (col) => {
  if (NUMERIC.includes(col.type) && col.precision != null)
    return `${col.type}(${col.precision}${col.scale ? `,${col.scale}` : ""})`;
  if (col.size && !NUMERIC.includes(col.type) && col.type !== "DATE") return `${col.type}(${col.size})`;
  return col.type;
};
