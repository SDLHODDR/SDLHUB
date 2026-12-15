import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate, isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import { EPP_HOME } from "../../../menu/eppMenuData";
import { cancelIndents, getCancelIndentList } from "../../../services/eppCancelIndentService";
import { ok } from "../../outward/outwardUtils";
import CancelIndentLinesModal from "./CancelIndentLinesModal";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const TITLE = "Cancel Indent";
const LOAD_ERROR = "Unable to load the indents.";
const todayIso = () => toISODate(new Date());

/*
 * EPP > Stores > Transaction > Cancel Indent (old cancel_indent.php). The chosen company's authorized, open indents
 * dated on or before the date (As On Date, top right); tick the ones to cancel and press Cancel Indent. The eye icon
 * shows an indent's details and items. An indent already in an enquiry is marked; it can still be
 * cancelled. Clear removes the ticks.
 */
const EppCancelIndent = ({ entry }) => {
  const [date, setDate] = useState(todayIso);
  const [indents, setIndents] = useState(null); // null: loading the first time
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState({});
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(null); // the indent whose details are shown
  const seq = useRef(0);

  const fetchList = (day) => {
    const mine = ++seq.current;
    return getCancelIndentList(day)
      .then((res) => {
        if (mine !== seq.current) return;
        setIndents(ok(res, LOAD_ERROR).indents || []);
        setFailed(false);
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: LOAD_ERROR });
        setIndents([]);
        setFailed(true);
      })
      .finally(() => mine === seq.current && setLoading(false));
  };

  useEffect(() => {
    fetchList(todayIso());
  }, []);

  const changeDate = (d) => {
    const next = d ? toISODate(d) : todayIso();
    setDate(next);
    setPicked({});
    setLoading(true);
    fetchList(next);
  };

  const pageTitle = entry?.screen.name || TITLE;
  if (indents === null) return <SDLPageLoader />;

  const query = search.trim().toLowerCase();
  const visible = query
    ? indents.filter((r) =>
        `${r.indNo} ${r.itemSer} ${r.dept} ${r.requestedBy} ${r.remarks}`.toLowerCase().includes(query),
      )
    : indents;
  const ticked = indents.filter((r) => picked[r.indNo]);
  const allPicked = visible.length > 0 && visible.every((r) => picked[r.indNo]);
  // PrimeReact memoises rows: the tick goes in the row data.
  const rows = visible.map((r) => ({ ...r, on: Boolean(picked[r.indNo]), busy }));

  const cancelTicked = async () => {
    if (!ticked.length) return;
    const used = ticked.filter((r) => r.enquiry).length;
    const yes = await confirmAction(
      "Cancel indents?",
      ticked.length === 1
        ? `Indent ${ticked[0].indNo} will be cancelled. This can't be undone.`
        : `${ticked.length} indents will be cancelled. This can't be undone.`,
      used ? { note: `${used} of them already in an enquiry, which will not be changed.` } : undefined,
    );
    if (!yes) return;
    setBusy(true);
    try {
      const res = await cancelIndents(
        ticked.map((r) => r.indNo),
        date,
      );
      const next = ok(res, "Unable to cancel the indents.");
      notifySuccess(res.message);
      seq.current++;
      setIndents(next.indents || []);
      setPicked({});
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to cancel the indents." });
    } finally {
      setBusy(false);
    }
  };

  const columns = [
    {
      header: (
        <input
          type="checkbox"
          className="form-check-input epp-enq-check"
          title="Tick all listed"
          aria-label="Tick all listed"
          checked={allPicked}
          disabled={busy || !visible.length}
          onChange={(e) =>
            setPicked((p) => ({ ...p, ...Object.fromEntries(visible.map((r) => [r.indNo, e.target.checked])) }))
          }
        />
      ),
      body: (r) => (
        <input
          type="checkbox"
          className="form-check-input epp-enq-check"
          aria-label={`Tick indent ${r.indNo}`}
          checked={r.on}
          disabled={r.busy}
          onChange={(e) => setPicked((p) => ({ ...p, [r.indNo]: e.target.checked }))}
        />
      ),
      style: { width: "50px" },
      className: "text-center",
    },
    {
      field: "indNo",
      header: "Indent No",
      sortable: true,
      style: { width: "200px" },
      className: "fw-semibold",
      body: (r) => (
        <>
          {r.indNo}
          {r.enquiry && <div className="small fw-normal text-warning">In enquiry {r.enquiry}</div>}
        </>
      ),
    },
    { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "115px" } },
    { field: "itemSer", header: "Item Series", sortable: true },
    { field: "remarks", header: "Remark" },
    { field: "requestedBy", header: "Requested By", sortable: true, style: { width: "180px" } },
    { field: "lines", header: "Items", className: "text-end", alignHeader: "right", style: { width: "75px" } },
    {
      header: "View",
      style: { width: "70px" },
      className: "text-center",
      body: (r) => <EditButton ariaLabel="View indent" iconClassName="ti ti-eye" onClick={() => setOpen(r)} />,
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Stores" },
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              Open Indents
              <span className="epp-mst-count">{indents.length}</span>
            </h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <div className="epp-pcl-date" title="As on date: indents dated on or before">
                <SDLCalendar
                  value={isoToDate(date)}
                  onChange={changeDate}
                  allowAllDates
                  showHolidays={false}
                  disabled={busy}
                />
              </div>
              <SDLSearch value={search} onChange={setSearch} placeholder="Search indent..." className="mb-0" />
            </div>
          </div>

          <div className="text-muted small mb-2">
            Authorized, open indents of your company dated on or before <b>{formatDashDate(date)}</b>
            {ticked.length > 0 && (
              <>
                {" "}
                · <b>{ticked.length}</b> ticked
              </>
            )}
          </div>

          {loading ? (
            <SDLPageLoader />
          ) : (
            <>
              <SDLDataTable
                data={rows}
                columns={columns}
                dataKey="indNo"
                rows={25}
                removableSort
                tableStyle={{ minWidth: "1000px" }}
                emptyMessage={failed ? LOAD_ERROR : query ? "No indents match." : "No open indents up to this date."}
              />
              {indents.length > 0 && (
                <div className="epp-vnd-form-actions">
                  <button
                    type="button"
                    className="btn btn-danger"
                    disabled={busy || !ticked.length}
                    onClick={cancelTicked}
                  >
                    {busy ? "Processing..." : "Cancel Indent"}
                  </button>
                  <CancelButton onClick={() => setPicked({})} disabled={busy || !ticked.length}>
                    Clear
                  </CancelButton>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {open && <CancelIndentLinesModal indent={open} onClose={() => setOpen(null)} />}
    </>
  );
};

export default EppCancelIndent;
