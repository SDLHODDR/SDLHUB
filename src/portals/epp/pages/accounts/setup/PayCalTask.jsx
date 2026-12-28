import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import Badge from "../../../../../shared/components/Badge";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction } from "../../../../../shared/services/alertService";
import EppFilePicker from "../../../components/common/EppFilePicker";
import VendorGrid from "../../vendor/common/VendorGrid";
import { closePayCalTask, getPayCalTask, openPayCalDoc } from "../../../services/eppAcctSetupService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import { formatMoney } from "../../../utils/eppFormat";
import { isoText, todayIso } from "./setupUtils";
import SetupHeader from "./SetupHeader";

const ITEM_BADGE = { O: "bg-warning", P: "bg-info", C: "bg-success" };

const Fact = ({ label, children }) => (
  <div className="col-lg-3 col-md-4 col-sm-6">
    <div className="text-muted small">{label}</div>
    <div className="fw-semibold">{children || "-"}</div>
  </div>
);

/** Opens a due item's document. */
const openDoc = (itemId) =>
  openPayCalDoc(itemId).catch((error) => handleError(error, { context: "Document", fallback: "Unable to open the document." }));

/** What was entered for the due item so far. */
const ItemFacts = ({ item }) => (
  <div className="row g-3 mt-1">
    <Fact label="Reference No">{item.refNo}</Fact>
    <Fact label="Reference Date">{isoText(item.refDate)}</Fact>
    <Fact label="Amount">{item.amount !== "" ? formatMoney(item.amount) : ""}</Fact>
    <Fact label="Remarks">{item.remarks}</Fact>
    {item.payNo && <Fact label="Payment No">{item.payNo}</Fact>}
    {item.payDate && <Fact label="Payment Date">{isoText(item.payDate)}</Fact>}
    {item.hasDoc && (
      <Fact label="Document">
        <button type="button" className="btn btn-link p-0" onClick={() => openDoc(item.id)}>
          <i className="ti ti-file-text me-1" />
          View
        </button>
      </Fact>
    )}
  </div>
);

/** The close form of a "pay_cal" task (reference, amount, remarks, document) or a "pay_cal_payment" one (payment). */
const CloseForm = ({ data, onDone }) => {
  const isPayment = data.task.group === "pay_cal_payment";
  const payType = data.entry.type === "P";
  const [doc, setDoc] = useState([]);
  const [docError, setDocError] = useState("");
  const validate = (v) =>
    isPayment
      ? requireFields(v, { TRAN_DATE: "Please select the payment date.", TRAN_ID: "Please enter the payment no." })
      : {
          ...requireFields(v, {
            REF_DATE: "Please select the reference date.",
            REF_NO: "Please enter the reference no.",
            REMARKS: "Please enter the remarks.",
            ...(payType ? { AMOUNT: "Please enter the amount." } : {}),
          }),
          ...(v.AMOUNT && !/^\d+(\.\d{1,2})?$/.test(String(v.AMOUNT).trim()) ? { AMOUNT: "Amount can have up to 2 decimals." } : {}),
        };
  const [f, bindForm] = useCoaForm(
    isPayment ? { TRAN_DATE: todayIso(), TRAN_ID: "" } : { REF_DATE: todayIso(), REF_NO: "", AMOUNT: "", REMARKS: "" },
    validate,
    "Close task",
  );

  // Errors show inline first; only a complete form asks for confirmation.
  const run = async (action) => {
    if (f.saving) return;
    if (Object.keys(validate(f.values)).length) {
      f.save(() => null, () => {});
      return;
    }
    const question = action === "forward" ? "Forward for payment?" : "Close task?";
    if (!(await confirmAction(question, data.entry.title, { confirmButtonClass: "dreampos-btn-primary" }))) return;
    f.save((values) => closePayCalTask(data.task.id, { action, ...values }, doc[0] || null), onDone);
  };

  return (
    <form
      ref={bindForm}
      noValidate
      className="mt-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(isPayment ? "pay" : "close");
      }}
    >
      <h6 className="mb-3">{isPayment ? "Payment" : "Close the task"}</h6>
      <VendorGrid
        idPrefix="epp-pcal-task"
        fields={
          isPayment
            ? [
                ["TRAN_DATE", "Payment Date", "date", null, true, "col-lg-3 col-md-6"],
                ["TRAN_ID", "Payment No", "text", null, true, "col-lg-3 col-md-6"],
              ]
            : [
                ["REF_DATE", "Reference Date", "date", null, true, "col-lg-3 col-md-6"],
                ["REF_NO", "Reference No", "text", null, true, "col-lg-3 col-md-6"],
                ["AMOUNT", "Amount", "number", null, payType, "col-lg-3 col-md-6"],
                ["REMARKS", "Remarks", "text", null, true, "col-lg-3 col-md-6"],
              ]
        }
        values={f.values}
        setField={f.setField}
        errors={f.errors}
        disabled={f.saving}
        sizes={isPayment ? { TRAN_ID: 10 } : { REF_NO: 50, AMOUNT: 16, REMARKS: 500 }}
      />
      {!isPayment && (
        <div className="row mt-3">
          <div className="col-lg-6">
            <EppFilePicker
              label="Document"
              files={doc}
              onChange={(files) => {
                setDoc(files);
                setDocError("");
              }}
              max={1}
              error={docError || f.errors.DOC}
              onReject={setDocError}
              disabled={f.saving}
            />
          </div>
        </div>
      )}
      <div className="d-flex gap-2 justify-content-center mt-3">
        <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving}>
          Close Task
        </SaveButton>
        {!isPayment && payType && (
          <button type="button" className="btn btn-warning" onClick={() => run("forward")} disabled={f.saving}>
            Forward for Payment
          </button>
        )}
      </div>
    </form>
  );
};

/*
 * A Statutory Calendar task (the daily job raises "pay_cal" for the due item; forwarding raises
 * "pay_cal_payment"): the entry and the due item, and the form to close it.
 */
const PayCalTask = ({ entry, title, task, onTaskChange }) => {
  const [data, setData] = useState({ id: null, value: null });

  useEffect(() => {
    let active = true;
    getPayCalTask(task.id)
      .then((res) => active && setData({ id: task.id, value: ok(res, "Unable to load the task.") }))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Statutory Calendar task", fallback: "Unable to load the task." });
        setData({ id: task.id, value: null });
      });
    return () => {
      active = false;
    };
  }, [task.id]);

  const header = (meta) => <SetupHeader entry={entry} title={title} meta={meta} />;
  if (data.id !== task.id)
    return (
      <>
        {header()}
        <SDLPageLoader />
      </>
    );
  const v = data.value;
  if (!v)
    return (
      <>
        {header()}
        <div className="card">
          <div className="card-body text-center text-muted py-5">This task can't be opened.</div>
        </div>
      </>
    );

  const t = v.task;
  const isOpen = t.status === "O";
  const isPayment = t.group === "pay_cal_payment";

  return (
    <>
      {header(
        <>
          <Badge text={isOpen ? "Open" : "Closed"} className={isOpen ? "bg-warning" : "bg-success"} />
          <span className="text-muted small">
            {v.entry.title} · {isPayment ? "Statutory Payment" : "Statutory Calendar"}
            {t.createdOn && <> · raised on {t.createdOn}</>}
            {!isOpen && t.authByName && <> · closed by {t.authByName}{t.authOn && <> on {t.authOn}</>}</>}
          </span>
        </>,
      )}
      <div className="card">
        <div className="card-body">
          <div className="row g-3">
            <Fact label="Due Date">{isoText(v.item.due)}</Fact>
            <Fact label="Site">{v.entry.site}</Fact>
            <Fact label="Type">{v.entry.typeLabel}</Fact>
            <Fact label="Frequency">{v.entry.freq}</Fact>
            <Fact label="Category">{v.entry.group}</Fact>
            <Fact label="Status">
              <Badge text={v.item.statusText} className={ITEM_BADGE[v.item.status] || "bg-secondary"} />
            </Fact>
            <div className="col-12">
              <div className="text-muted small">Description</div>
              <div>{v.entry.descr || "-"}</div>
            </div>
          </div>
          {(isPayment || !isOpen) && <ItemFacts item={v.item} />}
          {isOpen && t.canDecide ? (
            <CloseForm
              key={`${t.id}/${t.status}`}
              data={v}
              onDone={(saved) => {
                setData({ id: task.id, value: saved });
                onTaskChange?.({ ...task, ...saved.task });
              }}
            />
          ) : (
            isOpen && <p className="text-muted small mt-4 mb-0">You can't close this task.</p>
          )}
        </div>
      </div>
    </>
  );
};

export default PayCalTask;
