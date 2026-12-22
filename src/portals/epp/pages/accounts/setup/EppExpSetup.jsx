import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import SDLTabsComponent from "../../../../hrms/components/tabs/SDLTabsComponent";
import EppAddButton from "../../../components/common/EppAddButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import {
  addExpSetupAcct,
  deleteExpSetupAcct,
  deleteExpSetupCol,
  getExpCctrs,
  getExpSetup,
  getExpSetups,
  saveExpSetup,
  saveExpSetupCol,
} from "../../../services/eppAcctSetupService";
import { ok } from "../../outward/outwardUtils";
import { optLabel, requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "./SetupHeader";
import { codeText, pickable } from "./setupUtils";
import "../accounts.css";

const TABS = [
  { key: "acct", label: "A/c Setup" },
  { key: "col", label: "Column" },
];

/** The setup's description and type; `setup` null = new. */
const HeaderForm = ({ setup, options, sizes, onSaved, onCancel }) => {
  const [f, bindForm] = useCoaForm(
    { DESCR: setup?.descr || "", EXP_TYPE: setup?.type || "" },
    (v) => requireFields(v, { DESCR: "Please enter the description." }),
    "Save expense setup",
  );
  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => saveExpSetup(setup?.id || "", values), onSaved);
      }}
    >
      <div className="row g-3 align-items-start">
        <div className="col-lg-9">
          <VendorGrid
            idPrefix="epp-exp"
            fields={[
              ["DESCR", "Description", "text", null, true, "col-md-7"],
              ["EXP_TYPE", "Type", "select", options.types, false, "col-md-5"],
            ]}
            values={f.values}
            setField={f.setField}
            errors={f.errors}
            disabled={f.saving}
            sizes={{ DESCR: sizes.DESCR || 100 }}
          />
        </div>
        <div className="col-lg-3">
          <label className="form-label d-none d-lg-block" aria-hidden="true">
            &nbsp;
          </label>
          <div className="d-flex gap-2 justify-content-center justify-content-lg-start">
            <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(setup)} />
            <CancelButton onClick={onCancel} disabled={f.saving} />
          </div>
        </div>
      </div>
    </form>
  );
};

/** A/c Setup tab: add an account / cost centre / tax environments; delete one. */
const AcctTab = ({ setup, options, onChange }) => {
  const [f, bindForm] = useCoaForm(
    { ACCT_CODE: "", CCTR_CODE: "", TAX_ENV_LIST: [] },
    (v) => requireFields(v, { ACCT_CODE: "Please select the account.", CCTR_CODE: "Please select the cost center." }),
    "Add account",
  );
  const [cctrs, setCctrs] = useState({ acct: "", list: [], loading: false });
  const [busyId, setBusyId] = useState(null);

  const pickAccount = async (name, acct) => {
    f.setField(name, acct);
    f.setField("CCTR_CODE", "");
    setCctrs({ acct, list: [], loading: Boolean(acct) });
    if (!acct) return;
    try {
      const list = ok(await getExpCctrs(acct), "Unable to load the cost centers.").cctrs;
      setCctrs((prev) => (prev.acct === acct ? { acct, list, loading: false } : prev));
    } catch (error) {
      setCctrs((prev) => (prev.acct === acct ? { acct, list: [], loading: false } : prev));
      handleError(error, { context: "Cost centers", fallback: "Unable to load the cost centers." });
    }
  };
  const setField = (name, value) => (name === "ACCT_CODE" ? pickAccount(name, value) : f.setField(name, value));

  const submit = () =>
    f.save(
      (values) => addExpSetupAcct(setup.id, values),
      (saved) => {
        f.reset();
        setCctrs({ acct: "", list: [], loading: false });
        onChange(saved.setup);
      },
    );

  const remove = async (row) => {
    if (!(await confirmAction("Delete this account?", `${codeText(row.acct, row.acctDescr)} / ${row.cctr}`, { confirmButtonClass: "btn-danger" }))) return;
    setBusyId(row.id);
    try {
      const res = await deleteExpSetupAcct(setup.id, row.id);
      onChange(ok(res, "Unable to delete.").setup);
      notifySuccess(res.message || "Deleted.");
    } catch (error) {
      handleError(error, { context: "Delete account", fallback: "Unable to delete." });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <form
        ref={bindForm}
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <VendorGrid
          idPrefix="epp-exp-acct"
          fields={[
            ["ACCT_CODE", "A/c Code", "select", pickable(options.accounts, f.values.ACCT_CODE), true, "col-md-6"],
            ["CCTR_CODE", "Cost Center", "select", cctrs.list, true, "col-md-6", { loading: cctrs.loading, disabled: !f.values.ACCT_CODE }],
            ["TAX_ENV_LIST", "Tax Environment", "multi", options.taxEnvs, false, "col-12"],
          ]}
          values={f.values}
          setField={setField}
          errors={f.errors}
          disabled={f.saving}
        />
        <div className="d-flex gap-2 justify-content-center mt-3">
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving}>
            Add Account
          </SaveButton>
        </div>
      </form>
      <SDLDataTable
        className="mt-3"
        data={setup.accounts}
        dataKey="id"
        columns={[
          { field: "acct", header: "A/c Code", style: { width: "110px" } },
          { field: "acctDescr", header: "Description", body: (r) => r.acctDescr || "-" },
          { field: "cctr", header: "Cost Center", style: { width: "110px" } },
          { field: "cctrDescr", header: "Description", body: (r) => r.cctrDescr || "-" },
          { header: "Tax Environment", body: (r) => (r.taxEnvs.length ? r.taxEnvs.map((t) => <div key={t}>{t}</div>) : "-") },
          {
            header: "Action",
            style: { width: "90px" },
            body: (r) => (
              <SDLActionButtons
                row={r}
                actions={[{ key: "delete", label: "Delete this account", onClick: remove, loading: (row) => busyId === row.id, disabled: () => busyId !== null }]}
              />
            ),
          },
        ]}
        tableStyle={{ minWidth: "800px" }}
        emptyMessage="No accounts in this setup yet."
      />
    </>
  );
};

/** Column form: `col` null = new (name and type are fixed once added). */
const ColumnForm = ({ setup, col, options, sizes, onSaved, onCancel }) => {
  const [f, bindForm] = useCoaForm(
    { COL_LBL: col?.label || "", COL_TYPE: col?.type || "", COL_LN: col?.length || "", COL_REQ: col?.required || "" },
    (v) => ({
      ...requireFields(v, {
        COL_LBL: "Please enter the column name.",
        COL_TYPE: "Please select the data type.",
        COL_LN: "Please enter the length.",
        COL_REQ: "Please select whether it is required.",
      }),
      ...(v.COL_LN && !/^\d+$/.test(String(v.COL_LN).trim()) ? { COL_LN: "Length can have digits only." } : {}),
    }),
    "Save column",
  );
  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => saveExpSetupCol(setup.id, col?.id || "", values), onSaved);
      }}
    >
      <VendorGrid
        idPrefix="epp-exp-col"
        fields={[
          ["COL_LBL", "Column Name", "formula", null, true, "col-lg-3 col-md-6", { disabled: Boolean(col) }],
          ["COL_TYPE", "Data Type", "select", options.colTypes, true, "col-lg-3 col-md-6", { disabled: Boolean(col) }],
          ["COL_LN", "Length", "number", null, true, "col-lg-3 col-md-6"],
          ["COL_REQ", "Required", "select", options.colReq, true, "col-lg-3 col-md-6"],
        ]}
        values={f.values}
        setField={f.setField}
        errors={f.errors}
        disabled={f.saving}
        sizes={{ COL_LBL: sizes.COL_LBL || 20, COL_LN: sizes.COL_LN || 5 }}
      />
      <div className="d-flex gap-2 justify-content-center mt-3">
        <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(col)}>
          {col ? undefined : "Add Column"}
        </SaveButton>
        {col && <CancelButton onClick={onCancel} disabled={f.saving} />}
      </div>
    </form>
  );
};

/** Column tab: add, change (length, required) or delete columns. */
const ColumnTab = ({ setup, options, sizes, onChange }) => {
  const [editing, setEditing] = useState(null); // the column being changed, or null (adding)
  const [busyId, setBusyId] = useState(null);

  const remove = async (row) => {
    if (!(await confirmAction("Delete this column?", row.label, { confirmButtonClass: "btn-danger" }))) return;
    setBusyId(row.id);
    try {
      const res = await deleteExpSetupCol(setup.id, row.id);
      onChange(ok(res, "Unable to delete.").setup);
      if (editing?.id === row.id) setEditing(null);
      notifySuccess(res.message || "Deleted.");
    } catch (error) {
      handleError(error, { context: "Delete column", fallback: "Unable to delete." });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <>
      <h6 className="mb-3">{editing ? `Change column "${editing.label}"` : "Add Column"}</h6>
      <ColumnForm
        key={editing?.id || "new"}
        setup={setup}
        col={editing}
        options={options}
        sizes={sizes}
        onSaved={(saved) => {
          onChange(saved.setup);
          setEditing(null);
        }}
        onCancel={() => setEditing(null)}
      />
      <SDLDataTable
        className="mt-3"
        data={setup.columns}
        dataKey="id"
        columns={[
          { field: "seq", header: "Sequence", style: { width: "100px" } },
          { field: "label", header: "Field Label" },
          { field: "type", header: "Data Type", body: (r) => optLabel(options.colTypes, r.type) },
          { field: "length", header: "Length", style: { width: "100px" } },
          { field: "required", header: "Required", body: (r) => optLabel(options.colReq, r.required) },
          {
            header: "Action",
            style: { width: "110px" },
            body: (r) => (
              <SDLActionButtons
                row={r}
                actions={[
                  { key: "edit", label: "Change this column", onClick: (row) => setEditing(row), disabled: () => busyId !== null },
                  { key: "delete", label: "Delete this column", onClick: remove, loading: (row) => busyId === row.id, disabled: () => busyId !== null },
                ]}
              />
            ),
          },
        ]}
        rowClassName={(r) => (editing?.id === r.id ? "epp-ts-row-open" : "")}
        tableStyle={{ minWidth: "700px" }}
        emptyMessage="No columns in this setup yet."
      />
    </>
  );
};

/*
 * EPP > Accounts > Transaction Setup > Expense Setup (old exp_setup.php): an expense's description
 * and type; once saved, its accounts (A/c Setup tab) and extra columns (Column tab).
 * Pick a setup at the top to change it.
 */
const EppExpSetup = ({ entry }) => {
  const [data, setData] = useState(null); // { list, options, sizes }
  const [openId, setOpenId] = useState("");
  const [setup, setSetup] = useState(null); // the open setup (while loading: null or another one)
  const [tab, setTab] = useState("acct");

  useEffect(() => {
    let active = true;
    getExpSetups()
      .then((res) => active && setData(ok(res, "Unable to load the expense setups.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Expense Setup", fallback: "Unable to load the expense setups." });
        setData({ list: [], options: { types: [], accounts: [], taxEnvs: [], colTypes: [], colReq: [] }, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!openId) return undefined;
    let active = true;
    getExpSetup(openId)
      .then((res) => active && setSetup(ok(res, "Unable to load the expense setup.").setup))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Expense Setup", fallback: "Unable to load the expense setup." });
        setOpenId("");
      });
    return () => {
      active = false;
    };
  }, [openId]);

  if (!data) return <SDLPageLoader />;
  const open = openId && setup?.id === openId ? setup : null;
  const sizes = data.sizes || {};

  return (
    <>
      <SetupHeader entry={entry} title="Expense Setup" />
      <div className="card">
        <div className="card-body">
          <div className="epp-ts-toolbar">
            <h5 className="mb-0">{openId ? "Expense Setup Details" : "New Expense Setup"}</h5>
            <div className="epp-ts-toolbar-actions">
              <div className="epp-ts-picker">
                <SDLReactSelect
                  value={openId}
                  options={data.list.map((s) => ({ value: s.id, label: s.descr }))}
                  onChange={(value) => {
                    setOpenId(value || "");
                    setTab("acct");
                  }}
                  placeholder="Select an expense setup to change"
                  isClearable
                />
              </div>
              {openId && <EppAddButton onClick={() => setOpenId("")}>New</EppAddButton>}
            </div>
          </div>
          {openId && !open ? (
            <SDLPageLoader />
          ) : (
            <HeaderForm
              key={open ? `${open.id}/${open.descr}/${open.type}` : "new"}
              setup={open}
              options={data.options}
              sizes={sizes.BCS_EXP_SETUP || {}}
              onSaved={(saved) => {
                setData((prev) => ({ ...prev, list: saved.list }));
                setSetup(saved.setup);
                setOpenId(saved.id);
              }}
              onCancel={() => setOpenId("")}
            />
          )}
        </div>
      </div>

      {open && (
        <div className="card">
          <div className="card-body">
            <SDLTabsComponent tabs={TABS} selectedTab={tab} onTabChange={setTab}>
              {tab === "acct" ? (
                <AcctTab key={open.id} setup={open} options={data.options} onChange={setSetup} />
              ) : (
                <ColumnTab key={open.id} setup={open} options={data.options} sizes={sizes.BCS_EXP_SETUP_COL || {}} onChange={setSetup} />
              )}
            </SDLTabsComponent>
          </div>
        </div>
      )}
    </>
  );
};

export default EppExpSetup;
