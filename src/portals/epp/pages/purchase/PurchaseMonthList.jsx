import { useEffect, useState } from "react";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import EditButton from "../../../../shared/components/buttons/EditButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { ok } from "../outward/outwardUtils";
import EppMonthBar from "../../components/common/EppMonthBar";
import { monthKey, monthOfDate as monthOf, shiftMonth as shift } from "../../components/common/eppMonthUtils";
import "../system/codeTable/eppCodeTable.css";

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
      <EppMonthBar month={month} onShift={go} count={rows ? rows.length : null} noun={noun} />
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
