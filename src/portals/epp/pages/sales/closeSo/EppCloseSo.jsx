import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { ok } from "../../outward/outwardUtils";
import { closeSaleOrders, getCloseSo } from "../../../services/eppCloseSoService";
import EppPageHeader from "../../../components/common/EppPageHeader";
import "../../../components/common/eppPickerLayout.css";
import "../../vendor/common/vendorMaster.css";
import "./closeSo.css";
import "../../../components/common/eppGetData.css";

/* A document number, green when done, red while new / sent for authorization (as the old page). */
const Docs = ({ docs }) =>
  docs.length ? (
    <div className="epp-cso-docs">
      {docs.map((d) => (
        <span
          key={d.no}
          className={d.done ? "text-success" : "text-danger"}
          title={d.status ? `Status ${d.status}` : ""}
        >
          {d.no}
        </span>
      ))}
    </div>
  ) : null;

/*
 * Sales > Transaction > SO Close (old close_sales_order.php). Get Data lists the company's open sale orders up to the
 * order date (last day of the previous month) with their despatches, purchase order / GRNs and the next sale order /
 * despatches; ticked orders are closed with their purchase order and the next sale order. An order with a despatch or
 * GRN still new or sent for authorization can't be ticked.
 */
const EppCloseSo = ({ entry }) => {
  const [data, setData] = useState(null);
  const [cust, setCust] = useState("");
  const [rows, setRows] = useState(null); // null: Get Data not pressed yet
  const [ticked, setTicked] = useState([]);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  useEffect(() => {
    let live = true;
    getCloseSo()
      .then((res) => live && setData(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "SO Close", fallback: "Unable to load the page." });
        setData({ failed: true, customers: [], date: "" });
      });
    return () => {
      live = false;
    };
  }, []);

  const getData = async (nextCust = cust) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const d = ok(await getCloseSo(true, nextCust), "Unable to load the sale orders.");
      if (mine !== seq.current) return;
      setData((prev) => ({ ...prev, date: d.date, customers: d.customers, canEdit: d.canEdit }));
      setRows(d.rows || []);
      setTicked([]);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "SO Close", fallback: "Unable to load the sale orders." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const closable = useMemo(() => (rows || []).filter((r) => r.canClose).map((r) => r.saleOrder), [rows]);
  const allTicked = closable.length > 0 && closable.every((so) => ticked.includes(so));
  // PrimeReact redraws a cell only when its row's data changes: the tick goes into the row.
  const tableRows = useMemo(
    () => (rows || []).map((r) => ({ ...r, ticked: ticked.includes(r.saleOrder), busy })),
    [rows, ticked, busy],
  );
  const toggle = (so) => setTicked((t) => (t.includes(so) ? t.filter((x) => x !== so) : [...t, so]));

  const close = async () => {
    if (!ticked.length) return;
    const yes = await confirmAction(
      `Close ${ticked.length} sale order(s)?`,
      "Each order is closed with its purchase order and the sale order made from it; their open lines are cancelled.",
    );
    if (!yes) return;
    setBusy(true);
    try {
      const res = await closeSaleOrders(ticked, cust);
      const d = ok(res, "Unable to close the sale orders.");
      notifySuccess(res?.message || `${d.closed} sale order(s) closed.`);
      setData((prev) => ({ ...prev, date: d.date, customers: d.customers }));
      setRows(d.rows || []);
      setTicked([]);
    } catch (error) {
      handleError(error, { context: "SO Close", fallback: "Unable to close the sale orders." });
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    seq.current++;
    setLoading(false);
    setCust("");
    setRows(null);
    setTicked([]);
  };

  const pageTitle = entry?.screen.name || "SO Close";
  if (data === null) return <SDLPageLoader />;
  const canEdit = Boolean(data.canEdit) && !data.failed;

  const columns = [
    { header: "#", body: (_r, o) => o.rowIndex + 1, style: { width: "45px" }, className: "text-center" },
    {
      header: canEdit ? (
        <input
          type="checkbox"
          className="form-check-input"
          checked={allTicked}
          disabled={!closable.length || busy}
          onChange={() => setTicked(allTicked ? [] : closable)}
          aria-label="Tick every order that can be closed"
          title="Tick every order that can be closed"
        />
      ) : (
        ""
      ),
      body: (r) =>
        canEdit && r.canClose ? (
          <input
            type="checkbox"
            className="form-check-input"
            checked={r.ticked}
            onChange={() => toggle(r.saleOrder)}
            disabled={r.busy}
            aria-label={`Close ${r.saleOrder}`}
          />
        ) : r.canClose ? null : (
          <i className="ti ti-lock text-muted" title="A despatch or GRN is still pending" />
        ),
      style: { width: "45px" },
      className: "text-center",
    },
    { field: "saleOrder", header: "Sale Order", style: { width: "120px" }, className: "fw-semibold" },
    { header: "Date", body: (r) => formatDashDate(r.date), style: { width: "110px" } },
    { header: "Despatch", body: (r) => <Docs docs={r.despatches} /> },
    {
      header: "Purchase Order / GRN",
      body: (r) => <Docs docs={[...(r.po ? [r.po] : []), ...r.grns]} />,
      style: { width: "15%" },
    },
    {
      header: "Sale Order / Despatch",
      body: (r) => <Docs docs={[...(r.nextSo ? [r.nextSo] : []), ...r.nextDespatches]} />,
      style: { width: "15%" },
    },
    { header: "Customer", body: (r) => `${r.custCode} - ${r.custName}`, style: { width: "22%" } },
    { field: "city", header: "City", style: { width: "11%" } },
  ];

  return (
    <>
      <EppPageHeader title={pageTitle}>
        <div className="epp-mst-actions epp-vnd-actions">
          <div className="epp-enq-picker">
            <SDLReactSelect
              value={cust}
              options={data.customers || []}
              onChange={(next) => {
                setCust(next || "");
                if (rows !== null) getData(next || "");
              }}
              placeholder={`All Customers (${(data.customers || []).length})`}
              isDisabled={data.failed || loading || busy}
            />
          </div>
        </div>
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          <div className="epp-cso-filter">
            <label className="form-label" htmlFor="epp-cso-date">
              Order Date <span className="text-danger">*</span>
            </label>
            <div className="epp-cso-filter-row">
              <input
                id="epp-cso-date"
                type="text"
                className="form-control"
                value={formatDashDate(data.date)}
                disabled
                title="Orders dated up to the last day of the previous month"
              />
              <button
                type="button"
                className="btn btn-primary epp-get-btn"
                onClick={() => getData()}
                disabled={data.failed || loading || busy}
              >
                Get Data
              </button>
            </div>
          </div>

          {loading || busy ? (
            <div className="py-4 text-center">
              <SDLPageLoader />
              {busy && <div className="text-muted mt-2">Closing the sale orders...</div>}
            </div>
          ) : rows === null ? (
            <div className="epp-cso-empty">Press Get Data to list the open sale orders up to the order date.</div>
          ) : (
            <>
              <div className="epp-cso-count text-muted">
                {rows.length} open order(s), {closable.length} can be closed
                {ticked.length > 0 && `, ${ticked.length} ticked`}
              </div>
              <SDLDataTable
                data={tableRows}
                columns={columns}
                dataKey="saleOrder"
                rows={25}
                className="epp-cso-table"
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                emptyMessage="No open sale orders up to this date."
              />
            </>
          )}

          <div className="epp-vnd-form-actions">
            {canEdit && rows !== null && (
              <button
                type="button"
                className="btn btn-warning"
                onClick={close}
                disabled={!ticked.length || busy || loading}
              >
                Close Sales Order
              </button>
            )}
            <CancelButton onClick={reset} disabled={busy} />
          </div>
        </div>
      </div>
    </>
  );
};

export default EppCloseSo;
