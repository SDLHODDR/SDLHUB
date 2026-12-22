import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import { getPdc, getPdcTask, pdcAction, savePdc, sendPdcAuth } from "../../../services/eppAcctSetupService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "./SetupHeader";
import { isoText, todayIso, useEppContextVersion } from "./setupUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success", C: "bg-info", D: "bg-danger" };
const TEXT_FIELDS = ["BANK_NAME", "BRANCH_NAME", "ACCT_NO", "IFSC_NO", "REF_NO"];

/** A cheque's form: `cheque` null = new (bank details start from the customer's latest cheque). */
const PdcForm = ({ view, cheque, sizes, onSaved, onCancel }) => {
  const last = view.last || {};
  const [f, bindForm] = useCoaForm(
    cheque
      ? {
          ASON_DATE: cheque.date,
          BANK_NAME: cheque.bank,
          BRANCH_NAME: cheque.branch,
          ACCT_NO: cheque.acctNo,
          IFSC_NO: cheque.ifsc,
          REF_NO: cheque.chequeNo,
          SEC_FLAG: cheque.type,
        }
      : {
          ASON_DATE: todayIso(),
          BANK_NAME: last.bank || "",
          BRANCH_NAME: last.branch || "",
          ACCT_NO: last.acctNo || "",
          IFSC_NO: last.ifsc || "",
          REF_NO: "",
          SEC_FLAG: "",
        },
    (v) =>
      requireFields(v, {
        ASON_DATE: "Please select the date.",
        BANK_NAME: "Please enter the bank name.",
        BRANCH_NAME: "Please enter the branch name.",
        ACCT_NO: "Please enter the account no.",
        IFSC_NO: "Please enter the IFSC no.",
        REF_NO: "Please enter the cheque no.",
      }),
    "Save cheque",
  );
  const flag = (value) => (
    <div className="form-check">
      <input
        id={`epp-pdc-flag-${value}`}
        type="checkbox"
        className="form-check-input"
        checked={f.values.SEC_FLAG === value}
        onChange={(event) => f.setField("SEC_FLAG", event.target.checked ? value : "")}
        disabled={f.saving}
      />
      <label className="form-check-label" htmlFor={`epp-pdc-flag-${value}`}>
        {value === "Y" ? "Security Cheque" : "Written Cheque"}
      </label>
    </div>
  );

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => savePdc(cheque?.id || "", { ...values, CUST_CODE: view.cust }), onSaved);
      }}
    >
      <h6 className="mb-3">{cheque ? `Change cheque ${cheque.chequeNo}` : "New Cheque"}</h6>
      <VendorGrid
        idPrefix="epp-pdc"
        fields={[
          ["ASON_DATE", "Date", "date", null, true, "col-lg-3 col-md-6"],
          ["BANK_NAME", "Bank Name", "text", null, true, "col-lg-3 col-md-6"],
          ["BRANCH_NAME", "Branch Name", "text", null, true, "col-lg-3 col-md-6"],
          ["ACCT_NO", "Account No", "text", null, true, "col-lg-3 col-md-6"],
          ["IFSC_NO", "IFSC No", "text", null, true, "col-lg-3 col-md-6"],
          ["REF_NO", "Cheque No", "text", null, true, "col-lg-3 col-md-6"],
        ]}
        values={f.values}
        setField={f.setField}
        errors={f.errors}
        disabled={f.saving}
        sizes={Object.fromEntries(TEXT_FIELDS.map((name) => [name, sizes[name]]))}
      />
      <div className="d-flex flex-wrap gap-4 mt-3">
        {flag("Y")}
        {flag("W")}
      </div>
      {f.errors.SEC_FLAG && <div className="invalid-feedback d-block">{f.errors.SEC_FLAG}</div>}
      <div className="d-flex gap-2 justify-content-center mt-3">
        <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(cheque)} />
        {cheque && <CancelButton onClick={onCancel} disabled={f.saving} />}
      </div>
    </form>
  );
};

/** The customer's cheques at the site; `actions` null = read only. */
const ChequeTable = ({ view, actions }) => {
  const columns = [
    { field: "date", header: "Date", style: { width: "120px" }, body: (r) => isoText(r.date) },
    { field: "bank", header: "Bank Name" },
    { field: "branch", header: "Branch Name", body: (r) => r.branch || "-" },
    { field: "acctNo", header: "Account No", body: (r) => r.acctNo || "-" },
    { field: "ifsc", header: "IFSC No", body: (r) => r.ifsc || "-" },
    { field: "chequeNo", header: "Cheque No" },
    { field: "typeText", header: "Cheque Type", body: (r) => r.typeText || "-" },
    { field: "status", header: "Status", body: (r) => <Badge text={r.statusText} className={STATUS_BADGE[r.status] || "bg-secondary"} /> },
    ...(actions ? [{ header: "Action", style: { width: "130px" }, body: actions }] : []),
  ];
  return (
    <SDLDataTable
      data={view.cheques}
      columns={columns}
      dataKey="id"
      rows={25}
      tableStyle={{ minWidth: "1000px" }}
      emptyMessage="No cheques for this customer at this site yet."
    />
  );
};

/** Opened from the "pdc" task: the cheques awaiting authorization, with Authorize / Reject. */
const PdcTaskView = ({ entry, task, onTaskChange }) => {
  const [data, setData] = useState({ key: null, view: null });
  const key = `${task.id}/${task.status}`;

  useEffect(() => {
    let active = true;
    getPdcTask(task.id)
      .then((res) => active && setData({ key, view: ok(res, "Unable to load the cheques.").view }))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "PDC task", fallback: "Unable to load the cheques." });
        setData({ key, view: null });
      });
    return () => {
      active = false;
    };
  }, [task.id, key]);

  return (
    <>
      <SetupHeader entry={entry} title="PDC" />
      <EppTaskApproval task={task} onDecided={onTaskChange} />
      {data.key !== key ? (
        <SDLPageLoader />
      ) : (
        data.view && (
          <div className="card">
            <div className="card-body">
              <h5 className="mb-3">
                {data.view.custName || data.view.cust}
                <span className="text-muted fw-normal ms-2">
                  {data.view.cust} · {data.view.site}
                </span>
              </h5>
              <ChequeTable view={data.view} actions={null} />
            </div>
          </div>
        )
      )}
    </>
  );
};

/*
 * EPP > Accounts > Transaction Setup > PDC (old pdc.php): a customer's post-dated cheques at the
 * chosen site. Add cheques (bank details start from the latest one), then Send for Authorization;
 * the authorizer makes them Active from the "pdc" task. New cheques can be deleted, active ones
 * cancelled; changing one sends it for authorization again.
 */
const EppPdc = ({ entry, task, onTaskChange }) => {
  const version = useEppContextVersion();
  const [setup, setSetup] = useState({ version: -1, value: null }); // { site, customers, sizes }
  const [cust, setCust] = useState("");
  const [view, setView] = useState(null); // the customer's { cust, cheques, ... }
  const [editing, setEditing] = useState(null);
  const [busy, setBusy] = useState(null); // cheque id or "send"

  useEffect(() => {
    if (task) return undefined;
    let active = true;
    getPdc()
      .then((res) => active && setSetup({ version, value: ok(res, "Unable to load the customers.") }))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "PDC", fallback: "Unable to load the customers." });
        setSetup({ version, value: { site: "", customers: [], sizes: {}, failed: true } });
      });
    return () => {
      active = false;
    };
  }, [task, version]);

  // The site changed: start again (the customer may not be set up there).
  const [seenVersion, setSeenVersion] = useState(version);
  if (seenVersion !== version) {
    setSeenVersion(version);
    setCust("");
    setView(null);
    setEditing(null);
  }

  useEffect(() => {
    if (task || !cust) return undefined;
    let active = true;
    getPdc(cust)
      .then((res) => active && setView(ok(res, "Unable to load the cheques.").view))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "PDC", fallback: "Unable to load the cheques." });
        setCust("");
      });
    return () => {
      active = false;
    };
  }, [task, cust, version]);

  if (task) return <PdcTaskView entry={entry} task={task} onTaskChange={onTaskChange} />;
  if (setup.version !== version || !setup.value) return <SDLPageLoader />;
  const s = setup.value;
  const shown = cust && view?.cust === cust ? view : null;

  const act = async (row, action) => {
    const sure = await confirmAction(
      action === "delete" ? "Delete this cheque?" : "Cancel this cheque?",
      `${row.bank} · ${row.chequeNo}`,
      { confirmButtonClass: "btn-danger" },
    );
    if (!sure) return;
    setBusy(row.id);
    try {
      const res = await pdcAction(row.id, action);
      setView(ok(res, "Unable to save.").view);
      if (editing?.id === row.id) setEditing(null);
      notifySuccess(res.message || "Saved.");
    } catch (error) {
      handleError(error, { context: "PDC", fallback: "Unable to save." });
    } finally {
      setBusy(null);
    }
  };

  const send = async () => {
    if (!(await confirmAction("Send for authorization?", `${shown.newCount} new cheque(s) of ${shown.custName || shown.cust}`, { confirmButtonClass: "dreampos-btn-primary" })))
      return;
    setBusy("send");
    try {
      const res = await sendPdcAuth(shown.cust);
      setView(ok(res, "Unable to send.").view);
      setEditing(null);
      notifySuccess(res.message || "Sent.");
    } catch (error) {
      handleError(error, { context: "PDC", fallback: "Unable to send for authorization." });
    } finally {
      setBusy(null);
    }
  };

  const actions = (r) => (
    <div className="d-flex align-items-center gap-2">
      <SDLActionButtons
        row={r}
        align="start"
        actions={[
          { key: "edit", label: "Change this cheque", onClick: (row) => setEditing(row), show: (row) => ["N", "A", "D"].includes(row.status), disabled: () => busy !== null },
          { key: "delete", label: "Delete this cheque", onClick: (row) => act(row, "delete"), show: (row) => row.status === "N", loading: (row) => busy === row.id, disabled: () => busy !== null },
        ]}
      />
      {r.status === "A" && (
        <button
          type="button"
          className="btn btn-sm btn-outline-warning"
          title="Cancel this cheque"
          aria-label="Cancel this cheque"
          onClick={() => act(r, "cancel")}
          disabled={busy !== null}
        >
          <i className="ti ti-x" />
        </button>
      )}
    </div>
  );

  return (
    <>
      <SetupHeader entry={entry} title="PDC" />
      <div className="card">
        <div className="card-body">
          <div className="row g-3">
            <div className="col-lg-6">
              <label className="form-label">
                Customer Name<span className="text-danger ms-1">*</span>
              </label>
              <SDLReactSelect
                value={cust}
                options={s.customers}
                onChange={(value) => {
                  setCust(value || "");
                  setEditing(null);
                }}
                placeholder={s.customers.length ? "Select the customer" : `No customers are set up for PDC at ${s.site}`}
                isDisabled={s.failed || busy !== null}
                isClearable
              />
            </div>
          </div>
          {!cust && <p className="text-muted small mt-3 mb-0">Select a customer to enter or see their cheques at {s.site}.</p>}
          {cust && !shown && <SDLPageLoader />}
          {shown && (
            <div className="mt-4">
              <PdcForm
                key={`${shown.cust}/${editing?.id || "new"}/${shown.cheques.length}`}
                view={shown}
                cheque={editing}
                sizes={s.sizes || {}}
                onSaved={(saved) => {
                  setView(saved.view);
                  setEditing(null);
                }}
                onCancel={() => setEditing(null)}
              />
            </div>
          )}
        </div>
      </div>

      {shown && (
        <div className="card">
          <div className="card-body">
            <div className="epp-ts-toolbar">
              <h5 className="mb-0">
                Cheques ({shown.cheques.length})
                {shown.pending > 0 && <Badge text={`${shown.pending} awaiting authorization`} className="bg-warning ms-2" />}
              </h5>
              {shown.newCount > 0 && (
                <button type="button" className="btn btn-warning" onClick={send} disabled={busy !== null}>
                  {busy === "send" ? "Processing..." : `Send for Authorization (${shown.newCount})`}
                </button>
              )}
            </div>
            <ChequeTable view={shown} actions={actions} />
          </div>
        </div>
      )}
    </>
  );
};

export default EppPdc;
