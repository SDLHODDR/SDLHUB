import { useEffect, useState } from "react";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { ok } from "../outward/outwardUtils";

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

/*
 * A month's records with previous / next month (the old purchase screens' list button), shown in place of
 * the form. fetchMonth(YYYY-MM) -> API reply with the rows.
 */
const PurchaseMonthList = ({ fetchMonth, columns, dataKey, noun = "record(s)", emptyMessage, minWidth = "900px" }) => {
  const [month, setMonth] = useState(() => monthKey(new Date()));
  const [rows, setRows] = useState(null);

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
  }, [month]);

  const go = (by) => {
    setRows(null);
    setMonth((m) => shift(m, by));
  };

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
      {rows === null ? (
        <SDLPageLoader />
      ) : (
        <SDLDataTable
          data={rows}
          columns={columns}
          dataKey={dataKey}
          rows={20}
          removableSort
          tableStyle={{ minWidth }}
          emptyMessage={emptyMessage}
        />
      )}
    </>
  );
};

export default PurchaseMonthList;
