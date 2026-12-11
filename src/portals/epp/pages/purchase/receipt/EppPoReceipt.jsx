import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { getPoReceipt, openPoReceiptDoc, poReceiptAction, savePoReceipt } from "../../../services/eppPoReceiptService";
import { money } from "../po/poUtils";
import RcpDocsModal from "./RcpDocsModal";
import RcpListView from "./RcpListView";
import { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import RcpLotsGrid from "./RcpLotsGrid";
import { RCP_STATUS_BADGE } from "./rcpUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../eppPurchase.css";

const HEADER_KEYS = [
  "tranId",
  "tranDate",
  "poNo",
  "lorryNo",
  "dcNo",
  "dcDate",
  "lrNo",
  "lrDate",
  "ewaybNo",
  "ewaybDate",
  "currency",
  "exchRate",
  "analCode",
  "remarks",
];
const INVOICE_ACCEPT = ".pdf,.jpg,.jpeg,.png";

const emptyHeader = (setup) => ({
  ...Object.fromEntries(HEADER_KEYS.map((k) => [k, ""])),
  tranDate:
    setup?.today && setup.year?.fr && setup.today >= setup.year.fr && setup.today <= setup.year.to
      ? setup.today
      : setup?.year?.to || "",
  currency: setup?.defaults?.currency || "",
  exchRate: setup?.defaults?.exchRate || "1",
});

const headerOf = (r, setup) => (r ? Object.fromEntries(HEADER_KEYS.map((k) => [k, r[k] ?? ""])) : emptyHeader(setup));

/*
 * EPP > Purchase > Transaction > Purchase Receipt (old po_receipt.php). Opens on an empty header: Date, Purchase
 * Order, Lorry / Invoice / LR / E-way bill details, Currency, Exchange Rate, Analysis Code, Remarks and the invoice
 * copy; saving gives the GRN number (an invoice no. that is a despatch of the sister site fills the lots). Then the
 * Receipt Details: the lots received per order line; Send For Authorization raises the "po_receipt" task. Once
 * authorized, more documents can be uploaded. The picker at the top right opens a receipt of the year; the list
 * button swaps the form for a month's receipts (and back). Cancel goes back to an empty form (no Add New). Opened
 * from the task (`task`): read-only, with Authorize / Reject.
 */
const EppPoReceipt = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getPoReceipt response | { failed }
  const [form, setForm] = useState(emptyHeader(null));
  const [formErrors, setFormErrors] = useState({});
  const [invoice, setInvoice] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [view, setView] = useState("form"); // form | list
  const [docsOpen, setDocsOpen] = useState(false);
  const [lotsDirty, setLotsDirty] = useState(false);
  const [version, setVersion] = useState(0); // remounts the lots grid with fresh data
  const seq = useRef(0);
  const fileRef = useRef(null);

  const failedData = {
    failed: true,
    orders: [],
    receipts: [],
    currencies: [],
    analCodes: [],
    sizes: {},
    receipt: null,
    items: [],
    docs: { invoice: null, others: [] },
  };

  const clearFile = () => {
    setInvoice(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const show = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(headerOf(res.receipt, data));
    setFormErrors({});
    setLotsDirty(false);
    setVersion((v) => v + 1);
    clearFile();
  };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getPoReceipt(id, taskMode), "Unable to load the receipt.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.receipt, res));
      setFormErrors({});
      setLotsDirty(false);
      setVersion((v) => v + 1);
      clearFile();
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "Purchase Receipt", fallback: "Unable to load the receipt." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getPoReceipt(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the receipt.");
        setData(loaded);
        setForm(headerOf(loaded.receipt, loaded));
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "Purchase Receipt", fallback: "Unable to load the receipt." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const rcp = data?.receipt || null;
  const items = data?.items || [];
  const docs = data?.docs || { invoice: null, others: [] };
  const hasLots = items.some((it) => it.lots.length > 0);
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!rcp || rcp.status === "N"));

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setFormErrors((p) => ({ ...p, [name]: "" }));
  };

  const saveHeader = async () => {
    const next = {};
    if (!form.tranDate) next.tranDate = "Please enter the receipt date.";
    else if (data.year?.fr && (form.tranDate < data.year.fr || form.tranDate > data.year.to))
      next.tranDate = `The date must be between ${formatDashDate(data.year.fr)} and ${formatDashDate(data.year.to)}.`;
    if (!form.poNo) next.poNo = "Please select the purchase order.";
    if (!form.currency) next.currency = "Please select the currency.";
    if (!/^\d{1,12}(\.\d{1,4})?$/.test(String(form.exchRate).trim()) || Number(form.exchRate) <= 0)
      next.exchRate = "Please enter an exchange rate above 0 (up to 4 decimals).";
    if (form.ewaybNo.trim() && !/^\d+$/.test(form.ewaybNo.trim()))
      next.ewaybNo = "The e-way bill no. can only have digits.";
    if (rcp?.analNeeded && !form.analCode) next.analCode = "Please select the analysis code.";
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const values = Object.fromEntries(
        Object.entries(form).map(([k, v]) => [k, typeof v === "string" ? v.trim() : v]),
      );
      const res = await savePoReceipt(values, invoice);
      const saved = ok(res, "Unable to save the receipt.");
      notifySuccess(res.message);
      if (!form.tranId) load(saved.receipt.tranId);
      else show(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: "Save purchase receipt", fallback: "Unable to save the receipt." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((d) => ({ ...d, receipt: null, items: [], docs: { invoice: null, others: [] } }));
    setForm(emptyHeader(data));
    setFormErrors({});
    setLotsDirty(false);
    clearFile();
  };

  const send = async () => {
    const yes = await confirmAction(
      "Send for authorization?",
      `Receipt ${rcp.tranId} against ${rcp.poNo}: net ${money(rcp.total)}.`,
    );
    if (!yes) return;
    setBusy(true);
    try {
      const res = await poReceiptAction("send", rcp.tranId);
      ok(res, "Unable to send.");
      notifySuccess(res.message);
      load(rcp.tranId);
    } catch (error) {
      handleError(error, { context: "Purchase Receipt", fallback: "Unable to send." });
    } finally {
      setBusy(false);
    }
  };

  const removeInvoice = async () => {
    if (!(await confirmAction("Remove the invoice copy?", docs.invoice.name))) return;
    setBusy(true);
    try {
      const res = await poReceiptAction("deleteDoc", rcp.tranId, { docId: docs.invoice.id });
      notifySuccess(res.message);
      show(ok(res, "Unable to remove the document."));
    } catch (error) {
      handleError(error, { context: "Purchase Receipt", fallback: "Unable to remove the document." });
    } finally {
      setBusy(false);
    }
  };

  const viewDoc = (id) =>
    openPoReceiptDoc(id).catch((e) =>
      handleError(e, { context: "Document", fallback: "Unable to open the document." }),
    );

  const pageTitle = taskMode
    ? `Authorize ${task.name || "Purchase Receipt"}`
    : entry?.screen.name || "Purchase Receipt";
  if (data === null) return <SDLPageLoader />;

  const lock = { disabled: hasLots };

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Purchase Receipt" }]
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
            <h5 className="epp-mst-title">{taskMode ? "Purchase Receipt Details" : "Purchase Receipt"}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={rcp?.tranId || ""}
                    options={data.receipts || []}
                    onChange={(next) => next && next !== rcp?.tranId && load(next)}
                    placeholder={`Receipts (${(data.receipts || []).length})`}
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
            <RcpListView onOpen={(no) => load(no)} canEdit={data.canEdit} />
          ) : (
            <>
              {rcp && (
                <div className="epp-enq-info">
                  <span>
                    GRN No <b>{rcp.tranId}</b>
                  </span>
                  <span>
                    Supplier <b>{rcp.suppName}</b>
                  </span>
                  <span>
                    Item Series <b>{rcp.itemSer}</b>
                  </span>
                  <Badge text={rcp.statusText} className={RCP_STATUS_BADGE[rcp.status] || "bg-secondary"} />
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
                    ["tranDate", "Date", "date", null, true, "col-lg-3 col-md-6"],
                    ["poNo", "Purchase Order", "select", data.orders, true, "col-lg-6 col-md-12", lock],
                    ["lorryNo", "Lorry No", "text", null, false, "col-lg-3 col-md-6"],
                    ["dcNo", "Invoice No", "text", null, false, "col-lg-3 col-md-6"],
                    ["dcDate", "Invoice Date", "date", null, false, "col-lg-3 col-md-6"],
                    ["lrNo", "LR No", "text", null, false, "col-lg-3 col-md-6"],
                    ["lrDate", "LR Date", "date", null, false, "col-lg-3 col-md-6"],
                    ["ewaybNo", "E-way Bill No", "text", null, false, "col-lg-3 col-md-6"],
                    ["ewaybDate", "E-way Bill Date", "date", null, false, "col-lg-3 col-md-6"],
                    ["currency", "Currency", "select", data.currencies, true, "col-lg-3 col-md-6"],
                    ["exchRate", "Exchange Rate", "number", null, true, "col-lg-3 col-md-6"],
                    [
                      "analCode",
                      "Analysis Code",
                      "select",
                      data.analCodes,
                      Boolean(rcp?.analNeeded),
                      "col-lg-3 col-md-6",
                    ],
                    ["remarks", "Remarks", "text", null, false, "col-lg-3 col-md-6"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={formErrors}
                  disabled={!editable || saving}
                  sizes={data.sizes}
                  idPrefix="epp-rcp"
                />
                <div className="row g-3 mt-0">
                  <div className="col-lg-6 col-md-12">
                    <label className="form-label" htmlFor="epp-rcp-invoice">
                      Invoice Copy
                    </label>
                    {editable && (
                      <input
                        id="epp-rcp-invoice"
                        ref={fileRef}
                        type="file"
                        accept={INVOICE_ACCEPT}
                        className={`form-control${formErrors.document ? " is-invalid" : ""}`}
                        disabled={saving}
                        onChange={(e) => {
                          setInvoice(e.target.files?.[0] || null);
                          setFormErrors((p) => ({ ...p, document: "" }));
                        }}
                      />
                    )}
                    {formErrors.document && <div className="invalid-feedback d-block">{formErrors.document}</div>}
                    {docs.invoice ? (
                      <div className="d-flex align-items-center gap-2 mt-1">
                        <i className="ti ti-file-text" />
                        <span className="text-break">{docs.invoice.name}</span>
                        {docs.invoice.available && (
                          <button
                            type="button"
                            className="btn btn-sm btn-link p-0"
                            onClick={() => viewDoc(docs.invoice.id)}
                          >
                            View
                          </button>
                        )}
                        {editable && (
                          <button
                            type="button"
                            className="btn btn-sm btn-link text-danger p-0"
                            disabled={busy}
                            onClick={removeInvoice}
                          >
                            Remove
                          </button>
                        )}
                        {editable && <span className="form-text m-0">(choosing a file replaces it)</span>}
                      </div>
                    ) : (
                      editable && <div className="form-text">PDF, JPG or PNG, up to 2 MB.</div>
                    )}
                    {!editable && !docs.invoice && <div className="text-muted">-</div>}
                  </div>
                </div>
                {rcp && (
                  <div className="epp-po-totals">
                    <span>
                      Amount <b>{money(rcp.amount)}</b>
                    </span>
                    <span>
                      Tax Amount <b>{money(rcp.taxAmt)}</b>
                    </span>
                    <span>
                      Net Amount <b>{money(rcp.total)}</b> {rcp.currency}
                    </span>
                  </div>
                )}
                {editable && hasLots && (
                  <div className="form-text">The purchase order can't change once lots are entered.</div>
                )}
                {(editable || (rcp && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton onClick={saveHeader} isSubmitting={saving}>
                        {rcp ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {rcp?.confirmed && (
                      <button type="button" className="btn btn-outline-primary" onClick={() => setDocsOpen(true)}>
                        <i className="ti ti-upload me-1" />
                        Documents ({docs.others.length})
                      </button>
                    )}
                    {/* Cancel: back to an empty form for a new receipt (as the old page). */}
                    <CancelButton onClick={startNew} disabled={saving || busy} />
                  </div>
                )}
              </form>

              {rcp && (
                <>
                  <h6 className="mt-4 mb-2">
                    <i className="ti ti-table me-1" />
                    Receipt Details (GRN)
                  </h6>
                  <RcpLotsGrid
                    key={version}
                    receipt={rcp}
                    items={items}
                    editable={editable}
                    sizes={data.sizes}
                    busy={busy || saving}
                    onDirty={setLotsDirty}
                    onSaved={show}
                    footer={
                      editable && hasLots ? (
                        <button
                          type="button"
                          className="btn btn-warning"
                          disabled={busy || saving || lotsDirty}
                          title={lotsDirty ? "Save the details first" : ""}
                          onClick={send}
                        >
                          <i className="ti ti-send me-1" />
                          Send For Authorization
                        </button>
                      ) : null
                    }
                  />
                </>
              )}

              {/* While a record is open, the month's list shows below it (its row highlighted). */}
              {rcp && !taskMode && (
                <>
                  <EppRecordsTitle>Purchase Receipts</EppRecordsTitle>
                  <RcpListView
                    onOpen={(no) => load(no)}
                    openKey={rcp.tranId}
                    openDate={rcp.tranDate}
                    reloadKey={JSON.stringify(rcp)}
                    canEdit={data.canEdit}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>

      {docsOpen && rcp && (
        <RcpDocsModal
          receipt={rcp}
          docs={docs}
          canEdit={Boolean(data.canEdit && !taskMode)}
          onClose={() => setDocsOpen(false)}
          onChanged={(next) => setData((d) => ({ ...d, ...next }))}
        />
      )}
    </>
  );
};

export default EppPoReceipt;
