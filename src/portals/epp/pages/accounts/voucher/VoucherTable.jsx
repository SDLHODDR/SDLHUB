import Badge from "../../../../../shared/components/Badge";
import EppYearTable from "../../../components/common/EppYearTable";
import { getVoucherTable } from "../../../services/eppVoucherTableService";
import { money } from "../opbal/opBalUtils";
import "../../system/codeTable/eppCodeTable.css";

/*
 * The table view of the Accounts voucher / payment pages (and Op. Balance > Receivables): the site's records of the
 * EPP year, last changed first, with their main fields only. Each kind names its columns; a column without a label
 * isn't shown. what: the records, for the error text.
 */
const KINDS = {
  jv: { what: "journal vouchers", remarks: "Remarks", amount: "Amount" },
  mv: { what: "misc. vouchers", party: "Party", ref: "Bill No", amount: "Net Amount" },
  av: { what: "advance vouchers", party: "Party", ref: "Bill No", amount: "Net Amount" },
  ip: { what: "IBCAs", party: "Site To", remarks: "Remarks", amount: "Amount" },
  ir: { what: "IBCAs", party: "Site To", remarks: "Remarks", amount: "Amount" },
  nj: { what: "netting vouchers", party: "Sundry From", remarks: "Remarks", amount: "Amount" },
  na: { what: "netting vouchers", party: "Party", remarks: "Remarks", amount: "Amount" },
  bv: { what: "bulk vouchers", no: "ID", party: "Type", remarks: "Remarks", amount: "Total" },
  pv: { what: "purchase vouchers", party: "Supplier", ref: "Bill No", amount: "Net Amount" },
  ex: { what: "expense vouchers", no: "ID", remarks: "Expense", party: "Party", ref: "Bill No", amount: "Net Amount" },
  mp: {
    what: "payments",
    no: "Payment No",
    party: "Party",
    remarks: "Bank",
    ref: "Cheque / Ref No",
    amount: "Net Amount",
  },
  dp: {
    what: "payments",
    no: "Payment No",
    party: "Party",
    remarks: "Bank",
    ref: "Cheque / Ref No",
    amount: "Net Amount",
  },
  md: { what: "debit notes", no: "Note No", party: "Party", remarks: "Remarks", amount: "Amount" },
  mc: { what: "credit notes", no: "Note No", party: "Party", remarks: "Remarks", amount: "Amount" },
  pc: { what: "dishonors / cancels", party: "Party", ref: "Payment No", remarks: "Remarks", amount: "Net Amount" },
  rcv: { what: "opening bills", no: "Tran No", party: "Customer", ref: "Bill No", amount: "Total", adjusted: true },
};

/** Still open (New / awaiting authorization): it can be changed; the others only viewed. */
const voucherOpen = (r) => /^(new|awaiting)/i.test(r.statusText || "");

const statusBadge = (text) => {
  const t = (text || "").toLowerCase();
  if (t.startsWith("new")) return "bg-secondary";
  if (t.startsWith("awaiting")) return "bg-warning";
  if (/cancel|reject|revers/.test(t)) return "bg-danger";
  return "bg-success";
};

const codeOf = (r) => r.id;
const amountCol = (header, field) => ({
  field,
  header,
  sortable: true,
  alignHeader: "right",
  style: { width: "130px" },
  className: "text-end text-nowrap",
  body: (r) => money(r[field]),
});

/** The records' columns for the kind (without Last Changed / Action: EppRecordsTable adds them). */
const columnsOf = (k) =>
  [
    {
      field: "code",
      header: k.no || "Voucher No",
      sortable: true,
      style: { width: "130px" },
      className: "fw-semibold text-nowrap",
      body: (r) => r.tranId || r.code,
    },
    { field: "date", header: "Date", sortable: true, style: { width: "115px" }, className: "text-nowrap" },
    k.party && { field: "party", header: k.party, sortable: true, body: (r) => r.party || "-" },
    k.ref && { field: "ref", header: k.ref, sortable: true, style: { width: "140px" }, body: (r) => r.ref || "-" },
    k.remarks && { field: "remarks", header: k.remarks, body: (r) => r.remarks || "-" },
    amountCol(k.amount, "amount"),
    k.adjusted && amountCol("Adjusted", "adjusted"),
    !k.adjusted && {
      field: "statusText",
      header: "Status",
      sortable: true,
      style: { width: "150px" },
      body: (r) => <Badge text={r.statusText || "-"} className={statusBadge(r.statusText)} />,
    },
  ].filter(Boolean);

/**
 *   kind    see KINDS
 *   onOpen  (id, row) => open the record in the form (Receivables: row.cust, row.tranId)
 *   canEdit the page may change records (else every row is only viewed); closed ones (authorized...) are only viewed
 *   context the page title, for the error
 */
const VoucherTable = ({ kind, onOpen, canEdit, context }) => {
  const k = KINDS[kind];
  return (
    <div className="card">
      <div className="card-body">
        <EppYearTable
          load={() => getVoucherTable(kind)}
          codeOf={codeOf}
          columns={columnsOf(k)}
          onOpen={onOpen}
          view={(r) => !canEdit || (kind !== "rcv" && !voucherOpen(r))}
          context={context}
          what={`the ${k.what}`}
          monthBy="date"
        />
      </div>
    </div>
  );
};

export default VoucherTable;
