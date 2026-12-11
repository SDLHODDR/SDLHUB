import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTabs from "../../../components/common/EppTabs";
import EppModal from "../../../components/common/EppModal";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { getPoOptions, getPurchaseOrder, poAction, savePurchaseOrder } from "../../../services/eppPurchaseOrderService";
import PoAddItemsModal from "./PoAddItemsModal";
import PoLineModal from "./PoLineModal";
import PoSpecsModal from "./PoSpecsModal";
import PoListView from "./PoListView";
import { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { money, PO_STATUS_BADGE, qtyText } from "./poUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../eppPurchase.css";

const HEADER_KEYS = [
  "poNo",
  "ordDate",
  "itemSer",
  "suppCode",
  "ordType",
  "crTerm",
  "crTermText",
  "dlvTerm",
  "siteDlv",
  "siteBill",
  "currency",
  "exchRate",
  "priceList",
  "priceListText",
  "remarks",
];

const emptyHeader = (setup) => ({
  poNo: "",
  ordDate:
    setup?.today && setup.year?.fr && setup.today >= setup.year.fr && setup.today <= setup.year.to
      ? setup.today
      : setup?.year?.to || "",
  itemSer: "",
  suppCode: "",
  ordType: "",
  crTerm: "",
  crTermText: "",
  dlvTerm: "",
  siteDlv: setup?.defaults?.site || "",
  siteBill: setup?.defaults?.site || "",
  currency: setup?.defaults?.currency || "",
  exchRate: setup?.defaults?.exchRate || "",
  priceList: "",
  priceListText: "",
  remarks: "",
});

const headerOf = (po, setup) =>
  po ? Object.fromEntries(HEADER_KEYS.map((k) => [k, po[k] ?? ""])) : emptyHeader(setup);

/*
 * EPP > Purchase > Transaction > Purchase Order (old purchase_order.php). Opens on an empty header: Date,
 * Item Series, Supplier (fills its credit term, currency, exchange rate and price list), Order Type, Delivery
 * Term, Delivery / Billing Site, Currency, Exchange Rate, Remarks; saving gives the order number. Then the
 * Details tab (Add Item rows, change / delete a line, its specifications) and the Terms tab (the site's
 * declarations, and terms picked or typed). Send For Authorization raises the "purc_order" task. An
 * authorized order with no receipt can be re-opened. The picker at the top right opens an order of the
 * year; the list button swaps the form for a month's orders (and back). Cancel goes back to an empty form
 * (there is no Add New: the empty form saves a new order). Opened from the task (`task`): read-only, with
 * Authorize / Reject.
 */
const EppPurchaseOrder = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getPurchaseOrder response | { failed }
  const [form, setForm] = useState(emptyHeader(null));
  const [formErrors, setFormErrors] = useState({});
  const [tab, setTab] = useState("details");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null); // { kind: add | line | specs | reopen, ... }
  const [view, setView] = useState("form"); // form | list (a month's orders in place of the form)
  const [term, setTerm] = useState({ code: "", descr: "", error: "" });
  const [fieldBusy, setFieldBusy] = useState({});
  const seq = useRef(0);

  const failedData = {
    failed: true,
    itemSers: [],
    suppliers: [],
    ordTypes: [],
    sites: [],
    dlvTerms: [],
    currencies: [],
    taxChaps: [],
    taxClasses: [],
    taxEnvs: [],
    termOptions: [],
    orders: [],
    sizes: {},
    po: null,
    lines: [],
    terms: [],
  };

  const show = (res, keepTab = false) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(headerOf(res.po, res.year ? res : data));
    setFormErrors({});
    setTerm({ code: "", descr: "", error: "" });
    if (!keepTab) setTab("details");
  };

  const load = async (po = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getPurchaseOrder(po, taskMode), "Unable to load the purchase order.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.po, res));
      setFormErrors({});
      setTerm({ code: "", descr: "", error: "" });
      setTab("details");
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "Purchase Order", fallback: "Unable to load the purchase order." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getPurchaseOrder(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the purchase order.");
        setData(loaded);
        setForm(headerOf(loaded.po, loaded));
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "Purchase Order", fallback: "Unable to load the purchase order." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const po = data?.po || null;
  const lines = data?.lines || [];
  const terms = data?.terms || [];
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!po || po.status === "N"));
  const hasLines = lines.length > 0;

  /* ---------- header ---------- */
  const setField = async (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setFormErrors((p) => ({ ...p, [name]: "" }));
    const fetchInto = async (key, kind, params, apply) => {
      setFieldBusy((b) => ({ ...b, [key]: true }));
      try {
        apply(ok(await getPoOptions(kind, params), "Unable to load."));
      } catch (error) {
        handleError(error, { context: "Purchase Order", fallback: "Unable to load." });
      } finally {
        setFieldBusy((b) => ({ ...b, [key]: false }));
      }
    };
    if (name === "itemSer") {
      setForm((p) => ({ ...p, ordType: "" }));
      setData((d) => ({ ...d, ordTypes: [] }));
      if (value)
        fetchInto("ordType", "ordTypes", { itemSer: value }, (list) => setData((d) => ({ ...d, ordTypes: list })));
    }
    if (name === "suppCode") {
      const clear = { crTerm: "", crTermText: "", priceList: "", priceListText: "" };
      setForm((p) => ({ ...p, ...clear }));
      if (value)
        fetchInto("suppCode", "supplier", { supp: value }, (s) => {
          setForm((p) => ({
            ...p,
            crTerm: s.crTerm,
            crTermText: s.crTermText,
            priceList: s.priceList,
            priceListText: s.priceListText,
            currency: s.currency || p.currency,
            exchRate: s.exchRate || p.exchRate,
          }));
          if (!s.crTerm)
            setFormErrors((e) => ({ ...e, suppCode: "This supplier has no active credit term for this company." }));
        });
    }
    if (name === "currency" && value) {
      fetchInto(
        "exchRate",
        "exch",
        { curr: value },
        (r) => r.exchRate && setForm((p) => ({ ...p, exchRate: r.exchRate })),
      );
    }
  };

  const saveHeader = async () => {
    const next = {};
    if (!form.ordDate) next.ordDate = "Please enter the order date.";
    else if (data.year?.fr && (form.ordDate < data.year.fr || form.ordDate > data.year.to))
      next.ordDate = `The order date must be between ${formatDashDate(data.year.fr)} and ${formatDashDate(data.year.to)}.`;
    if (!form.itemSer) next.itemSer = "Please select the item series.";
    if (!form.suppCode) next.suppCode = "Please select the supplier.";
    if (!form.ordType) next.ordType = "Please select the order type.";
    if (!form.siteDlv) next.siteDlv = "Please select the delivery site.";
    if (!form.siteBill) next.siteBill = "Please select the billing site.";
    if (!form.currency) next.currency = "Please select the currency.";
    if (!/^\d{1,12}(\.\d{1,4})?$/.test(String(form.exchRate).trim()) || Number(form.exchRate) <= 0)
      next.exchRate = "Please enter an exchange rate above 0 (up to 4 decimals).";
    const remMax = data.sizes?.remarks || 300;
    if (form.remarks.trim().length > remMax) next.remarks = `Remarks can be at most ${remMax} characters.`;
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await savePurchaseOrder({ ...form, remarks: form.remarks.trim() });
      const saved = ok(res, "Unable to save the purchase order.");
      notifySuccess(res.message);
      if (!form.poNo) load(saved.po.poNo);
      else show(saved, true);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: "Save purchase order", fallback: "Unable to save the purchase order." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((d) => ({ ...d, po: null, lines: [], terms: [], ordTypes: [] }));
    setForm(emptyHeader(data));
    setFormErrors({});
    setTab("details");
  };

  /* ---------- actions ---------- */
  const run = async (title, text, action, extra = {}, after) => {
    if (title) {
      const yes = await confirmAction(title, text);
      if (!yes) return false;
    }
    setBusy(true);
    try {
      const res = await poAction(action, po.poNo, extra);
      const next = ok(res, "Unable to save.");
      notifySuccess(res.message);
      if (after) after(next);
      else show(next, true);
      return true;
    } catch (error) {
      const fe = fieldErrors(error);
      if (action === "addTerm" && fe?.descr) setTerm((t) => ({ ...t, error: fe.descr }));
      else if (action === "reopen" && fe?.remarks) setPopup((p) => p && { ...p, error: fe.remarks });
      else handleError(error, { context: "Purchase Order", fallback: "Unable to save." });
      if (error?.data?.data?.po) show(error.data.data, true);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const addTerm = () => {
    const descr = term.descr.trim();
    const max = data.sizes?.term || 500;
    if (!descr) return setTerm((t) => ({ ...t, error: "Please pick or type the term." }));
    if (descr.length > max) return setTerm((t) => ({ ...t, error: `A term can be at most ${max} characters.` }));
    run(null, null, "addTerm", { code: term.code, descr });
  };

  const pageTitle = taskMode ? `Authorize ${task.name || "Purchase Order"}` : entry?.screen.name || "Purchase Order";
  if (data === null) return <SDLPageLoader />;

  const lineColumns = [
    { header: "#", body: (l, o) => o.rowIndex + 1, style: { width: "50px" }, className: "text-center" },
    { field: "itemCode", header: "Item Code", style: { width: "120px" }, className: "fw-semibold" },
    {
      header: "Description",
      body: (l) => (
        <div className="d-flex align-items-start gap-2">
          <span className="flex-grow-1">{l.descr}</span>
          {(l.hasSpecs || l.specCount > 0) && (
            <button
              type="button"
              className="btn btn-sm btn-link p-0"
              title={`Specifications (${l.specCount})`}
              onClick={() => setPopup({ kind: "specs", line: l })}
            >
              <i className="ti ti-info-circle" />
            </button>
          )}
        </div>
      ),
    },
    { field: "unit", header: "Unit", style: { width: "70px" }, className: "text-center" },
    { header: "Quantity", body: (l) => qtyText(l.quantity), style: { width: "100px" }, className: "text-end" },
    { header: "Rate", body: (l) => l.rate, style: { width: "100px" }, className: "text-end" },
    { header: "Amount", body: (l) => money(l.amount), style: { width: "120px" }, className: "text-end" },
    { header: "Tax Amount", body: (l) => money(l.taxAmt), style: { width: "110px" }, className: "text-end" },
    { header: "Net Amount", body: (l) => money(l.total), style: { width: "120px" }, className: "text-end fw-semibold" },
    { field: "taxEnv", header: "Tax Env", style: { width: "90px" }, className: "text-center" },
    { header: "Expected", body: (l) => formatDashDate(l.reqDate), style: { width: "115px" } },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "100px" },
            className: "text-center",
            body: (l) => (
              <div className="d-flex gap-1 justify-content-center">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  title="Edit"
                  disabled={busy}
                  onClick={() => setPopup({ kind: "line", line: l })}
                >
                  <i className="ti ti-pencil" />
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  title="Delete"
                  disabled={busy}
                  onClick={() => run("Delete item?", `${l.itemCode} - ${l.descr}`, "deleteLine", { lineId: l.id })}
                >
                  <i className="ti ti-trash" />
                </button>
              </div>
            ),
          },
        ]
      : []),
  ];

  const termColumns = [
    { header: "#", body: (t, o) => o.rowIndex + 1, style: { width: "50px" }, className: "text-center" },
    {
      header: "Term Description",
      body: (t) => (
        <span className="epp-po-term">
          {t.descr}
          {t.fixed && <span className="badge bg-light text-dark ms-2">Declaration</span>}
        </span>
      ),
    },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "80px" },
            className: "text-center",
            body: (t) =>
              t.fixed ? null : (
                <button
                  type="button"
                  className="btn btn-sm btn-outline-danger"
                  title="Delete term"
                  disabled={busy}
                  onClick={() => run("Delete term?", t.descr, "deleteTerm", { id: t.id })}
                >
                  <i className="ti ti-trash" />
                </button>
              ),
          },
        ]
      : []),
  ];

  const ro = { disabled: true };
  const lock = { disabled: hasLines };

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Purchase Order" }]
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
            <h5 className="epp-mst-title">{taskMode ? "Purchase Order Details" : "Purchase Order"}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={po?.poNo || ""}
                    options={data.orders || []}
                    onChange={(next) => next && next !== po?.poNo && load(next)}
                    placeholder={`Purchase orders (${(data.orders || []).length})`}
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
            <PoListView onOpen={(no) => load(no)} canEdit={data.canEdit} />
          ) : (
            <>
              {po && (
                <div className="epp-enq-info">
                  <span>
                    Purchase Order <b>{po.poNo}</b>
                  </span>
                  {po.saleOrder && (
                    <span>
                      Sale Order <b>{po.saleOrder}</b>
                    </span>
                  )}
                  {po.createdBy && (
                    <span>
                      By <b>{po.createdBy}</b>
                    </span>
                  )}
                  <Badge text={po.statusText} className={PO_STATUS_BADGE[po.status] || "bg-secondary"} />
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
                    ["ordDate", "Date", "date", null, true, "col-lg-3 col-md-6"],
                    ["itemSer", "Item Series", "select", data.itemSers, true, "col-lg-3 col-md-6", lock],
                    [
                      "suppCode",
                      "Supplier",
                      "select",
                      data.suppliers,
                      true,
                      "col-lg-6 col-md-12",
                      { ...lock, loading: fieldBusy.suppCode },
                    ],
                    [
                      "ordType",
                      "Order Type",
                      "select",
                      data.ordTypes,
                      true,
                      "col-lg-3 col-md-6",
                      { loading: fieldBusy.ordType },
                    ],
                    ["crTermText", "Credit Term", "text", null, true, "col-lg-3 col-md-6", ro],
                    ["dlvTerm", "Delivery Term", "select", data.dlvTerms, false, "col-lg-3 col-md-6"],
                    ["siteDlv", "Site Delivery", "select", data.sites, true, "col-lg-3 col-md-6"],
                    ["siteBill", "Site Bill", "select", data.sites, true, "col-lg-3 col-md-6"],
                    ["currency", "Currency", "select", data.currencies, true, "col-lg-3 col-md-6"],
                    [
                      "exchRate",
                      "Exchange Rate",
                      "number",
                      null,
                      true,
                      "col-lg-3 col-md-6",
                      { loading: fieldBusy.exchRate },
                    ],
                    ["priceListText", "Price List", "text", null, false, "col-lg-3 col-md-6", ro],
                  ]}
                  values={{ ...form, crTermText: form.crTermText || (form.suppCode ? "" : "-") }}
                  setField={setField}
                  errors={formErrors}
                  disabled={!editable || saving}
                  idPrefix="epp-po"
                />
                {po && (
                  <div className="epp-po-totals">
                    <span>
                      Amount <b>{money(po.amount)}</b>
                    </span>
                    <span>
                      Tax Amount <b>{money(po.taxAmt)}</b>
                    </span>
                    <span>
                      Net Amount <b>{money(po.total)}</b> {po.currency}
                    </span>
                  </div>
                )}
                <div className="mt-3">
                  <VendorGrid
                    fields={[["remarks", "Remarks", "text", null, false, "col-lg-6 col-md-12"]]}
                    values={form}
                    setField={setField}
                    errors={formErrors}
                    disabled={!editable || saving}
                    sizes={{ remarks: data.sizes?.remarks || 300 }}
                    idPrefix="epp-po"
                  />
                </div>
                {editable && hasLines && (
                  <div className="form-text">Item series and supplier can't change once items are added.</div>
                )}
                {(editable || (po && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton onClick={saveHeader} isSubmitting={saving}>
                        {po ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {po?.canReopen && data.canEdit && !taskMode && (
                      <button
                        type="button"
                        className="btn btn-warning"
                        disabled={busy}
                        onClick={() => setPopup({ kind: "reopen", remarks: "", error: "" })}
                      >
                        <i className="ti ti-lock-open me-1" />
                        Re-Open
                      </button>
                    )}
                    {/* Cancel: back to an empty form for a new order (as the old page). */}
                    <CancelButton onClick={startNew} disabled={saving || busy} />
                  </div>
                )}
              </form>

              {po && (
                <>
                  <EppTabs
                    tabs={[
                      { key: "details", label: "Details", count: lines.length },
                      { key: "terms", label: "Terms", count: terms.length },
                    ]}
                    active={tab}
                    onChange={setTab}
                  >
                    <>
                      {tab === "details" ? (
                        <>
                          {editable && (
                            <div className="d-flex justify-content-end mb-2">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-primary"
                                disabled={busy}
                                onClick={() => setPopup({ kind: "add" })}
                              >
                                <i className="ti ti-circle-plus me-1" />
                                Add Item
                              </button>
                            </div>
                          )}
                          <SDLDataTable
                            data={lines}
                            columns={lineColumns}
                            dataKey="id"
                            paginator={false}
                            tableStyle={{ minWidth: "1100px" }}
                            emptyMessage={editable ? 'No items yet. Click "Add Item".' : "No items."}
                          />
                        </>
                      ) : (
                        <>
                          <SDLDataTable
                            data={terms}
                            columns={termColumns}
                            dataKey="descr"
                            paginator={false}
                            emptyMessage="No terms."
                          />
                          {editable && (
                            <div className="epp-po-term-add">
                              <div className="row g-2 align-items-start">
                                <div className="col-lg-4 col-md-5">
                                  <SDLReactSelect
                                    value={term.code}
                                    options={data.termOptions || []}
                                    onChange={(code) => {
                                      const opt = (data.termOptions || []).find((o) => o.value === code);
                                      setTerm({ code: code || "", descr: opt ? opt.label : term.descr, error: "" });
                                    }}
                                    placeholder={`Pick a standard term (${(data.termOptions || []).length})`}
                                    isDisabled={busy}
                                  />
                                </div>
                                <div className="col">
                                  <textarea
                                    className={`form-control${term.error ? " is-invalid" : ""}`}
                                    rows={2}
                                    value={term.descr}
                                    maxLength={data.sizes?.term || 500}
                                    placeholder="Term description (pick one, or type your own)"
                                    disabled={busy}
                                    onChange={(e) => setTerm((t) => ({ ...t, descr: e.target.value, error: "" }))}
                                  />
                                  {term.error && <div className="invalid-feedback d-block">{term.error}</div>}
                                </div>
                                <div className="col-auto">
                                  <button type="button" className="btn btn-primary" disabled={busy} onClick={addTerm}>
                                    <i className="ti ti-plus me-1" />
                                    Add Term
                                  </button>
                                </div>
                              </div>
                            </div>
                          )}
                        </>
                      )}
                    </>
                  </EppTabs>

                  {editable && (
                    <div className="epp-vnd-form-actions">
                      <button
                        type="button"
                        className="btn btn-warning"
                        disabled={busy || !hasLines || !terms.length}
                        title={!hasLines || !terms.length ? "Add items and terms first" : ""}
                        onClick={() =>
                          run(
                            "Send for authorization?",
                            `Purchase order ${po.poNo}: ${lines.length} item(s), net ${money(po.total)}.`,
                            "send",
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

              {/* While a record is open, the month's list shows below it (its row highlighted). */}
              {po && !taskMode && (
                <>
                  <EppRecordsTitle>Purchase Orders</EppRecordsTitle>
                  <PoListView
                    onOpen={(no) => load(no)}
                    openKey={po.poNo}
                    openDate={po.ordDate}
                    reloadKey={JSON.stringify(po)}
                    canEdit={data.canEdit}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>

      {popup?.kind === "add" && (
        <PoAddItemsModal
          po={po}
          onClose={() => setPopup(null)}
          onSaved={(next) => {
            setPopup(null);
            show(next, true);
          }}
        />
      )}
      {popup?.kind === "line" && (
        <PoLineModal
          po={po}
          line={popup.line}
          setup={data}
          onClose={() => setPopup(null)}
          onSaved={(next) => {
            setPopup(null);
            show(next, true);
          }}
        />
      )}
      {popup?.kind === "specs" && (
        <PoSpecsModal
          po={po}
          line={popup.line}
          readOnly={!editable}
          maxLength={data.sizes?.specs || 100}
          onClose={() => setPopup(null)}
          onSaved={(next) => {
            setPopup(null);
            show(next, true);
          }}
        />
      )}
      {popup?.kind === "reopen" && (
        <EppModal
          title="Re-Open Purchase Order"
          subtitle={`${po.poNo} - ${po.suppName}`}
          busy={busy}
          onClose={() => setPopup(null)}
          footer={
            <>
              <SaveButton
                onClick={() =>
                  popup.remarks.trim()
                    ? run(null, null, "reopen", { remarks: popup.remarks.trim() }, (next) => {
                        setPopup(null);
                        show(next, true);
                      })
                    : setPopup((p) => ({ ...p, error: "Please enter the reason for re-opening." }))
                }
                isSubmitting={busy}
              >
                Re-Open
              </SaveButton>
              <CancelButton onClick={() => setPopup(null)} disabled={busy} />
            </>
          }
        >
          <label className="form-label" htmlFor="epp-po-reopen">
            Reason <span className="text-danger">*</span>
          </label>
          <textarea
            id="epp-po-reopen"
            className={`form-control${popup.error ? " is-invalid" : ""}`}
            rows={3}
            maxLength={180}
            value={popup.remarks}
            disabled={busy}
            onChange={(e) => setPopup((p) => ({ ...p, remarks: e.target.value, error: "" }))}
          />
          {popup.error && <div className="invalid-feedback d-block">{popup.error}</div>}
          <div className="form-text">The order goes back to New, and must be sent for authorization again.</div>
        </EppModal>
      )}
    </>
  );
};

export default EppPurchaseOrder;
