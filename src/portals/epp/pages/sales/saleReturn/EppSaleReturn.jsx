import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppTabs from "../../../components/common/EppTabs";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { getSaleReturn, getSretOptions, saveSaleReturn, sretAction } from "../../../services/eppSaleReturnService";
import SrItemModal from "./SrItemModal";
import { SrListView, SrTableView } from "./SrViews";
import { srBadge } from "./srUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "./saleReturn.css";

const OPTS = [
  { value: "C", label: "Complete" },
  { value: "P", label: "Partial" },
];
const INFO = ["despDate", "soNo", "soDate", "custName", "crTermText", "otherReturns"];
const ro = { disabled: true };

const headerOf = (ret, today) => ({
  id: ret?.id || "",
  invoiceId: ret?.invoiceId || "",
  retOpt: ret?.retOpt || "",
  remarks: ret?.remarks || "",
  tranDate: ret?.tranDate || today || "",
  despDate: ret?.despDate || "",
  soNo: ret?.soNo || "",
  soDate: ret?.soDate || "",
  custName: ret ? `${ret.custCode} - ${ret.custName}` : "",
  crTermText: ret?.crTermText || "",
  otherReturns: ret?.otherReturns || 0,
  amount: ret?.amount || "0.00",
  taxAmt: ret?.taxAmt || "0.00",
  netAmt: ret?.netAmt || "0.00",
});

/*
 * Sales > Transaction > Sale Return (old so_return.php). A return of an authorized invoice: Complete (every line) or
 * Partial (items added with their lots); each lot goes back to a bin. Send for Authorization raises "sale_return";
 * authorizing takes the stock back and makes the credit note (with its own task) and postings.
 */
const EppSaleReturn = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null);
  const [form, setForm] = useState(headerOf(null, ""));
  const [errors, setErrors] = useState({});
  const [tab, setTab] = useState("ret");
  const [view, setView] = useState("form");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [invBusy, setInvBusy] = useState(false);
  const [bins, setBins] = useState({}); // lineId -> bin (edited)
  const [item, setItem] = useState("");
  const [itemModal, setItemModal] = useState(false);
  const seq = useRef(0);

  const failedData = { failed: true, list: [], invoices: [], bins: [], ret: null, lines: [], items: [] };

  const show = (res, nextTab) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(headerOf(res.ret, data?.today));
    setErrors({});
    setBins({});
    if (nextTab) setTab(nextTab);
  };

  const load = async (id = "", nextTab = "ret") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getSaleReturn(id, taskMode), "Unable to load the sale return.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.ret, res.today));
      setErrors({});
      setBins({});
      setTab(nextTab);
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "Sale Return", fallback: "Unable to load the sale return." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    const mine = ++seq.current;
    getSaleReturn(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const d = ok(res, "Unable to load the sale return.");
        setData(d);
        setForm(headerOf(d.ret, d.today));
        if (taskMode) setTab("items");
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "Sale Return", fallback: "Unable to load the sale return." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const ret = data?.ret || null;
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!ret || ret.status === "N"));
  const hasLines = (ret?.lineCount || 0) > 0;

  /* ---------- header ---------- */
  const fillInvoice = async (inv) => {
    setInvBusy(true);
    try {
      const o = ok(await getSretOptions("invoice", { inv, id: form.id }), "Unable to load the invoice.");
      setForm((p) => ({
        ...p,
        ...Object.fromEntries(INFO.map((k) => [k, o[k] ?? ""])),
        custName: `${o.custCode} - ${o.custName}`,
        retOpt: o.otherReturns > 0 ? "P" : p.retOpt,
      }));
    } catch (error) {
      setErrors((e) => ({ ...e, invoiceId: error?.data?.message || "Unable to load the invoice." }));
    } finally {
      setInvBusy(false);
    }
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
    if (name === "invoiceId" && value) fillInvoice(value);
  };

  const saveHeader = async () => {
    const next = {};
    if (!form.invoiceId) next.invoiceId = "Please select the invoice.";
    if (!form.retOpt) next.retOpt = "Please select the return option.";
    if (!form.id && !data.today) next.invoiceId = "Today isn't in the EPP year chosen; a return can't be made in it.";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (form.retOpt === "C") {
      const yes = await confirmAction(
        "Return the whole invoice?",
        `Every line of invoice ${form.invoiceId} is returned in full, each lot back to its despatch bin.`,
      );
      if (!yes) return;
    }
    setSaving(true);
    try {
      const res = await saveSaleReturn({
        id: form.id,
        invoiceId: form.invoiceId,
        retOpt: form.retOpt,
        remarks: form.remarks,
      });
      const saved = ok(res, "Unable to save the sale return.");
      notifySuccess(res.message);
      const newId = saved.ret.id;
      setData((d) => ({
        ...d,
        list: d.list.some((o) => o.value === newId)
          ? d.list
          : [{ value: newId, label: `${newId} - ${saved.ret.custCode} - ${saved.ret.custName}` }, ...d.list],
      }));
      show(saved, form.id ? null : "items");
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Save sale return", fallback: "Unable to save the sale return." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((d) => ({ ...d, ret: null, lines: [], summary: null, items: [] }));
    setForm(headerOf(null, data?.today));
    setErrors({});
    setBins({});
    setItem("");
    setTab("ret");
  };

  /* ---------- items ---------- */
  const run = async (action, extra = {}, confirm = null) => {
    if (confirm) {
      const yes = await confirmAction(confirm[0], confirm[1]);
      if (!yes) return;
    }
    setBusy(true);
    try {
      const res = await sretAction(action, ret.id, extra);
      notifySuccess(res.message);
      show(ok(res, "Unable to save."));
    } catch (error) {
      handleError(error, { context: "Sale Return", fallback: "Unable to save." });
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || "Sale Return"}` : entry?.screen.name || "Sale Return";
  if (data === null) return <SDLPageLoader />;

  const lines = data.lines || [];
  const summary = data.summary;
  const partial = ret?.retOpt === "P";
  const binOf = (l) => bins[l.id] ?? l.binNo;
  const binsChanged = Object.entries(bins).some(([id, b]) => lines.find((l) => l.id === id)?.binNo !== b);
  const noBin = lines.some((l) => !binOf(l));
  const itemLabel = (data.items || []).find((o) => o.value === item)?.label || item;

  // PrimeReact redraws a cell only when its row's data changes: the bin chosen and the busy state go into the row.
  const tableLines = lines.map((l) => ({ ...l, binSel: binOf(l), busy, editable }));
  const columns = [
    { header: "#", body: (_r, o) => o.rowIndex + 1, style: { width: "45px" }, className: "text-center" },
    {
      header: "Item",
      body: (l) => (
        <>
          {l.descr || "-"}
          <div className="small text-muted">{l.itemCode}</div>
        </>
      ),
    },
    { field: "lotNo", header: "Lot No", style: { width: "105px" } },
    {
      header: "Bin No",
      style: { width: "140px" },
      body: (l) =>
        l.editable ? (
          <select
            className={`form-select form-select-sm${l.binSel ? "" : " is-invalid"}`}
            value={l.binSel || ""}
            onChange={(e) => setBins((b) => ({ ...b, [l.id]: e.target.value }))}
            disabled={l.busy}
            aria-label={`Bin of ${l.itemCode} lot ${l.lotNo}`}
          >
            <option value="">Select</option>
            {(data.bins || []).map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
          </select>
        ) : (
          l.binNo || "-"
        ),
    },
    { field: "unit", header: "Unit", style: { width: "60px" }, className: "text-center" },
    {
      header: "Rate",
      body: (l) => money(l.rate),
      style: { width: "85px" },
      className: "text-end",
      alignHeader: "right",
    },
    { field: "despQty", header: "Desp. Qty", style: { width: "80px" }, className: "text-end", alignHeader: "right" },
    { field: "qty", header: "Return Qty", style: { width: "85px" }, className: "text-end", alignHeader: "right" },
    {
      header: "Total",
      body: (l) => money(l.total),
      style: { width: "95px" },
      className: "text-end",
      alignHeader: "right",
    },
    {
      header: "Scheme",
      body: (l) => money(l.scheme),
      style: { width: "80px" },
      className: "text-end",
      alignHeader: "right",
    },
    { header: "Tax", body: (l) => money(l.tax), style: { width: "85px" }, className: "text-end", alignHeader: "right" },
    { header: "Net", body: (l) => money(l.net), style: { width: "95px" }, className: "text-end", alignHeader: "right" },
    ...(editable && partial
      ? [
          {
            header: "",
            style: { width: "45px" },
            className: "text-center",
            body: (l) => (
              <button
                type="button"
                className="btn btn-link text-danger p-0"
                title="Delete"
                aria-label={`Delete ${l.itemCode} lot ${l.lotNo}`}
                disabled={l.busy}
                onClick={() =>
                  run("deleteLine", { line: l.id }, ["Delete this line?", `${l.itemCode} lot ${l.lotNo} is removed.`])
                }
              >
                <i className="ti ti-trash" />
              </button>
            ),
          },
        ]
      : []),
  ];

  const tabs = [
    { key: "ret", label: "Sale Return" },
    { key: "items", label: "Item Details", count: ret ? lines.length : null, disabled: !ret },
  ];
  const activeTab = tabs.some((t) => t.key === tab && !t.disabled) ? tab : "ret";

  return (
    <>
      <EppPageHeader title={pageTitle}>
        {!taskMode && (
          <div className="epp-mst-actions epp-vnd-actions">
            <button
              type="button"
              className={`btn ${view === "month" ? "btn-secondary" : "btn-primary"} epp-ct-view-btn`}
              onClick={() => setView((v) => (v === "month" ? "form" : "month"))}
              disabled={data.failed || loading}
              title={view === "month" ? "Back to the form" : "Sale returns by month"}
              aria-label={view === "month" ? "Back to the form" : "Sale returns by month"}
            >
              <i className={view === "month" ? "fas fa-edit" : "ti ti-list"} />
            </button>
            <div className="epp-enq-picker">
              <SDLReactSelect
                value={ret?.id || ""}
                options={data.list || []}
                onChange={(next) => next && next !== ret?.id && load(next)}
                placeholder={`Sale Returns (${(data.list || []).length})`}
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
      </EppPageHeader>

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            load(task.tranCode, "items");
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          {loading ? (
            <SDLPageLoader />
          ) : view === "month" ? (
            <SrListView onOpen={(id) => load(id)} canEdit={data.canEdit} />
          ) : view === "list" ? (
            <SrTableView onOpen={(id) => load(id)} canEdit={data.canEdit} />
          ) : (
            <>
              {ret && (
                <div className="epp-enq-info epp-sr-info">
                  <span>
                    Return No <b>{ret.id}</b>
                  </span>
                  <span>
                    Date <b>{formatDashDate(ret.tranDate)}</b>
                  </span>
                  <Badge text={ret.statusText} className={srBadge(ret.status)} />
                  {ret.crNo && (
                    <span>
                      Credit Note <b className={ret.crConfirmed ? "" : "text-danger"}>{ret.crNo}</b>
                      {!ret.crConfirmed && <span className="text-muted small"> (not authorized yet)</span>}
                    </span>
                  )}
                </div>
              )}
              <EppTabs tabs={tabs} active={activeTab} onChange={setTab}>
                {activeTab === "ret" && (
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
                          "invoiceId",
                          "Invoice No",
                          "select",
                          data.invoices || [],
                          true,
                          "col-lg-3 col-md-6",
                          { disabled: hasLines, loading: invBusy },
                        ],
                        ["despDate", "Despatch Date", "date", null, false, "col-lg-3 col-md-6", ro],
                        ["soNo", "Sales Order", "text", null, false, "col-lg-3 col-md-6", ro],
                        ["soDate", "Sale Order Date", "date", null, false, "col-lg-3 col-md-6", ro],
                        ["custName", "Customer", "text", null, false, "col-lg-6 col-md-12", ro],
                        ["crTermText", "Credit Terms", "text", null, false, "col-lg-3 col-md-6", ro],
                        ["tranDate", "Tran Date", "date", null, true, "col-lg-3 col-md-6", ro],
                        [
                          "retOpt",
                          "Return Option",
                          "select",
                          form.otherReturns > 0 ? OPTS.filter((o) => o.value === "P") : OPTS,
                          true,
                          "col-lg-3 col-md-6",
                          { disabled: hasLines },
                        ],
                        ["remarks", "Remarks", "text", null, false, "col-lg-9 col-md-6"],
                        ["amount", "Amount", "text", null, false, "col-lg-3 col-md-4", ro],
                        ["taxAmt", "Tax Amount", "text", null, false, "col-lg-3 col-md-4", ro],
                        ["netAmt", "Net Amount", "text", null, false, "col-lg-3 col-md-4", ro],
                      ]}
                      values={form}
                      setField={setField}
                      errors={errors}
                      disabled={!editable || saving}
                      sizes={{ remarks: 60 }}
                      idPrefix="epp-sr"
                    />
                    {editable && form.otherReturns > 0 && !hasLines && (
                      <div className="form-text">
                        This invoice already has a return; only a partial return can be made.
                      </div>
                    )}
                    {editable && hasLines && (
                      <div className="form-text">
                        The invoice and return option can't change once the return has lines.
                      </div>
                    )}
                    {(editable || (ret && !taskMode)) && (
                      <div className="epp-vnd-form-actions">
                        {editable && (
                          <SaveButton type="submit" isSubmitting={saving} disabled={invBusy}>
                            Save
                          </SaveButton>
                        )}
                        <CancelButton onClick={startNew} disabled={saving} />
                      </div>
                    )}
                  </form>
                )}

                {activeTab === "items" && ret && (
                  <>
                    {editable && partial && (
                      <div className="epp-sr-add">
                        <div className="epp-sr-add-item">
                          <SDLReactSelect
                            value={item}
                            options={data.items || []}
                            onChange={(next) => setItem(next || "")}
                            placeholder="Item to return"
                            isDisabled={busy}
                          />
                        </div>
                        <button
                          type="button"
                          className="btn btn-primary"
                          disabled={!item || busy}
                          onClick={() => setItemModal(true)}
                        >
                          <i className="ti ti-plus me-1" />
                          Add Details
                        </button>
                      </div>
                    )}
                    <SDLDataTable
                      data={tableLines}
                      columns={columns}
                      dataKey="id"
                      tableStyle={{ width: "100%", tableLayout: "fixed" }}
                      emptyMessage={partial ? "No items yet. Choose an item and add its lots." : "No lines."}
                    />
                    {summary && lines.length > 0 && (
                      <div className="epp-sr-summ">
                        <table className="table table-sm mb-0">
                          <tbody>
                            <tr>
                              <td>Total</td>
                              <td className="text-end">{money(summary.totals.amount)}</td>
                            </tr>
                            {Number(summary.totals.scheme) !== 0 && (
                              <tr>
                                <td>Less: Scheme Discount</td>
                                <td className="text-end">{money(summary.totals.scheme)}</td>
                              </tr>
                            )}
                            {summary.taxes.map((t, i) => (
                              <tr key={i}>
                                <td>
                                  {t.descr}
                                  {t.notInTotal && <span className="text-muted small"> (not in total)</span>}
                                </td>
                                <td className="text-end">{money(t.amount)}</td>
                              </tr>
                            ))}
                            <tr className="fw-semibold">
                              <td>Gross Amount</td>
                              <td className="text-end">{money(summary.gross)}</td>
                            </tr>
                            {Number(summary.rounding) !== 0 && (
                              <tr>
                                <td>Rounding Amount</td>
                                <td className="text-end">{money(summary.rounding)}</td>
                              </tr>
                            )}
                            <tr className="fw-semibold">
                              <td>Net Amount</td>
                              <td className="text-end">{money(summary.net)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    )}
                    {!taskMode && (
                      <div className="epp-vnd-form-actions">
                        {editable && lines.length > 0 && (
                          <>
                            <SaveButton
                              onClick={() => run("saveBins", { bins })}
                              isSubmitting={busy}
                              disabled={!binsChanged}
                            >
                              Save Bins
                            </SaveButton>
                            <button
                              type="button"
                              className="btn btn-warning"
                              disabled={busy || binsChanged || noBin}
                              title={binsChanged ? "Save the bins first" : noBin ? "Every line needs a bin" : undefined}
                              onClick={() =>
                                run("send", {}, [
                                  "Send for authorization?",
                                  `Sale return ${ret.id} goes for authorization.`,
                                ])
                              }
                            >
                              Send For Authorization
                            </button>
                          </>
                        )}
                        <CancelButton onClick={startNew} disabled={busy} />
                      </div>
                    )}
                  </>
                )}
              </EppTabs>
            </>
          )}
        </div>
      </div>

      {itemModal && ret && (
        <SrItemModal
          returnId={ret.id}
          item={item}
          itemLabel={itemLabel}
          bins={data.bins || []}
          onClose={() => setItemModal(false)}
          onSaved={(d) => {
            setItemModal(false);
            setItem("");
            show(d);
          }}
        />
      )}
    </>
  );
};

export default EppSaleReturn;
