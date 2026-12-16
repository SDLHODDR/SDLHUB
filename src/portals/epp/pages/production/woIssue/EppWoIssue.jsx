import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import {
  getWoIssue,
  getWoIssueMonth,
  getWoIssueSetup,
  getWoIssueTask,
  saveWoIssue,
} from "../../../services/eppWoIssueService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors, showDate } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import WoIssueListView from "./WoIssueListView";
import WoIssueLots from "./WoIssueLots";
import { dateError, fillQty, lotErrors, pickedOf, WI_STATUS_BADGE } from "./woIssueUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "./eppWoIssue.css";

const TITLE = "Work Order Issue";
const LOAD_FAILED = "Unable to load the work order issue.";

/*
 * EPP > Production > Transaction > Work Order Issue (old work_order_issue.php): issues the materials of one operation of a
 * released work order. Choose the work order and operation (the open "iss_wo" tasks), enter the date and remark, Get Data
 * shows each material's lots; tick lots, change the quantities, Save, then Send For Authorization. The picker opens an
 * issue of the year, the toggle shows a month's issues, Cancel goes back to an empty form.
 * Opened from a task: "iss_wo" works on that operation; "mat_wo" shows the issue with Authorize / Reject, and authorizing
 * needs the confirm date.
 */
const EppWoIssue = ({ entry, task, onTaskChange }) => {
  const deciding = task?.group === "mat_wo";
  const taskMode = Boolean(task);
  const [setup, setSetup] = useState(null); // the pickers (screen only) and the dates | { failed }
  const [rec, setRec] = useState(null); // the operation / issue open: { canEdit, taskId, order, issue, items }
  const [form, setForm] = useState({ date: "", remarks: "" });
  const [confDate, setConfDate] = useState("");
  const [picked, setPicked] = useState({}); // ticked lots: key -> quantity text
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(""); // "" | data | save | send
  const [view, setView] = useState("form"); // form | list
  const seq = useRef(0);

  const show = (res) => {
    setRec(res);
    setForm({ date: res.issue?.date || res.newDate || "", remarks: res.issue?.remarks || "" });
    setConfDate(res.issue?.confDate || "");
    setPicked(pickedOf(res.items));
    setErrors({});
  };

  const fetchTask = () => (deciding ? getWoIssue(task.tranCode, true) : getWoIssueTask(task.id));

  const open = async (call) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await call(), LOAD_FAILED);
      if (mine !== seq.current) return;
      show(res);
      setView("form");
    } catch (error) {
      if (mine === seq.current && !error?.cancelled) handleError(error, { context: TITLE, fallback: LOAD_FAILED });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    (taskMode ? fetchTask() : getWoIssueSetup())
      .then((res) => {
        if (mine !== seq.current) return;
        const loaded = ok(res, LOAD_FAILED);
        setSetup(loaded);
        if (taskMode) show(loaded);
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: LOAD_FAILED });
        setSetup({ failed: true });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.id]);

  // After a save: the new number in the picker, and the operation off the list once it is done.
  const refreshPickers = () => {
    if (taskMode) return;
    getWoIssueSetup()
      .then((res) => setSetup(ok(res, LOAD_FAILED)))
      .catch(() => {}); // the pickers only miss the latest issue
  };

  const startNew = () => {
    seq.current++;
    setRec(null);
    setForm({ date: "", remarks: "" });
    setPicked({});
    setErrors({});
    setBusy("");
    setLoading(false);
    setView("form");
  };

  const issue = rec?.issue || null;
  const items = rec?.items || null;
  const editable = Boolean(rec?.canEdit);
  const locked = Boolean(busy);

  /* ---------- form ---------- */
  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value || "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
    // Another date has other stock: Get Data again (the ticked quantities are kept).
    if (name === "date") setRec((p) => ({ ...p, items: null }));
  };

  const getData = async () => {
    const error = dateError(form.date, "issue date", setup);
    setErrors(error ? { date: error } : {});
    if (error || busy) return;
    const mine = ++seq.current;
    setBusy("data");
    try {
      const res = ok(await getWoIssueTask(rec.taskId, form.date), "Unable to load the lots.");
      if (mine !== seq.current) return;
      const keys = new Set((res.items || []).flatMap((m) => m.lots.map((l) => l.key)));
      setRec(res);
      setPicked((p) => Object.fromEntries(Object.entries(p).filter(([key]) => keys.has(key))));
    } catch (err) {
      if (mine !== seq.current || err?.cancelled) return;
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(err, { context: TITLE, fallback: "Unable to load the lots." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const toggle = (item, lot, on) => {
    const next = { ...picked };
    if (on) next[lot.key] = fillQty(item, lot, picked);
    else delete next[lot.key];
    setPicked(next);
    setErrors({});
  };

  const save = async (send) => {
    if (busy) return;
    const next = {};
    const dErr = dateError(form.date, "issue date", setup);
    if (dErr) next.date = dErr;
    const remarks = form.remarks.trim();
    if (!remarks) next.remarks = "Please enter the remarks.";
    Object.assign(next, lotErrors(items, picked));
    setErrors(next);
    if (Object.keys(next).length) {
      notifyError(Object.values(next)[0]);
      return;
    }
    if (send) {
      const yes = await confirmAction(
        "Send for authorization?",
        `Issue ${issue.issueNo}: ${rec.order.workOrder}, operation ${rec.order.operation}. The stock is allocated now.`,
      );
      if (!yes) return;
    }
    const mine = ++seq.current;
    setBusy(send ? "send" : "save");
    try {
      const res = await saveWoIssue({
        taskId: rec.taskId,
        date: form.date,
        remarks,
        lots: Object.entries(picked).map(([key, quantity]) => ({ key, quantity: String(quantity).trim() })),
        ...(send ? { send: true } : {}),
      });
      const saved = ok(res, "Unable to save the issue.");
      notifySuccess(res.message);
      if (mine !== seq.current) return;
      show(saved);
      refreshPickers();
      if (send) window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        notifyError(Object.values(fe)[0]);
      } else handleError(error, { context: TITLE, fallback: "Unable to save the issue." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  /* ---------- authorize ---------- */
  const authorizeExtra = () => {
    const error =
      dateError(confDate, "confirm date", setup) ||
      (confDate < issue.date ? "The confirm date can't be before the issue date." : "");
    setErrors(error ? { confDate: error } : {});
    if (error) {
      notifyError(error);
      return null;
    }
    return { confDate };
  };

  if (setup === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const pageTitle = deciding ? `Authorize ${task.name || TITLE}` : taskMode ? task.name || TITLE : screenName;
  const canDecide = Boolean(deciding && task.canDecide && issue?.status === "T");
  const pending = setup.pending || [];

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
                  { text: entry?.module.name || "Production" },
                  { text: entry?.menu.name || "Transaction" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {deciding && (
        <EppTaskApproval
          task={task}
          getExtra={authorizeExtra}
          onDecided={(next) => {
            onTaskChange?.(next);
            open(fetchTask);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{deciding ? "Issue Details" : screenName}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={issue?.issueNo || ""}
                    options={setup.issues || []}
                    onChange={(next) => next && next !== issue?.issueNo && open(() => getWoIssue(next))}
                    placeholder={`Issues (${(setup.issues || []).length})`}
                    isClearable={false}
                    isDisabled={setup.failed || loading || locked}
                  />
                </div>
                <EppViewToggle
                  view={view === "list" ? "table" : "form"}
                  onToggle={() => (view === "list" ? startNew() : setView("list"))}
                  disabled={setup.failed || loading || locked}
                />
              </div>
            )}
          </div>

          {loading ? (
            <SDLPageLoader />
          ) : view === "list" && !taskMode ? (
            <WoIssueListView fetchMonth={getWoIssueMonth} onOpen={(id) => open(() => getWoIssue(id))} />
          ) : (
            <>
              {busy && <SDLPageLoader />}
              {!taskMode && !rec && (
                <>
                  <VendorGrid
                    fields={[
                      ["taskId", "Work Order - Operation to issue", "select", pending, true, "col-lg-8 col-md-12"],
                    ]}
                    values={{ taskId: "" }}
                    setField={(_, value) => value && open(() => getWoIssueTask(value))}
                    errors={{}}
                    disabled={setup.failed || locked}
                    idPrefix="epp-wi"
                  />
                  {!setup.failed && pending.length === 0 && (
                    <div className="form-text">No work order operations are waiting for you to issue.</div>
                  )}
                </>
              )}

              {rec && (
                <>
                  <div className="epp-enq-info">
                    {issue && (
                      <span>
                        Issue No <b>{issue.issueNo}</b>
                      </span>
                    )}
                    <span>
                      Work Order <b>{rec.order.workOrder}</b>
                    </span>
                    <span>
                      Item Code <b>{rec.order.itemName}</b>
                    </span>
                    <span>
                      Operation <b>{rec.order.operation}</b>
                    </span>
                    {issue?.status === "A" && issue.confDate && (
                      <span>
                        Confirm Date <b>{showDate(issue.confDate)}</b>
                      </span>
                    )}
                    {issue && <Badge text={issue.statusText} className={WI_STATUS_BADGE[issue.status]} />}
                    {issue?.adhoc && <Badge text="Adhoc Request Material" className="bg-danger" />}
                  </div>

                  {!issue && !editable ? (
                    <div className="text-center text-muted py-4">
                      {rec.taskOpen
                        ? "You can't issue the materials of this operation."
                        : "The materials of this operation are issued."}
                    </div>
                  ) : (
                    <form
                      className="epp-vnd-inline-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        if (editable && !items) getData();
                      }}
                    >
                      <VendorGrid
                        fields={[
                          ["date", "Issue Date", "date", null, true, "col-lg-3 col-md-6"],
                          ["remarks", "Remarks", "text", null, true, "col-lg-6 col-md-6"],
                        ]}
                        values={form}
                        setField={setField}
                        errors={errors}
                        disabled={!editable || locked}
                        sizes={{ remarks: setup.remarksMax }}
                        idPrefix="epp-wi"
                      />
                      {canDecide && (
                        <div className="mt-3">
                          <VendorGrid
                            fields={[["confDate", "Confirm Date", "date", null, true, "col-lg-3 col-md-6"]]}
                            values={{ confDate }}
                            setField={(_, value) => {
                              setConfDate(value || "");
                              setErrors({});
                            }}
                            errors={errors}
                            idPrefix="epp-wi"
                          />
                        </div>
                      )}
                      {editable && !items && (
                        <div className="epp-vnd-form-actions">
                          <button type="submit" className="btn btn-primary" disabled={locked}>
                            <i className="ti ti-list-search me-1" />
                            Get Data
                          </button>
                          {!taskMode && <CancelButton onClick={startNew} disabled={locked} />}
                        </div>
                      )}
                    </form>
                  )}

                  {items && (
                    <>
                      <div className="epp-enq-section">
                        <h6>
                          <i className="ti ti-list-details" /> Materials
                          <span className="epp-mst-count">{items.length}</span>
                        </h6>
                      </div>
                      <WoIssueLots
                        items={items}
                        picked={picked}
                        errors={errors}
                        editable={editable}
                        disabled={locked}
                        onToggle={toggle}
                        onQty={(lot, value) => {
                          setPicked((p) => ({ ...p, [lot.key]: value }));
                          setErrors({});
                        }}
                      />
                      {errors.lots && <div className="invalid-feedback d-block text-center">{errors.lots}</div>}
                      {(editable || !taskMode) && (
                        <div className="epp-vnd-form-actions">
                          {editable && (
                            <SaveButton onClick={() => save(false)} isSubmitting={busy === "save"} disabled={locked}>
                              {issue ? "Update" : "Save"}
                            </SaveButton>
                          )}
                          {editable && issue && (
                            <button
                              type="button"
                              className="btn btn-warning"
                              disabled={locked}
                              onClick={() => save(true)}
                            >
                              <i className="ti ti-send me-1" />
                              Send For Authorization
                            </button>
                          )}
                          {!taskMode && <CancelButton onClick={startNew} disabled={locked} />}
                        </div>
                      )}
                    </>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppWoIssue;
