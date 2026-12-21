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
import VendorField from "../../vendor/common/VendorField";
import EppSearchSelect from "../../item/EppSearchSelect";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import {
  getSalesOrder,
  getSoOptions,
  printSalesOrder,
  saveSalesOrder,
  soAction,
} from "../../../services/eppSalesOrderService";
import SoLineModal from "./SoLineModal";
import SoUpdateModal from "./SoUpdateModal";
import SoUploadModal from "./SoUploadModal";
import SoAddressModal from "./SoAddressModal";
import SoListView from "./SoListView";
import SoTableView from "./SoTableView";
import { SO_STATUS_BADGE } from "./soUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "./salesOrder.css";

const ADDR = [
  "Add1",
  "Add2",
  "Add3",
  "City",
  "State",
  "StateText",
  "Pin",
  "Email",
  "Tele1",
  "Tele2",
  "Tele3",
  "Country",
];
const ADDR_KEYS = ["bill", "dlv"].flatMap((p) => ADDR.map((f) => `${p}${f}`));
const HEADER_KEYS = [
  "soNo",
  "orderDate",
  "orderCat",
  "itemSer",
  "ordType",
  "billCust",
  "dlvCust",
  "crTerm",
  "allocFlag",
  "priceList",
  "priceListText",
  "priceListClg",
  "priceListClgText",
  "currency",
  "exchRate",
  "custPord",
  "pordDate",
  "divsn",
  "remarks",
  "discFlag",
  ...ADDR_KEYS,
];

const emptyHeader = (setup) => ({
  ...Object.fromEntries(HEADER_KEYS.map((k) => [k, ""])),
  orderDate: setup?.defaultDate || "",
  orderCat: "SO",
  allocFlag: "N",
  discFlag: "N",
  currency: setup?.defaults?.currency || "",
  exchRate: setup?.defaults?.exchRate || "",
});

const headerOf = (so, setup) =>
  so ? Object.fromEntries(HEADER_KEYS.map((k) => [k, so[k] ?? ""])) : emptyHeader(setup);

const YES_NO = [
  { value: "N", label: "No" },
  { value: "Y", label: "Yes" },
];

/*
 * EPP > Sales > Transaction > Sales Order (old sales_order_po.php). Opens on an empty order. Sale Order tab: date
 * (today), category, item series, order type, bill-to (KYC done; fills price lists, credit term, divisions, the
 * addresses, outstanding and PDC), deliver-to (its address; Add Address picks another), credit term, proforma,
 * reference, division, remarks, muhurat discount, and the billing / delivery addresses. Saving gives the order number.
 * Sale Order Details tab: Add Item, Upload Item (CSV), Update Item (all lines), edit / delete a line, Delete All.
 * Send For Authorization raises the "soposo" task; an authorized order with no despatch can be re-opened; an order
 * whose proforma despatch was cancelled can be copied. Report prints the order. The picker opens an order of the
 * year; the list button swaps the form for a month's orders. Cancel goes back to an empty form. Opened from the task
 * (`task`): read-only, with Authorize / Reject.
 */
const EppSalesOrder = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getSalesOrder response | { failed }
  const [form, setForm] = useState(emptyHeader(null));
  const [formErrors, setFormErrors] = useState({});
  const [info, setInfo] = useState(null); // { outstanding, pdc } of the bill-to customer
  const [dlvOpt, setDlvOpt] = useState(null); // { value, label } of the deliver-to customer
  const [tab, setTab] = useState("order");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null); // { kind: line | update | upload | address | reopen, ... }
  const [view, setView] = useState("form");
  const [fieldBusy, setFieldBusy] = useState({});
  const seq = useRef(0);

  const failedData = {
    failed: true,
    cats: [],
    itemSers: [],
    billCustomers: [],
    crTerms: [],
    states: [],
    orders: [],
    ordTypes: [],
    divisions: [],
    sizes: {},
    so: null,
    lines: [],
  };

  const apply = (res, setup, keepTab = false) => {
    setForm(headerOf(res.so, setup));
    setFormErrors({});
    setInfo(res.so ? { outstanding: res.so.outstanding, pdc: res.so.pdc } : null);
    setDlvOpt(res.so?.dlvCust ? { value: res.so.dlvCust, label: `${res.so.dlvCust} - ${res.so.dlvName}` } : null);
    if (!keepTab) setTab("order");
  };

  // After a save / action: the order (and its options) as returned.
  const show = (res, keepTab = true) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    apply(res, data, keepTab);
  };

  const load = async (soNo = "", nextTab = "order") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getSalesOrder(soNo, taskMode), "Unable to load the sale order.");
      if (mine !== seq.current) return;
      setData(res);
      apply(res, res);
      setTab(nextTab);
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "Sales Order", fallback: "Unable to load the sale order." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    const mine = ++seq.current;
    getSalesOrder(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the sale order.");
        setData(loaded);
        apply(loaded, loaded);
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "Sales Order", fallback: "Unable to load the sale order." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const so = data?.so || null;
  const lines = data?.lines || [];
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!so || so.status === "N"));
  const hasLines = lines.length > 0;

  /* ---------- header ---------- */
  const fetchInto = async (key, kind, params, done) => {
    setFieldBusy((b) => ({ ...b, [key]: true }));
    try {
      done(ok(await getSoOptions(kind, params), "Unable to load."));
    } catch (error) {
      if (key === "billCust") setFormErrors((e) => ({ ...e, billCust: error?.data?.message || "Unable to load." }));
      else handleError(error, { context: "Sales Order", fallback: "Unable to load." });
    } finally {
      setFieldBusy((b) => ({ ...b, [key]: false }));
    }
  };

  const fillCustomer = (cust, cat) =>
    fetchInto("billCust", "customer", { cust, cat }, (c) => {
      const addr = Object.fromEntries(ADDR_KEYS.map((k) => [k, c[k] ?? ""]));
      setForm((p) => ({
        ...p,
        ...addr,
        priceList: c.priceList,
        priceListText: c.priceListText,
        priceListClg: c.priceListClg,
        priceListClgText: c.priceListClgText,
        crTerm: c.crTerm,
        divsn: c.divisions.length === 1 ? c.divisions[0].value : "",
        dlvCust: cust,
      }));
      const opt = (data.billCustomers || []).find((o) => o.value === cust);
      setDlvOpt(opt || { value: cust, label: cust });
      setData((d) => ({ ...d, divisions: c.divisions }));
      setInfo({ outstanding: c.outstanding, pdc: c.pdc });
      if (!c.divisions.length)
        setFormErrors((e) => ({ ...e, divsn: "This customer has no division with KYC done. Please set it up first." }));
    });

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setFormErrors((p) => ({ ...p, [name]: "" }));
    if (name === "itemSer") {
      setForm((p) => ({ ...p, ordType: "" }));
      setData((d) => ({ ...d, ordTypes: [] }));
      if (value)
        fetchInto("ordType", "ordTypes", { itemSer: value }, (list) => setData((d) => ({ ...d, ordTypes: list })));
    }
    if (name === "billCust") {
      setData((d) => ({ ...d, divisions: [] }));
      setInfo(null);
      if (value) fillCustomer(value, form.orderCat);
    }
    if (name === "orderCat" && form.billCust && (value === "SP") !== (form.orderCat === "SP")) {
      // A special order has its own credit term (CR032) and no PDC check.
      fetchInto("crTerm", "customer", { cust: form.billCust, cat: value }, (c) => {
        setForm((p) => ({ ...p, crTerm: c.crTerm }));
        setInfo({ outstanding: c.outstanding, pdc: c.pdc });
      });
    }
  };

  const setDlvCust = (value, option) => {
    setForm((p) => ({ ...p, dlvCust: value || "" }));
    setFormErrors((p) => ({ ...p, dlvCust: "" }));
    setDlvOpt(option || null);
    if (value)
      fetchInto("dlvCust", "dlvAddress", { cust: value }, (a) =>
        setForm((p) => ({ ...p, ...Object.fromEntries(Object.entries(a).filter(([k]) => k.startsWith("dlv"))) })),
      );
  };

  const saveHeader = async () => {
    const next = {};
    const need = {
      orderCat: "Please select the category.",
      itemSer: "Please select the item series.",
      ordType: "Please select the order type.",
      billCust: "Please select the bill-to customer.",
      dlvCust: "Please select the deliver-to customer.",
      crTerm: "Please select the credit term.",
      divsn: "Please select the division.",
      dlvAdd1: "Please enter the delivery address.",
      dlvCity: "Please enter the delivery city.",
      dlvTele1: "Please enter the delivery telephone.",
    };
    Object.entries(need).forEach(([k, msg]) => {
      if (!String(form[k] || "").trim()) next[k] = msg;
    });
    ["billEmail", "dlvEmail"].forEach((k) => {
      const v = String(form[k] || "").trim();
      if (v && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) next[k] = "Please enter a valid email address.";
    });
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveSalesOrder(form);
      const saved = ok(res, "Unable to save the sale order.");
      notifySuccess(res.message);
      if (!form.soNo) load(saved.so.soNo, "details");
      else show(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: "Save sale order", fallback: "Unable to save the sale order." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((d) => ({ ...d, so: null, lines: [], ordTypes: [], divisions: [] }));
    setForm(emptyHeader(data));
    setFormErrors({});
    setInfo(null);
    setDlvOpt(null);
    setTab("order");
  };

  /* ---------- actions ---------- */
  const run = async (title, text, action, extra = {}, after) => {
    if (title) {
      const yes = await confirmAction(title, text);
      if (!yes) return false;
    }
    setBusy(true);
    try {
      const res = await soAction(action, so.soNo, extra);
      const next = ok(res, "Unable to save.");
      notifySuccess(res.message);
      if (after) after(next);
      else show(next);
      return true;
    } catch (error) {
      const fe = fieldErrors(error);
      if (action === "reopen" && fe?.remarks) setPopup((p) => p && { ...p, error: fe.remarks });
      else handleError(error, { context: "Sales Order", fallback: "Unable to save." });
      if (error?.data?.data?.so) show(error.data.data);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const print = async () => {
    try {
      await printSalesOrder(so.soNo, taskMode);
    } catch (error) {
      handleError(error, { context: "Sales Order", fallback: "Unable to print." });
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || "Sales Order"}` : entry?.screen.name || "Sales Order";
  if (data === null) return <SDLPageLoader />;

  const lineColumns = [
    { header: "#", body: (l, o) => o.rowIndex + 1, style: { width: "45px" }, className: "text-center" },
    { field: "itemCode", header: "Item Code", style: { width: "105px" }, className: "fw-semibold" },
    { field: "descr", header: "Item Description" },
    {
      header: "Quantity",
      body: (l) => l.chargeable,
      style: { width: "90px" },
      className: "text-end",
      alignHeader: "right",
    },
    { header: "Free", body: (l) => l.free, style: { width: "70px" }, className: "text-end", alignHeader: "right" },
    { field: "unit", header: "Unit", style: { width: "65px" }, className: "text-center" },
    {
      header: "Amount",
      body: (l) => money(l.amount),
      style: { width: "115px" },
      className: "text-end",
      alignHeader: "right",
    },
    {
      header: "Tax Environment",
      style: { width: "19%" },
      body: (l) =>
        l.taxEnv ? (
          <>
            {l.taxEnv} <small className="text-muted">{l.taxEnvText}</small>
          </>
        ) : (
          <span className="text-danger">Not set</span>
        ),
    },
    {
      header: "Scheme",
      style: { width: "17%" },
      body: (l) =>
        l.scheme && (
          <>
            {l.scheme} <small className="text-muted">{l.schemeText}</small>
          </>
        ),
    },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "95px" },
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

  const ro = { disabled: true };
  const lock = { disabled: hasLines };
  const sizes = data.sizes || {};
  const addrSizes = (p) => {
    const s =
      p === "bill"
        ? { add: sizes.billAdd, city: sizes.billCity, pin: sizes.billPin, email: sizes.billEmail, tele: sizes.billTele }
        : sizes;
    return {
      [`${p}Add1`]: s.add,
      [`${p}Add2`]: s.add,
      [`${p}Add3`]: s.add,
      [`${p}City`]: s.city,
      [`${p}Pin`]: s.pin,
      [`${p}Email`]: s.email,
      [`${p}Tele1`]: s.tele,
      [`${p}Tele2`]: s.tele,
      [`${p}Tele3`]: s.tele,
    };
  };
  const addrFields = (p) => [
    [`${p}Add1`, "Address", "text", null, p === "dlv", "col-12"],
    [`${p}Add2`, "Address Line 2", "text", null, false, "col-12"],
    [`${p}Add3`, "Address Line 3", "text", null, false, "col-12"],
    [`${p}City`, "City", "text", null, p === "dlv", "col-md-6"],
    p === "dlv"
      ? ["dlvState", "State", "select", data.states, false, "col-md-6"]
      : ["billStateText", "State", "text", null, false, "col-md-6", ro],
    [`${p}Pin`, "Pin Code", "text", null, false, "col-md-6"],
    [`${p}Email`, "Email", "email", null, false, "col-md-6"],
    [`${p}Tele1`, "Telephone 1", "text", null, p === "dlv", "col-md-4"],
    [`${p}Tele2`, "Telephone 2", "text", null, false, "col-md-4"],
    [`${p}Tele3`, "Telephone 3", "text", null, false, "col-md-4"],
  ];
  const disabledForm = !editable || saving;
  const pdc = info?.pdc;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Sales Order" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Sales" },
                  { text: entry?.menu.name || "Transaction" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {taskMode && so?.pdc?.blocked && so.status === "T" && (
        <div className="alert alert-danger py-2">
          This customer has only {so.pdc.count} post-dated cheque(s) (PDC) available, so the order can't be authorized.
        </div>
      )}
      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            load(task.tranCode, tab);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {taskMode
                ? "Sales Order Details"
                : view === "list"
                  ? `All Sale Orders (${(data.orders || []).length})`
                  : view === "month"
                    ? "Sale Orders by Month"
                    : "Sales Order"}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <button
                  type="button"
                  className={`btn ${view === "month" ? "btn-secondary" : "btn-primary"} epp-ct-view-btn`}
                  onClick={() => setView((v) => (v === "month" ? "form" : "month"))}
                  disabled={data.failed || loading}
                  title={view === "month" ? "Back to the form" : "Sale orders by month"}
                  aria-label={view === "month" ? "Back to the form" : "Sale orders by month"}
                >
                  <i className={`ti ${view === "month" ? "ti-forms" : "ti-list"}`} />
                </button>
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={so?.soNo || ""}
                    options={data.orders || []}
                    onChange={(next) => next && next !== so?.soNo && load(next)}
                    placeholder={`Sale orders (${(data.orders || []).length})`}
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
            <SoTableView onOpen={(no) => load(no)} canEdit={data.canEdit} />
          ) : view === "month" && !taskMode ? (
            <SoListView
              onOpen={(no) => load(no)}
              openKey={so?.soNo ?? null}
              openDate={so?.orderDate ?? null}
              canEdit={data.canEdit}
            />
          ) : (
            <>
              {so && (
                <div className="epp-enq-info">
                  <span>
                    Sale Order <b className={so.status === "X" ? "text-danger" : ""}>{so.soNo}</b>
                  </span>
                  <span>
                    Date <b>{formatDashDate(so.orderDate)}</b>
                  </span>
                  <span>
                    Order Amount <b>{money(so.orderValue)}</b>
                  </span>
                  {so.links.map((k) => (
                    <span key={`${k.label}-${k.value}`}>
                      {k.label} <b>{k.value}</b>
                    </span>
                  ))}
                  <Badge text={so.statusText} className={SO_STATUS_BADGE[so.status] || "bg-secondary"} />
                </div>
              )}

              <EppTabs
                tabs={[
                  { key: "order", label: "Sale Order" },
                  { key: "details", label: "Sale Order Details", count: so ? lines.length : null, disabled: !so },
                ]}
                active={tab}
                onChange={setTab}
              >
                {tab === "order" ? (
                  <form
                    className="epp-vnd-inline-form"
                    onSubmit={(event) => {
                      event.preventDefault();
                      if (editable) saveHeader();
                    }}
                  >
                    <VendorGrid
                      fields={[
                        ["orderDate", "Date", "date", null, true, "col-lg-3 col-md-6", ro],
                        ["orderCat", "Category", "select", data.cats, true, "col-lg-3 col-md-6", lock],
                        ["itemSer", "Item Series", "select", data.itemSers, true, "col-lg-3 col-md-6", lock],
                        [
                          "ordType",
                          "Order Type",
                          "select",
                          data.ordTypes,
                          true,
                          "col-lg-3 col-md-6",
                          { loading: fieldBusy.ordType },
                        ],
                      ]}
                      values={form}
                      setField={setField}
                      errors={formErrors}
                      disabled={disabledForm}
                      idPrefix="epp-so"
                    />
                    <div className="row g-3 mt-0">
                      <div className="col-lg-6">
                        <VendorField
                          type="select"
                          name="billCust"
                          label={`Bill To${taskMode ? "" : ` (${(data.billCustomers || []).length})`}`}
                          value={form.billCust}
                          onChange={setField}
                          options={
                            taskMode || !editable
                              ? so
                                ? [{ value: so.billCust, label: `${so.billCust} - ${so.billName}` }]
                                : []
                              : data.billCustomers
                          }
                          required
                          error={formErrors.billCust}
                          disabled={disabledForm || hasLines}
                          isLoading={fieldBusy.billCust}
                          idPrefix="epp-so"
                        />
                      </div>
                      <div className="col-lg-6">
                        <label className="form-label">
                          Deliver To<span className="text-danger ms-1">*</span>
                        </label>
                        <EppSearchSelect
                          value={form.dlvCust}
                          current={dlvOpt}
                          search={(q) => getSoOptions("dlvCustomers", { q })}
                          onChange={setDlvCust}
                          placeholder="Type to search customers"
                          isDisabled={disabledForm}
                          hasError={Boolean(formErrors.dlvCust)}
                        />
                        {formErrors.dlvCust && <div className="invalid-feedback d-block">{formErrors.dlvCust}</div>}
                      </div>
                    </div>
                    <div className="mt-3">
                      <VendorGrid
                        fields={[
                          ["priceListText", "Price List", "text", null, false, "col-lg-3 col-md-6", ro],
                          ["priceListClgText", "Excise Price List", "text", null, false, "col-lg-3 col-md-6", ro],
                          [
                            "crTerm",
                            "Credit Terms",
                            "select",
                            data.crTerms,
                            true,
                            "col-lg-3 col-md-6",
                            { loading: fieldBusy.crTerm },
                          ],
                          ["allocFlag", "Proforma Order", "select", YES_NO, true, "col-lg-3 col-md-6"],
                          ["currency", "Currency Code", "text", null, false, "col-lg-3 col-md-6", ro],
                          ["exchRate", "Exchange Rate", "text", null, false, "col-lg-3 col-md-6", ro],
                          ["custPord", "Order Reference", "text", null, false, "col-lg-3 col-md-6"],
                          ["pordDate", "Reference Date", "date", null, false, "col-lg-3 col-md-6"],
                          ["divsn", "Division", "select", data.divisions, true, "col-lg-3 col-md-6", lock],
                          ["remarks", "Remarks", "text", null, false, "col-lg-6 col-md-12"],
                          ["discFlag", "Muhurat Discount", "check", null, false, "col-lg-3 col-md-6 epp-so-check"],
                        ]}
                        values={form}
                        setField={setField}
                        errors={formErrors}
                        disabled={disabledForm}
                        sizes={{ custPord: sizes.custPord, remarks: sizes.remarks }}
                        idPrefix="epp-so"
                      />
                    </div>
                    {info && (
                      <div className="epp-po-totals">
                        <span>
                          Total Outstanding{" "}
                          <b className="text-danger">{info.outstanding === "" ? "-" : money(info.outstanding)}</b>
                        </span>
                        {pdc?.appl && (
                          <span>
                            Available PDC <b className={pdc.blocked ? "text-danger" : ""}>{pdc.count}</b>
                          </span>
                        )}
                      </div>
                    )}
                    {editable && hasLines && (
                      <div className="form-text">
                        Category, item series, bill-to and division can't change once items are added.
                      </div>
                    )}

                    <div className="row g-4 mt-1">
                      <div className="col-lg-6">
                        <div className="epp-so-addr-head">
                          <h6>Billing Address</h6>
                        </div>
                        <VendorGrid
                          fields={addrFields("bill")}
                          values={form}
                          setField={setField}
                          errors={formErrors}
                          disabled={disabledForm}
                          sizes={addrSizes("bill")}
                          idPrefix="epp-so-bill"
                        />
                      </div>
                      <div className="col-lg-6">
                        <div className="epp-so-addr-head">
                          <h6>Delivery Address</h6>
                          {editable && (
                            <button
                              type="button"
                              className="btn btn-sm btn-link p-0"
                              disabled={!form.dlvCust || saving}
                              title={form.dlvCust ? "" : "Select the deliver-to customer first"}
                              onClick={() => setPopup({ kind: "address" })}
                            >
                              <i className="ti ti-map-pin me-1" />
                              Add Address
                            </button>
                          )}
                        </div>
                        <VendorGrid
                          fields={addrFields("dlv")}
                          values={form}
                          setField={setField}
                          errors={formErrors}
                          disabled={disabledForm}
                          sizes={addrSizes("dlv")}
                          idPrefix="epp-so-dlv"
                        />
                      </div>
                    </div>

                    {!taskMode && (editable || so) && (
                      <div className="epp-vnd-form-actions">
                        {editable && (
                          <SaveButton onClick={saveHeader} isSubmitting={saving}>
                            {so ? "Update" : "Save"}
                          </SaveButton>
                        )}
                        <CancelButton onClick={startNew} disabled={saving || busy} />
                      </div>
                    )}
                  </form>
                ) : (
                  <>
                    {editable && (
                      <div className="d-flex justify-content-end gap-2 mb-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          disabled={busy}
                          onClick={() => setPopup({ kind: "upload" })}
                        >
                          <i className="ti ti-upload me-1" />
                          Upload Item
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          disabled={busy || !hasLines}
                          onClick={() => setPopup({ kind: "update" })}
                        >
                          <i className="ti ti-edit me-1" />
                          Update Item
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={busy}
                          onClick={() => setPopup({ kind: "line", line: null })}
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
                      tableStyle={{ width: "100%", tableLayout: "fixed" }}
                      emptyMessage={editable ? 'No items yet. Click "Add Item".' : "No items."}
                    />
                    {hasLines && (
                      <div className="epp-so-total">
                        <span>
                          Total Order Amount <b>{money(so.orderValue)}</b>
                        </span>
                        {editable && (
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            disabled={busy}
                            onClick={() =>
                              run("Delete all items?", `Every item of sale order ${so.soNo} is deleted.`, "deleteAll")
                            }
                          >
                            <i className="ti ti-trash me-1" />
                            Delete All
                          </button>
                        )}
                      </div>
                    )}
                  </>
                )}
              </EppTabs>

              {so && (
                <div className="epp-vnd-form-actions">
                  {editable && hasLines && (
                    <button
                      type="button"
                      className="btn btn-warning"
                      disabled={busy}
                      onClick={() =>
                        run(
                          "Send for authorization?",
                          `Sale order ${so.soNo}: ${lines.length} item(s), ${money(so.orderValue)}.`,
                          "send",
                        )
                      }
                    >
                      <i className="ti ti-send me-1" />
                      Send For Authorization
                    </button>
                  )}
                  {so.canReopen && data.canEdit && !taskMode && (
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
                  {so.canCopy && data.canEdit && !taskMode && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={busy}
                      onClick={() =>
                        run("Copy order?", `A new order is made with the items of ${so.soNo}.`, "copy", {}, (next) => {
                          show(next, false);
                          setData((d) => ({
                            ...d,
                            orders: [
                              {
                                value: next.so.soNo,
                                label: `${next.so.soNo} - ${next.so.billCust} - ${next.so.billName}`,
                              },
                              ...(d.orders || []),
                            ],
                          }));
                        })
                      }
                    >
                      <i className="ti ti-copy me-1" />
                      Copy Order
                    </button>
                  )}
                  <button type="button" className="btn btn-primary" disabled={busy} onClick={print}>
                    <i className="ti ti-printer me-1" />
                    Report
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {popup?.kind === "line" && (
        <SoLineModal
          so={so}
          line={popup.line}
          onClose={() => setPopup(null)}
          onSaved={(next) => {
            setPopup(null);
            show(next);
          }}
        />
      )}
      {popup?.kind === "update" && (
        <SoUpdateModal
          so={so}
          lines={lines}
          onClose={() => setPopup(null)}
          onSaved={(next) => {
            setPopup(null);
            show(next);
          }}
        />
      )}
      {popup?.kind === "upload" && (
        <SoUploadModal
          so={so}
          onClose={() => setPopup(null)}
          onSaved={(next) => {
            setPopup(null);
            show(next);
          }}
        />
      )}
      {popup?.kind === "address" && (
        <SoAddressModal
          cust={form.dlvCust}
          custLabel={dlvOpt?.label || form.dlvCust}
          onClose={() => setPopup(null)}
          onPick={(fields) => {
            setPopup(null);
            setForm((p) => ({ ...p, ...fields }));
            setFormErrors((e) => ({ ...e, dlvAdd1: "", dlvCity: "", dlvTele1: "" }));
          }}
        />
      )}
      {popup?.kind === "reopen" && (
        <EppModal
          title="Re-Open Sale Order"
          subtitle={`${so.soNo} - ${so.billName}`}
          busy={busy}
          onClose={() => setPopup(null)}
          footer={
            <>
              <SaveButton
                onClick={() =>
                  popup.remarks.trim()
                    ? run(null, null, "reopen", { remarks: popup.remarks.trim() }, (next) => {
                        setPopup(null);
                        show(next);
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
          <label className="form-label" htmlFor="epp-so-reopen">
            Reason <span className="text-danger">*</span>
          </label>
          <textarea
            id="epp-so-reopen"
            className={`form-control${popup.error ? " is-invalid" : ""}`}
            rows={3}
            maxLength={180}
            value={popup.remarks}
            disabled={busy}
            onChange={(e) => setPopup((p) => ({ ...p, remarks: e.target.value, error: "" }))}
          />
          {popup.error && <div className="invalid-feedback d-block">{popup.error}</div>}
          <div className="form-text">
            The order goes back to New and its S4 order total is taken off; it must be sent for authorization again.
          </div>
        </EppModal>
      )}
    </>
  );
};

export default EppSalesOrder;
