import { useMemo, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { saveAcctGroup, saveAcctSubGroup } from "../../../services/eppAccountsService";
import { requireFields, useCoaForm } from "./coaUtils";

/* Chart of Account > Group and Sub Group forms (`record` null = new; the code is fixed once saved). */

const FormActions = ({ saving, editing, onCancel }) => (
  <div className="epp-vnd-form-actions">
    <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={editing} />
    <CancelButton onClick={onCancel} disabled={saving} />
  </div>
);

export const CoaGroupForm = ({ record, options, sizes, onSaved, onCancel }) => {
  const initial = useMemo(
    () => ({
      GROUP_CODE: record?.code || "",
      DESCR: record?.descr || "",
      ACCT_CAT: record?.cat || "",
      FORMAT_CODE: record?.format || "",
      PRINT_LEVEL: record?.printLevel || "",
      SCHEDULE_NO: record?.scheduleNo || "",
      STATUS: record?.status || "A",
      DETAILS: record?.details || "",
    }),
    [record],
  );
  const [key, setKey] = useState(0);
  const [f, bindForm] = useCoaForm(
    initial,
    (v) => ({
      ...requireFields(v, {
        GROUP_CODE: "Please enter the group code.",
        DESCR: "Please enter the description.",
        ACCT_CAT: "Please select the account category.",
        FORMAT_CODE: "Please select the format code.",
        STATUS: "Please select the status.",
      }),
      ...(v.GROUP_CODE && !/^\d+$/.test(v.GROUP_CODE.trim()) ? { GROUP_CODE: "Group code can have digits only." } : {}),
      ...(v.PRINT_LEVEL && !/^\d+$/.test(v.PRINT_LEVEL.trim()) ? { PRINT_LEVEL: "Print level can have digits only." } : {}),
      ...(v.SCHEDULE_NO && !/^\d+$/.test(v.SCHEDULE_NO.trim()) ? { SCHEDULE_NO: "Schedule no can have digits only." } : {}),
    }),
    "Save group",
  );
  const s = sizes.BCS_ACCTGRP || {};
  const numLen = (col) => (Array.isArray(s[col]) ? s[col][0] : 2);

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        f.save((v) => saveAcctGroup(record?.code || "", v), onSaved);
      }}
    >
      <VendorGrid
        key={key}
        idPrefix="epp-coa-grp"
        fields={[
          ["GROUP_CODE", "Group Code", "number", null, true, "col-xl-2 col-md-3 col-sm-6", { disabled: Boolean(record) }],
          ["DESCR", "Description", "text", null, true, "col-xl-4 col-md-6"],
          ["ACCT_CAT", "Account Category", "select", options.cats, true, "col-xl-3 col-md-3 col-sm-6"],
          ["FORMAT_CODE", "Format Code", "select", options.formats, true, "col-xl-3 col-md-4 col-sm-6"],
          ["PRINT_LEVEL", "Print Level", "number", null, false, "col-xl-2 col-md-2 col-sm-6"],
          ["SCHEDULE_NO", "Schedule No", "number", null, false, "col-xl-2 col-md-2 col-sm-6"],
          ["STATUS", "Status", "select", options.statuses, true, "col-xl-2 col-md-4 col-sm-6"],
        ]}
        values={f.values}
        setField={f.setField}
        errors={f.errors}
        disabled={f.saving}
        sizes={{ GROUP_CODE: s.GROUP_CODE, DESCR: s.DESCR, PRINT_LEVEL: numLen("PRINT_LEVEL"), SCHEDULE_NO: numLen("SCHEDULE_NO") }}
      />
      <div className="row g-3 mt-0">
        <div className="col-12">
          <label className="form-label" htmlFor="epp-coa-grp-DETAILS">
            Details
          </label>
          <textarea
            id="epp-coa-grp-DETAILS"
            className={`form-control${f.errors.DETAILS ? " is-invalid" : ""}`}
            rows={3}
            value={f.values.DETAILS}
            maxLength={s.DETAILS || 2000}
            onChange={(e) => f.setField("DETAILS", e.target.value)}
            disabled={f.saving}
          />
          {f.errors.DETAILS && <div className="invalid-feedback d-block">{f.errors.DETAILS}</div>}
        </div>
      </div>
      <FormActions
        saving={f.saving}
        editing={Boolean(record)}
        onCancel={() => {
          if (record) return onCancel();
          f.reset();
          setKey((k) => k + 1);
        }}
      />
    </form>
  );
};

export const CoaSubGroupForm = ({ record, groups, options, sizes, onSaved, onCancel, defaultGroup = "" }) => {
  const initial = useMemo(
    () => ({
      SGROUP_CODE: record?.code || "",
      DESCR: record?.descr || "",
      GROUP_CODE: record?.group || defaultGroup,
      FORMAT_CODE: record?.format || "",
      STATUS: record?.status || "A",
    }),
    [record, defaultGroup],
  );
  const [key, setKey] = useState(0);
  const [f, bindForm] = useCoaForm(
    initial,
    (v) => ({
      ...requireFields(v, {
        SGROUP_CODE: "Please enter the sub-group code.",
        DESCR: "Please enter the description.",
        GROUP_CODE: "Please select the group.",
        STATUS: "Please select the status.",
      }),
      ...(v.SGROUP_CODE && !/^\d+$/.test(v.SGROUP_CODE.trim()) ? { SGROUP_CODE: "Sub-group code can have digits only." } : {}),
    }),
    "Save sub-group",
  );
  const s = sizes.BCS_ACCTSGRP || {};
  // Active groups, and the sub-group's own group even if it is no longer active.
  const groupOptions = groups
    .filter((g) => g.status === "A" || g.code === record?.group)
    .map((g) => ({ value: g.code, label: `${g.code} - ${g.descr}${g.status === "A" ? "" : " (Inactive)"}` }));

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(e) => {
        e.preventDefault();
        f.save((v) => saveAcctSubGroup(record?.code || "", v), onSaved);
      }}
    >
      <VendorGrid
        key={key}
        idPrefix="epp-coa-sgrp"
        fields={[
          ["SGROUP_CODE", "Sub Group Code", "number", null, true, "col-xl-2 col-md-3 col-sm-6", { disabled: Boolean(record) }],
          ["DESCR", "Description", "text", null, true, "col-xl-4 col-md-6"],
          ["GROUP_CODE", "Group", "select", groupOptions, true, "col-xl-3 col-md-6"],
          ["FORMAT_CODE", "Format Code", "select", options.formats, false, "col-xl-3 col-md-3 col-sm-6"],
          ["STATUS", "Status", "select", options.statuses, true, "col-xl-2 col-md-3 col-sm-6"],
        ]}
        values={f.values}
        setField={f.setField}
        errors={f.errors}
        disabled={f.saving}
        sizes={{ SGROUP_CODE: s.SGROUP_CODE, DESCR: s.DESCR }}
      />
      <FormActions
        saving={f.saving}
        editing={Boolean(record)}
        onCancel={() => {
          if (record) return onCancel();
          f.reset();
          setKey((k) => k + 1);
        }}
      />
    </form>
  );
};
