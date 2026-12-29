import { useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { deleteBudgetGroup, reprocessBudget, saveBudgetGroup } from "../../../services/eppBudgetService";
import { EppRecordsTitle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";

const TITLE = "Budget Groups";
const EMPTY = { id: "", type: "", ser: "", descr: "", seq: "", parent: "", formula: "" };

/*
 * The Budget Group tab: the budget's groups (Display Seq orders them; a Sum Formula such as "10+20-30" adds up the
 * groups of those Display Seqs). A group's accounts are on the Budget A/c tab (the arrow).
 */
const BudgetGroupTab = ({ data, editable, busy, setBusy, onSaved, onOpenAccounts }) => {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const groups = data.groups || [];
  const budgetId = data.budget.id;

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value ?? "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const reset = () => {
    setForm(EMPTY);
    setErrors({});
  };

  const edit = (g) => {
    setForm({ id: g.id, type: g.type, ser: g.ser, descr: g.descr, seq: g.seq, parent: g.parent, formula: g.formula });
    setErrors({});
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const run = async (what, call, fallback, after) => {
    setBusy(what);
    try {
      const res = await call();
      const saved = ok(res, fallback);
      notifySuccess(res.message);
      onSaved(saved);
      after?.();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: TITLE, fallback });
    } finally {
      setBusy("");
    }
  };

  const save = () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.type) next.type = "Please select the type.";
    if (!form.descr.trim()) next.descr = "Please enter the description.";
    if (!form.seq.trim()) next.seq = "Please enter the display seq.";
    else if (!/^\d+$/.test(form.seq.trim())) next.seq = "The display seq must be a whole number.";
    setErrors(next);
    if (Object.keys(next).length) return;
    run("group", () => saveBudgetGroup(budgetId, form), "Unable to save the group.", reset);
  };

  const remove = async (g) => {
    if (busy || !(await confirmAction(`Delete group ${g.descr}?`, ""))) return;
    run(
      `del${g.id}`,
      () => deleteBudgetGroup(budgetId, g.id),
      "Unable to delete the group.",
      () => form.id === g.id && reset(),
    );
  };

  const reprocess = async () => {
    if (busy || !(await confirmAction("Re-process the budget?", "The actuals are worked out again."))) return;
    run("reprocess", () => reprocessBudget(budgetId), "Unable to re-process the budget.");
  };

  const parentOpts = groups
    .filter((g) => g.id !== form.id)
    .map((g) => ({ value: g.id, label: `${g.seq} - ${g.descr}` }));
  const sizes = data.sizes || {};
  const rows = groups.map((g) => ({ ...g, busy: Boolean(busy), editing: g.id === form.id }));
  const columns = [
    { field: "typeText", header: "Type", style: { width: "14%" } },
    { field: "ser", header: "#", style: { width: "6%" }, className: "text-center" },
    { field: "descr", header: "Description" },
    { field: "seq", header: "Display Seq", style: { width: "10%" }, className: "text-center" },
    {
      header: "Parent Group / Sum Formula",
      style: { width: "22%" },
      body: (g) => g.parentText || (g.formula ? <code>{g.formula}</code> : ""),
    },
    { field: "lines", header: "Accounts", style: { width: "9%" }, className: "text-end", alignHeader: "right" },
    {
      header: "Action",
      className: "text-center",
      style: { width: editable ? "130px" : "60px" },
      body: (g) => (
        <span className="epp-bdg-actions">
          <button
            type="button"
            className="btn btn-sm btn-info sdl-icon-btn"
            title={g.formula ? "A sum formula group has no accounts" : "Accounts"}
            aria-label={`Accounts of ${g.descr}`}
            onClick={() => onOpenAccounts(g.id)}
            disabled={g.busy || Boolean(g.formula)}
          >
            <i className="ti ti-arrow-right" />
          </button>
          {editable && <EditButton ariaLabel={`Edit ${g.descr}`} onClick={() => edit(g)} disabled={g.busy} />}
          {editable && (
            <DeleteButton
              ariaLabel={`Delete ${g.descr}`}
              onClick={() => remove(g)}
              disabled={g.busy || g.lines > 0 || g.children > 0}
              title={g.lines > 0 || g.children > 0 ? "A group with accounts or sub-groups can't be deleted" : "Delete"}
            />
          )}
        </span>
      ),
    },
  ];

  return (
    <>
      {editable && (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <VendorGrid
            fields={[
              ["type", "Type", "select", data.types || [], true, "col-lg-3 col-md-6"],
              ["ser", "Seq", "formula", null, false, "col-lg-2 col-md-6"],
              ["descr", "Description", "formula", null, true, "col-lg-7 col-md-12"],
              ["seq", "Display Seq", "text", null, true, "col-lg-2 col-md-4"],
              ["parent", "Parent Group", "select", parentOpts, false, "col-lg-5 col-md-8"],
              ["formula", "Sum Formula", "formula", null, false, "col-lg-5 col-md-12"],
            ]}
            values={form}
            setField={setField}
            errors={errors}
            disabled={Boolean(busy)}
            sizes={{ ser: sizes.dispSer, descr: sizes.grpDescr, seq: sizes.dispSeq, formula: sizes.formula }}
            idPrefix="epp-bdg-grp"
          />
          <div className="form-text">
            A sum formula adds up other groups by their display seq, e.g. 10+20-30; such a group has no accounts.
          </div>
          <div className="epp-vnd-form-actions">
            <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "group"} disabled={Boolean(busy)}>
              {form.id ? "Update" : "Save"}
            </SaveButton>
            <CancelButton onClick={reset} disabled={Boolean(busy)} />
          </div>
        </form>
      )}
      <EppRecordsTitle>Groups ({groups.length})</EppRecordsTitle>
      <SDLDataTable
        data={rows}
        columns={columns}
        dataKey="id"
        rows={50}
        tableStyle={{ width: "100%", tableLayout: "fixed" }}
        rowClassName={(g) =>
          g.editing ? "table-active" : g.formula ? "epp-bdg-formula" : !g.parent ? "epp-bdg-top" : ""
        }
        emptyMessage="No groups yet."
      />
      {editable && groups.length > 0 && (
        <div className="epp-bdg-reprocess">
          <button type="button" className="btn btn-danger" onClick={reprocess} disabled={Boolean(busy)}>
            {busy === "reprocess" ? "Processing..." : "Re-Process"}
          </button>
        </div>
      )}
    </>
  );
};

export default BudgetGroupTab;
