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
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { getGrnRetOptions, getGrnReturn, grnReturnAction, saveGrnReturn } from "../../../services/eppGrnReturnService";
import { money, qtyText } from "../po/poUtils";
import { RET_STATUS_BADGE } from "../return/retUtils";
import GrnRetListView from "./GrnRetListView";
import { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../eppPurchase.css";

const emptyHeader = (setup) => ({
  tranId: "",
  tranDate:
    setup?.today && setup.year?.fr && setup.today >= setup.year.fr && setup.today <= setup.year.to
      ? setup.today
      : setup?.year?.to || "",
  poNo: "",
  grnNo: "",
  remarks: "",
});

const headerOf = (r, setup) =>
  r
    ? { tranId: r.tranId, tranDate: r.tranDate, poNo: r.poNo, grnNo: r.grnNo, remarks: r.remarks || "" }
    : emptyHeader(setup);

// Stock is per item (approved location), so a lot is short when its item's total on the return is over it.
const shortOf = (lines) => {
  const total = {};
  lines.forEach((l) => (total[l.itemCode] = (total[l.itemCode] || 0) + Number(l.quantity || 0)));
  return (l) => l.stock !== undefined && l.stock !== "" && total[l.itemCode] > Number(l.stock);
};

/*
 * EPP > Purchase > Transaction > GRN Return (old grn_return.php). Returns a whole receipt whose purchase voucher isn't
 * made yet (one with a voucher goes by Purchase Return). Opens on an empty header: Date, Purchase Order, Purchase
 * Receipt and Remarks; saving gives the return number and copies every lot of the receipt at its full quantity
 * (lots can be removed; Reload Items brings them back). Send For Authorization raises the "grn_return" task;
 * authorizing moves the stock to the rejected location and reverses the receipt. The picker at the top right opens a
 * return of the year; the list button swaps the form for a month's returns (and back). Cancel goes back to an empty
 * form (no Add New). Opened from the task (`task`): read-only, with Authorize / Reject.
 */
const EppGrnReturn = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getGrnReturn response | { failed }
  const [form, setForm] = useState(emptyHeader(null));
  const [formErrors, setFormErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [grnBusy, setGrnBusy] = useState(false);
  const [view, setView] = useState("form"); // form | list
  const seq = useRef(0);

  const failedData = { failed: true, orders: [], returns: [], sizes: {}, ret: null, lines: [], grns: [] };

  const show = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(headerOf(res.ret, data));
    setFormErrors({});
  };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getGrnReturn(id, taskMode), "Unable to load the GRN return.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.ret, res));
      setFormErrors({});
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "GRN Return", fallback: "Unable to load the GRN return." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getGrnReturn(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the GRN return.");
        setData(loaded);
        setForm(headerOf(loaded.ret, loaded));
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "GRN Return", fallback: "Unable to load the GRN return." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const ret = data?.ret || null;
  const lines = data?.lines || [];
  const hasLines = lines.length > 0;
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!ret || ret.status === "N"));
  const short = shortOf(lines);
  const shortLines = editable ? lines.filter(short) : [];

  const setField = async (name, value) => {
    setForm((p) => ({ ...p, [name]: value, ...(name === "poNo" ? { grnNo: "" } : {}) }));
    setFormErrors((p) => ({ ...p, [name]: "" }));
    if (name !== "poNo") return;
    setData((d) => ({ ...d, grns: [] }));
    if (!value) return;
    setGrnBusy(true);
    try {
      const list = ok(
        await getGrnRetOptions("grns", { po: value, id: ret?.tranId || "" }),
        "Unable to load the receipts.",
      );
      setData((d) => ({ ...d, grns: list }));
      if (list.length === 1) setForm((p) => ({ ...p, grnNo: list[0].value }));
    } catch (error) {
      handleError(error, { context: "GRN Return", fallback: "Unable to load the receipts." });
    } finally {
      setGrnBusy(false);
    }
  };

  const saveHeader = async () => {
    const next = {};
    if (!form.tranDate) next.tranDate = "Please enter the return date.";
    else if (data.year?.fr && (form.tranDate < data.year.fr || form.tranDate > data.year.to))
      next.tranDate = `The date must be between ${formatDashDate(data.year.fr)} and ${formatDashDate(data.year.to)}.`;
    if (!form.poNo) next.poNo = "Please select the purchase order.";
    if (!form.grnNo) next.grnNo = "Please select the purchase receipt.";
    const max = data.sizes?.remarks || 100;
    if (!form.remarks.trim()) next.remarks = "Please enter the remarks.";
    else if (form.remarks.trim().length > max) next.remarks = `Remarks can be at most ${max} characters.`;
    setFormErrors(next);
    if (Object.keys(next).length) return;
    // As the old page: a different receipt replaces the items.
    if (
      ret &&
      form.grnNo !== ret.grnNo &&
      !(await confirmAction(
        "Purchase receipt changed",
        `The items of ${ret.grnNo} will be replaced by the items of ${form.grnNo}.`,
      ))
    )
      return;
    setSaving(true);
    try {
      const res = await saveGrnReturn({ ...form, remarks: form.remarks.trim() });
      const saved = ok(res, "Unable to save the GRN return.");
      notifySuccess(res.message);
      if (!form.tranId) load(saved.ret.tranId);
      else show(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: "Save GRN return", fallback: "Unable to save the GRN return." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((d) => ({ ...d, ret: null, lines: [], grns: [] }));
    setForm(emptyHeader(data));
    setFormErrors({});
  };

  const run = async (title, text, action, extra = {}) => {
    if (!(await confirmAction(title, text))) return;
    setBusy(true);
    try {
      const res = await grnReturnAction(action, ret.tranId, extra);
      const next = ok(res, "Unable to save.");
      notifySuccess(res.message);
      if (action === "send") load(ret.tranId);
      else show(next);
    } catch (error) {
      handleError(error, { context: "GRN Return", fallback: "Unable to save." });
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || "GRN Return"}` : entry?.screen.name || "GRN Return";
  if (data === null) return <SDLPageLoader />;

  const grnOptions =
    ret && !editable
      ? [{ value: ret.grnNo, label: ret.grnNo }]
      : (data.grns || []).map(({ value, label }) => ({ value, label }));

  const lineColumns = [
    { header: "#", body: (l, o) => o.rowIndex + 1, style: { width: "50px" }, className: "text-center" },
    { field: "itemCode", header: "Item Code", style: { width: "120px" }, className: "fw-semibold" },
    { field: "descr", header: "Item Description" },
    { field: "lotNo", header: "Lot No", style: { width: "130px" } },
    { header: "Received Qty", body: (l) => qtyText(l.rcvQty), style: { width: "110px" }, className: "text-end" },
    ...(editable
      ? [
          {
            header: "Current Stock",
            body: (l) =>
              l.stock === "" || l.stock === undefined ? (
                <span className="text-muted">n/a</span>
              ) : (
                <span className={short(l) ? "text-danger fw-semibold" : ""}>{qtyText(l.stock)}</span>
              ),
            style: { width: "115px" },
            className: "text-end",
          },
        ]
      : []),
    {
      header: "Return Qty",
      body: (l) => (
        <>
          {qtyText(l.quantity)} <span className="text-muted small">{l.unit}</span>
        </>
      ),
      style: { width: "120px" },
      className: "text-end fw-semibold",
    },
    { header: "Rate", body: (l) => money(l.rate), style: { width: "100px" }, className: "text-end" },
    { header: "Tax", body: (l) => money(l.taxAmt), style: { width: "100px" }, className: "text-end" },
    {
      header: "Total Amount",
      body: (l) => money(l.total),
      style: { width: "120px" },
      className: "text-end fw-semibold",
    },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "70px" },
            className: "text-center",
            body: (l) => (
              <button
                type="button"
                className="btn btn-sm btn-outline-danger"
                title="Delete"
                disabled={busy}
                onClick={() =>
                  run("Delete item?", `${l.itemCode} - ${l.descr} (lot ${l.lotNo})`, "deleteLine", { id: l.id })
                }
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
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "GRN Return" }]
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
            <h5 className="epp-mst-title">{taskMode ? "GRN Return Details" : "GRN Return"}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={ret?.tranId || ""}
                    options={data.returns || []}
                    onChange={(next) => next && next !== ret?.tranId && load(next)}
                    placeholder={`Returns (${(data.returns || []).length})`}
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
            <GrnRetListView onOpen={(no) => load(no)} canEdit={data.canEdit} />
          ) : (
            <>
              {ret && (
                <div className="epp-enq-info">
                  <span>
                    Return No <b>{ret.tranId}</b>
                  </span>
                  <span>
                    Supplier <b>{ret.suppName}</b>
                  </span>
                  {ret.grnDate && (
                    <span>
                      Receipt Date <b>{formatDashDate(ret.grnDate)}</b>
                    </span>
                  )}
                  <Badge text={ret.statusText} className={RET_STATUS_BADGE[ret.status] || "bg-secondary"} />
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
                    ["poNo", "Purchase Order", "select", data.orders, true, "col-lg-6 col-md-12"],
                    [
                      "grnNo",
                      "Purchase Receipt",
                      "select",
                      grnOptions,
                      true,
                      "col-lg-3 col-md-6",
                      { loading: grnBusy },
                    ],
                    ["remarks", "Remarks", "text", null, true, "col-lg-9 col-md-12"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={formErrors}
                  disabled={!editable || saving}
                  sizes={{ remarks: data.sizes?.remarks || 100 }}
                  idPrefix="epp-grt"
                />
                {ret && (
                  <div className="epp-po-totals">
                    <span>
                      Amount <b>{money(ret.amount)}</b>
                    </span>
                    <span>
                      Tax Amount <b>{money(ret.taxAmt)}</b>
                    </span>
                    <span>
                      Net Amount <b>{money(ret.total)}</b>
                    </span>
                  </div>
                )}
                {editable && !ret && (
                  <div className="form-text">
                    Only receipts without a purchase voucher are listed; saving brings in all their items.
                  </div>
                )}
                {(editable || (ret && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton onClick={saveHeader} isSubmitting={saving}>
                        {ret ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {/* Cancel: back to an empty form for a new return (as the old page). */}
                    <CancelButton onClick={startNew} disabled={saving || busy} />
                  </div>
                )}
              </form>

              {ret && (
                <>
                  <div className="d-flex align-items-center justify-content-between mt-4 mb-2">
                    <h6 className="mb-0">Item Details</h6>
                    {editable && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        disabled={busy}
                        onClick={() =>
                          run(
                            "Reload items?",
                            `All items of receipt ${ret.grnNo} will be loaded again at their full quantity.`,
                            "reload",
                          )
                        }
                      >
                        <i className="ti ti-refresh me-1" />
                        Reload Items
                      </button>
                    )}
                  </div>
                  <SDLDataTable
                    data={lines}
                    columns={lineColumns}
                    dataKey="id"
                    paginator={false}
                    tableStyle={{ minWidth: "1100px" }}
                    emptyMessage={editable ? 'No items. Click "Reload Items".' : "No items."}
                  />
                  {shortLines.length > 0 && (
                    <div className="form-text text-danger">
                      The stock at the approved location is less than the return quantity for{" "}
                      {[...new Set(shortLines.map((l) => l.itemCode))].join(", ")}; it can't be sent until it is.
                    </div>
                  )}
                  {editable && hasLines && (
                    <div className="epp-vnd-form-actions">
                      <button
                        type="button"
                        className="btn btn-warning"
                        disabled={busy || shortLines.length > 0}
                        onClick={() =>
                          run(
                            "Send for authorization?",
                            `GRN return ${ret.tranId} of ${ret.grnNo}: ${lines.length} item(s), net ${money(ret.total)}.`,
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
              {ret && !taskMode && (
                <>
                  <EppRecordsTitle>GRN Returns</EppRecordsTitle>
                  <GrnRetListView
                    onOpen={(no) => load(no)}
                    openKey={ret.tranId}
                    openDate={ret.tranDate}
                    reloadKey={JSON.stringify(ret)}
                    canEdit={data.canEdit}
                  />
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppGrnReturn;
