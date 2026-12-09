import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate, isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import { EPP_HOME } from "../../../menu/eppMenuData";
import { closePurchaseOrders, getPoCloseList } from "../../../services/eppPoCloseService";
import { ok } from "../../outward/outwardUtils";
import { money } from "../po/poUtils";
import PoCloseLinesModal from "./PoCloseLinesModal";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../eppPurchase.css";

const todayIso = () => toISODate(new Date());

/*
 * EPP > Purchase > Transaction > Close PO (old close_purc_order.php). Your authorized, open orders for the
 * chosen company dated on or before the date; tick the ones to close and press Close (order and its lines
 * closed). The magnifier shows an order's items, received quantity and tolerance. An order with an
 * amendment in progress can't be ticked. Cancel clears the ticks.
 */
const EppClosePo = ({ entry }) => {
  const [date, setDate] = useState(todayIso);
  const [orders, setOrders] = useState(null); // null: loading the first time
  const [failed, setFailed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState({});
  const [busy, setBusy] = useState(false);
  const [lines, setLines] = useState(null); // the order whose items are shown
  const seq = useRef(0);

  const fetchList = (day) => {
    const mine = ++seq.current;
    setLoading(true);
    getPoCloseList(day)
      .then((res) => {
        if (mine !== seq.current) return;
        setOrders(ok(res, "Unable to load the purchase orders.").orders || []);
        setFailed(false);
        setPicked({});
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "Close PO", fallback: "Unable to load the purchase orders." });
        setOrders((prev) => prev || []);
        setFailed(true);
      })
      .finally(() => mine === seq.current && setLoading(false));
  };

  // First load: today's list (the page loader shows until it arrives).
  useEffect(() => {
    const mine = ++seq.current;
    getPoCloseList(todayIso())
      .then((res) => mine === seq.current && setOrders(ok(res, "Unable to load the purchase orders.").orders || []))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "Close PO", fallback: "Unable to load the purchase orders." });
        setOrders([]);
        setFailed(true);
      });
  }, []);

  const pageTitle = entry?.screen.name || "Close PO";
  if (orders === null) return <SDLPageLoader />;

  const closable = orders.filter((o) => !o.amdNo);
  const pickedNos = closable.filter((o) => picked[o.poNo]).map((o) => o.poNo);
  const allPicked = closable.length > 0 && pickedNos.length === closable.length;
  // PrimeReact memoises rows: the tick goes in the row data.
  const rows = orders.map((o) => ({ ...o, on: Boolean(picked[o.poNo]) && !o.amdNo }));

  const close = async () => {
    if (!pickedNos.length) return;
    const yes = await confirmAction(
      "Close purchase orders?",
      pickedNos.length === 1
        ? `Purchase order ${pickedNos[0]} will be closed.`
        : `${pickedNos.length} purchase orders will be closed.`,
    );
    if (!yes) return;
    setBusy(true);
    try {
      const res = await closePurchaseOrders(pickedNos, date);
      const next = ok(res, "Unable to close the orders.");
      notifySuccess(res.message);
      seq.current++;
      setOrders(next.orders || []);
      setPicked({});
    } catch (error) {
      handleError(error, { context: "Close PO", fallback: "Unable to close the orders." });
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
          title="Tick all"
          checked={allPicked}
          disabled={busy || !closable.length}
          onChange={(e) => setPicked(Object.fromEntries(closable.map((o) => [o.poNo, e.target.checked])))}
        />
      ),
      body: (r) => (
        <input
          type="checkbox"
          className="form-check-input epp-enq-check"
          checked={r.on}
          disabled={busy || Boolean(r.amdNo)}
          title={r.amdNo ? `Amendment ${r.amdNo} is in progress` : ""}
          onChange={(e) => setPicked((p) => ({ ...p, [r.poNo]: e.target.checked }))}
        />
      ),
      style: { width: "50px" },
      className: "text-center",
    },
    { field: "poNo", header: "Purchase Order", sortable: true, style: { width: "150px" }, className: "fw-semibold" },
    {
      field: "date",
      header: "Order Date",
      sortable: true,
      body: (r) => formatDashDate(r.date),
      style: { width: "120px" },
    },
    {
      field: "suppName",
      header: "Supplier",
      sortable: true,
      body: (r) => (
        <>
          {r.suppCode} - {r.suppName}
          {r.amdNo && <span className="badge bg-warning text-dark ms-2">Amendment {r.amdNo} in progress</span>}
        </>
      ),
    },
    { header: "Order Amount", body: (r) => money(r.ordAmt), className: "text-end", style: { width: "140px" } },
    { header: "Delivery Amount", body: (r) => money(r.dlvAmt), className: "text-end", style: { width: "140px" } },
    {
      header: "View",
      style: { width: "70px" },
      className: "text-center",
      body: (r) => <EditButton ariaLabel="View items" iconClassName="ti ti-eye" onClick={() => setLines(r)} />,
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
            { text: entry?.module.name || "Purchase" },
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">Close Purchase Order</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <div className="epp-pcl-date" title="Orders dated on or before">
                <SDLCalendar
                  value={isoToDate(date)}
                  onChange={(d) => {
                    const next = d ? toISODate(d) : todayIso();
                    setDate(next);
                    fetchList(next);
                  }}
                  allowAllDates
                  showHolidays={false}
                  disabled={busy}
                />
              </div>
            </div>
          </div>

          <div className="text-muted small mb-2">
            Your authorized, open orders dated on or before <b>{formatDashDate(date)}</b>
            {pickedNos.length > 0 && (
              <>
                {" "}
                · <b>{pickedNos.length}</b> ticked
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
                dataKey="poNo"
                rows={20}
                removableSort
                tableStyle={{ minWidth: "900px" }}
                emptyMessage={failed ? "Unable to load the orders." : "No open orders up to this date."}
              />
              {orders.length > 0 && (
                <div className="epp-vnd-form-actions">
                  <button type="button" className="btn btn-danger" disabled={busy || !pickedNos.length} onClick={close}>
                    {busy ? (
                      <span className="spinner-border spinner-border-sm me-1" />
                    ) : (
                      <i className="ti ti-lock me-1" />
                    )}
                    Close
                  </button>
                  <CancelButton onClick={() => setPicked({})} disabled={busy || !pickedNos.length} />
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {lines && <PoCloseLinesModal order={lines} onClose={() => setLines(null)} />}
    </>
  );
};

export default EppClosePo;
