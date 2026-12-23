import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import EppModal from "../../../components/common/EppModal";
import EppAddButton from "../../../components/common/EppAddButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { deleteAcctInst, getAcctInst, getAcctInstOptions, saveAcctInst } from "../../../services/eppAcctSetupService";
import { ok } from "../../outward/outwardUtils";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "./SetupHeader";
import { codeText, pickable } from "./setupUtils";
import "../accounts.css";

const EMPTY_FILTER = { site: "", series: "", tranRef: "", ordType: "" };
const ACTION_TEXT = { D: "Debit", C: "Credit" };
const STATUS = { A: ["Active", "bg-success"], N: ["Inactive", "bg-secondary"] };

/** Add / change one parameter's account. `row` null = new (for the searched site / series / reference / order type). */
const InstModal = ({ filter, row, rows, options, accounts, onClose, onSaved }) => {
  const [f, bindForm] = useCoaForm(
    {
      PARAM_ID: row?.param || "",
      ACCT_CODE: row?.acct || "",
      ACTION: row?.action || "",
      STATUS: row?.status || "A",
    },
    (v) =>
      requireFields(v, {
        PARAM_ID: "Please select the parameter ID.",
        ACCT_CODE: "Please select the account.",
        ACTION: "Please select debit or credit.",
        STATUS: "Please select the status.",
      }),
    "Save account instruction",
  );
  // Parameters free for this row's order type (its own one stays).
  const ordType = row ? row.ordType : filter.ordType;
  const used = new Set(rows.filter((r) => r.ordType === ordType && r.id !== row?.id).map((r) => r.param));
  const params = options.params.filter((p) => !used.has(p.value) || p.value === row?.param);
  const submit = () => f.save((values) => saveAcctInst(filter, row?.id || "", values), onSaved);

  return (
    <EppModal
      title={row ? `Change ${row.param}` : "Add Parameter"}
      subtitle={`${filter.site} / ${filter.series} / ${filter.tranRef}${ordType ? ` / ${ordType}` : ""}`}
      size="lg"
      busy={f.saving}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(row)} />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <VendorGrid
          idPrefix="epp-aci"
          fields={[
            ["PARAM_ID", "Parameter ID", "select", params, true, "col-sm-6"],
            ["ACCT_CODE", "A/C Code", "select", pickable(accounts, f.values.ACCT_CODE), true, "col-sm-6"],
            ["ACTION", "Action", "select", options.actions, true, "col-sm-6"],
            ["STATUS", "Status", "select", options.statuses, true, "col-sm-6"],
          ]}
          values={f.values}
          setField={f.setField}
          errors={f.errors}
          disabled={f.saving}
        />
      </div>
    </EppModal>
  );
};

/*
 * EPP > Accounts > Transaction Setup > A/c Instruction (old acct_inst.php): pick the site, item
 * series, transaction reference and (optional) order type; Get Data lists the account each posting
 * parameter goes to. Add, change or delete parameters there.
 */
const EppAcctInst = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { options, accounts }
  const [form, setForm] = useState(EMPTY_FILTER);
  const [errors, setErrors] = useState({});
  const [formEl, bindForm] = useState(null);
  const [result, setResult] = useState(null); // { filter, rows, accounts }
  const [loading, setLoading] = useState(false);
  const [modal, setModal] = useState(null); // { row } (row null = new)
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    let active = true;
    getAcctInstOptions()
      .then((res) => active && setSetup(ok(res, "Unable to load the lists.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "A/c Instruction", fallback: "Unable to load the lists." });
        setSetup({ options: { sites: [], series: [], tranRefs: [], ordTypes: [], params: [], actions: [], statuses: [] }, accounts: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  if (!setup) return <SDLPageLoader />;
  const { options } = setup;

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleGet = async () => {
    const next = requireFields(form, {
      site: "Please select the site.",
      series: "Please select the item series.",
      tranRef: "Please select the transaction reference.",
    });
    setErrors(next);
    if (Object.keys(next).length) {
      setTimeout(() => focusFirstInvalid(formEl), 0);
      return;
    }
    setLoading(true);
    try {
      setResult(ok(await getAcctInst(form), "Unable to load the account instructions."));
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        setTimeout(() => focusFirstInvalid(formEl), 0);
      } else handleError(error, { context: "A/c Instruction", fallback: "Unable to load the account instructions." });
    } finally {
      setLoading(false);
    }
  };

  const handleCancel = () => {
    setForm(EMPTY_FILTER);
    setErrors({});
    setResult(null);
  };

  const remove = async (row) => {
    const sure = await confirmAction("Delete this parameter?", `${row.param} - ${codeText(row.acct, row.acctDescr)}`, {
      confirmButtonClass: "btn-danger",
    });
    if (!sure) return;
    setBusyId(row.id);
    try {
      const res = await deleteAcctInst(result.filter, row.id);
      setResult(ok(res, "Unable to delete."));
      notifySuccess(res.message || "Deleted.");
    } catch (error) {
      handleError(error, { context: "Delete account instruction", fallback: "Unable to delete." });
    } finally {
      setBusyId(null);
    }
  };

  const columns = [
    { header: "No", style: { width: "60px" }, body: (_r, { rowIndex }) => rowIndex + 1 },
    { field: "ordType", header: "Order Type", body: (r) => (r.ordType ? codeText(r.ordType, r.ordTypeDescr) : "-") },
    { field: "param", header: "Param ID", style: { width: "100px" } },
    {
      field: "acctDescr",
      header: "Description",
      body: (r) => (
        <>
          {r.acctDescr || "-"}
          {!r.acctActive && r.acct && <Badge text="Account inactive" className="bg-secondary ms-2" />}
        </>
      ),
    },
    { field: "acct", header: "Account Code", style: { width: "130px" } },
    { field: "action", header: "Action", style: { width: "100px" }, body: (r) => ACTION_TEXT[r.action] || r.action || "-" },
    {
      field: "status",
      header: "Status",
      style: { width: "110px" },
      body: (r) => <Badge text={STATUS[r.status]?.[0] || r.status || "-"} className={STATUS[r.status]?.[1] || "bg-secondary"} />,
    },
    {
      header: "Action",
      style: { width: "110px" },
      body: (r) => (
        <SDLActionButtons
          row={r}
          actions={[
            { key: "edit", label: "Change this parameter", onClick: (row) => setModal({ row }), disabled: () => busyId !== null },
            { key: "delete", label: "Delete this parameter", onClick: remove, loading: (row) => busyId === row.id, disabled: () => busyId !== null },
          ]}
        />
      ),
    },
  ];

  const searchField = (name, label, list, required) => (
    <div className="col-lg-3 col-md-6" key={name}>
      <VendorGrid
        idPrefix="epp-aci-f"
        fields={[[name, label, "select", list, required, "col-12"]]}
        values={form}
        setField={setField}
        errors={errors}
        disabled={loading}
      />
    </div>
  );

  return (
    <>
      <SetupHeader entry={entry} title="A/c Instruction" />
      <div className="card">
        <div className="card-body">
          <form
            ref={bindForm}
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              handleGet();
            }}
          >
            <div className="row g-3">
              {searchField("site", "Site Code", options.sites, true)}
              {searchField("series", "Item Series", options.series, true)}
              {searchField("tranRef", "Transaction Reference", options.tranRefs, true)}
              {searchField("ordType", "Order Type", options.ordTypes, false)}
            </div>
            <div className="d-flex gap-2 justify-content-center mt-3">
              <SaveButton type="submit" onClick={undefined} isSubmitting={loading}>
                Get Data
              </SaveButton>
              <CancelButton onClick={handleCancel} disabled={loading} />
            </div>
          </form>
        </div>
      </div>

      {result && (
        <div className="card">
          <div className="card-body">
            <div className="epp-ts-toolbar">
              <h5 className="mb-0">
                Parameters ({result.rows.length})
                <span className="text-muted fw-normal ms-2">
                  {result.filter.site} / {result.filter.series} / {result.filter.tranRef}
                  {result.filter.ordType ? ` / ${result.filter.ordType}` : ""}
                </span>
              </h5>
              <EppAddButton onClick={() => setModal({ row: null })} disabled={busyId !== null} />
            </div>
            <SDLDataTable
              data={result.rows}
              columns={columns}
              dataKey="id"
              rows={25}
              tableStyle={{ minWidth: "1000px" }}
              emptyMessage="No account instructions are set up for this search yet."
            />
          </div>
        </div>
      )}

      {modal && result && (
        <InstModal
          filter={result.filter}
          row={modal.row}
          rows={result.rows}
          options={options}
          accounts={result.accounts}
          onClose={() => setModal(null)}
          onSaved={(saved) => {
            setResult(saved);
            setModal(null);
          }}
        />
      )}
    </>
  );
};

export default EppAcctInst;
