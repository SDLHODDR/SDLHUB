import { useEffect, useMemo, useState } from "react";
import { handleError } from "../../../../shared/services/errorHandler";
import { ok } from "../../pages/outward/outwardUtils";
import EppRecordsTable from "./EppRecordsTable";
import { lastChangedFirst } from "./eppRecordsUtils";

/*
 * The table view of a transaction page: every record of the company in the EPP year, last changed first.
 *   load      () => the request (e.g. () => getSoOptions("all")); called once when the view opens
 *   codeOf    row => its number (shown in the first column, field "code")
 *   columns   the EppRecordsTable columns; onOpen (code, row); view (row => true: view only)
 *   context   the error's context ("Sales Order"); what: "the sale orders" for the error text
 *   monthBy   the date field: the table shows one month at a time (◀ month ▶), counted as noun ("sale order(s)")
 */
const EppYearTable = ({
  load,
  codeOf,
  columns,
  onOpen,
  view,
  context,
  what = "the records",
  changedWidth = "190px",
  monthBy = null,
  noun = "record(s)",
}) => {
  const [rows, setRows] = useState(null);

  useEffect(() => {
    let live = true;
    load()
      .then((res) => live && setRows(ok(res, `Unable to load ${what}.`)))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context, fallback: `Unable to load ${what}.` });
        setRows([]);
      });
    return () => {
      live = false;
    };
    // Loaded once per opening of the view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sorted = useMemo(() => lastChangedFirst((rows || []).map((r) => ({ ...r, code: codeOf(r) }))), [rows, codeOf]);

  return (
    <EppRecordsTable
      rows={sorted}
      columns={columns}
      changedWidth={changedWidth}
      loading={rows === null}
      onOpen={onOpen}
      view={view}
      monthBy={monthBy}
      noun={noun}
    />
  );
};

export default EppYearTable;
