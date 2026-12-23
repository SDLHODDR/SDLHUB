import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { deleteBudget, getBudget, printBudget, saveBudget } from "../../../services/eppBudgetService";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppTabs from "../../../components/common/EppTabs";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import BudgetGroupTab from "./BudgetGroupTab";
import BudgetAcTab from "./BudgetAcTab";
import "../../../components/common/eppPickerLayout.css";
import "../../../components/common/eppGetData.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "./budget.css";

const TITLE = "Budget Groups";
const FAILED = { failed: true, list: [], sites: [], types: [], checks: [], sizes: {} };

// A new budget: the financial year of today (April to March).
const yearDates = () => {
  const now = new Date();
  const y = now.getMonth() >= 3 ? now.getFullYear() : now.getFullYear() - 1;
  return { from: `${y}-04-01`, to: `${y + 1}-03-31` };
};
const emptyBudget = () => ({ descr: "", ...yearDates(), sites: [], copyFrom: "" });
const budgetLabel = (b) => `${b.sites} - ${b.descr} (${formatDashDate(b.from)} to ${formatDashDate(b.to)})`;

/*
 * EPP > Accounts > Budget > Budget Groups (old budget_groups.php): a budget (description, dates, sites; a new one
 * can copy another's structure), its groups (Budget Group tab), each group's accounts with an amount per month
 * (Budget A/c tab) and the Summary / Summary Details prints (Budget Summary tab).
 */
const EppBudgetGroups = () => {
  const [data, setData] = useState(null); // getBudget response | FAILED
  const [view, setView] = useState("form");
  const [tab, setTab] = useState("budget");
  const [form, setForm] = useState(emptyBudget);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // load | budget | delete | group | line | reprocess | del<id> | print
  const [months, setMonths] = useState({ from: "", to: "" });
  const loadSeq = useRef(0);

  useEffect(() => {
    let live = true;
    getBudget()
      .then((res) => live && setData(ok(res, "Unable to load the budgets.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the budgets." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const budget = data?.budget || null;
  const editable = Boolean(data && data.canEdit && !data.failed);
  const list = useMemo(() => lastChangedFirst(data?.list || []), [data]);
  const periods = useMemo(() => data?.periods || [], [data]);

  // Takes a getBudget / save response: the form follows the budget open, the months its periods.
  const take = (next) => {
    setData(next);
    const b = next.budget;
    setForm(b ? { descr: b.descr, from: b.from, to: b.to, sites: b.siteList || [], copyFrom: "" } : emptyBudget());
    const ps = next.periods || [];
    setMonths((m) => ({
      from: ps.some((p) => p.value === m.from) ? m.from : ps[0]?.value || "",
      to: ps.some((p) => p.value === m.to) ? m.to : ps[ps.length - 1]?.value || "",
    }));
    setErrors({});
  };

  const open = async (id, gid = "") => {
    const mine = ++loadSeq.current;
    if (!id) {
      take({ ...data, budget: undefined, groups: undefined, periods: undefined, group: undefined, lines: undefined });
      setTab("budget");
      return;
    }
    setBusy("load");
    try {
      const res = ok(await getBudget(id, gid), "Unable to load the budget.");
      if (mine === loadSeq.current) take(res);
    } catch (error) {
      if (mine === loadSeq.current) handleError(error, { context: TITLE, fallback: "Unable to load the budget." });
    } finally {
      if (mine === loadSeq.current) setBusy("");
    }
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value ?? (name === "sites" ? [] : "") }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const cancel = () => {
    open("");
    setView("form");
  };

  const save = async () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.descr.trim()) next.descr = "Please enter the description.";
    if (!form.from) next.from = "Please enter the date from.";
    if (!form.to) next.to = "Please enter the date to.";
    else if (form.from && form.to < form.from) next.to = "The date to can't be before the date from.";
    if (!form.sites.length) next.sites = "Please select the site(s).";
    setErrors(next);
    if (Object.keys(next).length) return;
    if (budget && (form.from !== budget.from || form.to !== budget.to)) {
      const sure = await confirmAction("Change the budget dates?", "The months of every account are set up again.");
      if (!sure) return;
    }
    setBusy("budget");
    try {
      const res = await saveBudget(budget?.id || "", form);
      const saved = ok(res, "Unable to save the budget.");
      notifySuccess(res.message);
      loadSeq.current++;
      take(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: TITLE, fallback: "Unable to save the budget." });
    } finally {
      setBusy("");
    }
  };

  const remove = async () => {
    if (busy || !editable || !budget) return;
    if (!(await confirmAction(`Delete budget ${budget.descr}?`, "Its groups and accounts are deleted too."))) return;
    setBusy("delete");
    try {
      const res = await deleteBudget(budget.id);
      const saved = ok(res, "Unable to delete the budget.");
      notifySuccess(res.message);
      loadSeq.current++;
      take(saved);
      setTab("budget");
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to delete the budget." });
    } finally {
      setBusy("");
    }
  };

  // A tab's save: the response is the budget (and group) again.
  const onSaved = (saved) => {
    loadSeq.current++;
    setData(saved);
  };

  const print = async (kind) => {
    if (busy || !budget) return;
    if (!months.from || !months.to) return;
    if (months.to < months.from) {
      notifyError("The month to can't be before the month from.");
      return;
    }
    setBusy("print");
    try {
      await printBudget(kind, budget.id, months.from, months.to);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to print the budget." });
    } finally {
      setBusy("");
    }
  };

  if (!data) return <SDLPageLoader />;

  const pickerOpts = list.map((b) => ({ value: b.id, label: budgetLabel(b) }));
  const copyOpts = list.map((b) => ({ value: b.id, label: budgetLabel(b) }));
  const groups = data.groups || [];
  const tabs = [
    { key: "budget", label: "Budget" },
    ...(budget
      ? [
          { key: "group", label: "Budget Group", count: groups.length },
          { key: "account", label: "Budget A/c" },
          { key: "summary", label: "Budget Summary" },
        ]
      : []),
  ];
  const head = budget && (
    <div className="epp-bdg-head">
      <span>
        <strong>Budget:</strong> {budget.descr}
      </span>
      <span>
        <strong>Date:</strong> {formatDashDate(budget.from)} to {formatDashDate(budget.to)}
      </span>
      <span>
        <strong>Site:</strong> {budget.sites}
      </span>
    </div>
  );
  const recordColumns = [
    { field: "sites", header: "Site Code", style: { width: "16%" } },
    { field: "descr", header: "Description" },
    { header: "Date From", style: { width: "11%" }, body: (b) => formatDashDate(b.from) },
    { header: "Date To", style: { width: "11%" }, body: (b) => formatDashDate(b.to) },
    { field: "groups", header: "Groups", style: { width: "8%" }, className: "text-end", alignHeader: "right" },
  ];

  return (
    <>
      <EppPageHeader title={TITLE}>
        <div className="epp-mst-actions epp-ct-actions">
          <EppChangeLogButton
            screen="budget_groups"
            code={budget?.id || ""}
            title={budget?.descr || ""}
            disabled={data.failed}
          />
          <div className="epp-ct-picker">
            <SDLReactSelect
              value={budget?.id || ""}
              options={pickerOpts}
              onChange={(id) => {
                setView("form");
                open(id || "");
              }}
              placeholder={`Budgets (${list.length})`}
              isDisabled={Boolean(busy) || data.failed}
            />
          </div>
          <EppViewToggle
            view={view}
            onToggle={() => setView((v) => (v === "table" ? "form" : "table"))}
            disabled={Boolean(busy) || data.failed}
          />
        </div>
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {view === "table" ? (
            <>
              <EppRecordsTitle>Budgets ({list.length})</EppRecordsTitle>
              <EppRecordsTable
                rows={list.map((b) => ({ ...b, code: b.id }))}
                columns={recordColumns}
                openCode={budget?.id ?? null}
                disabled={Boolean(busy)}
                changedWidth="150px"
                onOpen={(id) => {
                  setView("form");
                  setTab("budget");
                  open(id);
                }}
              />
            </>
          ) : busy === "load" ? (
            <SDLPageLoader />
          ) : (
            <EppTabs tabs={tabs} active={tab} onChange={setTab}>
              {tab === "budget" && (
                <form
                  noValidate
                  onSubmit={(event) => {
                    event.preventDefault();
                    save();
                  }}
                >
                  <VendorGrid
                    fields={[
                      ["descr", "Description", "formula", null, true, "col-lg-6 col-md-12"],
                      ["from", "Date From", "date", null, true, "col-lg-3 col-md-6"],
                      ["to", "Date To", "date", null, true, "col-lg-3 col-md-6"],
                      ["sites", "Site Code", "multi", data.sites || [], true, "col-lg-6 col-md-12"],
                      ...(budget
                        ? []
                        : [
                            [
                              "copyFrom",
                              "Structure Copy From Existing Budget",
                              "select",
                              copyOpts,
                              false,
                              "col-lg-6 col-md-12",
                            ],
                          ]),
                    ]}
                    values={form}
                    setField={setField}
                    errors={errors}
                    disabled={Boolean(busy) || !editable}
                    sizes={{ descr: data.sizes?.descr }}
                    idPrefix="epp-bdg"
                  />
                  {editable && (
                    <div className="epp-vnd-form-actions">
                      <SaveButton
                        type="submit"
                        onClick={undefined}
                        isSubmitting={busy === "budget"}
                        disabled={Boolean(busy)}
                      >
                        {budget ? "Update" : "Save"}
                      </SaveButton>
                      {budget && (
                        <button
                          type="button"
                          className="btn btn-danger"
                          onClick={() => remove()}
                          disabled={Boolean(busy)}
                        >
                          {busy === "delete" ? "Deleting..." : "Delete"}
                        </button>
                      )}
                      <CancelButton onClick={cancel} disabled={Boolean(busy)} />
                    </div>
                  )}
                </form>
              )}
              {tab === "group" && budget && (
                <>
                  {head}
                  <BudgetGroupTab
                    data={data}
                    editable={editable}
                    busy={busy}
                    setBusy={setBusy}
                    onSaved={onSaved}
                    onOpenAccounts={(gid) => {
                      setTab("account");
                      open(budget.id, gid);
                    }}
                  />
                </>
              )}
              {tab === "account" && budget && (
                <>
                  {head}
                  <BudgetAcTab
                    data={data}
                    editable={editable}
                    busy={busy}
                    setBusy={setBusy}
                    onSaved={onSaved}
                    onPickGroup={(gid) => open(budget.id, gid)}
                  />
                </>
              )}
              {tab === "summary" && budget && (
                <>
                  {head}
                  <div className="row g-3 align-items-end">
                    <div className="col-lg-3 col-md-4">
                      <label className="form-label">Month From</label>
                      <SDLReactSelect
                        value={months.from}
                        options={periods}
                        onChange={(v) => setMonths((m) => ({ ...m, from: v || "" }))}
                        isClearable={false}
                        isDisabled={Boolean(busy)}
                      />
                    </div>
                    <div className="col-lg-3 col-md-4">
                      <label className="form-label">Month To</label>
                      <SDLReactSelect
                        value={months.to}
                        options={periods}
                        onChange={(v) => setMonths((m) => ({ ...m, to: v || "" }))}
                        isClearable={false}
                        isDisabled={Boolean(busy)}
                      />
                    </div>
                    <div className="col-lg-6 col-md-4">
                      <div className="epp-bdg-prints">
                        <button
                          type="button"
                          className="btn btn-primary epp-get-btn"
                          onClick={() => print("summary")}
                          disabled={Boolean(busy) || !periods.length}
                        >
                          Summary
                        </button>
                        <button
                          type="button"
                          className="btn btn-outline-primary epp-get-btn"
                          onClick={() => print("detail")}
                          disabled={Boolean(busy) || !periods.length}
                        >
                          Summary Details
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="form-text mt-2">
                    Summary: budget and actual of each group per month; Summary Details: the actual of each account.
                  </div>
                </>
              )}
            </EppTabs>
          )}
        </div>
      </div>
    </>
  );
};

export default EppBudgetGroups;
