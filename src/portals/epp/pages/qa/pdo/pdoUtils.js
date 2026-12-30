/* PDO Entry: statuses, the form's fields and the step names. */

export const PDO_BADGE = {
  1: "bg-secondary",
  2: "bg-info",
  4: "bg-warning",
  6: "bg-info",
  8: "bg-warning",
  10: "bg-info",
  14: "bg-success",
};

// The part each holder fills in, with its Send button and the confirm question.
export const PDO_STEPS = {
  entry: { send: "Send To HCS", ask: "Send this PDO to HCS?", icon: "ti-send" },
  toQc: { send: "Forward To QC", ask: "Forward this PDO to QC?", icon: "ti-send" },
  qc: { send: "Send To HCS", ask: "Send the QC observation to HCS?", icon: "ti-send" },
  toMkt: { send: "Forward To Marketing", ask: "Forward this PDO to Marketing?", icon: "ti-send" },
  mkt: { send: "Send To HCS", ask: "Send the Marketing details to HCS?", icon: "ti-send" },
  close: { send: "Close PDO", ask: "Close this PDO? It can't be changed afterwards.", icon: "ti-circle-check" },
};

export const PDO_FIELDS = [
  "consName",
  "consContact",
  "consContact2",
  "consEmail",
  "consAddress",
  "nature",
  "source",
  "received",
  "complaint",
  "compDate",
  "product",
  "division",
  "region",
  "hq",
  "manager",
  "batchNo",
  "mfgDate",
  "units",
  "store",
  "hcsEmp",
  "recDate",
  "qcEmp",
  "qcRemark",
  "oplRemark",
  "mktEmp",
  "action",
  "dmRemark",
  "sstk",
  "creditNote",
  "cnDate",
  "soNo",
  "invoiceNo",
  "invoiceDate",
  "msgToHcs",
  "newMfgDate",
  "replDate",
  "newBatchNo",
  "replBy",
  "closeRemarks",
];

/** The form's values: the complaint's, or empty (a new one dated today). */
export const pdoFormOf = (pdo, today = "") => {
  const f = Object.fromEntries(PDO_FIELDS.map((k) => [k, pdo?.[k] ?? ""]));
  if (!pdo) f.compDate = today;
  return f;
};

export const REPLACEMENT = "Provide Replacement";
