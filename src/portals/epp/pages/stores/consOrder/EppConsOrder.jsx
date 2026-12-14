import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { consOrderAction, getConsOrder, saveConsOrder } from "../../../services/eppConsOrderService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import CoListView from "./CoListView";
import CoItemsModal from "./CoItemsModal";
import { CO_STATUS_BADGE } from "./consOrderUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const EMPTY = { consOrder: "", orderDate: "", itemSer: "", remarks: "" };

const headerOf = (order, newDate = "") =>
  order
    ? { consOrder: order.consOrder, orderDate: order.orderDate, itemSer: order.itemSer, remarks: order.remarks }
    : { ...EMPTY, orderDate: newDate };

/*
 * EPP > Stores > Transaction > Consumption Order (old cons_order.php). Opens on an empty header form: Order Date
 * (today), Item Series, Remark; saving gives the order number. Then add the items with their quantity (Add Item
 * popup, several rows at once), change a quantity or delete an item, and Send For Authorization (the "co_auth"
 * task; authorizing raises the "co_issue" task for Consumption Issue). The picker at the top right opens an earlier
 * order of the year; the toggle beside it swaps the form for a month's orders, and the list also shows below an
 * open order. Cancel goes back to an empty form.
 * Opened from the "co_auth" task (`task`): that order, read-only, with Authorize / Reject.
 */
const EppConsOrder = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getConsOrder response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [formErrors, setFormErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null); // { line|null }
  const [view, setView] = useState("form"); // form | list (a month's orders in place of the form)
  const seq = useRef(0);

  const failedData = { failed: true, itemSers: [], orders: [], order: null, lines: [], sizes: {} };

  const apply = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(headerOf(res.order));
    setFormErrors({});
  };

  const load = async (no = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getConsOrder(no, taskMode), "Unable to load the consumption order.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.order, res.newDate));
      setFormErrors({});
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "Consumption Order", fallback: "Unable to load the consumption order." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getConsOrder(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the consumption order.");
        setData(loaded);
        setForm(headerOf(loaded.order, loaded.newDate));
        setFormErrors({});
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "Consumption Order", fallback: "Unable to load the consumption order." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const order = data?.order || null;
  const lines = data?.lines || [];
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!order || order.status === "N"));
  const remarksMax = data?.sizes?.remarks || 60;

  /* ---------- header ---------- */
  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setFormErrors((p) => ({ ...p, [name]: "" }));
  };

  const saveHeader = async () => {
    const next = {};
    if (!form.orderDate) next.orderDate = "Please enter the order date.";
    else if (data.minDate && form.orderDate < data.minDate)
      next.orderDate = "The order date must be in the chosen year.";
    else if (data.maxDate && form.orderDate > data.maxDate)
      next.orderDate = "The order date can't be in the future or after the chosen year.";
    if (!form.itemSer) next.itemSer = "Please select the item series.";
    const remarks = form.remarks.trim();
    if (!remarks) next.remarks = "Please enter the remark.";
    else if (remarks.length > remarksMax) next.remarks = `Remark can be at most ${remarksMax} characters.`;
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveConsOrder({ ...form, remarks });
      const saved = ok(res, "Unable to save the consumption order.");
      notifySuccess(res.message);
      apply(saved);
      // A new number goes into the picker.
      if (!form.consOrder) load(saved.order.consOrder);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: "Save consumption order", fallback: "Unable to save the consumption order." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, order: null, lines: [] }));
    setForm(headerOf(null, data?.newDate));
    setFormErrors({});
  };

  /* ---------- delete line, send for authorization ---------- */
  const run = async (title, text, action, extra) => {
    const yes = await confirmAction(title, text);
    if (!yes) return;
    setBusy(true);
    try {
      const res = await consOrderAction(action, order.consOrder, extra);
      const next = ok(res, "Unable to save.");
      notifySuccess(res.message);
      if (action === "send") load(order.consOrder);
      else apply(next);
    } catch (error) {
      handleError(error, { context: "Consumption Order", fallback: "Unable to save." });
      if (error?.data?.data?.order) apply(error.data.data);
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = taskMode
    ? `Authorize ${task.name || "Consumption Order"}`
    : entry?.screen.name || "Consumption Order";
  if (data === null) return <SDLPageLoader />;

  const hasLines = lines.length > 0;
  const showIssued = order && (order.status === "P" || order.status === "C");

  const lineColumns = [
    { field: "itemCode", header: "Item Code", style: { width: "130px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    { field: "unit", header: "Unit", style: { width: "90px" }, className: "text-center" },
    { field: "quantity", header: "Quantity", style: { width: "130px" }, className: "text-end", alignHeader: "right" },
    ...(showIssued
      ? [
          {
            field: "issueQty",
            header: "Issued",
            style: { width: "130px" },
            className: "text-end",
            alignHeader: "right",
          },
        ]
      : []),
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "110px" },
            body: (l) => (
              <div className="d-flex align-items-center gap-2">
                <EditButton ariaLabel="Change quantity" disabled={busy} onClick={() => setPopup({ line: l })} />
                <DeleteButton
                  ariaLabel="Delete item"
                  disabled={busy}
                  onClick={() => run("Delete item?", `${l.itemCode} - ${l.descr}`, "deleteLine", { id: l.id })}
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Consumption Order" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Stores" },
                  { text: entry?.menu.name || "Transaction" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            load(task.tranCode);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{taskMode ? "Consumption Order Details" : "Consumption Order"}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={order?.consOrder || ""}
                    options={data.orders || []}
                    onChange={(next) => next && next !== order?.consOrder && load(next)}
                    placeholder={`Orders (${(data.orders || []).length})`}
                    isClearable={false}
                    isDisabled={data.failed || loading || saving}
                  />
                </div>
                <EppViewToggle
                  view={view === "list" ? "table" : "form"}
                  onToggle={() => setView((v) => (v === "list" ? "form" : "list"))}
                  disabled={data.failed || loading}
                />
              </div>
            )}
          </div>

          {loading ? (
            <SDLPageLoader />
          ) : view === "list" && !taskMode ? (
            <CoListView onOpen={(no) => load(no)} canEdit={data.canEdit} />
          ) : (
            <>
              {order && (
                <div className="epp-enq-info">
                  <span>
                    Order No <b>{order.consOrder}</b>
                  </span>
                  {order.dept && (
                    <span>
                      Department <b>{order.dept}</b>
                    </span>
                  )}
                  {order.orderedBy && (
                    <span>
                      Ordered By <b>{order.orderedBy}</b>
                    </span>
                  )}
                  <Badge text={order.statusText} className={CO_STATUS_BADGE[order.status] || "bg-secondary"} />
                </div>
              )}

              <form
                className="epp-vnd-inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (editable) saveHeader();
                }}
              >
                <VendorGrid
                  fields={[
                    ["orderDate", "Order Date", "date", null, true, "col-lg-2 col-md-4"],
                    [
                      "itemSer",
                      "Item Series",
                      "select",
                      data.itemSers,
                      true,
                      "col-lg-4 col-md-8",
                      { disabled: hasLines },
                    ],
                    ["remarks", "Remark", "text", null, true, "col-lg-6 col-md-12"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={formErrors}
                  disabled={!editable || saving}
                  sizes={{ remarks: remarksMax }}
                  idPrefix="epp-co"
                />
                {editable && hasLines && (
                  <div className="form-text">Item series can't change once items are added.</div>
                )}
                {(editable || (order && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton onClick={saveHeader} isSubmitting={saving}>
                        {order ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {/* Cancel: back to an empty form for a new order (as the old page). */}
                    <CancelButton onClick={startNew} disabled={saving || busy} />
                  </div>
                )}
              </form>

              {order && (
                <>
                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-list-details" /> Consumption Order Details
                      <span className="epp-mst-count">{lines.length}</span>
                    </h6>
                    {editable && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={busy}
                        onClick={() => setPopup({ line: null })}
                      >
                        <i className="ti ti-circle-plus me-1" />
                        Add Item
                      </button>
                    )}
                  </div>
                  <SDLDataTable
                    data={lines}
                    columns={lineColumns}
                    dataKey="id"
                    paginator={false}
                    tableStyle={{ minWidth: "700px" }}
                    emptyMessage={editable ? "No items yet. Add them with Add Item." : "No items."}
                  />

                  {editable && hasLines && (
                    <div className="epp-vnd-form-actions">
                      <button
                        type="button"
                        className="btn btn-warning"
                        disabled={busy}
                        onClick={() =>
                          run(
                            "Send for authorization?",
                            `Consumption order ${order.consOrder}: ${lines.length} item(s).`,
                            "send",
                            {},
                          )
                        }
                      >
                        <i className="ti ti-send me-1" />
                        Send For Authorization
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {popup && order && (
        <CoItemsModal
          order={order}
          line={popup.line}
          onClose={() => setPopup(null)}
          onSaved={(saved) => {
            setPopup(null);
            apply(saved);
          }}
        />
      )}
    </>
  );
};

export default EppConsOrder;
