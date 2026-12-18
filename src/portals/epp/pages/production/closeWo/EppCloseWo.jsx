import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { closeWorkOrders, getCloseWo } from "../../../services/eppCloseWoService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors, showDate } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const TITLE = "Close Work Order";

const COLUMNS = [
  { selectionMode: "multiple", headerStyle: { width: "3rem" }, style: { width: "3rem" } },
  { field: "workOrder", header: "Work Order", sortable: true, style: { width: "170px" } },
  {
    field: "ordDate",
    header: "Order Date",
    sortable: true,
    className: "text-nowrap",
    style: { width: "130px" },
    body: (r) => showDate(r.ordDate) || "-",
  },
  { field: "bomCode", header: "BOM", sortable: true, style: { width: "150px" } },
  { field: "itemName", header: "Item Description", sortable: true },
];

/*
 * EPP > Production > Transaction > Close Work Order (old close_work_order.php): the company's released work orders ordered
 * from the year's first day to the order date and never issued; Close Work Order closes the ticked ones (and their open
 * issue tasks). Cancel goes back to today's date with no list.
 */
const EppCloseWo = ({ entry }) => {
  const [data, setData] = useState(null); // { canEdit, newDate, minDate, maxDate } | { failed }
  const [date, setDate] = useState("");
  const [orders, setOrders] = useState(null); // null until Get Data
  const [selected, setSelected] = useState([]);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "" | get | close
  const seq = useRef(0);

  useEffect(() => {
    const mine = ++seq.current;
    getCloseWo()
      .then((res) => {
        if (mine !== seq.current) return;
        const d = ok(res, "Unable to load the page.");
        setData(d);
        setDate(d.newDate || "");
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the page." });
        setData({ failed: true });
      });
  }, []);

  const call = async (what, fn, fallback) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await fn();
      const next = ok(res, fallback);
      if (mine !== seq.current) return null;
      return { next, message: res.message };
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return null;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
      return null;
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const getData = async (event) => {
    event?.preventDefault();
    if (!date) {
      setErrors({ date: "Please enter the order date." });
      return;
    }
    if (busy) return;
    setErrors({});
    const done = await call("get", () => getCloseWo(date), "Unable to load the work orders.");
    if (!done) return;
    setOrders(done.next.orders || []);
    setSelected([]);
  };

  const startNew = () => {
    seq.current++;
    setBusy("");
    setDate(data?.newDate || "");
    setOrders(null);
    setSelected([]);
    setErrors({});
  };

  const close = async () => {
    if (!selected.length) {
      notifyError("Please tick the work orders to close.");
      return;
    }
    const yes = await confirmAction(
      "Close the work orders?",
      `${selected.length} work order(s): ${selected
        .slice(0, 5)
        .map((r) => r.workOrder)
        .join(", ")}${selected.length > 5 ? ", ..." : ""}`,
    );
    if (!yes) return;
    const done = await call(
      "close",
      () =>
        closeWorkOrders(
          date,
          selected.map((r) => r.workOrder),
        ),
      "Unable to close the work orders.",
    );
    if (!done) return;
    notifySuccess(done.message);
    setOrders(done.next.orders || []);
    setSelected([]);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const canEdit = Boolean(data.canEdit);

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{screenName}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Production" },
            { text: entry?.menu.name || "Transaction" },
            { text: screenName },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{screenName}</h5>
          </div>
          {busy && <SDLPageLoader />}
          <form className="row g-3 align-items-end mb-3" noValidate onSubmit={getData}>
            <div className="col-lg-3 col-md-5">
              <VendorGrid
                fields={[["date", "Order Date", "date", null, true, "col-12"]]}
                values={{ date }}
                setField={(_, v) => {
                  setDate(v || "");
                  setErrors((p) => ({ ...p, date: "" }));
                }}
                errors={errors}
                disabled={Boolean(busy) || data.failed}
                idPrefix="epp-cwo"
              />
            </div>
            <div className="col-auto d-flex gap-2">
              <button type="submit" className="btn btn-primary" disabled={Boolean(busy) || data.failed}>
                <i className="ti ti-list-search me-1" />
                Get Data
              </button>
              <CancelButton onClick={startNew} disabled={busy === "close"} />
            </div>
          </form>

          {orders && (
            <>
              <div className="mb-2 text-muted small">
                <b>{orders.length}</b> released work order(s) without an issue, ordered up to {showDate(date)}
                {selected.length > 0 && (
                  <span>
                    {" "}
                    · <b>{selected.length}</b> ticked
                  </span>
                )}
              </div>
              <SDLDataTable
                data={orders}
                columns={canEdit ? COLUMNS : COLUMNS.slice(1)}
                dataKey="workOrder"
                rows={25}
                {...(canEdit
                  ? { selectionMode: "checkbox", selection: selected, onSelectionChange: (e) => setSelected(e.value) }
                  : {})}
                emptyMessage="No released work orders without an issue up to this date."
              />
              {canEdit && orders.length > 0 && (
                <div className="epp-vnd-form-actions">
                  <button type="button" className="btn btn-danger" onClick={close} disabled={Boolean(busy)}>
                    <i className="ti ti-circle-x me-1" />
                    Close Work Order
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppCloseWo;
