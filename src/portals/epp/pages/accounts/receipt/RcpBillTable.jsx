import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import { tickColumn } from "../../../components/common/eppTickColumn";
import { money } from "./receiptUtils";

/*
 * The bills a receipt / note adjusts (Receipt's Bill Details, Misc Receipt's Advance / Debit Note, Misc Credit
 * Note's Invoice): a tick per bill, the page's columns, and an amount box for each ticked bill.
 *   rows          [{ key, refNo, ... }]
 *   ticks         { key: amount } of the ticked bills; errors { `${errPrefix}${key}`: message }
 *   columns       the columns between the tick and the amount; money columns as [field, header] pairs in `amounts`
 *   onTick(rows, on), onAmount(key, value)
 */
const RcpBillTable = ({
  rows,
  ticks,
  errors = {},
  errPrefix,
  columns,
  amounts = [],
  onTick,
  onAmount,
  disabled,
  emptyMessage,
  amountWidth = "15%",
}) => {
  // Merged into the rows: PrimeReact redraws a cell only when its row changes.
  const data = rows.map((r) => ({
    ...r,
    ticked: r.key in ticks,
    amt: ticks[r.key] ?? "",
    err: errors[`${errPrefix}${r.key}`],
    off: disabled,
  }));
  const all = [
    tickColumn({
      all: data.length > 0 && data.every((r) => r.ticked),
      onAll: (on) => onTick(rows, on),
      allDisabled: !data.length || disabled,
      on: (r) => r.ticked,
      onToggle: (r, on) => onTick([r], on),
      rowDisabled: (r) => r.off,
    }),
    ...columns,
    ...amounts.map(([field, header]) => ({
      field,
      header,
      className: "text-end",
      alignHeader: "right",
      body: (r) => money(r[field]),
    })),
    {
      field: "amt",
      header: "Amount",
      style: { width: amountWidth },
      body: (r) =>
        r.ticked ? (
          <input
            className={`form-control form-control-sm text-end${r.err ? " is-invalid" : ""}`}
            value={r.amt}
            onChange={(e) => onAmount(r.key, e.target.value)}
            disabled={r.off}
            title={r.err || undefined}
            aria-label={`Amount for ${r.refNo}`}
          />
        ) : null,
    },
  ];
  return (
    <SDLDataTable
      data={data}
      columns={all}
      dataKey="key"
      tableStyle={{ width: "100%", tableLayout: "fixed" }}
      emptyMessage={emptyMessage}
    />
  );
};

/* The field errors of a bill table, one per line, centred (keys in `skip` left out). */
export const RcpErrorList = ({ errors, skip = [] }) => {
  const list = Object.entries(errors).filter(([k, m]) => m && !skip.includes(k));
  return list.length > 0 ? (
    <div className="invalid-feedback d-block text-center">
      {list.map(([k, m]) => (
        <div key={k}>{m}</div>
      ))}
    </div>
  ) : null;
};

const LINE_MONEY = [
  ["billAmt", "Bill Amount"],
  ["dr", "Dr"],
  ["cr", "Cr"],
];
/** The bill columns; with totals, the footer row has "Total" under Bill Amount and the Dr / Cr totals under theirs. */
const lineColumns = (totals) => [
  { field: "series", header: "Tran Ref", style: { width: "10%" } },
  { field: "refNo", header: "Bill No", style: { width: "13%" } },
  { field: "refDate", header: "Bill Date", style: { width: "11%" } },
  { field: "divsn", header: "Division", style: { width: "9%" } },
  ...LINE_MONEY.map(([field, header]) => ({
    field,
    header,
    style: { width: "12%" },
    className: "text-end",
    alignHeader: "right",
    body: (r) => money(r[field]),
    ...(totals && {
      footer: field === "billAmt" ? "Total" : money(totals[field]),
      footerClassName: "text-end text-nowrap",
    }),
  })),
  { field: "acct", header: "A/c" },
];

/*
 * A receipt's bills, read-only (Receipt's Bill Details, Receipt Dishonour's details), with the Dr / Cr totals and,
 * when given, the advance left (the old "Remaining Amount (Advance)" row).
 *   lines         { rows: [{ series, refNo, refDate, divsn, billAmt, acct, dr, cr }], dr, cr, advance }
 */
export const RcpLinesTable = ({ lines, emptyMessage }) => (
  <>
    <SDLDataTable
      data={lines.rows.map((r, i) => ({ ...r, rowKey: i }))}
      columns={lineColumns(lines.rows.length > 0 ? lines : null)}
      dataKey="rowKey"
      tableStyle={{ width: "100%", tableLayout: "fixed" }}
      emptyMessage={emptyMessage}
    />
    {lines.rows.length > 0 && Number(lines.advance || 0) !== 0 && (
      <div className="epp-rcp-totals">
        <span>
          Remaining Amount (Advance) <b>{money(lines.advance)}</b>
        </span>
      </div>
    )}
  </>
);

export default RcpBillTable;
