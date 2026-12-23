import { useMemo, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { handleError } from "../../../../../shared/services/errorHandler";
import VendorGrid from "../../vendor/common/VendorGrid";
import { EppRecordsTitle } from "../../../components/common/EppRecordsTable";
import { deleteAccountUdf, saveAccount } from "../../../services/eppAccountsService";
import { ok } from "../../outward/outwardUtils";
import CoaCheckList from "./CoaCheckList";
import CoaUdfModal from "./CoaUdfModal";
import { optLabel, requireFields, useCoaForm } from "./coaUtils";

const EMPTY = { ACCT_CODE: "", DESCR: "", ACCT_TYPE: "", SGROUP_CODE: "", ACTIVE: "Y", TYP_BAL: "", SUNDRY_TYPE: "" };
// The old form allowed 40 characters for an account's description.
const DESCR_MAX = 40;

/*
 * Chart of Account > Account form (`account` null = new; the code is fixed once saved): the account,
 * its cost centres and analysis codes, and - once saved - its extra fields (UDF).
 */
const CoaAccountForm = ({ account, subGroups, options, sizes, onSaved, onCancel, onUdfs }) => {
  const initial = useMemo(() => ({ ...EMPTY, ...(account?.values || {}) }), [account]);
  const [cctrs, setCctrs] = useState(account?.cctrs || []);
  const [analysis, setAnalysis] = useState(account?.analysis || []);
  const [key, setKey] = useState(0);
  const [udfPopup, setUdfPopup] = useState(null); // { udf } | null
  const [deleting, setDeleting] = useState("");
  const [f, bindForm] = useCoaForm(
    initial,
    (v) => ({
      ...requireFields(v, {
        ACCT_CODE: "Please enter the account code.",
        DESCR: "Please enter the description.",
        ACCT_TYPE: "Please select the account type.",
        SGROUP_CODE: "Please select the sub-group.",
        ACTIVE: "Please select whether the account is active.",
      }),
      ...(v.ACCT_CODE && !/^\d+$/.test(v.ACCT_CODE.trim()) ? { ACCT_CODE: "Account code can have digits only." } : {}),
    }),
    "Save account",
  );
  const s = sizes.BCS_ACCOUNTS || {};
  const subGroupOptions = subGroups
    .filter((g) => g.status === "A" || g.code === account?.values?.SGROUP_CODE)
    .map((g) => ({ value: g.code, label: `${g.code} - ${g.descr}${g.status === "A" ? "" : " (Inactive)"}` }));
  const udfs = account?.udfs || [];

  const removeUdf = async (u) => {
    const yes = await confirmAction("Delete this field?", `${u.label} will be removed from account ${account.code}.`);
    if (!yes) return;
    setDeleting(u.id);
    try {
      const res = await deleteAccountUdf(account.code, u.id);
      const data = ok(res, "Unable to delete.");
      notifySuccess(res.message || "Deleted.");
      onUdfs(data.udfs);
    } catch (error) {
      handleError(error, { context: "Delete field", fallback: "Unable to delete." });
    } finally {
      setDeleting("");
    }
  };

  return (
    <>
      <form
        ref={bindForm}
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          f.save((v) => saveAccount(account?.code || "", v, cctrs, analysis), onSaved);
        }}
      >
        <VendorGrid
          key={key}
          idPrefix="epp-coa-acct"
          fields={[
            ["ACCT_CODE", "Account Code", "number", null, true, "col-xl-2 col-md-3 col-sm-6", { disabled: Boolean(account) }],
            ["DESCR", "Description", "text", null, true, "col-xl-4 col-md-6"],
            ["ACCT_TYPE", "Account Type", "select", options.acctTypes, true, "col-xl-2 col-md-3 col-sm-6"],
            ["SGROUP_CODE", "Sub Group", "select", subGroupOptions, true, "col-xl-4 col-md-6"],
            ["ACTIVE", "Active", "select", options.yesNo, true, "col-xl-2 col-md-3 col-sm-6"],
            ["TYP_BAL", "Balance Type", "select", options.balTypes, false, "col-xl-2 col-md-3 col-sm-6"],
            ["SUNDRY_TYPE", "Sundry Type", "select", options.sundryTypes, false, "col-xl-3 col-md-4 col-sm-6"],
          ]}
          values={f.values}
          setField={f.setField}
          errors={f.errors}
          disabled={f.saving}
          sizes={{ ACCT_CODE: s.ACCT_CODE, DESCR: Math.min(DESCR_MAX, s.DESCR || DESCR_MAX) }}
        />
        <div className="row g-3 mt-1">
          <div className="col-lg-5">
            <CoaCheckList
              id="epp-coa-cctr"
              title="Cost Centres"
              options={options.cctrs}
              value={cctrs}
              onChange={setCctrs}
              disabled={f.saving}
              error={f.errors.cctrs}
            />
          </div>
          <div className="col-lg-7">
            <CoaCheckList
              id="epp-coa-anal"
              title="Analysis"
              options={options.analysis}
              value={analysis}
              onChange={setAnalysis}
              disabled={f.saving}
              error={f.errors.analysis}
            />
          </div>
        </div>
        <div className="epp-vnd-form-actions">
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(account)} />
          <CancelButton
            onClick={() => {
              if (account) return onCancel();
              f.reset();
              setCctrs([]);
              setAnalysis([]);
              setKey((k) => k + 1);
            }}
            disabled={f.saving}
          />
        </div>
      </form>

      {account && (
        <>
          <div className="d-flex align-items-center justify-content-between flex-wrap gap-2 mt-4">
            <EppRecordsTitle>Extra Fields ({udfs.length})</EppRecordsTitle>
            <button type="button" className="btn btn-sm btn-primary" onClick={() => setUdfPopup({ udf: null })}>
              <i className="ti ti-circle-plus me-1" />
              Add Field
            </button>
          </div>
          <SDLDataTable
            data={udfs}
            dataKey="id"
            paginator={false}
            tableStyle={{ minWidth: "640px" }}
            emptyMessage="No extra fields."
            columns={[
              { field: "seq", header: "Seq", style: { width: "70px" } },
              { field: "label", header: "Label" },
              { field: "type", header: "Type", style: { width: "120px" }, body: (u) => optLabel(options.udfTypes, u.type) },
              { field: "length", header: "Length", style: { width: "90px" }, className: "text-end" },
              { field: "required", header: "Mandatory", style: { width: "110px" }, body: (u) => (u.required === "Y" ? "Yes" : "No") },
              {
                header: "Action",
                style: { width: "110px" },
                body: (u) => (
                  <div className="d-flex gap-1">
                    <EditButton onClick={() => setUdfPopup({ udf: u })} disabled={Boolean(deleting)} ariaLabel="Change field" />
                    <DeleteButton onClick={() => removeUdf(u)} disabled={Boolean(deleting)} ariaLabel="Delete field" />
                  </div>
                ),
              },
            ]}
          />
        </>
      )}

      {udfPopup && (
        <CoaUdfModal
          acct={account.code}
          udf={udfPopup.udf}
          nextSeq={udfs.reduce((m, u) => Math.max(m, Number(u.seq) || 0), 0) + 1}
          options={options}
          onClose={() => setUdfPopup(null)}
          onSaved={(data) => {
            setUdfPopup(null);
            onUdfs(data.udfs);
          }}
        />
      )}
    </>
  );
};

export default CoaAccountForm;
