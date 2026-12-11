import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { formatDashDate, isoToDate, toISODate } from "../../../../shared/utils/formatUtils";
import {
  enquiryAction,
  getEnquiry,
  getEnquiryPick,
  saveEnquiry,
  saveEnquiryItems,
} from "../../services/eppEnquiryService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppModal from "../../components/common/EppModal";
import EppTaskApproval from "../tasks/EppTaskApproval";
import { EppRecordsTitle, EppViewToggle } from "../../components/common/EppRecordsTable";
import EnqListView from "./EnqListView";
import VendorGrid from "../vendor/common/VendorGrid";
import { fieldErrors } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./eppPurchase.css";

const REMARKS_MAX = 60;
const EMPTY = { enqNo: "", itemSer: "", validUpto: "", siteDlv: "", remarks: "" };
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", O: "bg-success", C: "bg-danger" };
const QTY_RE = /^\d{1,9}(\.\d{1,3})?$/;

const headerOf = (enquiry) =>
  enquiry
    ? {
        enqNo: enquiry.enqNo,
        itemSer: enquiry.itemSer,
        validUpto: enquiry.validUpto,
        siteDlv: enquiry.siteDlv,
        remarks: enquiry.remarks,
      }
    : EMPTY;

/* Quantity check: '' when fine, else the message. */
const qtyError = (value) => {
  const v = String(value ?? "").trim();
  if (!v) return "Please enter the quantity.";
  if (!QTY_RE.test(v) || Number(v) <= 0) return "Please enter a quantity above 0 (up to 3 decimals).";
  return "";
};

/* Indent quantity against the site's min / max order quantity: [class, title]. */
const orderLevel = (row) => {
  const q = Number(row.quantity) || 0;
  const title = `Min: ${row.minQty}, Max: ${row.maxQty}`;
  if (q < row.minQty) return ["epp-enq-lvl-low", `Below the minimum order quantity. ${title}`];
  if (row.maxQty > 0 && q > row.maxQty) return ["epp-enq-lvl-high", `Above the maximum order quantity. ${title}`];
  return ["epp-enq-lvl-ok", title];
};

/*
 * EPP > Purchase > Transaction > Enquiry (old enquiry.php). Opens on an empty header form: Item
 * Series, Valid Up To, Delivery Site, Remarks; saving gives the enquiry number. Then add items from
 * the open indents (Add Indent) or any of the site's items of the series (Add Items); the site's
 * suppliers of the items are asked with them. Send For Authorization raises the "enquiry" task;
 * authorizing makes a quotation per supplier. The picker at the top right opens an earlier enquiry; the toggle
 * beside it swaps the form for a month's enquiries (and back), and the list also shows below an open enquiry.
 * Cancel goes back to an empty form (there is no Add New: the empty form saves a new enquiry).
 * Opened from the "enquiry" task (`task`): that enquiry, read-only, with Authorize / Reject.
 */
const EppEnquiry = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getEnquiry response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [formErrors, setFormErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null); // { kind: "indent" | "item", ... }
  const [view, setView] = useState("form"); // form | list (a month's enquiries in place of the form)
  const seq = useRef(0);

  const failedData = {
    failed: true,
    itemSers: [],
    dlvSites: [],
    enquiries: [],
    enquiry: null,
    items: [],
    suppliers: [],
  };

  const apply = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(headerOf(res.enquiry));
    setFormErrors({});
  };

  const load = async (enq = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getEnquiry(enq, taskMode), "Unable to load the enquiry.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.enquiry));
      setFormErrors({});
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "Enquiry", fallback: "Unable to load the enquiry." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getEnquiry(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the enquiry.");
        setData(loaded);
        setForm(headerOf(loaded.enquiry));
        setFormErrors({});
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "Enquiry", fallback: "Unable to load the enquiry." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const enquiry = data?.enquiry || null;
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!enquiry || enquiry.status === "N"));
  const items = data?.items || [];
  const suppliers = data?.suppliers || [];

  /* ---------- header ---------- */
  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setFormErrors((p) => ({ ...p, [name]: "" }));
  };

  const saveHeader = async () => {
    const next = {};
    if (!form.itemSer) next.itemSer = "Please select the item series.";
    if (!form.validUpto) next.validUpto = "Please enter the valid up to date.";
    else if (form.validUpto < toISODate(new Date())) next.validUpto = "The valid up to date can't be in the past.";
    if (!form.siteDlv) next.siteDlv = "Please select the delivery site.";
    const remarks = form.remarks.trim();
    if (!remarks) next.remarks = "Please enter the remarks.";
    else if (remarks.length > REMARKS_MAX) next.remarks = `Remarks can be at most ${REMARKS_MAX} characters.`;
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveEnquiry({ ...form, remarks });
      const saved = ok(res, "Unable to save the enquiry.");
      notifySuccess(res.message);
      apply(saved);
      // A new number goes into the picker.
      if (!form.enqNo) load(saved.enquiry.enqNo);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: "Save enquiry", fallback: "Unable to save the enquiry." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, enquiry: null, items: [], suppliers: [] }));
    setForm(EMPTY);
    setFormErrors({});
  };

  /* ---------- delete item / supplier, send for authorization ---------- */
  const run = async (title, text, action, extra, confirmClass) => {
    const yes = await confirmAction(title, text, confirmClass ? { confirmButtonClass: confirmClass } : {});
    if (!yes) return;
    setBusy(true);
    try {
      const res = await enquiryAction(action, enquiry.enqNo, extra);
      const next = ok(res, "Unable to save.");
      notifySuccess(res.message);
      if (action === "send") load(enquiry.enqNo);
      else apply(next);
    } catch (error) {
      handleError(error, { context: "Enquiry", fallback: "Unable to save." });
      if (error?.data?.data?.enquiry) apply(error.data.data);
    } finally {
      setBusy(false);
    }
  };

  /* ---------- popups: Add Indent / Add Items ---------- */
  const openPopup = async (kind) => {
    setBusy(true);
    try {
      const list = ok(await getEnquiryPick(enquiry.enqNo, kind), "Unable to load the items.");
      if (kind === "indent") {
        const values = Object.fromEntries(list.map((r) => [r.itemCode, { reqDate: r.reqDate, quantity: r.quantity }]));
        setPopup({ kind, rows: list, values, picked: {}, errors: {} });
      } else {
        setPopup({
          kind,
          options: list,
          values: { itemCode: "", quantity: "", reqDate: enquiry.validUpto || "" },
          errors: {},
        });
      }
    } catch (error) {
      handleError(error, { context: "Enquiry", fallback: "Unable to load the items." });
    } finally {
      setBusy(false);
    }
  };

  const setRow = (code, name, value) =>
    setPopup((p) => ({
      ...p,
      values: { ...p.values, [code]: { ...p.values[code], [name]: value } },
      errors: { ...p.errors, [code]: "" },
    }));

  const savePopup = async () => {
    let payload;
    const next = {};
    if (popup.kind === "indent") {
      const codes = popup.rows.map((r) => r.itemCode).filter((c) => popup.picked[c]);
      if (!codes.length) {
        setPopup((p) => ({ ...p, errors: { _: "Please tick the items to add." } }));
        return;
      }
      codes.forEach((c) => {
        const v = popup.values[c];
        const qe = qtyError(v.quantity);
        if (qe) next[c] = qe;
        else if (!v.reqDate) next[c] = "Please enter the required date.";
      });
      payload = { from: "indent", items: codes.map((c) => ({ itemCode: c, ...popup.values[c] })) };
    } else {
      const v = popup.values;
      if (!v.itemCode) next.itemCode = "Please select the item.";
      const qe = qtyError(v.quantity);
      if (qe) next.quantity = qe;
      if (!v.reqDate) next.reqDate = "Please enter the required date.";
      payload = { from: "item", items: [v] };
    }
    if (Object.keys(next).length) {
      setPopup((p) => ({ ...p, errors: next }));
      return;
    }
    setBusy(true);
    try {
      const res = await saveEnquiryItems({ enq: enquiry.enqNo, ...payload });
      const saved = ok(res, "Unable to add the items.");
      notifySuccess(res.message);
      setPopup(null);
      apply(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setPopup((p) => p && { ...p, errors: fe });
      else handleError(error, { context: "Enquiry", fallback: "Unable to add the items." });
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || "Enquiry"}` : entry?.screen.name || "Enquiry";
  if (data === null) return <SDLPageLoader />;

  const hasItems = items.length > 0;
  const noSupplier = items.filter((i) => i.suppCount < 1).length;

  const itemColumns = [
    { field: "itemCode", header: "Item Code", style: { width: "130px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    { header: "Required Date", body: (i) => formatDashDate(i.reqDate), style: { width: "130px" } },
    {
      header: "Quantity",
      body: (i) => `${i.quantity}${i.unit ? ` ${i.unit}` : ""}`,
      style: { width: "120px" },
      className: "text-end",
    },
    {
      header: "Supplier Count",
      body: (i) => (
        <span className={i.suppCount < 1 ? "text-danger fw-semibold" : ""} title={i.suppCount < 1 ? "No supplier" : ""}>
          {i.suppCount}
        </span>
      ),
      style: { width: "130px" },
      className: "text-center",
    },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "90px" },
            className: "text-center",
            body: (i) => (
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                disabled={busy}
                title="Delete item"
                onClick={() =>
                  run("Delete item?", `${i.itemCode} - ${i.descr}`, "deleteItem", { itemCode: i.itemCode })
                }
              >
                <i className="ti ti-trash" />
              </button>
            ),
          },
        ]
      : []),
  ];

  const suppColumns = [
    { header: "No", body: (s, o) => o.rowIndex + 1, style: { width: "70px" }, className: "text-center" },
    { field: "name", header: "Supplier Name", body: (s) => `${s.name} (${s.suppCode})` },
    {
      header: "Item Count",
      field: "itemCount",
      style: { width: "120px" },
      className: "text-center",
    },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "90px" },
            className: "text-center",
            body: (s) => (
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                disabled={busy}
                title="Remove supplier"
                onClick={() => run("Remove supplier?", s.name, "deleteSupp", { id: s.id })}
              >
                <i className="ti ti-trash" />
              </button>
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
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Enquiry" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Purchase" },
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
            <h5 className="epp-mst-title">{taskMode ? "Enquiry Details" : "Enquiry"}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={enquiry?.enqNo || ""}
                    options={data.enquiries || []}
                    onChange={(next) => next && next !== enquiry?.enqNo && load(next)}
                    placeholder={`Enquiries (${(data.enquiries || []).length})`}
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
            <EnqListView onOpen={(no) => load(no)} canEdit={data.canEdit} />
          ) : (
            <>
              {enquiry && (
                <div className="epp-enq-info">
                  <span>
                    Enquiry No <b>{enquiry.enqNo}</b>
                  </span>
                  <span>
                    Date <b>{formatDashDate(enquiry.enqDate)}</b>
                  </span>
                  {enquiry.createdBy && (
                    <span>
                      By <b>{enquiry.createdBy}</b>
                    </span>
                  )}
                  <Badge text={enquiry.statusText} className={STATUS_BADGE[enquiry.status] || "bg-secondary"} />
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
                    [
                      "itemSer",
                      "Item Series",
                      "select",
                      data.itemSers,
                      true,
                      "col-lg-3 col-md-6",
                      { disabled: hasItems },
                    ],
                    ["validUpto", "Valid Up To", "date", null, true, "col-lg-3 col-md-6"],
                    [
                      "siteDlv",
                      "Site Delivery",
                      "select",
                      data.dlvSites,
                      true,
                      "col-lg-3 col-md-6",
                      { disabled: hasItems },
                    ],
                    ["remarks", "Remarks", "text", null, true, "col-lg-6 col-md-12"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={formErrors}
                  disabled={!editable || saving}
                  sizes={{ remarks: REMARKS_MAX }}
                  idPrefix="epp-enq"
                />
                {editable && hasItems && (
                  <div className="form-text">Item series and delivery site can't change once items are added.</div>
                )}
                {(editable || (enquiry && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton onClick={saveHeader} isSubmitting={saving}>
                        {enquiry ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {/* Cancel: back to an empty form for a new enquiry (as the old page). */}
                    <CancelButton onClick={startNew} disabled={saving || busy} />
                  </div>
                )}
              </form>

              {enquiry && (
                <>
                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-list-details" /> Enquiry Items
                      <span className="epp-mst-count">{items.length}</span>
                    </h6>
                    {editable && (
                      <div className="d-flex gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          disabled={busy}
                          onClick={() => openPopup("indent")}
                        >
                          <i className="ti ti-file-plus me-1" />
                          Add Indent
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          disabled={busy}
                          onClick={() => openPopup("item")}
                        >
                          <i className="ti ti-circle-plus me-1" />
                          Add Items
                        </button>
                      </div>
                    )}
                  </div>
                  <SDLDataTable
                    data={items}
                    columns={itemColumns}
                    dataKey="id"
                    paginator={false}
                    tableStyle={{ minWidth: "750px" }}
                    emptyMessage={editable ? "No items yet. Add them from an indent or the item list." : "No items."}
                  />
                  {noSupplier > 0 && editable && (
                    <div className="text-danger small mt-2">
                      {noSupplier === 1 ? "1 item has" : `${noSupplier} items have`} no supplier: delete{" "}
                      {noSupplier === 1 ? "it" : "them"} or set up the supplier's items before sending.
                    </div>
                  )}

                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-truck" /> Suppliers
                      <span className="epp-mst-count">{suppliers.length}</span>
                    </h6>
                  </div>
                  <SDLDataTable
                    data={suppliers}
                    columns={suppColumns}
                    dataKey="id"
                    paginator={false}
                    tableStyle={{ minWidth: "600px" }}
                    emptyMessage="No suppliers. They are added with the items (the site's suppliers of each item)."
                  />

                  {editable && hasItems && (
                    <div className="epp-vnd-form-actions">
                      <button
                        type="button"
                        className="btn btn-warning"
                        disabled={busy || noSupplier > 0}
                        onClick={() =>
                          run(
                            "Send for authorization?",
                            `Enquiry ${enquiry.enqNo}: ${items.length} item(s), ${suppliers.length} supplier(s).`,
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

              {/* While an enquiry is open, the month's list shows below it (its row highlighted). */}
              {enquiry && !taskMode && (
                <>
                  <EppRecordsTitle>Enquiries</EppRecordsTitle>
                  <EnqListView
                    onOpen={(no) => load(no)}
                    openKey={enquiry.enqNo}
                    openDate={enquiry.enqDate}
                    reloadKey={JSON.stringify(enquiry)}
                    canEdit={data.canEdit}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>

      {popup?.kind === "item" && (
        <EppModal
          title="Add Items"
          subtitle={`Enquiry ${enquiry.enqNo} - ${enquiry.itemSer}`}
          busy={busy}
          onClose={() => setPopup(null)}
          onSubmit={savePopup}
          footer={
            <>
              <SaveButton onClick={savePopup} isSubmitting={busy}>
                Save
              </SaveButton>
              <CancelButton onClick={() => setPopup(null)} disabled={busy} />
            </>
          }
        >
          <VendorGrid
            fields={[
              ["itemCode", `Item (${popup.options.length})`, "select", popup.options, true, "col-12"],
              ["quantity", "Quantity", "number", null, true, "col-md-6"],
              ["reqDate", "Required Date", "date", null, true, "col-md-6"],
            ]}
            values={popup.values}
            setField={(name, value) =>
              setPopup((p) => ({ ...p, values: { ...p.values, [name]: value }, errors: { ...p.errors, [name]: "" } }))
            }
            errors={popup.errors}
            disabled={busy}
            idPrefix="epp-enq-item"
          />
        </EppModal>
      )}

      {popup?.kind === "indent" && (
        <EppModal
          title={`Indent Details - ${enquiry.enqNo}`}
          subtitle={`Open indents of ${enquiry.itemSer} for ${enquiry.siteDlv}`}
          size="xl"
          busy={busy}
          onClose={() => setPopup(null)}
          onSubmit={savePopup}
          footer={
            popup.rows.length > 0 ? (
              <>
                <SaveButton onClick={savePopup} isSubmitting={busy}>
                  Save
                </SaveButton>
                <CancelButton onClick={() => setPopup(null)} disabled={busy} />
              </>
            ) : (
              <CancelButton onClick={() => setPopup(null)} />
            )
          }
        >
          <IndentTable popup={popup} busy={busy} setPopup={setPopup} setRow={setRow} />
        </EppModal>
      )}
    </>
  );
};

/* Add Indent: the open indents' items, ticked ones added with their (editable) date and quantity. */
const IndentTable = ({ popup, busy, setPopup, setRow }) => {
  const { rows, values, picked, errors } = popup;
  const allPicked = rows.length > 0 && rows.every((r) => picked[r.itemCode]);
  const pickedCount = rows.filter((r) => picked[r.itemCode]).length;
  const toggle = (code, on) =>
    setPopup((p) => ({ ...p, picked: { ...p.picked, [code]: on }, errors: { ...p.errors, [code]: "", _: "" } }));

  // Each row's own values / error go into its data: the table only redraws rows whose data changed.
  const shown = rows.map((r) => ({
    ...r,
    ...values[r.itemCode],
    minQty: r.minQty,
    maxQty: r.maxQty,
    on: Boolean(picked[r.itemCode]),
    error: errors[r.itemCode] || "",
    busy,
  }));

  const columns = [
    {
      header: (
        <input
          type="checkbox"
          className="form-check-input epp-enq-check"
          checked={allPicked}
          disabled={busy || !rows.length}
          onChange={(e) =>
            setPopup((p) => ({
              ...p,
              picked: Object.fromEntries(rows.map((r) => [r.itemCode, e.target.checked])),
              errors: {},
            }))
          }
          title="Tick all"
        />
      ),
      body: (r) => (
        <input
          type="checkbox"
          className="form-check-input epp-enq-check"
          checked={r.on}
          disabled={r.busy}
          onChange={(e) => toggle(r.itemCode, e.target.checked)}
        />
      ),
      style: { width: "50px" },
      className: "text-center",
    },
    { field: "itemCode", header: "Item Code", style: { width: "120px" }, className: "fw-semibold" },
    {
      header: "Description",
      body: (r) => (
        <div>
          {r.descr}
          {r.error && <div className="invalid-feedback d-block">{r.error}</div>}
        </div>
      ),
    },
    {
      header: "Required Date",
      style: { width: "170px" },
      body: (r) => (
        <SDLCalendar
          value={isoToDate(r.reqDate)}
          onChange={(date) => setRow(r.itemCode, "reqDate", date ? toISODate(date) : "")}
          allowAllDates
          showHolidays={false}
          disabled={r.busy}
        />
      ),
    },
    {
      header: "Quantity",
      style: { width: "130px" },
      body: (r) => (
        <input
          type="text"
          inputMode="decimal"
          className={`form-control text-end${r.error && r.on ? " is-invalid" : ""}`}
          value={r.quantity}
          disabled={r.busy}
          onChange={(e) => setRow(r.itemCode, "quantity", e.target.value)}
        />
      ),
    },
    {
      header: "",
      style: { width: "50px" },
      className: "text-center",
      body: (r) => {
        const [cls, title] = orderLevel(r);
        return <span className={`epp-enq-lvl ${cls}`} title={title} />;
      },
    },
  ];

  return (
    <>
      <div className="epp-enq-legend">
        <span>
          <span className="epp-enq-lvl epp-enq-lvl-ok" /> Within order quantity
        </span>
        <span>
          <span className="epp-enq-lvl epp-enq-lvl-low" /> Below minimum
        </span>
        <span>
          <span className="epp-enq-lvl epp-enq-lvl-high" /> Above maximum
        </span>
        {rows.length > 0 && <span className="ms-auto">{pickedCount} ticked</span>}
      </div>
      {errors._ && <div className="text-danger small mb-2">{errors._}</div>}
      <SDLDataTable
        data={shown}
        columns={columns}
        dataKey="itemCode"
        paginator={false}
        scrollable
        scrollHeight="420px"
        tableStyle={{ minWidth: "760px" }}
        emptyMessage="No open indent items for this item series and delivery site (or they are all in the enquiry)."
      />
    </>
  );
};

export default EppEnquiry;
