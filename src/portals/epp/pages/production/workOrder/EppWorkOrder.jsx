import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import {
  createWorkOrder,
  getWorkOrder,
  getWorkOrderBom,
  getWorkOrderMaterials,
  printWorkOrder,
} from "../../../services/eppWorkOrderService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors, showDate } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import WoListView from "./WoListView";
import WoMaterials from "./WoMaterials";
import { EMPTY_WO, firstChoices, isPending, outOfYear, WO_STATUS_BADGE, woErrors } from "./workOrderUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "./eppWorkOrder.css";

const FAILED = { failed: true, boms: [], orders: [], order: null, bom: null, lines: [] };

const formOf = (order, newDate = "") =>
  order
    ? { bomCode: order.bomCode, operation: order.operation, date: order.date, quantity: order.quantity }
    : { ...EMPTY_WO, date: newDate };

/*
 * EPP > Production > Transaction > Work Order (old work_order_mfg.php). Opens on an empty form: choose the BOM, then the
 * first operation, date and quantity (the batch quantity to start with); Get Data shows the materials with their stock and
 * alternates; Create Work Order saves it and sends it for authorization (the "pnd_wo" task). The picker at the top right
 * opens an earlier order of the year, read-only, with its material list to print; the toggle beside it swaps the form for a
 * month's orders. Cancel goes back to an empty form.
 * Opened from the "pnd_wo" task (`task`): that order with Authorize / Reject; authorizing needs the release date, and an
 * alternate can be picked in place of a material.
 * type: "F" manufacturing, "P" packing (EppWorkOrderPkg).
 */
const EppWorkOrder = ({ entry, task, onTaskChange, type = "F" }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getWorkOrder response | { failed }
  const [form, setForm] = useState(EMPTY_WO);
  const [errors, setErrors] = useState({});
  const [bom, setBom] = useState(null); // the chosen BOM
  const [lines, setLines] = useState(null); // its materials, null until Get Data
  const [choices, setChoices] = useState({}); // authorizing: { lineId: itemCode }
  const [relDate, setRelDate] = useState("");
  const [loading, setLoading] = useState(false); // opening an order
  const [busy, setBusy] = useState(""); // "" | bom | data | create | print
  const [view, setView] = useState("form"); // form | list
  const seq = useRef(0);

  const show = (res) => {
    setData(res);
    setForm(formOf(res.order, res.newDate));
    setErrors({});
    setBom(res.bom);
    setLines(res.order ? res.lines : null);
    setChoices(firstChoices(res.lines));
    setRelDate(res.order?.relDate || "");
  };

  const fail = (error) => {
    handleError(error, { context: "Work Order", fallback: "Unable to load the work order." });
    setData((prev) => prev || FAILED);
  };

  const load = async (no = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getWorkOrder(type, no, taskMode), "Unable to load the work order.");
      if (mine !== seq.current) return;
      show(res);
      setView("form");
    } catch (error) {
      if (mine === seq.current && !error?.cancelled) fail(error);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getWorkOrder(type, taskMode ? task.tranCode : "", taskMode)
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the work order.")))
      .catch((error) => mine === seq.current && !error?.cancelled && fail(error));
  }, [type, taskMode, task?.tranCode]);

  const order = data?.order || null;
  const creating = Boolean(data?.canEdit && !order);
  const deciding = Boolean(taskMode && task.canDecide && isPending(order));

  /* ---------- new work order ---------- */
  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, order: null, bom: null, lines: [] }));
    setForm(formOf(null, data?.newDate));
    setErrors({});
    setBom(null);
    setLines(null);
    setBusy("");
    setView("form");
  };

  const chooseBom = async (code) => {
    const mine = ++seq.current;
    setForm((p) => ({ ...p, bomCode: code, operation: "", quantity: "" }));
    setErrors({});
    setBom(null);
    setLines(null);
    if (!code) {
      setBusy("");
      return;
    }
    setBusy("bom");
    try {
      const res = ok(await getWorkOrderBom(type, code), "Unable to load the BOM.");
      if (mine !== seq.current) return;
      setBom(res.bom);
      setForm((p) => ({ ...p, operation: res.bom.operations[0] || "", quantity: res.bom.batchQty }));
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "Work Order", fallback: "Unable to load the BOM." });
      setForm((p) => ({ ...p, bomCode: "" }));
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const setField = (name, value) => {
    if (name === "bomCode") {
      chooseBom(value || "");
      return;
    }
    setForm((p) => ({ ...p, [name]: value || "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
    setLines(null); // the materials shown were for the old values: Get Data again
  };

  const submit = async (what, call) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, "Unable to save the work order.");
      if (mine === seq.current) return { next, message: res.message };
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return null;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Work Order", fallback: "Unable to save the work order." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
    return null;
  };

  const getData = async () => {
    const next = woErrors(form, data);
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    const done = await submit("data", () =>
      getWorkOrderMaterials(type, { ...form, quantity: String(form.quantity).trim() }),
    );
    if (done) {
      setBom(done.next.bom);
      setLines(done.next.lines);
    }
  };

  const create = async () => {
    const short = lines.filter((l) => l.short).length;
    const yes = await confirmAction(
      "Create work order?",
      `${bom.bomCode} - ${bom.descr}, ${form.quantity} ${bom.unit}`,
      short ? { note: `${short} material(s) don't have enough stock.` } : {},
    );
    if (!yes) return;
    const done = await submit("create", () =>
      createWorkOrder({ type, ...form, quantity: String(form.quantity).trim() }),
    );
    if (!done) return;
    notifySuccess(done.message);
    window.scrollTo({ top: 0, behavior: "smooth" });
    load(done.next.order.workOrder); // with the new number in the picker
  };

  const print = async () => {
    setBusy("print");
    try {
      await printWorkOrder(type, order.workOrder);
    } catch (error) {
      handleError(error, { context: "Work Order", fallback: "Unable to print." });
    } finally {
      setBusy("");
    }
  };

  /* ---------- authorize ---------- */
  const pick = (row) => {
    if (row.isAlt && row.short) {
      notifyError("Stock Not Available");
      return;
    }
    setChoices((p) => ({ ...p, [row.lineId]: row.itemCode }));
  };

  const authorizeExtra = () => {
    const error = !relDate
      ? "Please enter the release date."
      : outOfYear(relDate, data.minDate, data.maxDate)
        ? "The release date must be in the chosen year."
        : "";
    setErrors(error ? { relDate: error } : {});
    if (error) {
      notifyError(error);
      return null;
    }
    const changed = lines.filter((l) => choices[l.id] && choices[l.id] !== l.itemCode);
    return { relDate, choices: Object.fromEntries(changed.map((l) => [l.id, choices[l.id]])) };
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || (type === "P" ? "Work Order (Pkg)" : "Work Order");
  const pageTitle = taskMode ? `Authorize ${task.name || "Work Order"}` : screenName;
  const blocked = creating && bom?.blocked;
  const bomOptions = order
    ? [{ value: order.bomCode, label: `${order.bomCode} - ${bom?.descr || ""}` }]
    : data.boms || [];
  const operationOptions = [...new Set([...(bom?.operations || []), ...(order ? [order.operation] : [])])].map((o) => ({
    value: o,
    label: o,
  }));

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Work Order" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Production" },
                  { text: entry?.menu.name || "Transaction" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          getExtra={authorizeExtra}
          onDecided={(next) => {
            onTaskChange?.(next);
            load(task.tranCode);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{taskMode ? "Work Order Details" : screenName}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={order?.workOrder || ""}
                    options={data.orders || []}
                    onChange={(next) => next && next !== order?.workOrder && load(next)}
                    placeholder={`Work Orders (${(data.orders || []).length})`}
                    isClearable={false}
                    isDisabled={data.failed || loading || busy === "create"}
                  />
                </div>
                <EppViewToggle
                  view={view === "list" ? "table" : "form"}
                  onToggle={() => (view === "list" ? startNew() : setView("list"))}
                  disabled={data.failed || loading || Boolean(busy)}
                />
              </div>
            )}
          </div>

          {loading ? (
            <SDLPageLoader />
          ) : view === "list" && !taskMode ? (
            <WoListView type={type} onOpen={load} />
          ) : (
            <>
              {busy && <SDLPageLoader />}
              {order && (
                <div className="epp-enq-info">
                  <span>
                    Work Order No <b>{order.workOrder}</b>
                  </span>
                  {order.dueDate && (
                    <span>
                      Due Date <b>{showDate(order.dueDate)}</b>
                    </span>
                  )}
                  {order.relDate && (
                    <span>
                      Release Date <b>{showDate(order.relDate)}</b>
                    </span>
                  )}
                  <Badge text={order.statusText} className={WO_STATUS_BADGE[order.status] || "bg-secondary"} />
                  {order.status === "X" && order.comments && (
                    <span>
                      Remark <b>{order.comments}</b>
                    </span>
                  )}
                </div>
              )}

              <form
                className="epp-vnd-inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (creating && bom && !blocked) getData();
                }}
              >
                <VendorGrid
                  fields={[["bomCode", "Bom Code", "select", bomOptions, true, "col-lg-6 col-md-12"]]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={!creating || Boolean(busy)}
                  idPrefix="epp-wo"
                />
                {bom && (
                  <>
                    <div className="epp-enq-info mt-3">
                      <span>
                        Item Description <b>{bom.itemName}</b>
                      </span>
                      <span>
                        Batch Quantity <b>{bom.batchQty}</b>
                      </span>
                      <span>
                        Unit <b>{bom.unit || "-"}</b>
                      </span>
                      {bom.shelfLife !== null && (
                        <span>
                          Shelf Life <b>{bom.shelfLife} Months</b>
                        </span>
                      )}
                    </div>
                    <VendorGrid
                      fields={[
                        ["operation", "Operation From", "select", operationOptions, true, "col-lg-3 col-md-6"],
                        ["date", "Date", "date", null, true, "col-lg-3 col-md-6"],
                        ["quantity", "Quantity", "number", null, true, "col-lg-3 col-md-6"],
                      ]}
                      values={form}
                      setField={setField}
                      errors={errors}
                      disabled={!creating || Boolean(busy)}
                      sizes={{ quantity: 10 }}
                      idPrefix="epp-wo"
                    />
                    {deciding && (
                      <div className="mt-3">
                        <VendorGrid
                          fields={[["relDate", "Release Date", "date", null, true, "col-lg-3 col-md-6"]]}
                          values={{ relDate }}
                          setField={(_, value) => {
                            setRelDate(value || "");
                            setErrors({});
                          }}
                          errors={errors}
                          idPrefix="epp-wo"
                        />
                      </div>
                    )}
                  </>
                )}
                {blocked && <div className="text-danger text-center mt-3">{blocked}</div>}
                {!taskMode && (bom || order) && (
                  <div className="epp-vnd-form-actions">
                    {creating && !blocked && (
                      <button type="submit" className="btn btn-primary" disabled={Boolean(busy)}>
                        <i className="ti ti-list-search me-1" />
                        Get Data
                      </button>
                    )}
                    {order && (
                      <button type="button" className="btn btn-primary" onClick={print} disabled={Boolean(busy)}>
                        <i className="ti ti-printer me-1" />
                        Print
                      </button>
                    )}
                    <CancelButton onClick={startNew} disabled={busy === "create"} />
                  </div>
                )}
              </form>

              {lines && (
                <>
                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-list-details" /> Materials
                      <span className="epp-mst-count">{lines.length}</span>
                    </h6>
                    {(creating || isPending(order)) && lines.some((l) => l.short) && (
                      <span className="text-muted small">
                        <span className="epp-wo-legend" />
                        Not enough stock
                      </span>
                    )}
                  </div>
                  <WoMaterials
                    lines={lines}
                    marked={creating || isPending(order)}
                    choices={deciding ? choices : null}
                    onPick={pick}
                  />
                  {creating && lines.length > 0 && (
                    <div className="epp-vnd-form-actions">
                      <button type="button" className="btn btn-warning" onClick={create} disabled={Boolean(busy)}>
                        <i className="ti ti-circle-plus me-1" />
                        Create Work Order
                      </button>
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppWorkOrder;
