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
import { getIndent, indentAction, saveIndent } from "../../../services/eppIndentService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import IndListView from "./IndListView";
import IndentLineModal from "./IndentLineModal";
import { IND_STATUS_BADGE } from "./indentUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const EMPTY = { indNo: "", itemSer: "", remarks: "" };

const headerOf = (indent) =>
  indent ? { indNo: indent.indNo, itemSer: indent.itemSer, remarks: indent.remarks } : EMPTY;

/*
 * EPP > Stores > Transaction > Indent (old indent.php). Opens on an empty header form: Date (today), Item Series,
 * Remark; saving gives the indent number. Then add the items (Indent Details popup: item, priority, quantity,
 * supplier, packing, required date, instruction, remark), change or delete them, and Send For Authorization
 * (the "indent" task). The picker at the top right opens an earlier indent of the year; the toggle beside it swaps
 * the form for a month's indents, and the list also shows below an open indent. Cancel goes back to an empty form.
 * Opened from the "indent" task (`task`): that indent, read-only, with Authorize / Reject.
 */
const EppIndent = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getIndent response | { failed }
  const [form, setForm] = useState(EMPTY);
  const [formErrors, setFormErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null); // { line|null }
  const [view, setView] = useState("form"); // form | list (a month's indents in place of the form)
  const seq = useRef(0);

  const failedData = { failed: true, itemSers: [], indents: [], indent: null, lines: [], sizes: {} };

  const apply = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setForm(headerOf(res.indent));
    setFormErrors({});
  };

  const load = async (ind = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getIndent(ind, taskMode), "Unable to load the indent.");
      if (mine !== seq.current) return;
      setData(res);
      setForm(headerOf(res.indent));
      setFormErrors({});
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "Indent", fallback: "Unable to load the indent." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getIndent(taskMode ? task.tranCode : "", taskMode)
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, "Unable to load the indent.");
        setData(loaded);
        setForm(headerOf(loaded.indent));
        setFormErrors({});
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "Indent", fallback: "Unable to load the indent." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.tranCode]);

  const indent = data?.indent || null;
  const lines = data?.lines || [];
  const editable = Boolean(data && data.canEdit && !data.failed && !taskMode && (!indent || indent.status === "N"));
  const remarksMax = data?.sizes?.remarks || 60;

  /* ---------- header ---------- */
  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value }));
    setFormErrors((p) => ({ ...p, [name]: "" }));
  };

  const saveHeader = async () => {
    const next = {};
    if (!form.itemSer) next.itemSer = "Please select the item series.";
    const remarks = form.remarks.trim();
    if (!remarks) next.remarks = "Please enter the remark.";
    else if (remarks.length > remarksMax) next.remarks = `Remark can be at most ${remarksMax} characters.`;
    setFormErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveIndent({ ...form, remarks });
      const saved = ok(res, "Unable to save the indent.");
      notifySuccess(res.message);
      apply(saved);
      // A new number goes into the picker.
      if (!form.indNo) load(saved.indent.indNo);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setFormErrors(fe);
      else handleError(error, { context: "Save indent", fallback: "Unable to save the indent." });
    } finally {
      setSaving(false);
    }
  };

  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, indent: null, lines: [] }));
    setForm(EMPTY);
    setFormErrors({});
  };

  /* ---------- delete line, send for authorization ---------- */
  const run = async (title, text, action, extra, confirmClass) => {
    const yes = await confirmAction(title, text, confirmClass ? { confirmButtonClass: confirmClass } : {});
    if (!yes) return;
    setBusy(true);
    try {
      const res = await indentAction(action, indent.indNo, extra);
      const next = ok(res, "Unable to save.");
      notifySuccess(res.message);
      if (action === "send") load(indent.indNo);
      else apply(next);
    } catch (error) {
      handleError(error, { context: "Indent", fallback: "Unable to save." });
      if (error?.data?.data?.indent) apply(error.data.data);
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = taskMode ? `Authorize ${task.name || "Indent"}` : entry?.screen.name || "Indent";
  if (data === null) return <SDLPageLoader />;

  const hasLines = lines.length > 0;

  const lineColumns = [
    { field: "itemCode", header: "Item Code", style: { width: "120px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    {
      header: "Quantity",
      body: (l) => `${l.quantity}${l.unit ? ` ${l.unit}` : ""}`,
      style: { width: "120px" },
      className: "text-end",
      alignHeader: "right",
    },
    { header: "Priority", body: (l) => l.priorityText || l.priority, style: { width: "110px" } },
    { header: "Required Date", body: (l) => formatDashDate(l.reqDate), style: { width: "125px" } },
    { header: "Supplier", body: (l) => l.suppName || l.suppCode, style: { width: "180px" } },
    { field: "instruction", header: "Instruction" },
    { field: "remarks", header: "Remark" },
    ...(editable
      ? [
          {
            header: "Action",
            style: { width: "110px" },
            body: (l) => (
              <div className="d-flex align-items-center gap-2">
                <EditButton ariaLabel="Change item" disabled={busy} onClick={() => setPopup({ line: l })} />
                <DeleteButton
                  ariaLabel="Delete item"
                  disabled={busy}
                  onClick={() => run("Delete item?", `${l.itemCode} - ${l.descr}`, "deleteLine", { id: l.id })}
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
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Indent" }]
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
            <h5 className="epp-mst-title">{taskMode ? "Indent Details" : "Indent"}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={indent?.indNo || ""}
                    options={data.indents || []}
                    onChange={(next) => next && next !== indent?.indNo && load(next)}
                    placeholder={`Indents (${(data.indents || []).length})`}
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
            <IndListView onOpen={(no) => load(no)} canEdit={data.canEdit} />
          ) : (
            <>
              {indent && (
                <div className="epp-enq-info">
                  <span>
                    Indent No <b>{indent.indNo}</b>
                  </span>
                  {indent.dept && (
                    <span>
                      Department <b>{indent.dept}</b>
                    </span>
                  )}
                  {indent.requestedBy && (
                    <span>
                      Requested By <b>{indent.requestedBy}</b>
                    </span>
                  )}
                  <Badge text={indent.statusText} className={IND_STATUS_BADGE[indent.status] || "bg-secondary"} />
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
                    ["dateShown", "Date", "text", null, false, "col-lg-2 col-md-4", { disabled: true }],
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
                  values={{ ...form, dateShown: formatDashDate(indent?.indDate || data.newDate || "") }}
                  setField={setField}
                  errors={formErrors}
                  disabled={!editable || saving}
                  sizes={{ remarks: remarksMax }}
                  idPrefix="epp-ind"
                />
                {editable && hasLines && (
                  <div className="form-text">Item series can't change once items are added.</div>
                )}
                {(editable || (indent && !taskMode)) && (
                  <div className="epp-vnd-form-actions">
                    {editable && (
                      <SaveButton onClick={saveHeader} isSubmitting={saving}>
                        {indent ? "Update" : "Save"}
                      </SaveButton>
                    )}
                    {/* Cancel: back to an empty form for a new indent (as the old page). */}
                    <CancelButton onClick={startNew} disabled={saving || busy} />
                  </div>
                )}
              </form>

              {indent && (
                <>
                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-list-details" /> Indent Details
                      <span className="epp-mst-count">{lines.length}</span>
                    </h6>
                    {editable && (
                      <button
                        type="button"
                        className="btn btn-sm btn-primary"
                        disabled={busy}
                        onClick={() => setPopup({ line: null })}
                      >
                        <i className="ti ti-circle-plus me-1" />
                        Add Item
                      </button>
                    )}
                  </div>
                  <SDLDataTable
                    data={lines}
                    columns={lineColumns}
                    dataKey="id"
                    paginator={false}
                    tableStyle={{ minWidth: "1000px" }}
                    emptyMessage={editable ? "No items yet. Add them with Add Item." : "No items."}
                  />

                  {editable && hasLines && (
                    <div className="epp-vnd-form-actions">
                      <button
                        type="button"
                        className="btn btn-warning"
                        disabled={busy}
                        onClick={() =>
                          run("Send for authorization?", `Indent ${indent.indNo}: ${lines.length} item(s).`, "send", {})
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

      {popup && indent && (
        <IndentLineModal
          indent={indent}
          line={popup.line}
          textMax={data.sizes?.lineText || 120}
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

export default EppIndent;
