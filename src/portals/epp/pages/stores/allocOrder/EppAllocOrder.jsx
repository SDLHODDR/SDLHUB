import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess, notifyWarning } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import {
  allocOrderAction,
  allocOrderIssue,
  getAllocOrder,
  getAllocOrderAddrs,
  printAllocIssue,
  saveAllocOrder,
} from "../../../services/eppAllocOrderService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { amt2 } from "../adjIssue/adjIssueUtils";
import AloListView from "./AloListView";
import AloLineModal from "./AloLineModal";
import AloUploadModal from "./AloUploadModal";
import AloAllocModal from "./AloAllocModal";
import AloTaskBar from "./AloTaskBar";
import { ALO_STATUS_BADGE, qty2 } from "./allocOrderUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const EMPTY = { id: "", itemSer: "", custCode: "", dlvAddrId: "", remarks: "", gift: "N" };

const TITLE = "Allocation Order";
const DETAILS = "Item Details";

const headerOf = (order) =>
  order
    ? {
        id: order.id,
        itemSer: order.itemSer,
        custCode: order.custCode,
        dlvAddrId: order.dlvAddrId,
        remarks: order.remarks,
        gift: order.gift ? "Y" : "N",
      }
    : EMPTY;

/*
 * EPP > Stores > Transaction > Allocation Order (old item_issue.php). Opens on an empty header form: Order Date (today),
 * Item Series, Customer (optional, with its delivery address), Remark and Gift; saving gives the order number. Then add
 * lines (employee, item, quantity, remark, LR no / date, address) with Add Item or Upload CSV, and Send For
 * Authorization (every item must be in SFM unless it is a gift; items missing in SFM show in red). The picker opens an
 * earlier order of the year; the toggle swaps the form for a month's orders. Cancel goes back to an empty form.
 * Opened from the "item_issue" task (`task`): the order, read-only, issued in parts: Allocate Lots gives lines
 * quantities from a lot / bin, Confirm Issue issues what is allocated (outward references, SFM); the order and task
 * close when everything is issued, or with Close Order. Each confirmed issue can be printed (letter, address labels).
 */
const EppAllocOrder = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getAllocOrder response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [formErrors, setFormErrors] = useState({});
  const [addrs, setAddrs] = useState([]); // the chosen customer's delivery addresses
  const [addrsLoading, setAddrsLoading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null); // line | upload | alloc
  const [view, setView] = useState("form"); // form | list
  const seq = useRef(0);
  const addrSeq = useRef(0);

  const failedData = {
    failed: true,
    itemSeries: [],
    customers: [],
    orders: [],
    order: null,
    lines: [],
    issues: [],
    sizes: {},
  };

  const fetchOrder = (id) => getAllocOrder(id, taskMode ? task.id : "");

  const show = (res) => {
    setData(res);
    setForm(headerOf(res.order));
    setAddrs(res.dlvAddrs || []);
    setFormErrors({});
  };

  // A save's { order, lines, issues, sfm } into the page (keeping the pickers).
  const apply = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res, ...(res.dlvAddrs ? {} : { dlvAddrs: prev?.dlvAddrs }) }));
    setForm(headerOf(res.order));
    if (res.dlvAddrs) setAddrs(res.dlvAddrs);
    setFormErrors({});
  };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await fetchOrder(id), "Unable to load the allocation order.");
      if (mine !== seq.current) return;
      show(res);
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the allocation order." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    fetchOrder(taskMode ? task.tranCode : "")
      .then((res) => {
        if (mine !== seq.current) return;
        show(ok(res, "Unable to load the allocation order."));
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the allocation order." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.id]);

  const order = data?.order || null;
  const lines = data?.lines || [];
  const issues = data?.issues || [];
  const sizes = data?.sizes || {};
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!order || order.status === "N"));
  const canIssue = Boolean(taskMode && data?.canIssue);

  /* ---------- header ---------- */
  const loadAddrs = (cust) => {
    const mine = ++addrSeq.current;
    setAddrs([]);
    if (!cust) return;
    setAddrsLoading(true);
    getAllocOrderAddrs(cust)
      .then((res) => {
        if (mine !== addrSeq.current) return;
        const list = ok(res, "Unable to load the customer's addresses.");
        setAddrs(list);
        // Only one address: it is the delivery address.
        if (list.length === 1) setForm((p) => ({ ...p, dlvAddrId: list[0].value }));
      })
      .catch((error) => {
        if (mine !== addrSeq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the customer's addresses." });
      })
      .finally(() => mine === addrSeq.current && setAddrsLoading(false));
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value, ...(name === "custCode" ? { dlvAddrId: "" } : {}) }));
    setFormErrors((p) => ({ ...p, [name]: "", ...(name === "custCode" ? { dlvAddrId: "" } : {}) }));
    if (name === "custCode") loadAddrs(value);
  };

  const saveHeader = async () => {
    const next = {};
    if (!form.itemSer) next.itemSer = "Please select the item series.";
    const remarks = form.remarks.trim();
    if (!remarks) next.remarks = "Please enter the remark.";
    else if (remarks.length > (sizes.remarks || 100))
      next.remarks = `Remark can be at most ${sizes.remarks || 100} characters.`;
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveAllocOrder({ ...form, remarks, gift: form.gift === "Y" });
      const saved = ok(res, "Unable to save the allocation order.");
      notifySuccess(res.message);
      apply(saved);
      // A new number goes into the picker.
      if (!form.id) load(saved.order.id);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: `Save ${TITLE}`, fallback: "Unable to save the allocation order." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    addrSeq.current++;
    setData((p) => ({ ...p, order: null, lines: [], issues: [], sfm: null, dlvAddrs: [] }));
    setForm(EMPTY);
    setAddrs([]);
    setFormErrors({});
  };

  /* ---------- order actions (delete line, send) and task actions (drop allocation, confirm) ---------- */
  const run = async (title, text, call, after) => {
    const yes = await confirmAction(title, text);
    if (!yes) return;
    setBusy(true);
    try {
      const res = await call();
      const next = ok(res, "Unable to save.");
      notifySuccess(res.message);
      after(next);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to save." });
      if (error?.data?.data?.order) apply(error.data.data);
    } finally {
      setBusy(false);
    }
  };

  const afterTask = (next) => {
    apply(next);
    if (next.task) onTaskChange?.(next.task);
    // Closed: no more issuing.
    if (next.task && next.task.status !== "O") setData((p) => ({ ...p, canIssue: false }));
  };

  const print = async (issueId, kind) => {
    try {
      await printAllocIssue(issueId, kind);
    } catch (error) {
      handleError(error, { context: `${TITLE} print`, fallback: "Unable to print." });
    }
  };

  const pageTitle = taskMode ? `Issue ${task.name || TITLE}` : entry?.screen.name || TITLE;
  if (data === null) return <SDLPageLoader />;

  const hasLines = lines.length > 0;
  const sfm = data.sfm || { checked: true, missing: [] };
  const sfmOk = order?.gift || (sfm.checked && !sfm.missing.length);
  const pendingTotal = lines.reduce((s, l) => s + (Number(l.pending) || 0), 0);
  const orderedTotal = lines.reduce((s, l) => s + (Number(l.quantity) || 0), 0);
  const issuedTotal = lines.reduce((s, l) => s + (Number(l.issued) || 0), 0);
  const allocItems = [];
  lines.forEach((l) => {
    if (Number(l.remaining) > 0 && !allocItems.some((o) => o.value === l.itemCode))
      allocItems.push({ value: l.itemCode, label: `${l.itemCode} - ${l.descr}` });
  });

  const custOptions =
    order?.custCode && !(data.customers || []).some((c) => c.value === order.custCode)
      ? [...(data.customers || []), { value: order.custCode, label: `${order.custCode} - ${order.custName}` }]
      : data.customers || [];
  const serOptions =
    order && !(data.itemSeries || []).some((s) => s.value === order.itemSer)
      ? [...(data.itemSeries || []), { value: order.itemSer, label: `${order.itemSer} - ${order.itemSerName}` }]
      : data.itemSeries || [];

  const num = (header, body, width = "100px") => ({
    header,
    body,
    style: { width },
    className: "text-end",
    alignHeader: "right",
  });

  const lineColumns = [
    { header: "#", body: (_l, o) => o.rowIndex + 1, style: { width: "50px" } },
    { header: "Employee", body: (l) => `${l.empCode} - ${l.empName}`, style: { width: "200px" } },
    {
      header: "Item",
      body: (l) =>
        l.notInSfm ? (
          <span className="text-danger" title="Item not in SFM's item master">
            {l.itemCode} - {l.descr}
          </span>
        ) : (
          `${l.itemCode} - ${l.descr}`
        ),
    },
    { field: "remarks", header: "Remark", style: { width: "160px" } },
    num("Quantity", (l) => qty2(l.quantity), "95px"),
    num("Issued", (l) => qty2(l.issued), "90px"),
    ...(taskMode ? [num("Allocated", (l) => qty2(l.pending), "95px")] : []),
    { field: "unit", header: "Unit", style: { width: "70px" } },
    { field: "lrNo", header: "LR No", style: { width: "110px" } },
    { header: "LR Date", body: (l) => formatDashDate(l.lrDate), style: { width: "110px" } },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "80px" },
            body: (l) => (
              <div className="d-flex align-items-center gap-2">
                <DeleteButton
                  ariaLabel="Delete line"
                  disabled={busy}
                  onClick={() =>
                    run(
                      "Delete line?",
                      `${l.empCode} - ${l.empName}: ${l.itemCode} - ${l.descr}`,
                      () => allocOrderAction("deleteLine", order.id, { lineId: l.id }),
                      apply,
                    )
                  }
                />
              </div>
            ),
          },
        ]
      : []),
    ...(canIssue
      ? [
          {
            header: "Action",
            style: { width: "80px" },
            body: (l) =>
              Number(l.pending) > 0 ? (
                <div className="d-flex align-items-center gap-2">
                  <DeleteButton
                    ariaLabel="Drop the line's allocation"
                    disabled={busy}
                    onClick={() =>
                      run(
                        "Drop allocation?",
                        `${l.empCode} - ${l.empName}: ${qty2(l.pending)} of ${l.itemCode} allocated, not yet issued.`,
                        () => allocOrderIssue("deletePending", order.id, task.id, { lineId: l.id }),
                        afterTask,
                      )
                    }
                  />
                </div>
              ) : null,
          },
        ]
      : []),
  ];

  const issueColumns = [
    { field: "id", header: "Issue No", style: { width: "100px" }, className: "fw-semibold" },
    { header: "Date", body: (r) => formatDashDate(r.date), style: { width: "115px" } },
    { field: "refNo", header: "Reference", body: (r) => r.refNo || (order?.custCode ? "-" : "Per employee") },
    { field: "madeBy", header: "Issued By", style: { width: "170px" } },
    num("Quantity", (r) => qty2(r.qty), "100px"),
    num("Value", (r) => amt2(r.amount), "110px"),
    {
      header: "Print",
      style: { width: order?.custCode ? "110px" : "230px" },
      body: (r) => (
        <div className="d-flex align-items-center gap-2">
          <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => print(r.id, "letter")}>
            <i className="ti ti-printer me-1" />
            Print
          </button>
          {!order?.custCode && (
            <button type="button" className="btn btn-sm btn-outline-primary" onClick={() => print(r.id, "address")}>
              <i className="ti ti-address-book me-1" />
              Address
            </button>
          )}
        </div>
      ),
    },
  ];

  const headerValues = {
    ...form,
    date: formatDashDate(order?.date || data.today),
  };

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
                  { text: entry?.module.name || "Stores" },
                  { text: entry?.menu.name || "Transaction" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {taskMode && order && (
        <AloTaskBar
          task={task}
          order={order}
          canIssue={canIssue}
          hasIssues={issues.length > 0}
          onChanged={(res) => {
            if (res.reload) {
              onTaskChange?.(res.task);
              load(task.tranCode);
            } else afterTask(res);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{taskMode ? DETAILS : TITLE}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={order?.id || ""}
                    options={data.orders || []}
                    onChange={(next) => next && next !== order?.id && load(next)}
                    placeholder={`Orders (${(data.orders || []).length})`}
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
            <AloListView onOpen={(id) => load(id)} canEdit={data.canEdit} />
          ) : (
            <>
              {order && (
                <div className="epp-enq-info">
                  <span>
                    Order No <b>{order.id}</b>
                  </span>
                  {order.madeBy && (
                    <span>
                      Made By <b>{order.madeBy}</b>
                    </span>
                  )}
                  {order.gift && <Badge text="Gift" className="bg-info" />}
                  <Badge text={order.statusText} className={ALO_STATUS_BADGE[order.status] || "bg-secondary"} />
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
                    ["date", "Order Date", "text", null, false, "col-lg-2 col-md-4", { disabled: true }],
                    ["itemSer", "Item Series", "select", serOptions, true, "col-lg-3 col-md-4", { disabled: hasLines }],
                    ["custCode", "Customer", "select", custOptions, false, "col-lg-4 col-md-4"],
                    ...(form.custCode
                      ? [
                          [
                            "dlvAddrId",
                            "Delivery Address",
                            "select",
                            addrs,
                            false,
                            "col-lg-3 col-md-6",
                            { loading: addrsLoading },
                          ],
                        ]
                      : []),
                    [
                      "remarks",
                      "Remark",
                      "text",
                      null,
                      true,
                      form.custCode ? "col-lg-10 col-md-6" : "col-lg-10 col-md-8",
                    ],
                    ["gift", "Gift", "check", null, false, "col-lg-2 col-md-4 d-flex align-items-end"],
                  ]}
                  values={headerValues}
                  setField={setField}
                  errors={formErrors}
                  disabled={!editable || saving}
                  sizes={{ remarks: sizes.remarks || 100 }}
                  idPrefix="epp-alo"
                />
                {editable && hasLines && (
                  <div className="form-text">The item series can&apos;t change once items are added.</div>
                )}
                {editable && <div className="form-text">Gift orders aren&apos;t sent to SFM.</div>}
                {(editable || (order && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton onClick={saveHeader} isSubmitting={saving}>
                        {order ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {/* Cancel: back to an empty form for a new order (as the old page). */}
                    <CancelButton onClick={startNew} disabled={saving || busy} />
                  </div>
                )}
              </form>

              {order && (
                <>
                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-list-details" /> {DETAILS}
                      <span className="epp-mst-count">{lines.length}</span>
                    </h6>
                    <div className="d-flex align-items-center gap-2">
                      {editable && (
                        <>
                          <button
                            type="button"
                            className="btn btn-sm btn-primary"
                            disabled={busy}
                            onClick={() => setPopup("line")}
                          >
                            <i className="ti ti-circle-plus me-1" />
                            Add Item
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-primary"
                            disabled={busy}
                            onClick={() => setPopup("upload")}
                          >
                            <i className="ti ti-upload me-1" />
                            Upload CSV
                          </button>
                        </>
                      )}
                      {canIssue && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={busy || !allocItems.length}
                          onClick={() => setPopup("alloc")}
                        >
                          <i className="ti ti-circle-plus me-1" />
                          Allocate Lots
                        </button>
                      )}
                    </div>
                  </div>
                  {editable && !order.gift && hasLines && !sfm.checked && (
                    <div className="alert alert-warning py-2 small">
                      SFM (TeamSDL) couldn&apos;t be reached to check the items. Reload to try again before sending.
                    </div>
                  )}
                  {editable && !order.gift && sfm.missing.length > 0 && (
                    <div className="alert alert-danger py-2 small">
                      Not in SFM&apos;s item master (in red): <b>{sfm.missing.join(", ")}</b>. Have them added in SFM,
                      or delete their lines, to send the order.
                    </div>
                  )}
                  <SDLDataTable
                    data={lines}
                    columns={lineColumns}
                    dataKey="id"
                    paginator={lines.length > 50}
                    rows={50}
                    tableStyle={{ minWidth: "1100px" }}
                    emptyMessage={editable ? "No items yet. Add them with Add Item or Upload CSV." : "No items."}
                  />
                  {hasLines && (
                    <div className="text-end small text-muted mt-2">
                      Ordered <b>{qty2(orderedTotal)}</b> · Issued <b>{qty2(issuedTotal)}</b>
                      {taskMode && (
                        <>
                          {" "}
                          · Allocated <b>{qty2(pendingTotal)}</b>
                        </>
                      )}
                    </div>
                  )}

                  {editable && hasLines && sfmOk && (
                    <div className="epp-vnd-form-actions">
                      <button
                        type="button"
                        className="btn btn-warning"
                        disabled={busy}
                        onClick={() =>
                          run(
                            "Send for authorization?",
                            `${TITLE} ${order.id}: ${lines.length} line(s), ${qty2(orderedTotal)} in all.`,
                            () => allocOrderAction("send", order.id),
                            () => load(order.id),
                          )
                        }
                      >
                        <i className="ti ti-send me-1" />
                        Send For Authorization
                      </button>
                    </div>
                  )}

                  {canIssue && pendingTotal > 0 && (
                    <div className="epp-vnd-form-actions">
                      <button
                        type="button"
                        className="btn btn-success"
                        disabled={busy}
                        onClick={() =>
                          run(
                            "Confirm issue?",
                            `Issue the allocated ${qty2(pendingTotal)} now: the stock goes out today, outward references are taken${
                              order.gift ? "" : " and it is sent to SFM"
                            }.`,
                            () => allocOrderIssue("confirm", order.id, task.id),
                            (next) => {
                              afterTask(next);
                              if (next.sfmWarning) notifyWarning(next.sfmWarning, "SFM");
                            },
                          )
                        }
                      >
                        <i className="ti ti-circle-check me-1" />
                        Confirm Issue
                      </button>
                    </div>
                  )}

                  {issues.length > 0 && (
                    <>
                      <div className="epp-enq-section">
                        <h6>
                          <i className="ti ti-truck-delivery" /> Issues
                          <span className="epp-mst-count">{issues.length}</span>
                        </h6>
                      </div>
                      <SDLDataTable
                        data={issues}
                        columns={issueColumns}
                        dataKey="id"
                        paginator={false}
                        tableStyle={{ minWidth: "800px" }}
                        emptyMessage="No issues."
                      />
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {popup === "line" && order && (
        <AloLineModal order={order} sizes={sizes} onClose={() => setPopup(null)} onSaved={apply} />
      )}
      {popup === "upload" && order && (
        <AloUploadModal
          order={order}
          onClose={() => setPopup(null)}
          onSaved={(saved) => {
            setPopup(null);
            apply(saved);
          }}
        />
      )}
      {popup === "alloc" && order && canIssue && (
        <AloAllocModal
          order={order}
          taskId={task.id}
          items={allocItems}
          onClose={() => setPopup(null)}
          onSaved={(saved) => {
            setPopup(null);
            afterTask(saved);
          }}
        />
      )}
    </>
  );
};

export default EppAllocOrder;
