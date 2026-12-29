import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppTabs from "../../../components/common/EppTabs";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { SD_STATUS_BADGE } from "../soDespatch/sdUtils";
import { getSoAmd, getSoAmdOptions, soAmdAction } from "../../../services/eppSoAmdService";
import EppHeaderControls from "../../../components/common/EppHeaderControls";
import EppYearTable from "../../../components/common/EppYearTable";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "./soAmd.css";

const ro = { disabled: true };
const badge = (s) => SD_STATUS_BADGE[s] || "bg-secondary";
const statusCell = (r) => <Badge text={r.statusText} className={badge(r.status)} />;
const EMPTY_LINE = { lineId: "", qty: "", scheme: "", taxEnv: "" };

const headerOf = (amd, today) => ({
  amdNo: amd?.amdNo || "",
  date: amd?.date || today || "",
  saleOrder: amd?.saleOrder || "",
  customer: amd?.customer || "",
  orderDate: amd?.orderDate || "",
  remarks: amd?.remarks || "",
});

/* The site's amendments of a month (in place of the form). */
const AmdMonthList = ({ onOpen, canEdit }) => (
  <PurchaseMonthList
    onOpen={(r) => onOpen(r.amdNo)}
    viewOnly={(r) => !canEdit || r.status !== "N"}
    fetchMonth={(month) => getSoAmdOptions("month", { month })}
    columns={[
      { field: "amdNo", header: "Amendment No", sortable: true, style: { width: "140px" }, className: "fw-semibold" },
      { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "120px" } },
      { field: "saleOrder", header: "Sales Order", sortable: true, style: { width: "130px" } },
      { field: "customer", header: "Customer", sortable: true },
      { field: "lines", header: "Items", style: { width: "70px" }, className: "text-end", alignHeader: "right" },
      { header: "Status", body: statusCell, style: { width: "170px" } },
    ]}
    dataKey="amdNo"
    noun="amendment(s)"
    emptyMessage="No SO amendments in this month."
  />
);

/* Table view: every amendment of the company in the EPP year, last changed first. */
const AmdTableView = ({ onOpen, canEdit }) => {
  return (
    <EppYearTable
      load={() => getSoAmdOptions("all")}
      codeOf={(r) => r.amdNo}
      columns={[
        { field: "code", header: "Amendment No", sortable: true, style: { width: "130px" }, className: "fw-semibold" },
        {
          field: "date",
          header: "Date",
          sortable: true,
          body: (r) => formatDashDate(r.date),
          style: { width: "115px" },
        },
        { field: "saleOrder", header: "Sales Order", sortable: true, style: { width: "120px" } },
        { field: "customer", header: "Customer", sortable: true },
        { field: "statusText", header: "Status", sortable: true, body: statusCell, style: { width: "160px" } },
      ]}
      onOpen={onOpen}
      view={(r) => !canEdit || r.status !== "N"}
      context="SO Amendment"
      what="the SO amendments"
    />
  );
};

/*
 * Sales > Transaction > SO Amendment (old so_amd.php). An amendment of an authorized, open sale order: for each order
 * line chosen, a new quantity (not below what was despatched), scheme and tax environment. Send For Authorization
 * raises "so_amd"; authorizing changes the order (and its SO-PO-SO purchase order and second order).
 */
const EppSoAmendment = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null);
  const [form, setForm] = useState(headerOf(null, ""));
  const [errors, setErrors] = useState({});
  const [tab, setTab] = useState("amd");
  const [view, setView] = useState("form");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [line, setLine] = useState(EMPTY_LINE);
  const [lineInfo, setLineInfo] = useState(null); // the order line: {item, descr, qty, despatched, scheme, taxEnvs, schemes}
  const [lineErrors, setLineErrors] = useState({});
  const [lineBusy, setLineBusy] = useState(false);
  const seq = useRef(0);
  const lineSeq = useRef(0);
  const schemeTimer = useRef(null);

  const failedData = { failed: true, list: [], orders: [], amd: null, lines: [], lineOptions: [] };

  const clearLine = () => {
    lineSeq.current++;
    clearTimeout(schemeTimer.current);
    setLine(EMPTY_LINE);
    setLineInfo(null);
    setLineErrors({});
  };

  const show = (res, nextTab) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(headerOf(res.amd, data?.today));
    setErrors({});
    clearLine();
    if (nextTab) setTab(nextTab);
  };

  const load = async (id = "", nextTab = "amd") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getSoAmd(id, taskMode), "Unable to load the SO amendment.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.amd, res.today));
      setErrors({});
      clearLine();
      setTab(nextTab);
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "SO Amendment", fallback: "Unable to load the SO amendment." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    const mine = ++seq.current;
    getSoAmd(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const d = ok(res, "Unable to load the SO amendment.");
        setData(d);
        setForm(headerOf(d.amd, d.today));
        if (taskMode) setTab("items");
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "SO Amendment", fallback: "Unable to load the SO amendment." });
        setData(failedData);
      });
    return () => clearTimeout(schemeTimer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const amd = data?.amd || null;
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!amd || amd.status === "N"));
  const lines = data?.lines || [];
  const hasLines = lines.length > 0;

  /* ---------- header ---------- */
  const setField = (name, value) => {
    setForm((p) => ({
      ...p,
      [name]: value,
      ...(name === "saleOrder" ? { customer: "", orderDate: "" } : {}),
    }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const saveHeader = async () => {
    const next = {};
    if (!form.saleOrder) next.saleOrder = "Please select the sale order.";
    if (!form.remarks.trim()) next.remarks = "Please enter the remarks.";
    if (!form.amdNo && !data.today)
      next.saleOrder = "Today isn't in the EPP year chosen; an amendment can't be made in it.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await soAmdAction("save", form.amdNo, { saleOrder: form.saleOrder, remarks: form.remarks });
      const saved = ok(res, "Unable to save the SO amendment.");
      notifySuccess(res.message);
      const a = saved.amd;
      setData((d) => ({
        ...d,
        list: d.list.some((o) => o.value === a.amdNo)
          ? d.list
          : [{ value: a.amdNo, label: `${a.amdNo} - ${a.saleOrder} - ${a.customer}` }, ...d.list],
      }));
      show(saved, form.amdNo ? null : "items");
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Save SO amendment", fallback: "Unable to save the SO amendment." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((d) => ({ ...d, amd: null, lines: [], lineOptions: [] }));
    setForm(headerOf(null, data?.today));
    setErrors({});
    clearLine();
    setTab("amd");
  };

  /* ---------- items ---------- */
  // Picks an order line for the item form; `values` (editing an amendment line) override the order's own.
  const pickLine = async (lineId, values = null) => {
    const mine = ++lineSeq.current;
    clearTimeout(schemeTimer.current);
    setLine({ ...EMPTY_LINE, lineId });
    setLineInfo(null);
    setLineErrors({});
    if (!lineId) return;
    setLineBusy(true);
    try {
      const o = ok(await getSoAmdOptions("line", { id: amd.amdNo, line: lineId }), "Unable to load the item.");
      if (mine !== lineSeq.current) return;
      const v = values || { qty: o.qty, scheme: o.scheme, taxEnv: o.taxEnv };
      setLineInfo(o);
      setLine({ lineId, ...v });
      if (values && values.qty !== o.qty) fetchSchemes(o.item, values.qty, mine);
    } catch (error) {
      if (mine !== lineSeq.current || error?.cancelled) return;
      handleError(error, { context: "SO Amendment", fallback: "Unable to load the item." });
      setLine(EMPTY_LINE);
    } finally {
      if (mine === lineSeq.current) setLineBusy(false);
    }
  };

  const fetchSchemes = async (item, qty, mine = lineSeq.current) => {
    try {
      const list = ok(await getSoAmdOptions("schemes", { id: amd.amdNo, item, qty }), "Unable to load the schemes.");
      if (mine !== lineSeq.current) return;
      setLineInfo((p) => (p ? { ...p, schemes: list } : p));
      setLine((p) => (p.scheme && !list.some((s) => s.value === p.scheme) ? { ...p, scheme: "" } : p));
    } catch (error) {
      if (mine === lineSeq.current && !error?.cancelled) {
        setLineErrors((e) => ({ ...e, scheme: "Unable to load the schemes." }));
      }
    }
  };

  const setLineField = (name, value) => {
    setLine((p) => ({ ...p, [name]: value }));
    setLineErrors((p) => ({ ...p, [name]: "" }));
    if (name === "qty" && lineInfo) {
      clearTimeout(schemeTimer.current);
      const mine = lineSeq.current;
      schemeTimer.current = setTimeout(() => fetchSchemes(lineInfo.item, value, mine), 400);
    }
  };

  const run = async (action, extra = {}, confirm = null) => {
    if (confirm) {
      const yes = await confirmAction(confirm[0], confirm[1]);
      if (!yes) return false;
    }
    setBusy(true);
    try {
      const res = await soAmdAction(action, amd.amdNo, extra);
      notifySuccess(res.message);
      show(ok(res, "Unable to save."));
      return true;
    } catch (error) {
      const fe = fieldErrors(error);
      if (action === "saveLine" && Object.keys(fe).length) setLineErrors(fe);
      else handleError(error, { context: "SO Amendment", fallback: "Unable to save." });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const saveLine = () => {
    const next = {};
    if (!line.lineId) next.lineId = "Please select the item.";
    if (String(line.qty).trim() === "") next.qty = "Please enter the new quantity.";
    else if (!/^\d+$/.test(String(line.qty).trim())) next.qty = "The quantity must be a whole number (0 or more).";
    else if (lineInfo && Number(line.qty) < Number(lineInfo.despatched)) {
      next.qty = `The quantity can't be below the ${lineInfo.despatched} already despatched.`;
    }
    if (!line.taxEnv) next.taxEnv = "Please select the tax environment.";
    setLineErrors(next);
    if (Object.keys(next).length) return;
    run("saveLine", { lineId: line.lineId, qty: String(line.qty).trim(), scheme: line.scheme, taxEnv: line.taxEnv });
  };

  const pageTitle = taskMode ? `Authorize ${task.name || "SO Amendment"}` : entry?.screen.name || "SO Amendment";
  if (data === null) return <SDLPageLoader />;

  const editing = lines.find((l) => l.soLineId === line.lineId) || null;
  const itemOptions = editing
    ? [{ value: editing.soLineId, label: `${editing.itemCode} - ${editing.descr}` }, ...(data.lineOptions || [])]
    : data.lineOptions || [];
  const schemeOptions = [{ value: "", label: "No scheme" }, ...(lineInfo?.schemes || [])];
  if (line.scheme && !schemeOptions.some((s) => s.value === line.scheme)) {
    schemeOptions.push({ value: line.scheme, label: `${line.scheme} (doesn't fit this quantity)` });
  }

  // PrimeReact redraws a cell only when its row's data changes: the busy state and edited line go into the row.
  const tableLines = lines.map((l) => ({ ...l, busy, editable, editingNow: l.soLineId === line.lineId }));
  const oldNew = (o, n, oText, nText) => (
    <>
      <div className="text-muted small">Old: {o ? `${o}${oText ? ` - ${oText}` : ""}` : "-"}</div>
      <div className={o !== n ? "fw-semibold" : ""}>New: {n ? `${n}${nText ? ` - ${nText}` : ""}` : "-"}</div>
    </>
  );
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
    { field: "unit", header: "Unit", style: { width: "60px" }, className: "text-center" },
    { field: "oldQty", header: "Old Qty", style: { width: "80px" }, className: "text-end", alignHeader: "right" },
    {
      header: "New Qty",
      style: { width: "120px" },
      className: "text-end",
      alignHeader: "right",
      body: (l) => (
        <>
          <span className={l.qty !== l.oldQty ? "fw-semibold" : ""}>{l.qty}</span>
          {l.free !== "" && l.free !== "0" && (
            <div className="small text-muted">
              {l.chargeable} + {l.free} free
            </div>
          )}
        </>
      ),
    },
    {
      field: "despatched",
      header: "Despatched",
      style: { width: "95px" },
      className: "text-end",
      alignHeader: "right",
    },
    {
      header: "Scheme",
      body: (l) => (
        <>
          {oldNew(l.oldScheme, l.scheme, l.oldSchemeText, l.schemeText)}
          {!l.fits && <div className="text-danger small">Doesn't fit the new quantity</div>}
        </>
      ),
    },
    { header: "Tax Env", body: (l) => oldNew(l.oldTaxEnv, l.taxEnv, l.oldTaxEnvText, l.taxEnvText) },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "100px" },
            className: "text-center",
            body: (l) => (
              <div className="d-flex gap-1 justify-content-center">
                <EditButton
                  ariaLabel={`Edit ${l.itemCode}`}
                  disabled={l.busy || l.editingNow}
                  onClick={() => pickLine(l.soLineId, { qty: l.qty, scheme: l.scheme, taxEnv: l.taxEnv })}
                />
                <DeleteButton
                  ariaLabel={`Delete ${l.itemCode}`}
                  disabled={l.busy}
                  onClick={() =>
                    run("deleteLine", { line: l.id }, [
                      "Delete this item?",
                      `${l.itemCode} is removed from the amendment.`,
                    ])
                  }
                />
              </div>
            ),
          },
        ]
      : []),
  ];

  const tabs = [
    { key: "amd", label: "SO Amendment" },
    { key: "items", label: "Item Details", count: amd ? lines.length : null, disabled: !amd },
  ];
  const activeTab = tabs.some((t) => t.key === tab && !t.disabled) ? tab : "amd";
  const meta = amd ? <Badge text={amd.statusText} className={badge(amd.status)} /> : null;
  const note =
    amd && amd.status === "N" && !amd.orderOpen
      ? `Sale order ${amd.saleOrder} is no longer open, so this amendment can't be authorized.`
      : "";

  return (
    <>
      <EppPageHeader title={pageTitle} meta={meta} note={note}>
        {!taskMode && (
          <EppHeaderControls
            month={{
              open: view === "month",
              onToggle: () => setView((v) => (v === "month" ? "form" : "month")),
              disabled: data.failed || loading,
              label: "SO amendments by month",
            }}
            picker={{
              value: amd?.amdNo || "",
              options: data.list || [],
              onChange: (next) => next && next !== amd?.amdNo && load(next),
              placeholder: `SO Amendments (${(data.list || []).length})`,
              isClearable: false,
              isDisabled: data.failed || loading || saving,
            }}
            table={{
              view: view === "list" ? "table" : "form",
              onToggle: () => setView((v) => (v === "list" ? "form" : "list")),
              disabled: data.failed || loading,
            }}
          />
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
            <AmdMonthList onOpen={(id) => load(id)} canEdit={data.canEdit} />
          ) : view === "list" ? (
            <AmdTableView onOpen={(id) => load(id)} canEdit={data.canEdit} />
          ) : (
            <EppTabs tabs={tabs} active={activeTab} onChange={setTab}>
              {activeTab === "amd" && (
                <form
                  className="epp-vnd-inline-form"
                  onSubmit={(event) => {
                    event.preventDefault();
                    if (editable) saveHeader();
                  }}
                >
                  <VendorGrid
                    fields={[
                      ["amdNo", "Amendment No", "text", null, false, "col-lg-3 col-md-6", ro],
                      ["date", "Amendment Date", "date", null, true, "col-lg-3 col-md-6", ro],
                      [
                        "saleOrder",
                        "Sales Order",
                        "select",
                        data.orders || [],
                        true,
                        "col-lg-6 col-md-12",
                        { disabled: hasLines },
                      ],
                      ...(amd
                        ? [
                            ["customer", "Customer", "text", null, false, "col-lg-6 col-md-8", ro],
                            ["orderDate", "Sale Order Date", "date", null, false, "col-lg-3 col-md-4", ro],
                          ]
                        : []),
                      ["remarks", "Remarks", "text", null, true, "col-lg-12"],
                    ]}
                    values={form}
                    setField={setField}
                    errors={errors}
                    disabled={!editable || saving}
                    sizes={{ remarks: data.remarksMax || 500 }}
                    idPrefix="epp-sam"
                  />
                  {editable && hasLines && (
                    <div className="form-text">The sales order can't change once the amendment has items.</div>
                  )}
                  {(editable || (amd && !taskMode)) && (
                    <div className="epp-vnd-form-actions">
                      {editable && (
                        <SaveButton type="submit" isSubmitting={saving}>
                          Save
                        </SaveButton>
                      )}
                      <CancelButton onClick={startNew} disabled={saving} />
                    </div>
                  )}
                </form>
              )}

              {activeTab === "items" && amd && (
                <>
                  {editable && (
                    <div className="epp-sam-add">
                      <VendorGrid
                        fields={[
                          [
                            "lineId",
                            "Item",
                            "select",
                            itemOptions,
                            true,
                            "col-lg-4 col-md-6",
                            { disabled: Boolean(editing), loading: lineBusy },
                          ],
                          ["qty", "New Quantity", "number", null, true, "col-lg-2 col-md-6", { disabled: !lineInfo }],
                          [
                            "scheme",
                            "Scheme",
                            "select",
                            schemeOptions,
                            false,
                            "col-lg-3 col-md-6",
                            { disabled: !lineInfo },
                          ],
                          [
                            "taxEnv",
                            "Tax Environment",
                            "select",
                            lineInfo?.taxEnvs || [],
                            true,
                            "col-lg-3 col-md-6",
                            { disabled: !lineInfo },
                          ],
                        ]}
                        values={line}
                        setField={(name, value) =>
                          name === "lineId"
                            ? pickLine(value)
                            : setLineField(name, name === "qty" ? value.replace(/[^\d]/g, "") : value)
                        }
                        errors={lineErrors}
                        disabled={busy}
                        idPrefix="epp-sam"
                      />
                      {lineInfo && (
                        <div className="form-text">
                          Order qty <b>{lineInfo.qty}</b> · Despatched <b>{lineInfo.despatched}</b>
                          {lineInfo.scheme && (
                            <>
                              {" "}
                              · Current scheme <b>{lineInfo.scheme}</b>
                            </>
                          )}
                        </div>
                      )}
                      <div className="epp-vnd-form-actions">
                        <SaveButton onClick={saveLine} isSubmitting={busy} disabled={!lineInfo || lineBusy}>
                          {editing ? "Update Item" : "Add Item"}
                        </SaveButton>
                        <CancelButton onClick={clearLine} disabled={busy} />
                      </div>
                    </div>
                  )}
                  <SDLDataTable
                    data={tableLines}
                    columns={columns}
                    dataKey="id"
                    tableStyle={{ width: "100%", tableLayout: "fixed" }}
                    emptyMessage="No items yet. Choose an item of the order and give its new values."
                  />
                  {!taskMode && (
                    <div className="epp-vnd-form-actions">
                      {editable && hasLines && (
                        <button
                          type="button"
                          className="btn btn-warning"
                          disabled={busy || Boolean(line.lineId)}
                          title={line.lineId ? "Add or clear the item being entered first" : undefined}
                          onClick={() =>
                            run("send", {}, [
                              "Send for authorization?",
                              `SO amendment ${amd.amdNo} of sale order ${amd.saleOrder} goes for authorization.`,
                            ])
                          }
                        >
                          Send For Authorization
                        </button>
                      )}
                      <CancelButton onClick={startNew} disabled={busy} />
                    </div>
                  )}
                </>
              )}
            </EppTabs>
          )}
        </div>
      </div>
    </>
  );
};

export default EppSoAmendment;
