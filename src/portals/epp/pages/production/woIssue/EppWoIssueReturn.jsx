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
  getWoReturn,
  getWoReturnMonth,
  getWoReturnOrder,
  getWoReturnSetup,
  saveWoReturn,
} from "../../../services/eppWoIssueReturnService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import WoIssueListView from "./WoIssueListView";
import WoReturnLots from "./WoReturnLots";
import { pickedOf, returnErrors, WI_STATUS_BADGE } from "./woIssueUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "./eppWoIssue.css";

const TITLE = "WO Issue Return";
const LOAD_FAILED = "Unable to load the issue return.";
const SAVE_FAILED = "Unable to save the return.";

/*
 * EPP > Production > Transaction > WO Issue Return (old work_order_issue_return.php): takes materials issued to a work order
 * back into stock. Choose the work order, enter the remark, tick the lots that came back and their quantities, Save, then
 * Send For Authorization. The picker opens a return of the year, the toggle shows a month's returns, Cancel goes back to an
 * empty form. Opened from its "mat_wo_ret" task it shows the return with Authorize / Reject.
 */
const EppWoIssueReturn = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [setup, setSetup] = useState(null); // { newDate, remarksMax, orders, returns } | { failed }
  const [rec, setRec] = useState(null); // the order / return open: { canEdit, order, ret, items }
  const [remarks, setRemarks] = useState("");
  const [picked, setPicked] = useState({}); // ticked lots: key -> quantity text
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(""); // "" | save | send
  const [view, setView] = useState("form"); // form | list
  const seq = useRef(0);

  // keepRemarks: another work order chosen on a new return
  const show = (res, keepRemarks = false) => {
    setRec(res);
    if (!keepRemarks) setRemarks(res.ret?.remarks || "");
    setPicked(pickedOf(res.items));
    setErrors({});
  };

  const open = async (call, keepRemarks = false) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await call(), LOAD_FAILED);
      if (mine !== seq.current) return;
      show(res, keepRemarks);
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
    (taskMode ? getWoReturn(task.tranCode, true) : getWoReturnSetup())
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

  const startNew = () => {
    seq.current++;
    setRec(null);
    setRemarks("");
    setPicked({});
    setErrors({});
    setBusy("");
    setLoading(false);
    setView("form");
  };

  const ret = rec?.ret || null;
  const items = rec?.items || [];
  const editable = !taskMode && (!rec || rec.canEdit);
  const locked = Boolean(busy);

  const setField = (name, value) => {
    if (name === "workOrder") {
      if (value && value !== rec?.order.workOrder) open(() => getWoReturnOrder(value), true);
      return;
    }
    setRemarks(value || "");
    setErrors((p) => ({ ...p, remarks: "" }));
  };

  const toggle = (lot, on) => {
    const next = { ...picked };
    if (on) next[lot.key] = "";
    else delete next[lot.key];
    setPicked(next);
    setErrors({});
  };

  const save = async (send) => {
    if (busy) return;
    const next = {};
    if (!rec) next.workOrder = "Please choose the work order.";
    if (!remarks.trim()) next.remarks = "Please enter the remark.";
    if (rec) Object.assign(next, returnErrors(items, picked));
    setErrors(next);
    if (Object.keys(next).length) {
      notifyError(Object.values(next)[0]);
      return;
    }
    if (send) {
      const yes = await confirmAction(
        "Send for authorization?",
        `Return ${ret.returnNo} of work order ${rec.order.workOrder} can't be changed after this.`,
      );
      if (!yes) return;
    }
    const mine = ++seq.current;
    setBusy(send ? "send" : "save");
    try {
      const res = await saveWoReturn({
        id: ret?.returnNo || "",
        workOrder: rec.order.workOrder,
        remarks: remarks.trim(),
        lots: Object.entries(picked).map(([key, quantity]) => ({ key, quantity: String(quantity).trim() })),
        ...(send ? { send: true } : {}),
      });
      const saved = ok(res, SAVE_FAILED);
      notifySuccess(res.message);
      if (mine !== seq.current) return;
      show(saved);
      getWoReturnSetup()
        .then((r) => setSetup(ok(r, LOAD_FAILED)))
        .catch(() => {}); // the picker only misses the latest return
      if (send) window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        notifyError(Object.values(fe)[0]);
      } else handleError(error, { context: TITLE, fallback: SAVE_FAILED });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  if (setup === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || TITLE;
  const pageTitle = taskMode ? `Authorize ${task.name || TITLE}` : screenName;
  const returns = setup.returns || [];
  // The open return's order, also when it is no longer on the list.
  const orders = setup.orders || [];
  const order = rec?.order;
  const orderOptions =
    order && !orders.some((o) => o.value === order.workOrder)
      ? [{ value: order.workOrder, label: `${order.workOrder} - ${order.itemName}` }, ...orders]
      : orders;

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

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            open(() => getWoReturn(task.tranCode, true));
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{taskMode ? "Return Details" : screenName}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={ret?.returnNo || ""}
                    options={returns}
                    onChange={(next) => next && next !== ret?.returnNo && open(() => getWoReturn(next))}
                    placeholder={`Returns (${returns.length})`}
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
            <WoIssueListView isReturn fetchMonth={getWoReturnMonth} onOpen={(id) => open(() => getWoReturn(id))} />
          ) : (
            <>
              {busy && <SDLPageLoader />}
              {rec && (
                <div className="epp-enq-info">
                  {ret && (
                    <span>
                      Return No <b>{ret.returnNo}</b>
                    </span>
                  )}
                  <span>
                    Item Code <b>{order.itemName}</b>
                  </span>
                  {ret && <Badge text={ret.statusText} className={WI_STATUS_BADGE[ret.status]} />}
                </div>
              )}
              <form className="epp-vnd-inline-form" onSubmit={(event) => event.preventDefault()}>
                <VendorGrid
                  fields={[
                    [
                      "workOrder",
                      "Work Order",
                      "select",
                      orderOptions,
                      true,
                      "col-lg-5 col-md-8",
                      { disabled: Boolean(ret) },
                    ],
                    ["date", "Date", "date", null, true, "col-lg-2 col-md-4", { disabled: true }],
                    ["remarks", "Remark", "text", null, true, "col-lg-5 col-md-12"],
                  ]}
                  values={{ workOrder: order?.workOrder || "", date: ret?.date || setup.newDate || "", remarks }}
                  setField={setField}
                  errors={errors}
                  disabled={setup.failed || !editable || locked}
                  sizes={{ remarks: setup.remarksMax }}
                  idPrefix="epp-wr"
                />
              </form>

              {rec && (
                <>
                  <div className="epp-enq-section">
                    <h6>
                      <i className="ti ti-list-details" /> Item Details
                      <span className="epp-mst-count">{items.length}</span>
                    </h6>
                  </div>
                  <WoReturnLots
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
                </>
              )}
              {!taskMode && (
                <div className="epp-vnd-form-actions">
                  {editable && (
                    <SaveButton
                      onClick={() => save(false)}
                      isSubmitting={busy === "save"}
                      disabled={setup.failed || locked}
                    >
                      {ret ? "Update" : "Save"}
                    </SaveButton>
                  )}
                  {editable && ret && (
                    <button type="button" className="btn btn-warning" disabled={locked} onClick={() => save(true)}>
                      <i className="ti ti-send me-1" />
                      Send For Authorization
                    </button>
                  )}
                  <CancelButton onClick={startNew} disabled={locked} />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppWoIssueReturn;
