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
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { despAction, getDespatch, getDespOptions, saveDespatch } from "../../../services/eppSoDespatchService";
import SdDetailsTab from "./SdDetailsTab";
import SdListView from "./SdListView";
import SdTableView from "./SdTableView";
import SdPickListModal from "./SdPickListModal";
import { INV_FLAGS, sdBadge } from "./sdUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "../salesOrder/salesOrder.css";
import "./soDespatch.css";

const DLV = ["Add1", "Add2", "Add3", "City", "State", "Pin", "Email", "Tele1", "Tele2", "Tele3"].map((f) => `dlv${f}`);
const BILL = ["Add1", "Add2", "Add3", "City", "StateText", "Pin", "Email", "Tele1", "Tele2", "Tele3"].map(
  (f) => `bill${f}`,
);
const INFO = ["soDate", "custCode", "custName", "dlvCust", "dlvName", "gstNo", "catText", ...BILL];
const HEADER_KEYS = ["id", "soNo", "despDate", "invFlag", "itypCode", "remarks", "noArt", "dlvGstNo", ...DLV, ...INFO];

const emptyHeader = (setup) => ({
  ...Object.fromEntries(HEADER_KEYS.map((k) => [k, ""])),
  despDate: setup?.today || "",
  invFlag: "INVOICE",
  itypCode: setup?.invTypes?.[0]?.value || "",
});

const headerOf = (desp, setup) =>
  desp ? { ...Object.fromEntries(HEADER_KEYS.map((k) => [k, desp[k] ?? ""])), id: desp.despId } : emptyHeader(setup);

/*
 * EPP > Sales > Transaction > SO Despatch (old so_despatch.php). Opens on an empty despatch. Sale Order Dispatch tab:
 * an authorized, open sale order (fills bill-to, deliver-to and the delivery address), date (today), invoice or
 * proforma, invoice type, remarks; saving gives the number (by the order's category, PR for a proforma). Dispatch
 * Details tab: the lots / bins to despatch per order line. Declaration tab: the S-INV declarations printed. Summary:
 * lines, taxes, gross, credit notes, rounding and net; Send For Authorization raises the "sales_despatch" task; Show
 * Pick List. The list button swaps the form for a month's despatches; the table toggle shows all of the year. Opened
 * from the task (`task`): read-only, with Authorize (invoice, stock issue, accounts) / Reject.
 */
const EppSoDespatch = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getDespatch response | { failed }
  const [form, setForm] = useState(emptyHeader(null));
  const [formErrors, setFormErrors] = useState({});
  const [tab, setTab] = useState("desp");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [orderBusy, setOrderBusy] = useState(false);
  const [states, setStates] = useState([]);
  const [declr, setDeclr] = useState([]); // [{ id, descr, checked }]
  const [view, setView] = useState("form");
  const [pick, setPick] = useState(false);
  const seq = useRef(0);

  const failedData = { failed: true, list: [], orders: [], invTypes: [], sizes: {}, desp: null, declarations: [] };

  const apply = (res, setup, keepTab = false) => {
    setForm(headerOf(res.desp, setup));
    setFormErrors({});
    setDeclr(res.declarations || []);
    if (!keepTab) setTab("desp");
  };

  const show = (res, keepTab = true) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    apply(res, data, keepTab);
  };

  const load = async (id = "", nextTab = "desp") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getDespatch(id, taskMode), "Unable to load the despatch.");
      if (mine !== seq.current) return;
      setData(res);
      apply(res, res);
      setTab(nextTab);
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "SO Despatch", fallback: "Unable to load the despatch." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    const mine = ++seq.current;
    getDespatch(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the despatch.");
        setData(loaded);
        apply(loaded, loaded);
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "SO Despatch", fallback: "Unable to load the despatch." });
        setData(failedData);
      });
    if (!taskMode)
      getDespOptions("states")
        .then((res) => setStates(ok(res, "")))
        .catch(() => setStates([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const desp = data?.desp || null;
  const summary = data?.summary || null;
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!desp || desp.status === "N"));
  const hasLines = (desp?.lineCount || 0) > 0;
  const blocked = Boolean(data?.eInvPending) && editable;

  /* ---------- header ---------- */
  const fillOrder = async (soNo) => {
    setOrderBusy(true);
    try {
      const o = ok(await getDespOptions("order", { so: soNo }), "Unable to load the sale order.");
      setForm((p) => ({
        ...p,
        ...Object.fromEntries([...DLV, ...INFO].map((k) => [k, o[k] ?? ""])),
        dlvGstNo: o.dlvGstNo || "",
        invFlag: !p.id && o.proformaOrder ? "PROFORMA" : p.invFlag,
      }));
    } catch (error) {
      setFormErrors((e) => ({ ...e, soNo: error?.data?.message || "Unable to load the sale order." }));
    } finally {
      setOrderBusy(false);
    }
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setFormErrors((p) => ({ ...p, [name]: "" }));
    if (name === "soNo" && value) fillOrder(value);
  };

  const saveHeader = async () => {
    const next = {};
    const need = {
      soNo: "Please select the sale order.",
      itypCode: "Please select the invoice type.",
      dlvAdd1: "Please enter the delivery address.",
      dlvCity: "Please enter the delivery city.",
      dlvTele1: "Please enter the delivery telephone.",
    };
    Object.entries(need).forEach(([k, msg]) => {
      if (!String(form[k] || "").trim()) next[k] = msg;
    });
    const email = String(form.dlvEmail || "").trim();
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) next.dlvEmail = "Please enter a valid email address.";
    if (!form.id && !data.today) next.despDate = "Today isn't in the EPP year chosen; a despatch can't be made in it.";
    setFormErrors(next);
    if (Object.keys(next).length) return;
    if (desp?.invFlag === "PROFORMA" && form.invFlag === "INVOICE") {
      const yes = await confirmAction(
        "Turn the proforma into an invoice?",
        `Proforma ${desp.despId} gets an invoice number.`,
      );
      if (!yes) return;
    }
    setSaving(true);
    try {
      const res = await saveDespatch(form);
      const saved = ok(res, "Unable to save the despatch.");
      notifySuccess(res.message);
      const newId = saved.desp.despId;
      setData((d) => ({
        ...d,
        list: d.list.some((o) => o.value === newId)
          ? d.list
          : [
              { value: newId, label: `${newId} - ${saved.desp.custCode} - ${saved.desp.custName}` },
              ...d.list.filter((o) => o.value !== desp?.despId),
            ],
      }));
      show(saved, false);
      if (!form.id) setTab("details");
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: "Save despatch", fallback: "Unable to save the despatch." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((d) => ({ ...d, desp: null, summary: null, declarations: [] }));
    setForm(emptyHeader(data));
    setFormErrors({});
    setDeclr([]);
    setTab("desp");
  };

  /* ---------- actions ---------- */
  const run = async (title, text, action, extra = {}) => {
    if (title) {
      const yes = await confirmAction(title, text);
      if (!yes) return;
    }
    setBusy(true);
    try {
      const res = await despAction(action, desp.despId, extra);
      notifySuccess(res.message);
      show(ok(res, "Unable to save."));
    } catch (error) {
      handleError(error, { context: "SO Despatch", fallback: "Unable to save." });
      if (error?.data?.data?.desp) show(error.data.data);
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || "SO Despatch"}` : entry?.screen.name || "SO Despatch";
  if (data === null) return <SDLPageLoader />;

  const ro = { disabled: true };
  const sizes = data.sizes || {};
  const invFlags = desp && desp.invFlag === "INVOICE" ? INV_FLAGS.filter((f) => f.value === "INVOICE") : INV_FLAGS;
  const orders =
    desp && !(data.orders || []).some((o) => o.value === desp.soNo)
      ? [{ value: desp.soNo, label: `${desp.soNo} - ${desp.custCode} - ${desp.custName}` }, ...(data.orders || [])]
      : data.orders || [];
  const disabledForm = !editable || saving || blocked;
  const dlvSizes = {
    dlvGstNo: sizes.gst,
    dlvAdd1: sizes.add,
    dlvAdd2: sizes.add,
    dlvAdd3: sizes.add,
    dlvCity: sizes.city,
    dlvPin: sizes.pin,
    dlvEmail: sizes.email,
    dlvTele1: sizes.tele,
    dlvTele2: sizes.tele,
    dlvTele3: sizes.tele,
    remarks: sizes.remarks,
  };
  const stateOptions =
    form.dlvState && !states.some((s) => s.value === form.dlvState)
      ? [{ value: form.dlvState, label: form.dlvStateText || form.dlvState }, ...states]
      : states;
  const custLine = (code, name) => (code ? `${code} - ${name}` : "");
  const showDetails = Boolean(desp) && editable;

  const summaryColumns = [
    { header: "#", body: (l, o) => o.rowIndex + 1, style: { width: "45px" }, className: "text-center" },
    { field: "itemCode", header: "Item Code", style: { width: "95px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    { field: "lotNo", header: "Lot No", style: { width: "100px" } },
    { field: "binNo", header: "Bin No", style: { width: "80px" } },
    { header: "MRP", body: (l) => money(l.mrp), style: { width: "85px" }, className: "text-end", alignHeader: "right" },
    {
      header: "Rate",
      body: (l) => money(l.rate),
      style: { width: "85px" },
      className: "text-end",
      alignHeader: "right",
    },
    { field: "qty", header: "Quantity", style: { width: "85px" }, className: "text-end", alignHeader: "right" },
    {
      header: "Total",
      body: (l) => money(l.amount),
      style: { width: "100px" },
      className: "text-end",
      alignHeader: "right",
    },
    {
      header: "Scheme Disc.",
      body: (l) => money(l.schemeDisc),
      style: { width: "95px" },
      className: "text-end",
      alignHeader: "right",
    },
    {
      header: "Tax",
      body: (l) => money(l.taxAmt),
      style: { width: "90px" },
      className: "text-end",
      alignHeader: "right",
    },
    {
      header: "Total Amount",
      body: (l) => money(l.total),
      style: { width: "110px" },
      className: "text-end fw-semibold",
      alignHeader: "right",
    },
  ];

  const tabs = [
    { key: "desp", label: "Sale Order Dispatch" },
    ...(showDetails ? [{ key: "details", label: "Dispatch Details", count: desp.lineCount }] : []),
    { key: "declr", label: "Declaration", disabled: !desp },
    { key: "summ", label: "Summary", count: summary ? summary.lines.length : null, disabled: !desp },
  ];
  const activeTab = tabs.some((t) => t.key === tab) ? tab : "desp";

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "SO Despatch" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Sales" },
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
            load(task.tranCode, "summ");
          }}
        />
      )}
      {blocked && (
        <div className="alert alert-danger py-2">
          E-invoices of {data.site} older than 5 days are still pending. Despatches can't be saved until they are done.
        </div>
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {taskMode
                ? "SO Despatch Details"
                : view === "list"
                  ? "All Despatches"
                  : view === "month"
                    ? "Despatches by Month"
                    : "SO Despatch"}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <button
                  type="button"
                  className={`btn ${view === "month" ? "btn-secondary" : "btn-primary"} epp-ct-view-btn`}
                  onClick={() => setView((v) => (v === "month" ? "form" : "month"))}
                  disabled={data.failed || loading}
                  title={view === "month" ? "Back to the form" : "Despatches by month"}
                  aria-label={view === "month" ? "Back to the form" : "Despatches by month"}
                >
                  <i className={`ti ${view === "month" ? "ti-forms" : "ti-list"}`} />
                </button>
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={desp?.despId || ""}
                    options={data.list || []}
                    onChange={(next) => next && next !== desp?.despId && load(next)}
                    placeholder={`Despatches (${(data.list || []).length})`}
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
            <SdTableView onOpen={(id) => load(id)} canEdit={data.canEdit} />
          ) : view === "month" && !taskMode ? (
            <SdListView
              onOpen={(id) => load(id)}
              openKey={desp?.despId ?? null}
              openDate={desp?.despDate ?? null}
              canEdit={data.canEdit}
            />
          ) : (
            <>
              {desp && (
                <div className="epp-enq-info">
                  <span>
                    {desp.invFlag === "PROFORMA" ? "Proforma No" : "Despatch No"}{" "}
                    <b className={desp.status === "X" ? "text-danger" : ""}>{desp.despId}</b>
                  </span>
                  {desp.proformaNo && desp.proformaNo !== desp.despId && (
                    <span>
                      Proforma No <b>{desp.proformaNo}</b>
                    </span>
                  )}
                  <span>
                    Date <b>{formatDashDate(desp.despDate)}</b>
                  </span>
                  <span>
                    Sale Order <b>{desp.soNo}</b>
                  </span>
                  <span>
                    Value <b>{money(desp.totValue)}</b>
                  </span>
                  {desp.invFlag === "PROFORMA" && desp.refDate && (
                    <span>
                      Valid Till <b>{formatDashDate(desp.refDate)}</b>
                    </span>
                  )}
                  <Badge text={desp.statusText} className={sdBadge(desp.status, desp.statusText)} />
                </div>
              )}

              <EppTabs tabs={tabs} active={activeTab} onChange={setTab}>
                {activeTab === "desp" && (
                  <form
                    className="epp-vnd-inline-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (editable && !blocked) saveHeader();
                    }}
                  >
                    <VendorGrid
                      fields={[
                        [
                          "soNo",
                          "Sale Order",
                          "select",
                          orders,
                          true,
                          "col-lg-3 col-md-6",
                          { disabled: hasLines, loading: orderBusy },
                        ],
                        ["despDate", "Dispatch Date", "date", null, true, "col-lg-3 col-md-6", ro],
                        ["invFlag", "Invoice", "select", invFlags, true, "col-lg-3 col-md-6"],
                        ["itypCode", "Invoice Type", "select", data.invTypes, true, "col-lg-3 col-md-6"],
                        ["catText", "Category", "text", null, false, "col-lg-3 col-md-6", ro],
                        ["remarks", "Remarks", "text", null, false, "col-lg-6 col-md-12"],
                        ["noArt", "No. of Articles", "text", null, false, "col-lg-3 col-md-6", ro],
                      ]}
                      values={form}
                      setField={setField}
                      errors={formErrors}
                      disabled={disabledForm}
                      sizes={dlvSizes}
                      idPrefix="epp-sd"
                    />
                    {formErrors.despDate && <div className="text-danger small mt-1">{formErrors.despDate}</div>}
                    {editable && hasLines && (
                      <div className="form-text">The sale order can't change once despatch details are saved.</div>
                    )}

                    <div className="row g-4 mt-1">
                      <div className="col-lg-6">
                        <div className="epp-so-addr-head">
                          <h6>Billing Address</h6>
                        </div>
                        <VendorGrid
                          fields={[
                            ["billTo", "Bill To", "text", null, false, "col-md-8", ro],
                            ["gstNo", "GST No", "text", null, false, "col-md-4", ro],
                            ["billAdd1", "Address", "text", null, false, "col-12", ro],
                            ["billAdd2", "Address Line 2", "text", null, false, "col-12", ro],
                            ["billAdd3", "Address Line 3", "text", null, false, "col-12", ro],
                            ["billCity", "City", "text", null, false, "col-md-6", ro],
                            ["billStateText", "State", "text", null, false, "col-md-6", ro],
                            ["billPin", "Pin Code", "text", null, false, "col-md-6", ro],
                            ["billEmail", "Email", "email", null, false, "col-md-6", ro],
                            ["billTele1", "Telephone 1", "text", null, false, "col-md-4", ro],
                            ["billTele2", "Telephone 2", "text", null, false, "col-md-4", ro],
                            ["billTele3", "Telephone 3", "text", null, false, "col-md-4", ro],
                          ]}
                          values={{ ...form, billTo: custLine(form.custCode, form.custName) }}
                          setField={setField}
                          errors={formErrors}
                          disabled
                          idPrefix="epp-sd-bill"
                        />
                      </div>
                      <div className="col-lg-6">
                        <div className="epp-so-addr-head">
                          <h6>Delivery Address</h6>
                        </div>
                        <VendorGrid
                          fields={[
                            ["dlvTo", "Deliver To", "text", null, false, "col-md-8", ro],
                            ["dlvGstNo", "GST No", "text", null, false, "col-md-4"],
                            ["dlvAdd1", "Address", "text", null, true, "col-12"],
                            ["dlvAdd2", "Address Line 2", "text", null, false, "col-12"],
                            ["dlvAdd3", "Address Line 3", "text", null, false, "col-12"],
                            ["dlvCity", "City", "text", null, true, "col-md-6"],
                            ["dlvState", "State", "select", stateOptions, false, "col-md-6"],
                            ["dlvPin", "Pin Code", "text", null, false, "col-md-6"],
                            ["dlvEmail", "Email", "email", null, false, "col-md-6"],
                            ["dlvTele1", "Telephone 1", "text", null, true, "col-md-4"],
                            ["dlvTele2", "Telephone 2", "text", null, false, "col-md-4"],
                            ["dlvTele3", "Telephone 3", "text", null, false, "col-md-4"],
                          ]}
                          values={{ ...form, dlvTo: custLine(form.dlvCust, form.dlvName) }}
                          setField={setField}
                          errors={formErrors}
                          disabled={disabledForm}
                          sizes={dlvSizes}
                          idPrefix="epp-sd-dlv"
                        />
                      </div>
                    </div>

                    {!taskMode && (editable || desp) && (
                      <div className="epp-vnd-form-actions">
                        {editable && !blocked && (
                          <SaveButton onClick={saveHeader} isSubmitting={saving}>
                            {desp ? "Update" : "Save"}
                          </SaveButton>
                        )}
                        <CancelButton onClick={startNew} disabled={saving || busy} />
                      </div>
                    )}
                  </form>
                )}

                {activeTab === "details" && showDetails && (
                  <SdDetailsTab
                    key={desp.despId}
                    despId={desp.despId}
                    editable={editable && !blocked}
                    onSaved={(next) =>
                      show({ desp: next.desp, summary: next.summary, declarations: next.declarations })
                    }
                  />
                )}

                {activeTab === "declr" && desp && (
                  <>
                    {declr.length === 0 ? (
                      <div className="text-muted py-3 text-center">No declarations.</div>
                    ) : (
                      <div className="epp-sd-declr">
                        {declr.map((d, i) => (
                          <label key={d.id} className={`epp-sd-declr-row${d.checked ? " is-on" : ""}`}>
                            <input
                              type="checkbox"
                              className="form-check-input"
                              checked={d.checked}
                              disabled={!editable || busy}
                              onChange={() =>
                                setDeclr((ds) => ds.map((x) => (x.id === d.id ? { ...x, checked: !x.checked } : x)))
                              }
                            />
                            <span className="epp-sd-declr-no">{i + 1})</span>
                            <span className="epp-sd-declr-text">{d.descr}</span>
                          </label>
                        ))}
                      </div>
                    )}
                    {editable && declr.length > 0 && (
                      <div className="epp-vnd-form-actions">
                        <SaveButton
                          onClick={() =>
                            run(null, null, "declarations", { ids: declr.filter((d) => d.checked).map((d) => d.id) })
                          }
                          isSubmitting={busy}
                        >
                          Save
                        </SaveButton>
                        <CancelButton onClick={() => setDeclr(data.declarations || [])} disabled={busy} />
                      </div>
                    )}
                  </>
                )}

                {activeTab === "summ" && desp && summary && (
                  <>
                    <SDLDataTable
                      data={summary.lines}
                      columns={summaryColumns}
                      dataKey="id"
                      tableStyle={{ width: "100%", tableLayout: "fixed" }}
                      emptyMessage="No despatch details yet."
                    />
                    {summary.lines.length > 0 && (
                      <div className="epp-sd-summ">
                        <div className="epp-sd-summ-row">
                          <span>
                            Quantity <b>{summary.totals.qty}</b>
                          </span>
                          <span>
                            Total <b>{money(summary.totals.amount)}</b>
                          </span>
                          <span>
                            Scheme Discount <b>{money(summary.totals.scheme)}</b>
                          </span>
                          <span>
                            Tax <b>{money(summary.totals.tax)}</b>
                          </span>
                        </div>
                        <table className="table table-sm epp-sd-summ-table">
                          <tbody>
                            {summary.taxes.map((t) => (
                              <tr key={t.descr}>
                                <td>
                                  {t.descr}
                                  {t.notInTotal && <small className="text-muted ms-2">(not in the total)</small>}
                                </td>
                                <td className="text-end">{money(t.amount)}</td>
                              </tr>
                            ))}
                            <tr className="fw-semibold">
                              <td>Gross Amount</td>
                              <td className="text-end">{money(summary.gross)}</td>
                            </tr>
                            {summary.creditNotes.length > 0 && (
                              <>
                                {summary.creditNotes.map((c) => (
                                  <tr key={c.refNo} className="text-muted">
                                    <td>
                                      Credit Note {c.refNo}
                                      {c.saleOrder && <small className="ms-2">(SO {c.saleOrder})</small>}
                                    </td>
                                    <td className="text-end">{money(c.amount)}</td>
                                  </tr>
                                ))}
                                <tr>
                                  <td>Total Credit Note Amount</td>
                                  <td className="text-end">{money(summary.creditTotal)}</td>
                                </tr>
                              </>
                            )}
                            {summary.rounding !== null && (
                              <tr>
                                <td>Rounding Amount</td>
                                <td className="text-end">{money(summary.rounding)}</td>
                              </tr>
                            )}
                            <tr className="fw-bold">
                              <td>Net Amount</td>
                              <td className="text-end">{money(summary.net)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </EppTabs>

              {desp && (activeTab === "summ" || taskMode) && (
                <div className="epp-vnd-form-actions">
                  {editable && !blocked && desp.canSend && (
                    <button
                      type="button"
                      className="btn btn-warning"
                      disabled={busy}
                      onClick={() =>
                        run(
                          "Send for authorization?",
                          `Despatch ${desp.despId}: ${summary.lines.length} lot(s), net ${money(summary.net)}.`,
                          "send",
                        )
                      }
                    >
                      <i className="ti ti-send me-1" />
                      Send For Authorization
                    </button>
                  )}
                  {hasLines && (
                    <button type="button" className="btn btn-primary" disabled={busy} onClick={() => setPick(true)}>
                      <i className="ti ti-list-details me-1" />
                      Show Pick List
                    </button>
                  )}
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {pick && desp && <SdPickListModal despId={desp.despId} fromTask={taskMode} onClose={() => setPick(false)} />}
    </>
  );
};

export default EppSoDespatch;
