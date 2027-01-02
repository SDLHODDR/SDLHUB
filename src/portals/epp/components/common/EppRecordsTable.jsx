import { useState } from "react";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import EditButton from "../../../../shared/components/buttons/EditButton";
import EppMonthBar from "./EppMonthBar";
import { monthKey, monthOfDate, shiftMonth } from "./eppMonthUtils";
import "../../pages/system/codeTable/eppCodeTable.css";

/*
 * The table view of a picker + form master page (as System > Masters > Currency):
 *   EppViewToggle  the filled navy button beside the picker, form <-> table.
 *   EppRecordsTable every record, Last Changed (when the rows have it) and an Update button last;
 *                   the record open in the form is highlighted.
 */

export const EppViewToggle = ({ view, onToggle, disabled }) => {
  const label = view === "table" ? "Switch to form view" : "Switch to table view";
  return (
    <button
      type="button"
      className="btn btn-secondary epp-ct-view-btn"
      onClick={onToggle}
      disabled={disabled}
      title={label}
      aria-label={label}
    >
      <i className={`fas ${view === "table" ? "fa-edit" : "fa-table"}`} />
    </button>
  );
};

/** Title above the records table shown below the form. */
export const EppRecordsTitle = ({ children }) => <h6 className="epp-ct-list-title">{children}</h6>;

/*
 * The month the table opens on: this month, or the latest month with records when this month is outside the
 * financial year (April - March) of the records (an earlier EPP year is open).
 */
const defaultMonth = (months) => {
  const now = monthKey(new Date());
  const known = months.filter(Boolean).sort();
  if (!known.length) return now;
  const [y, m] = known[0].split("-").map(Number);
  const from = `${m < 4 ? y - 1 : y}-04`;
  return now >= from && now <= shiftMonth(from, 11) ? now : known[known.length - 1];
};

/**
 *   rows      [{ code, changedOn?, changedBy?, ... }]
 *   columns   the record's columns (SDLDataTable column objects)
 *   openCode  code of the record open in the form (highlighted), or null
 *   onOpen    (code, row) => open it in the form
 *   view      true (or row => true): the action only views the record (eye icon) - records that can't be changed
 *   changedWidth  width of the Last Changed column; a wider one keeps the date on one line
 *   isOpen    row => highlighted, in place of matching openCode (e.g. every slab of the open AD code)
 *   monthBy   the date field (or row => its date): a ◀ month ▶ bar above the table shows one month's records;
 *             noun names them in the count ("sale order(s)")
 */
const EppRecordsTable = ({
  rows,
  columns,
  openCode = null,
  onOpen,
  loading = false,
  disabled = false,
  view = false,
  isOpen = null,
  changedWidth = null,
  monthBy = null,
  noun = "record(s)",
}) => {
  const [picked, setPicked] = useState(null);
  const monthOfRow = (r) => monthOfDate(typeof monthBy === "function" ? monthBy(r) : r[monthBy]);
  const month = monthBy ? picked || defaultMonth(rows.map(monthOfRow)) : null;
  const shown = monthBy ? rows.filter((r) => monthOfRow(r) === month) : rows;
  // PrimeReact redraws a cell only when its row changes: `disabled` goes into the rows so the buttons follow it.
  const viewOnly = (r) => (typeof view === "function" ? view(r) : view);
  const showChanged = shown.some((r) => r.changedOn);
  const allColumns = [
    ...columns,
    ...(showChanged
      ? [
          {
            header: "Last Changed",
            style: { width: changedWidth || "110px" },
            className: changedWidth ? "text-nowrap" : "",
            body: (r) =>
              r.changedOn && (
                <>
                  {r.changedOn}
                  {r.changedBy && <div className="text-muted small">{r.changedBy}</div>}
                </>
              ),
          },
        ]
      : []),
    {
      header: "Action",
      style: { width: "70px" },
      className: "text-center",
      body: (r) => (
        <EditButton
          ariaLabel={viewOnly(r) ? "View" : "Update"}
          iconClassName={viewOnly(r) ? "ti ti-eye" : "ti ti-edit"}
          disabled={r.eppRecDisabled}
          onClick={() => {
            onOpen(r.code, r);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      ),
    },
  ];
  // Fits the card; only a table with many columns keeps a minimum width and scrolls.
  const tableStyle =
    allColumns.length > 10 ? { minWidth: `${allColumns.length * 115}px` } : { width: "100%", minWidth: 0 };

  const table = (
    <SDLDataTable
      data={shown.map((r) => ({ ...r, eppRecDisabled: disabled }))}
      columns={allColumns}
      dataKey="code"
      loading={loading}
      emptyMessage={monthBy ? "No records in this month." : "No records."}
      removableSort
      tableStyle={tableStyle}
      rowClassName={(r) => ((isOpen ? isOpen(r) : openCode != null && r.code === openCode) ? "epp-ct-row-open" : "")}
    />
  );
  if (!monthBy) return table;
  return (
    <>
      <EppMonthBar
        month={month}
        onShift={(by) => setPicked(shiftMonth(month, by))}
        count={loading ? null : shown.length}
        noun={noun}
      />
      {table}
    </>
  );
};

export default EppRecordsTable;
