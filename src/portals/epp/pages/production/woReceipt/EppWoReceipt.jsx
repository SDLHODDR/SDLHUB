import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { getWoReceipt, receiveWoReceipt, saveWoReceipt, sendWoReceipt } from "../../../services/eppWoReceiptService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors, showDate } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import WrcListView from "./WrcListView";
import { WRC_STATUS_BADGE } from "./woReceiptUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const TITLE = "Work Order Receipt";
const FAILED = { failed: true, receipts: [], view: null };
const EMPTY_FORM = { date: "", lotNo: "", quantity: "" };
const QTY_RE = /^\d{1,11}(\.\d{1,3})?$/;

const formOf = (v) =>
  v?.receipt ? { date: v.receipt.date, lotNo: v.receipt.lotNo, quantity: v.receipt.quantity } : EMPTY_FORM;

const Info = ({ label, children }) => (
  <div className="col-lg-3 col-md-6">
    <span className="text-muted">{label} :</span> <b>{children || "-"}</b>
  </div>
);

/*
 * EPP > Production > Transaction > Work Order Receipt (old work_order_receipt.php): what a work order made, out of WIP into stock.
 * From the screen: the picker opens a receipt of the year, the toggle beside it swaps it for a month's list (view only).
 * Opened from the "rec_wo" task (`task`): the order's item (or a by-product) with date, lot and quantity, the rate worked out;
 * Save, then Send For Authorization. From the "conf_rec_wo" task: the receipt with Partial Receipt (not for a by-product) and
 * Final Receipt, which move the stock, make the QC order and post the accounts.
 */
const EppWoReceipt = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getWoReceipt response | { failed }
  const [form, setForm] = useState(EMPTY_FORM);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(""); // "" | save | send | partial | final
  const [view, setView] = useState("form"); // form | list
  const seq = useRef(0);

  const show = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(formOf(res.view));
    setErrors({});
  };

  const fail = (error) => {
    handleError(error, { context: TITLE, fallback: "Unable to load the work order receipt." });
    setData((prev) => prev || FAILED);
  };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getWoReceipt({ id }), "Unable to load the work order receipt.");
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
    getWoReceipt(taskMode ? { task: task.id } : {})
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the work order receipt.")))
      .catch((error) => mine === seq.current && !error?.cancelled && fail(error));
  }, [taskMode, task?.id]);

  const v = data?.view || null;
  const receipt = v?.receipt || null;
  const order = v?.order || null;
  const editing = v?.can === "edit" && !v.blocked;
  const confirming = v?.can === "confirm" && !v.blocked;

  const run = async (what, call, fallback) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine === seq.current) {
        notifySuccess(res.message);
        setData((p) => ({ ...p, view: next.view }));
        setForm(formOf(next.view));
        setErrors({});
        if (next.task) onTaskChange?.(next.task);
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value || "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = () => {
    const next = {};
    if (!form.date) next.date = "Please enter the date.";
    else if ((data.minDate && form.date < data.minDate) || (data.maxDate && form.date > data.maxDate))
      next.date = "The date must be in the chosen year.";
    const q = String(form.quantity ?? "").trim();
    if (!QTY_RE.test(q) || Number(q) <= 0) next.quantity = "Please enter a quantity above 0 (up to 3 decimals).";
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    if (Number(v.rate) <= 0) {
      handleError(new Error("Rate 0, Invalid Receipt."), { context: TITLE });
      return;
    }
    run("save", () => saveWoReceipt(task.id, { ...form, quantity: q }), "Unable to save the receipt.");
  };

  const send = async () => {
    if (!receipt.lotNo && !v.lotFromQc) {
      setErrors({ lotNo: "Please enter the lot number, then Save." });
      handleError(new Error("Please Enter Lot No."), { context: TITLE });
      return;
    }
    const yes = await confirmAction("Send for authorization?", `${receipt.tranId} - ${order.workOrder}`);
    if (yes) run("send", () => sendWoReceipt(task.id), "Unable to send for authorization.");
  };

  const receive = async (final) => {
    const total = Number(receipt.quantity) + Number(order.received);
    const woQty = Number(order.quantity);
    const [title, text] = final
      ? ["Final Receipt?", `${receipt.tranId} - ${receipt.quantity} ${order.unit}`]
      : total > woQty
        ? [
            "Receipt Quantity is Greater than Work Order Quantity.",
            "Still Do You Want to Continue with Partial Receipt?",
          ]
        : total === woQty
          ? ["Receipt Quantity and Work Order Quantity is Same.", "Still Do You Want to Continue with Partial Receipt?"]
          : ["Partial Receipt?", "Do You Want to Continue with Partial Receipt?"];
    const yes = await confirmAction(title, text);
    if (yes) run(final ? "final" : "partial", () => receiveWoReceipt(task.id, final), "Unable to receive.");
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const pageTitle = taskMode ? task.name || TITLE : screenName;
  const showForm = editing || receipt;

  const details = v && (
    <>
      <div className="epp-enq-info">
        {receipt && (
          <span>
            Receipt No <b>{receipt.tranId}</b>
          </span>
        )}
        {receipt?.qcRef && (
          <span>
            QC Order <b>{receipt.qcRef}</b>
          </span>
        )}
        {receipt && <Badge text={receipt.statusText} className={WRC_STATUS_BADGE[receipt.status] || "bg-secondary"} />}
        {receipt?.final && <Badge text="Final Receipt" className="bg-info" />}
      </div>
      <div className="row g-3 mb-3">
        <Info label="Work Order No">{order.workOrder}</Info>
        <Info label="Order Date">{showDate(order.ordDate)}</Info>
        <Info label="BOM">{order.bomCode}</Info>
        <Info label="Batch Quantity">
          {order.quantity} {order.unit}
        </Info>
        <div className="col-lg-6 col-md-12">
          <span className="text-muted">Item Name :</span> <b>{order.itemName}</b>
        </div>
        {order.byProduct ? (
          <div className="col-lg-6 col-md-12">
            <span className="text-muted">
              <u>By Product</u> :
            </span>{" "}
            <b>
              <u>{order.byProduct}</u>
            </b>
          </div>
        ) : (
          <>
            <Info label="Receipt Quantity">
              {order.toReceive} {order.unit}
            </Info>
            <Info label="Received Quantity">
              {order.received} {order.unit}
            </Info>
          </>
        )}
      </div>
      {showForm && (
        <form
          className="epp-vnd-inline-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            if (editing) save();
          }}
        >
          <VendorGrid
            fields={[
              ["date", "Date", "date", null, true, "col-lg-3 col-md-6"],
              ["lotNo", "Lot No", "text", null, false, "col-lg-3 col-md-6"],
              ["rate", "Rate", "number", null, true, "col-lg-3 col-md-6", { disabled: true }],
              ["quantity", "Quantity", "number", null, true, "col-lg-3 col-md-6"],
            ]}
            values={{ ...form, rate: v.rate }}
            setField={setField}
            errors={errors}
            disabled={!editing || Boolean(busy)}
            sizes={{ lotNo: data.lotMax, quantity: 15 }}
            idPrefix="epp-wrc"
          />
        </form>
      )}
      {v.blocked && (
        <div className="text-danger text-center mt-3">
          <b>{v.blocked}</b>
        </div>
      )}
      <div className="epp-vnd-form-actions">
        {editing && <SaveButton onClick={save} isSubmitting={busy === "save"} disabled={Boolean(busy)} />}
        {editing && receipt && (
          <button type="button" className="btn btn-warning" onClick={send} disabled={Boolean(busy)}>
            <i className="ti ti-send me-1" />
            Send For Authorization
          </button>
        )}
        {confirming && !order.byProduct && (
          <button type="button" className="btn btn-primary" onClick={() => receive(false)} disabled={Boolean(busy)}>
            {busy === "partial" ? "Processing..." : "Partial Receipt"}
          </button>
        )}
        {confirming && (
          <button type="button" className="btn btn-success" onClick={() => receive(true)} disabled={Boolean(busy)}>
            {busy === "final" ? "Processing..." : "Final Receipt"}
          </button>
        )}
        {!taskMode && <CancelButton onClick={() => load()} disabled={Boolean(busy)} />}
      </div>
    </>
  );

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || TITLE }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Production" },
                  { text: entry?.menu.name || "Transaction" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{taskMode ? `${TITLE} Details` : screenName}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={receipt?.tranId || ""}
                    options={data.receipts || []}
                    onChange={(next) => next && next !== receipt?.tranId && load(next)}
                    placeholder={`Receipts (${(data.receipts || []).length})`}
                    isClearable={false}
                    isDisabled={data.failed || loading || Boolean(busy)}
                  />
                </div>
                <EppViewToggle
                  view={view === "list" ? "table" : "form"}
                  onToggle={() => setView(view === "list" ? "form" : "list")}
                  disabled={data.failed || loading || Boolean(busy)}
                />
              </div>
            )}
          </div>

          {loading ? (
            <SDLPageLoader />
          ) : view === "list" && !taskMode ? (
            <WrcListView onOpen={(id) => load(id)} />
          ) : (
            <>
              {busy && <SDLPageLoader />}
              {v ? (
                details
              ) : (
                <div className="text-center text-muted py-5">
                  Receipts are made from the work order's receipt task. Choose a receipt above to view it.
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppWoReceipt;
