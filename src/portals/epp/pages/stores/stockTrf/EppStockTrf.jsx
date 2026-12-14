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
import { getStockTrf, saveStockTrf, stockTrfAction } from "../../../services/eppStockTrfService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import StfListView from "./StfListView";
import StfLotsModal from "./StfLotsModal";
import { ADI_STATUS_BADGE, amt2, qty3 } from "../adjIssue/adjIssueUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const EMPTY = { tranId: "", tranDate: "", siteTo: "", remarks: "" };

const TITLE = "Stock Transfer - Site";
const DETAILS = "Item Details";
const withName = (code, name) => (code ? `${code}${name ? ` - ${name}` : ""}` : "");

const headerOf = (adj, newDate = "") =>
  adj
    ? { tranId: adj.tranId, tranDate: adj.tranDate, siteTo: adj.siteTo, remarks: adj.remarks }
    : { ...EMPTY, tranDate: newDate };

/*
 * EPP > Stores > Transaction > Stock Transfer - Site (old stock_transfer_site.php). Opens on an empty header form: Date
 * (today), Site From (the chosen site), Site To (sites set up in Stock Transfer Control: their payment / receipt
 * accounts fill in), Remarks; saving gives the number. Then Add Item: pick the item and tick its lots / bins with stock
 * on the date, with the quantity and the bin it goes to (edit opens the item's lots again; delete takes a line out).
 * Send For Authorization allocates the stock and raises the "stock_transfer" task; authorizing moves it to the site to
 * and posts the accounts, rejecting releases it. The picker at the top right opens an earlier transfer of the year; the
 * toggle beside it swaps the form for a month's transfers. Cancel goes back to an empty form.
 * Opened from the "stock_transfer" task (`task`): that transfer, read-only, with Authorize / Reject.
 */
const EppStockTrf = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getStockTrf response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [formErrors, setFormErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null); // { itemCode, itemLabel } ("" = add)
  const [view, setView] = useState("form"); // form | list (a month's transfers in place of the form)
  const seq = useRef(0);

  const failedData = { failed: true, targets: [], adjs: [], adj: null, lines: [], sizes: {} };

  const apply = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(headerOf(res.adj));
    setFormErrors({});
  };

  const load = async (id = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getStockTrf(id, taskMode), "Unable to load the stock transfer.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.adj, res.newDate));
      setFormErrors({});
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the stock transfer." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getStockTrf(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the stock transfer.");
        setData(loaded);
        setForm(headerOf(loaded.adj, loaded.newDate));
        setFormErrors({});
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the stock transfer." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const adj = data?.adj || null;
  const lines = data?.lines || [];
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!adj || adj.status === "N"));
  const remarksMax = data?.sizes?.remarks || 60;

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
    if (!form.siteTo) next.siteTo = "Please select the site to.";
    const remarks = form.remarks.trim();
    if (!remarks) next.remarks = "Please enter the remarks.";
    else if (remarks.length > remarksMax) next.remarks = `Remarks can be at most ${remarksMax} characters.`;
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveStockTrf({ ...form, remarks });
      const saved = ok(res, "Unable to save the stock transfer.");
      notifySuccess(res.message);
      apply(saved);
      // A new number goes into the picker.
      if (!form.tranId) load(saved.adj.tranId);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: `Save ${TITLE}`, fallback: "Unable to save the stock transfer." });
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
      const res = await stockTrfAction(action, adj.tranId, extra);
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

  const pageTitle = taskMode ? `Authorize ${task.name || TITLE}` : entry?.screen.name || TITLE;
  if (data === null) return <SDLPageLoader />;

  const hasLines = lines.length > 0;
  const totalAmt = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  // The accounts shown: the chosen site to's (Stock Transfer Control) while New, else the saved ones.
  const target = (data.targets || []).find((t) => t.value === form.siteTo);
  const accts = target && editable ? target : adj || {};
  const siteToOptions =
    adj && !(data.targets || []).some((t) => t.value === adj.siteTo)
      ? [...(data.targets || []), { value: adj.siteTo, label: adj.siteTo }]
      : data.targets || [];
  const headerValues = {
    ...form,
    siteFrom: adj?.site || data.site || "",
    acctFrom: withName(accts.acctFrom, accts.acctFromName),
    cctrFrom: withName(accts.cctrFrom, accts.cctrFromName),
    acctTo: withName(accts.acctTo, accts.acctToName),
    cctrTo: withName(accts.cctrTo, accts.cctrToName),
    amount: amt2(adj?.amount || 0),
  };
  const num = (header, body, width = "110px", extra = {}) => ({
    header,
    body,
    style: { width },
    className: "text-end",
    alignHeader: "right",
    ...extra,
  });

  const lineColumns = [
    { header: "#", body: (_l, o) => o.rowIndex + 1, style: { width: "50px" } },
    { field: "itemCode", header: "Item Code", style: { width: "120px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    { field: "lot", header: "Lot No", style: { width: "120px" } },
    { field: "bin", header: "Bin No", style: { width: "90px" } },
    { field: "binTo", header: "Bin No To", style: { width: "100px" } },
    num("Rate", (l) => amt2(l.rate), "100px"),
    { field: "unit", header: "Unit", style: { width: "70px" } },
    num("Quantity", (l) => qty3(l.quantity)),
    num("Amount", (l) => amt2(l.amount), "120px"),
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
                      lineId: l.id,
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
                    placeholder={`Transfers (${(data.adjs || []).length})`}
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
            <StfListView onOpen={(id) => load(id)} canEdit={data.canEdit} />
          ) : (
            <>
              {adj && (
                <div className="epp-enq-info">
                  <span>
                    Transfer No <b>{adj.tranId}</b>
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
                    ["tranDate", "Date", "date", null, true, "col-lg-3 col-md-4", { disabled: hasLines }],
                    ["siteFrom", "Site Code From", "text", null, false, "col-lg-3 col-md-4", { disabled: true }],
                    [
                      "siteTo",
                      "Site Code To",
                      "select",
                      siteToOptions,
                      true,
                      "col-lg-3 col-md-4",
                      { disabled: hasLines },
                    ],
                    ["acctFrom", "A/c Code From", "text", null, false, "col-lg-3 col-md-6", { disabled: true }],
                    ["cctrFrom", "Cost Centre From", "text", null, false, "col-lg-3 col-md-6", { disabled: true }],
                    ["acctTo", "A/c Code To", "text", null, false, "col-lg-3 col-md-6", { disabled: true }],
                    ["cctrTo", "Cost Centre To", "text", null, false, "col-lg-3 col-md-6", { disabled: true }],
                    ["remarks", "Remarks", "text", null, true, "col-lg-9 col-md-8"],
                    ["amount", "Amount", "text", null, false, "col-lg-3 col-md-4", { disabled: true }],
                  ]}
                  values={headerValues}
                  setField={setField}
                  errors={formErrors}
                  disabled={!editable || saving}
                  sizes={{ remarks: remarksMax }}
                  idPrefix="epp-stf"
                />
                {editable && !data.failed && !(data.targets || []).length && (
                  <div className="form-text text-danger">
                    No site to is set up for {data.site} in Stock Transfer Control. Please add it there first.
                  </div>
                )}
                {editable && hasLines && (
                  <div className="form-text">
                    Date and site to can't change once items are added (the lots' stock is of that date).
                  </div>
                )}
                {(editable || (adj && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton onClick={saveHeader} isSubmitting={saving}>
                        {adj ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {/* Cancel: back to an empty form for a new transfer (as the old page). */}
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
                    data={lines}
                    columns={lineColumns}
                    dataKey="id"
                    paginator={false}
                    tableStyle={{ minWidth: "1000px" }}
                    emptyMessage={editable ? "No items yet. Add them with Add Item." : "No items."}
                  />
                  {hasLines && (
                    <div className="text-end small text-muted mt-2">
                      Total Amount <b>{amt2(totalAmt)}</b>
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
                            `${TITLE} ${adj.tranId} to ${adj.siteTo}: ${lines.length} line(s). Their stock is allocated now; it moves to ${adj.siteTo} when authorized.`,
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
        <StfLotsModal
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

export default EppStockTrf;
