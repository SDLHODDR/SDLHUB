import { useEffect, useState } from "react";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import EditButton from "../../../../shared/components/buttons/EditButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { ok } from "../outward/outwardUtils";
import "../system/codeTable/eppCodeTable.css";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const monthKey = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
const shift = (key, by) => {
  const [y, m] = key.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + by, 1));
};
const monthLabel = (key) => {
  const [y, m] = key.split("-").map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};
const monthOf = (isoDate) => (/^\d{4}-\d{2}/.test(isoDate || "") ? isoDate.slice(0, 7) : null);

/*
 * A month's records with previous / next month (the old purchase screens' list button): shown in place of
 * the form (toggle), and below the form while a record is open.
 *   fetchMonth(YYYY-MM) -> API reply with the rows
 *   onOpen(row)         open the row in the form (the Action column's Update / View)
 *   openKey             dataKey of the record open in the form: its row is highlighted
 *   openDate            its date (YYYY-MM-DD): the list moves to that month
 *   viewOnly(row)       true: the action only views the record (eye icon), e.g. sent / authorized
 *   reloadKey           changes after a save, so the list reloads
 */
const PurchaseMonthList = ({
  fetchMonth,
  columns,
  dataKey,
  noun = "record(s)",
  emptyMessage,
  onOpen,
  openKey = null,
  openDate = null,
  viewOnly = () => false,
  reloadKey = null,
}) => {
  const [month, setMonth] = useState(() => monthOf(openDate) || monthKey(new Date()));
  const [rows, setRows] = useState(null);
  const [seenDate, setSeenDate] = useState(openDate);

  // Another record opened: show its month.
  if (openDate !== seenDate) {
    setSeenDate(openDate);
    const next = monthOf(openDate);
    if (next && next !== month) {
      setMonth(next);
      setRows(null);
    }
  }

  useEffect(() => {
    let live = true;
    fetchMonth(month)
      .then((res) => live && setRows(ok(res, "Unable to load the list.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "List", fallback: "Unable to load the list." });
        setRows([]);
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, reloadKey]);

  const go = (by) => {
    setRows(null);
    setMonth((m) => shift(m, by));
  };

  const allColumns = [
    ...columns,
    {
      header: "Action",
      style: { width: "70px" },
      className: "text-center",
      body: (r) => (
        <EditButton
          ariaLabel={viewOnly(r) ? "View" : "Update"}
          iconClassName={viewOnly(r) ? "ti ti-eye" : "ti ti-edit"}
          onClick={() => {
            onOpen(r);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
        />
      ),
    },
  ];
  // Fits the card; only a table with many columns keeps a minimum width and scrolls.
  const tableStyle =
    allColumns.length > 10 ? { minWidth: `${allColumns.length * 115}px` } : { width: "100%", minWidth: 0 };

  return (
    <>
      <div className="epp-po-month">
        <button
          type="button"
          className="btn btn-sm btn-outline-secondary"
          onClick={() => go(-1)}
          title="Previous month"
        >
          <i className="ti ti-chevron-left" />
        </button>
        <b>{monthLabel(month)}</b>
        <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => go(1)} title="Next month">
          <i className="ti ti-chevron-right" />
        </button>
        {rows && (
          <span className="text-muted small ms-2">
            {rows.length} {noun}
          </span>
        )}
      </div>
      <SDLDataTable
        data={rows || []}
        columns={allColumns}
        dataKey={dataKey}
        loading={rows === null}
        rows={20}
        removableSort
        tableStyle={tableStyle}
        emptyMessage={emptyMessage}
        rowClassName={(r) => (openKey != null && r[dataKey] === openKey ? "epp-ct-row-open" : "")}
      />
    </>
  );
};

export default PurchaseMonthList;
