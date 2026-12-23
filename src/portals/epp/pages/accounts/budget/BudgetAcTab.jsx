import { useRef, useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { deleteBudgetLine, getBudgetAcctOptions, saveBudgetLine } from "../../../services/eppBudgetService";
import { EppRecordsTitle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { money } from "../opbal/opBalUtils";

const TITLE = "Budget Groups";
const EMPTY = { key: "", acct: "", cctr: "", anal: "", check: "R", refSer: [], amounts: {} };
const AMT = /^-?\d{0,12}(\.\d{0,2})?$/;

/*
 * The Budget A/c tab: a group's lines (account + cost center + analysis code), each with its Transaction Check,
 * Reference Types and an amount per month of the budget. The lines' actuals come from Re-Process.
 */
const BudgetAcTab = ({ data, editable, busy, setBusy, onSaved, onPickGroup }) => {
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [opts, setOpts] = useState({ cctrs: [], analyses: [] });
  const [optsLoading, setOptsLoading] = useState(false);
  const optSeq = useRef(0);
  const group = data.group || null;
  const lines = group ? data.lines || [] : [];
  const periods = data.periods || [];
  const groupOpts = (data.groups || [])
    .filter((g) => !g.formula)
    .map((g) => ({ value: g.id, label: `${g.seq} - ${g.descr}` }));

  const loadOpts = async (acct, cctr = "", anal = "") => {
    const mine = ++optSeq.current;
    setOpts({ cctrs: [], analyses: [] });
    if (!acct) return;
    setOptsLoading(true);
    try {
      const res = ok(await getBudgetAcctOptions(acct, cctr, anal), "Unable to load the cost centers.");
      if (mine === optSeq.current) setOpts({ cctrs: res.cctrs || [], analyses: res.analyses || [] });
    } catch (error) {
      if (mine === optSeq.current) handleError(error, { context: TITLE, fallback: "Unable to load the cost centers." });
    } finally {
      if (mine === optSeq.current) setOptsLoading(false);
    }
  };

  const setField = (name, value) => {
    setErrors((p) => ({ ...p, [name]: "" }));
    setForm((p) => ({
      ...p,
      [name]: value ?? (name === "refSer" ? [] : ""),
      ...(name === "acct" ? { cctr: "", anal: "" } : {}),
    }));
    if (name === "acct") loadOpts(value || "");
  };

  const setAmount = (prd, value) => {
    if (!AMT.test(value)) return;
    setForm((p) => ({ ...p, amounts: { ...p.amounts, [prd]: value } }));
    setErrors((p) => ({ ...p, [`amt_${prd}`]: "", amounts: "" }));
  };

  const reset = () => {
    optSeq.current++;
    setForm(EMPTY);
    setErrors({});
    setOpts({ cctrs: [], analyses: [] });
    setOptsLoading(false);
  };

  const edit = (l) => {
    setForm({
      key: l.key,
      acct: l.acct,
      cctr: l.cctr,
      anal: l.anal,
      check: l.check || "R",
      refSer: l.refSer,
      amounts: { ...l.amounts },
    });
    setErrors({});
    loadOpts(l.acct, l.cctr, l.anal);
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
    if (busy || !editable || !group) return;
    const next = {};
    if (!form.acct) next.acct = "Please select the account.";
    if (!form.cctr) next.cctr = "Please select the cost center.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const amounts = Object.fromEntries(
      periods.map((p) => [p.value, String(form.amounts[p.value] ?? "").replace(/\.$/, "")]),
    );
    run(
      "line",
      () => saveBudgetLine(data.budget.id, group.id, { ...form, amounts }),
      "Unable to save the account.",
      reset,
    );
  };

  const remove = async (l) => {
    if (
      busy ||
      !(await confirmAction(
        `Remove ${l.acct} / ${l.cctr}${l.anal ? ` / ${l.anal}` : ""} from the group?`,
        "Every month's amount is removed.",
      ))
    )
      return;
    run(
      `del${l.key}`,
      () => deleteBudgetLine(data.budget.id, group.id, l.key),
      "Unable to remove the account.",
      () => form.key === l.key && reset(),
    );
  };

  const editing = lines.find((l) => l.key === form.key);
  const total = periods.reduce((s, p) => s + (Number(form.amounts[p.value]) || 0), 0);
  const checkText = Object.fromEntries((data.checks || []).map((c) => [c.value, c.label]));
  const rows = lines.map((l) => ({ ...l, busy: Boolean(busy), editing: l.key === form.key }));
  const columns = [
    { header: "Account", body: (l) => `${l.acct}${l.acctText ? ` - ${l.acctText}` : ""}` },
    { header: "Cost Center", style: { width: "18%" }, body: (l) => `${l.cctr}${l.cctrText ? ` - ${l.cctrText}` : ""}` },
    {
      header: "Analysis Code",
      style: { width: "15%" },
      body: (l) => (l.anal ? `${l.anal}${l.analText ? ` - ${l.analText}` : ""}` : ""),
    },
    { header: "Transaction Check", style: { width: "13%" }, body: (l) => checkText[l.check] || l.check },
    { header: "Ref Ser", style: { width: "11%" }, body: (l) => l.refSer.join(", ") },
    {
      header: "Budget",
      style: { width: "10%" },
      className: "text-end",
      alignHeader: "right",
      body: (l) => money(l.total),
    },
    {
      header: "Actual",
      style: { width: "10%" },
      className: "text-end",
      alignHeader: "right",
      body: (l) => money(l.actual),
    },
    ...(editable
      ? [
          {
            header: "Action",
            className: "text-center",
            style: { width: "95px" },
            body: (l) => (
              <span className="epp-bdg-actions">
                <EditButton ariaLabel={`Edit ${l.acct}`} onClick={() => edit(l)} disabled={l.busy} />
                <DeleteButton
                  ariaLabel={`Remove ${l.acct}`}
                  onClick={() => remove(l)}
                  disabled={l.busy || Number(l.actual) !== 0}
                  title={Number(l.actual) !== 0 ? "A line with actuals can't be removed" : "Remove"}
                />
              </span>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="row g-3 mb-3">
        <div className="col-lg-5 col-md-8">
          <label className="form-label">Group</label>
          <SDLReactSelect
            value={group?.id || ""}
            options={groupOpts}
            onChange={(gid) => {
              reset();
              onPickGroup(gid || "");
            }}
            placeholder={groupOpts.length ? "Select the group" : "No groups with accounts yet"}
            isClearable={false}
            isDisabled={Boolean(busy)}
          />
        </div>
      </div>

      {group && editable && (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            save();
          }}
        >
          <VendorGrid
            fields={[
              ["acct", "A/c", "select", data.accounts || [], true, "col-lg-4 col-md-6"],
              [
                "cctr",
                "Cost Center",
                "select",
                opts.cctrs,
                true,
                "col-lg-3 col-md-6",
                { disabled: !form.acct, loading: optsLoading },
              ],
              [
                "anal",
                "Analysis Code",
                "select",
                opts.analyses,
                false,
                "col-lg-3 col-md-6",
                { disabled: !form.acct, loading: optsLoading },
              ],
              ["check", "Transaction Check", "select", data.checks || [], false, "col-lg-2 col-md-6"],
              ["refSer", "Reference Type", "multi", data.refs || [], false, "col-12"],
            ]}
            values={form}
            setField={setField}
            errors={errors}
            disabled={Boolean(busy)}
            idPrefix="epp-bdg-line"
          />
          <div className="row g-2 epp-bdg-months">
            {periods.map((p) => (
              <div className="col-xl-1 col-lg-2 col-md-3 col-4" key={p.value}>
                <label className="form-label" htmlFor={`epp-bdg-amt-${p.value}`}>
                  {p.label}
                </label>
                <input
                  id={`epp-bdg-amt-${p.value}`}
                  className={`form-control form-control-sm${errors[`amt_${p.value}`] ? " is-invalid" : ""}`}
                  inputMode="decimal"
                  value={form.amounts[p.value] ?? ""}
                  placeholder="0"
                  onChange={(event) => setAmount(p.value, event.target.value)}
                  disabled={Boolean(busy)}
                />
                {editing && Number(editing.actuals[p.value] || 0) !== 0 && (
                  <div className="epp-bdg-actual">Actual {money(editing.actuals[p.value])}</div>
                )}
              </div>
            ))}
          </div>
          {errors.amounts && <div className="invalid-feedback d-block">{errors.amounts}</div>}
          <div className="epp-bdg-total">Total {money(total)}</div>
          <div className="epp-vnd-form-actions">
            <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "line"} disabled={Boolean(busy)}>
              {form.key ? "Update" : "Add"}
            </SaveButton>
            <CancelButton onClick={reset} disabled={Boolean(busy)} />
          </div>
        </form>
      )}

      {group && (
        <>
          <EppRecordsTitle>
            Accounts of {group.descr} ({lines.length})
          </EppRecordsTitle>
          <SDLDataTable
            data={rows}
            columns={columns}
            dataKey="key"
            rows={50}
            tableStyle={{ width: "100%", tableLayout: "fixed" }}
            rowClassName={(l) => (l.editing ? "table-active" : "")}
            emptyMessage="No accounts in this group yet."
          />
        </>
      )}
    </>
  );
};

export default BudgetAcTab;
