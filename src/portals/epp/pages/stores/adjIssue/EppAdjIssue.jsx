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
import { adjIssueAction, getAdjIssue, saveAdjIssue } from "../../../services/eppAdjIssueService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import AdiListView from "./AdiListView";
import AdiLotsModal from "./AdiLotsModal";
import AdrLotsModal from "./AdrLotsModal";
import { ADI_STATUS_BADGE, amt2, qty3 } from "./adjIssueUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const EMPTY = { tranId: "", tranDate: "", itemSer: "", remarks: "" };

// Per type (I issue / R receipt): the page's words.
const TEXT = {
  I: {
    title: "Adjustment Issue",
    no: "Issue No",
    details: "Adjustment Issue Details",
    sendNote: "Their stock is allocated now.",
  },
  R: {
    title: "Adjustment Receipt",
    no: "Receipt No",
    details: "Adjustment Receipt Details",
    sendNote: "The stock comes in when it is authorized.",
  },
};

const headerOf = (adj, newDate = "") =>
  adj
    ? { tranId: adj.tranId, tranDate: adj.tranDate, itemSer: adj.itemSer, remarks: adj.remarks }
    : { ...EMPTY, tranDate: newDate };

/*
 * EPP > Stores > Transaction > Adjustment Issue (old adj_issue.php). Opens on an empty header form: Date (today),
 * Item Series, Remark; saving gives the number. Then Add Item: pick the item and tick its lots / bins with stock on
 * the date, with the quantity to issue (edit opens the item's lots again; delete takes a lot line out). Send For
 * Authorization allocates the stock and raises the "ai_conf" task; authorizing issues it, rejecting releases it.
 * The picker at the top right opens an earlier adjustment of the year; the toggle beside it swaps the form for a
 * month's adjustments. Cancel goes back to an empty form.
 * Opened from the "ai_conf" task (`task`): that adjustment, read-only, with Authorize / Reject.
 *
 * type "R": Adjustment Receipt (old adj_receipt.php, see EppAdjReceipt): the same page; Add Item takes the item's
 * existing lots and new lots to receive; sending raises "ar_conf" (no allocation); authorizing receives the stock.
 */
const EppAdjIssue = ({ entry, task, onTaskChange, type = "I" }) => {
  const taskMode = Boolean(task);
  const T = TEXT[type] || TEXT.I;
  const [data, setData] = useState(null); // getAdjIssue response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [formErrors, setFormErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null); // { itemCode, itemLabel } ("" = add)
  const [view, setView] = useState("form"); // form | list (a month's adjustments in place of the form)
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
      const res = ok(await getAdjIssue(id, taskMode, type), "Unable to load the adjustment.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.adj, res.newDate));
      setFormErrors({});
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: T.title, fallback: "Unable to load the adjustment." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getAdjIssue(taskMode ? task.tranCode : "", taskMode, type)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the adjustment.");
        setData(loaded);
        setForm(headerOf(loaded.adj, loaded.newDate));
        setFormErrors({});
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: T.title, fallback: "Unable to load the adjustment." });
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
      const res = await saveAdjIssue({ ...form, remarks }, type);
      const saved = ok(res, "Unable to save the adjustment.");
      notifySuccess(res.message);
      apply(saved);
      // A new number goes into the picker.
      if (!form.tranId) load(saved.adj.tranId);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: `Save ${T.title}`, fallback: "Unable to save the adjustment." });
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
      const res = await adjIssueAction(action, adj.tranId, extra, type);
      const next = ok(res, "Unable to save.");
      notifySuccess(res.message);
      if (action === "send") load(adj.tranId);
      else apply(next);
    } catch (error) {
      handleError(error, { context: T.title, fallback: "Unable to save." });
      if (error?.data?.data?.adj) apply(error.data.data);
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || T.title}` : entry?.screen.name || T.title;
  if (data === null) return <SDLPageLoader />;

  const hasLines = lines.length > 0;
  const totalAmt = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);

  const lineColumns = [
    { field: "itemCode", header: "Item Code", style: { width: "120px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    {
      field: "lot",
      header: "Lot No",
      style: { width: "120px" },
      body: (l) => (
        <>
          {l.lot}
          {l.newLot && <span className="badge bg-info ms-1">New</span>}
        </>
      ),
    },
    { field: "bin", header: "Bin No", style: { width: "90px" } },
    {
      header: "Quantity",
      body: (l) => `${qty3(l.quantity)}${l.unit ? ` ${l.unit}` : ""}`,
      style: { width: "120px" },
      className: "text-end",
      alignHeader: "right",
    },
    {
      header: "Rate",
      body: (l) => amt2(l.rate),
      style: { width: "110px" },
      className: "text-end",
      alignHeader: "right",
    },
    { header: "Mfg Date", body: (l) => formatDashDate(l.mfgDate), style: { width: "115px" } },
    { header: "Exp Date", body: (l) => formatDashDate(l.expDate), style: { width: "115px" } },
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
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || T.title }]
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
            <h5 className="epp-mst-title">{taskMode ? T.details : T.title}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={adj?.tranId || ""}
                    options={data.adjs || []}
                    onChange={(next) => next && next !== adj?.tranId && load(next)}
                    placeholder={`Adjustments (${(data.adjs || []).length})`}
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
            <AdiListView onOpen={(id) => load(id)} canEdit={data.canEdit} type={type} />
          ) : (
            <>
              {adj && (
                <div className="epp-enq-info">
                  <span>
                    {T.no} <b>{adj.tranId}</b>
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
                  idPrefix="epp-adi"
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
                    {/* Cancel: back to an empty form for a new adjustment (as the old page). */}
                    <CancelButton onClick={startNew} disabled={saving || busy} />
                  </div>
                )}
              </form>

              {adj && (
                <>
                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-list-details" /> {T.details}
                      <span className="epp-mst-count">{lines.length}</span>
                    </h6>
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
                  <SDLDataTable
                    data={lines.map((l) => ({ ...l, key: `${l.itemCode}|${l.lot}|${l.bin}` }))}
                    columns={lineColumns}
                    dataKey="key"
                    paginator={false}
                    tableStyle={{ minWidth: "1000px" }}
                    emptyMessage={editable ? "No items yet. Add them with Add Item." : "No items."}
                  />
                  {hasLines && (
                    <div className="text-end small text-muted mt-2">
                      Value <b>{amt2(totalAmt)}</b>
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
                            `${T.title} ${adj.tranId}: ${lines.length} line(s). ${T.sendNote}`,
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

      {popup && adj && type === "R" && (
        <AdrLotsModal
          adj={adj}
          itemCode={popup.itemCode}
          itemLabel={popup.itemLabel}
          onClose={() => setPopup(null)}
          onSaved={(saved) => {
            setPopup(null);
            apply(saved);
          }}
        />
      )}
      {popup && adj && type !== "R" && (
        <AdiLotsModal
          adj={adj}
          itemCode={popup.itemCode}
          itemLabel={popup.itemLabel}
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

export default EppAdjIssue;
