import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import ExportExcelButton from "../../../../../shared/components/buttons/ExportExcelButton";
import { destructAction, exportDestruct, getDestruct, saveDestruct } from "../../../services/eppDestructService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import DstListView from "./DstListView";
import DstLotsModal from "./DstLotsModal";
import { ADI_STATUS_BADGE, amt2, qty3 } from "../adjIssue/adjIssueUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const EMPTY = { tranId: "", tranDate: "", itemSer: "", remarks: "" };

const TITLE = "Destruction Stock";
const DETAILS = "Stock Destruction Details";

const headerOf = (adj, newDate = "") =>
  adj
    ? { tranId: adj.tranId, tranDate: adj.tranDate, itemSer: adj.itemSer, remarks: adj.remarks }
    : { ...EMPTY, tranDate: newDate };

/*
 * EPP > Stores > Transaction > Destruction Stock (old stock_transfer.php). Opens on an empty header form: Date (today),
 * Item Series, Remark; saving gives the number. Then Add Item: pick the item and tick its lots / bins with stock on
 * the date, with the quantity to destroy, actual quantity and reason (edit opens the item's lots again; delete takes
 * a lot line out). Send For Authorization raises the "stock_destruction" task; authorizing moves the stock to the
 * item's loss location (and posts the accounts when the item series has a loss account), rejecting sets it back to New.
 * Export Excel downloads the lines. The picker at the top right opens an earlier destruction of the year; the toggle
 * beside it swaps the form for a month's destructions. Cancel goes back to an empty form.
 * Opened from the "stock_destruction" task (`task`): that destruction, read-only, with Authorize / Reject.
 */
const EppDestruct = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getDestruct response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [formErrors, setFormErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [popup, setPopup] = useState(null); // { itemCode, itemLabel } ("" = add)
  const [view, setView] = useState("form"); // form | list (a month's destructions in place of the form)
  const seq = useRef(0);

  const failedData = { failed: true, itemSers: [], adjs: [], adj: null, lines: [], sizes: {} };

  const apply = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(headerOf(res.adj));
    setFormErrors({});
  };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getDestruct(id, taskMode), "Unable to load the destruction.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.adj, res.newDate));
      setFormErrors({});
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the destruction." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getDestruct(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the destruction.");
        setData(loaded);
        setForm(headerOf(loaded.adj, loaded.newDate));
        setFormErrors({});
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the destruction." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const adj = data?.adj || null;
  const lines = data?.lines || [];
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!adj || adj.status === "N"));
  const remarksMax = data?.sizes?.remarks || 120;

  /* ---------- header ---------- */
  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setFormErrors((p) => ({ ...p, [name]: "" }));
  };

  const saveHeader = async () => {
    const next = {};
    if (!form.tranDate) next.tranDate = "Please enter the date.";
    else if (data.minDate && form.tranDate < data.minDate) next.tranDate = "The date must be in the chosen year.";
    else if (data.maxDate && form.tranDate > data.maxDate)
      next.tranDate = "The date can't be in the future or after the chosen year.";
    if (!form.itemSer) next.itemSer = "Please select the item series.";
    const remarks = form.remarks.trim();
    if (!remarks) next.remarks = "Please enter the remark.";
    else if (remarks.length > remarksMax) next.remarks = `Remark can be at most ${remarksMax} characters.`;
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveDestruct({ ...form, remarks });
      const saved = ok(res, "Unable to save the destruction.");
      notifySuccess(res.message);
      apply(saved);
      // A new number goes into the picker.
      if (!form.tranId) load(saved.adj.tranId);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: `Save ${TITLE}`, fallback: "Unable to save the destruction." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, adj: null, lines: [] }));
    setForm(headerOf(null, data?.newDate));
    setFormErrors({});
  };

  /* ---------- delete line, send for authorization ---------- */
  const run = async (title, text, action, extra) => {
    const yes = await confirmAction(title, text);
    if (!yes) return;
    setBusy(true);
    try {
      const res = await destructAction(action, adj.tranId, extra);
      const next = ok(res, "Unable to save.");
      notifySuccess(res.message);
      if (action === "send") load(adj.tranId);
      else apply(next);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to save." });
      if (error?.data?.data?.adj) apply(error.data.data);
    } finally {
      setBusy(false);
    }
  };

  const exportLines = async () => {
    setExporting(true);
    try {
      await exportDestruct(adj.tranId, taskMode);
    } catch (error) {
      handleError(error, { context: `Export ${TITLE}`, fallback: "Unable to export the destruction." });
    } finally {
      setExporting(false);
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || TITLE}` : entry?.screen.name || TITLE;
  if (data === null) return <SDLPageLoader />;

  const hasLines = lines.length > 0;
  const totalAmt = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const totalMrp = lines.reduce((s, l) => s + (Number(l.mrpAmount) || 0), 0);
  const reasonMax = data?.sizes?.reason || 100;
  const num = (header, body, width = "110px", extra = {}) => ({
    header,
    body,
    style: { width },
    className: "text-end",
    alignHeader: "right",
    ...extra,
  });

  const lineColumns = [
    { field: "itemCode", header: "Item Code", style: { width: "120px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    { field: "lot", header: "Lot No", style: { width: "120px" } },
    { field: "bin", header: "Bin No", style: { width: "90px" } },
    num("Balance", (l) => qty3(l.balance)),
    // As the old page: red when above the balance on the date.
    num("Quantity", (l) => (
      <span className={Number(l.quantity) > Number(l.balance) ? "text-danger fw-semibold" : ""}>
        {qty3(l.quantity)}
      </span>
    )),
    num("Actual Qty", (l) => qty3(l.actQty)),
    { field: "unit", header: "Unit", style: { width: "70px" } },
    num("Rate", (l) => amt2(l.rate), "100px"),
    num("MRP", (l) => amt2(l.mrp), "100px"),
    num("Amount", (l) => amt2(l.amount), "120px"),
    { header: "Mfg Date", body: (l) => formatDashDate(l.mfgDate), style: { width: "110px" } },
    { header: "Exp Date", body: (l) => formatDashDate(l.expDate), style: { width: "110px" } },
    { field: "reason", header: "Reason", style: { minWidth: "160px" } },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "110px" },
            body: (l) => (
              <div className="d-flex align-items-center gap-2">
                <EditButton
                  ariaLabel="Change the item's lots"
                  disabled={busy}
                  onClick={() => setPopup({ itemCode: l.itemCode, itemLabel: `${l.itemCode} - ${l.descr}` })}
                />
                <DeleteButton
                  ariaLabel="Delete line"
                  disabled={busy}
                  onClick={() =>
                    run("Delete line?", `${l.itemCode} - ${l.descr}, lot ${l.lot}, bin ${l.bin}`, "deleteLine", {
                      itemCode: l.itemCode,
                      lot: l.lot,
                      bin: l.bin,
                    })
                  }
                />
              </div>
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
            <h5 className="epp-mst-title">{taskMode ? DETAILS : TITLE}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={adj?.tranId || ""}
                    options={data.adjs || []}
                    onChange={(next) => next && next !== adj?.tranId && load(next)}
                    placeholder={`Destructions (${(data.adjs || []).length})`}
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
            <DstListView onOpen={(id) => load(id)} canEdit={data.canEdit} />
          ) : (
            <>
              {adj && (
                <div className="epp-enq-info">
                  <span>
                    Destruction No <b>{adj.tranId}</b>
                  </span>
                  {adj.madeBy && (
                    <span>
                      Made By <b>{adj.madeBy}</b>
                    </span>
                  )}
                  <Badge text={adj.statusText} className={ADI_STATUS_BADGE[adj.status] || "bg-secondary"} />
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
                    ["tranDate", "Date", "date", null, true, "col-lg-2 col-md-4", { disabled: hasLines }],
                    [
                      "itemSer",
                      "Item Series",
                      "select",
                      data.itemSers,
                      true,
                      "col-lg-4 col-md-8",
                      { disabled: hasLines },
                    ],
                    ["remarks", "Remark", "text", null, true, "col-lg-6 col-md-12"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={formErrors}
                  disabled={!editable || saving}
                  sizes={{ remarks: remarksMax }}
                  idPrefix="epp-dst"
                />
                {editable && hasLines && (
                  <div className="form-text">
                    Date and item series can't change once items are added (the lots' stock is of that date).
                  </div>
                )}
                {(editable || (adj && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton onClick={saveHeader} isSubmitting={saving}>
                        {adj ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {/* Cancel: back to an empty form for a new destruction (as the old page). */}
                    <CancelButton onClick={startNew} disabled={saving || busy} />
                  </div>
                )}
              </form>

              {adj && (
                <>
                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-list-details" /> {DETAILS}
                      <span className="epp-mst-count">{lines.length}</span>
                    </h6>
                    <div className="d-flex align-items-center gap-2">
                      {hasLines && (
                        <ExportExcelButton className="btn-sm" onClick={exportLines} busy={exporting} disabled={busy} />
                      )}
                      {editable && (
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          disabled={busy}
                          onClick={() => setPopup({ itemCode: "", itemLabel: "" })}
                        >
                          <i className="ti ti-circle-plus me-1" />
                          Add Item
                        </button>
                      )}
                    </div>
                  </div>
                  <SDLDataTable
                    data={lines.map((l) => ({ ...l, key: `${l.itemCode}|${l.lot}|${l.bin}` }))}
                    columns={lineColumns}
                    dataKey="key"
                    paginator={false}
                    tableStyle={{ minWidth: "1500px" }}
                    emptyMessage={editable ? "No items yet. Add them with Add Item." : "No items."}
                  />
                  {hasLines && (
                    <div className="text-end small text-muted mt-2">
                      Rate Value <b>{amt2(totalAmt)}</b> · MRP Value <b>{amt2(totalMrp)}</b>
                    </div>
                  )}

                  {editable && hasLines && (
                    <div className="epp-vnd-form-actions">
                      <button
                        type="button"
                        className="btn btn-warning"
                        disabled={busy}
                        onClick={() =>
                          run(
                            "Send for authorization?",
                            `${TITLE} ${adj.tranId}: ${lines.length} line(s). The stock moves to the loss location when it is authorized.`,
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
            </>
          )}
        </div>
      </div>

      {popup && adj && (
        <DstLotsModal
          adj={adj}
          itemCode={popup.itemCode}
          itemLabel={popup.itemLabel}
          reasonMax={reasonMax}
          onClose={() => setPopup(null)}
          onSaved={(saved) => {
            setPopup(null);
            apply(saved);
          }}
        />
      )}
    </>
  );
};

export default EppDestruct;
