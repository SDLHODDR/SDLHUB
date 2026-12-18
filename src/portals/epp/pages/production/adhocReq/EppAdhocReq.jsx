import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import {
  addAdhocItem,
  deleteAdhocItem,
  getAdhocReq,
  saveAdhocReq,
  searchAdhocItems,
  sendAdhocReq,
} from "../../../services/eppAdhocReqService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import EppSearchSelect from "../../item/EppSearchSelect";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import ArListView from "./ArListView";
import { AR_STATUS_BADGE, EMPTY_AR, EMPTY_ITEM, itemErrors } from "./adhocReqUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const TITLE = "Adhoc Issue Request";
const FAILED = { failed: true, orders: [], requests: [], request: null, operations: [], lines: [] };
const right = { className: "text-end", alignHeader: "right" };

const formOf = (r) => (r ? { workOrder: r.workOrder, remarks: r.remarks } : EMPTY_AR);

/* A saved work order no longer in the list (e.g. fully received) stays selectable. */
const withCurrent = (options, value, label) =>
  value && !(options || []).some((o) => o.value === value)
    ? [{ value, label: label || value }, ...(options || [])]
    : options || [];

/*
 * EPP > Production > Transaction > Adhoc Issue Request (old adhoc_issue_req.php): extra materials for a released work order.
 * The work order and a remark (dated today): Save; then Item Details, the items per operation of the order (Add Item / delete).
 * Send For Authorization raises the "adhoc_req" task; only a New one can be changed. The picker opens an earlier one of the year,
 * the toggle beside it swaps the form for a month's list. Cancel goes back to an empty form.
 * Opened from the task (`task`): that one with Authorize / Reject; authorizing raises an issue task per operation.
 */
const EppAdhocReq = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getAdhocReq response | { failed }
  const [form, setForm] = useState(EMPTY_AR);
  const [item, setItem] = useState(EMPTY_ITEM);
  const [itemOpt, setItemOpt] = useState(null); // the chosen item's option { value, label, unit }
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(""); // "" | save | item | delete | send
  const [view, setView] = useState("form"); // form | list
  const seq = useRef(0);

  const clearItem = () => {
    setItem(EMPTY_ITEM);
    setItemOpt(null);
  };

  const show = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(formOf(res.request));
    clearItem();
    setErrors({});
  };

  const fail = (error) => {
    handleError(error, { context: TITLE, fallback: "Unable to load the adhoc issue request." });
    setData((prev) => prev || FAILED);
  };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getAdhocReq(id, taskMode), "Unable to load the adhoc issue request.");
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
    getAdhocReq(taskMode ? task.tranCode : "", taskMode)
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the adhoc issue request.")))
      .catch((error) => mine === seq.current && !error?.cancelled && fail(error));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const request = data?.request || null;
  const editable = Boolean(data?.canEdit && !taskMode && (!request || request.status === "N"));
  const lines = data?.lines || [];

  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, request: null, operations: [], lines: [] }));
    setForm(EMPTY_AR);
    clearItem();
    setErrors({});
    setBusy("");
    setView("form");
  };

  const run = async (what, call, fallback) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine === seq.current) return { next, message: res.message };
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return null;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
    } finally {
      if (mine === seq.current) setBusy("");
    }
    return null;
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value || "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = async () => {
    const next = {};
    if (!form.workOrder) next.workOrder = "Please select the work order.";
    if (!String(form.remarks || "").trim()) next.remarks = "Please enter the remark.";
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    const done = await run(
      "save",
      () => saveAdhocReq({ id: request?.id || "", ...form }),
      "Unable to save the request.",
    );
    if (!done) return;
    notifySuccess(done.message);
    if (request) show(done.next);
    else load(done.next.request.id); // with the new one in the picker
  };

  const setItemField = (name, value, option) => {
    setItem((p) => ({ ...p, [name]: value || "" }));
    if (name === "itemCode") setItemOpt(option || null);
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const addItem = async () => {
    const next = itemErrors(item, itemOpt?.unit);
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    const done = await run(
      "item",
      () => addAdhocItem(request.id, { ...item, quantity: String(item.quantity).trim() }),
      "Unable to add the item.",
    );
    if (!done) return;
    notifySuccess(done.message);
    show(done.next);
  };

  const deleteItem = async (l) => {
    const yes = await confirmAction("Delete item?", `Operation ${l.operation}: ${l.itemCode} - ${l.descr}`);
    if (!yes) return;
    const done = await run("delete", () => deleteAdhocItem(request.id, l.id), "Unable to delete the item.");
    if (!done) return;
    notifySuccess(done.message);
    show(done.next);
  };

  const send = async () => {
    const yes = await confirmAction("Send for authorization?", `${request.workOrder} - ${request.remarks}`);
    if (!yes) return;
    const done = await run("send", () => sendAdhocReq(request.id), "Unable to send for authorization.");
    if (!done) return;
    notifySuccess(done.message);
    window.scrollTo({ top: 0, behavior: "smooth" });
    show(done.next);
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const pageTitle = taskMode ? `Authorize ${task.name || TITLE}` : screenName;
  const columns = [
    { field: "operation", header: "Operation", className: "text-center", style: { width: "100px" } },
    { field: "itemCode", header: "Item Code", style: { width: "140px" } },
    { field: "descr", header: "Description" },
    { field: "unit", header: "Unit", className: "text-center", style: { width: "80px" } },
    { field: "quantity", header: "Quantity", ...right, style: { width: "130px" } },
  ];
  if (editable) {
    columns.push({
      field: "id",
      header: "",
      className: "text-center",
      style: { width: "70px" },
      body: (l) => (
        <DeleteButton ariaLabel={`Delete ${l.itemCode}`} onClick={() => deleteItem(l)} disabled={Boolean(busy)} />
      ),
    });
  }

  const itemsPart = request && (
    <>
      <div className="epp-enq-section">
        <h6>
          <i className="ti ti-list-details" /> Item Details
          <span className="epp-mst-count">{lines.length}</span>
        </h6>
      </div>
      {editable && (
        <form
          className="epp-vnd-inline-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            addItem();
          }}
        >
          <div className="row g-3">
            <div className="col-lg-2 col-md-6">
              <label className="form-label">
                Operation <span className="text-danger">*</span>
              </label>
              <SDLReactSelect
                value={item.operation}
                options={(data.operations || []).map((o) => ({ value: o, label: o }))}
                onChange={(v) => setItemField("operation", v)}
                hasError={Boolean(errors.operation)}
                isDisabled={Boolean(busy)}
              />
              {errors.operation && <div className="invalid-feedback d-block">{errors.operation}</div>}
            </div>
            <div className="col-lg-5 col-md-6">
              <label className="form-label">
                Item Description <span className="text-danger">*</span>
              </label>
              <EppSearchSelect
                key={request.id}
                value={item.itemCode}
                current={itemOpt}
                search={searchAdhocItems}
                onChange={(v, option) => setItemField("itemCode", v, option)}
                placeholder="Type a code or name"
                isDisabled={Boolean(busy)}
                hasError={Boolean(errors.itemCode)}
              />
              {errors.itemCode && <div className="invalid-feedback d-block">{errors.itemCode}</div>}
            </div>
            <div className="col-lg-5 col-md-12">
              <VendorGrid
                fields={[
                  ["unit", "Unit", "text", null, false, "col-6", { disabled: true }],
                  ["quantity", "Quantity", "number", null, true, "col-6"],
                ]}
                values={{ unit: itemOpt?.unit || "", quantity: item.quantity }}
                setField={setItemField}
                errors={errors}
                disabled={Boolean(busy)}
                sizes={{ quantity: 15 }}
                idPrefix="epp-ar-item"
              />
            </div>
          </div>
          <div className="epp-vnd-form-actions">
            <button type="submit" className="btn btn-primary" disabled={Boolean(busy)}>
              <i className="ti ti-plus me-1" />
              {busy === "item" ? "Processing..." : "Add Item"}
            </button>
            <CancelButton
              onClick={() => {
                clearItem();
                setErrors({});
              }}
              disabled={Boolean(busy)}
            />
          </div>
        </form>
      )}
      <SDLDataTable
        data={lines}
        columns={columns}
        dataKey="id"
        paginator={false}
        tableStyle={{ width: "100%" }}
        emptyMessage="No items added."
      />
      {editable && lines.length > 0 && (
        <div className="epp-vnd-form-actions">
          <button type="button" className="btn btn-warning" onClick={send} disabled={Boolean(busy)}>
            <i className="ti ti-send me-1" />
            Send For Authorization
          </button>
        </div>
      )}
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
            <h5 className="epp-mst-title">{taskMode ? `${TITLE} Details` : screenName}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={request?.id || ""}
                    options={data.requests || []}
                    onChange={(next) => next && next !== request?.id && load(next)}
                    placeholder={`Requests (${(data.requests || []).length})`}
                    isClearable={false}
                    isDisabled={data.failed || loading || Boolean(busy)}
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
            <ArListView onOpen={(id) => load(id)} />
          ) : (
            <>
              {busy && <SDLPageLoader />}
              {request && (
                <div className="epp-enq-info">
                  <span>
                    Request No <b>{request.id}</b>
                  </span>
                  <Badge text={request.statusText} className={AR_STATUS_BADGE[request.status] || "bg-secondary"} />
                </div>
              )}
              <form
                className="epp-vnd-inline-form"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  if (editable) save();
                }}
              >
                <VendorGrid
                  fields={[
                    [
                      "workOrder",
                      "Work Order",
                      "select",
                      withCurrent(data.orders, request?.workOrder, request?.orderLabel),
                      true,
                      "col-lg-4 col-md-6",
                      { disabled: lines.length > 0 },
                    ],
                    ["date", "Date", "date", null, true, "col-lg-2 col-md-6", { disabled: true }],
                    ["remarks", "Remark", "text", null, true, "col-lg-6 col-md-12"],
                  ]}
                  values={{ ...form, date: request?.date || data.newDate || "" }}
                  setField={setField}
                  errors={errors}
                  disabled={!editable || Boolean(busy)}
                  sizes={{ remarks: data.remarksMax }}
                  idPrefix="epp-ar"
                />
                {!taskMode && (
                  <div className="epp-vnd-form-actions">
                    {editable && <SaveButton type="submit" isSubmitting={busy === "save"} disabled={Boolean(busy)} />}
                    <CancelButton onClick={startNew} disabled={busy === "save"} />
                  </div>
                )}
              </form>
              {itemsPart}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppAdhocReq;
