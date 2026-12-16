import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLInput from "../../../../shared/components/form/SDLInput";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../shared/components/calendar/SDLCalendar";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { isoToDate, toISODate } from "../../../../shared/utils/formatUtils";
import { getAcctPeriod, getAcctPeriods, saveAcctPeriod } from "../../services/eppAcctPeriodService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../components/common/EppRecordsTable";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import "../../components/common/eppPickerLayout.css";
import "./codeTable/eppCodeTable.css";

const NEW = null; // `selected` while adding
const EMPTY = { code: "", fromDate: "", toDate: "", docPrefix: "", status: "" };

/** Months from one ISO date's month to another's (what saving will write), e.g. 12. */
const monthCount = (from, to) => {
  const a = isoToDate(from);
  const b = isoToDate(to);
  if (!a || !b || b <= a) return 0;
  return (b.getFullYear() - a.getFullYear()) * 12 + b.getMonth() - a.getMonth() + 1;
};

/*
 * EPP > System > FinEnt Master > Account Period (old acct_period.php, "Account Period
 * Maintenance"). The empty form adds a period: code, from / to date, document prefix and status;
 * saving writes the period and each of its months (BCS_PERIOD). As before, a saved period is not
 * changed here: picking one shows it with its months. The page opens empty, with nothing selected.
 * The navy toggle beside the picker lists every period (View opens it).
 */
const EppAcctPeriod = ({ entry }) => {
  const [setup, setSetup] = useState(null); // {list, sizes, statuses}
  const [selected, setSelected] = useState(NEW);
  const [result, setResult] = useState({ key: undefined, data: null }); // the open period
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState("form"); // form | table

  useEffect(() => {
    let active = true;
    getAcctPeriods()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the periods.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load account periods", fallback: "Unable to load the periods." });
        setSetup({ list: [], sizes: {}, statuses: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const loadedKey = result.key;
  useEffect(() => {
    if (selected === NEW || loadedKey === selected) return undefined;
    let active = true;
    getAcctPeriod(selected)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the period.");
        if (active) setResult({ key: selected, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load account period", fallback: "Unable to load the period." });
        setSelected(NEW);
      });
    return () => {
      active = false;
    };
  }, [selected, loadedKey]);

  const listOptions = useMemo(() => (setup?.list || []).map((r) => ({ value: r.code, label: r.label })), [setup]);
  const statusLabel = (value) => setup?.statuses?.find((s) => s.value === value)?.label || value;

  const loading = selected !== NEW && result.key !== selected;
  const record = selected !== NEW && !loading ? result.data : null;
  const values = record
    ? {
        code: record.code,
        fromDate: record.fromDate,
        toDate: record.toDate,
        docPrefix: record.docPrefix,
        status: record.status,
      }
    : form;
  const locked = Boolean(record) || saving || loading;
  const months = monthCount(values.fromDate, values.toDate);

  const open = (code) => {
    if (saving) return;
    setErrors({});
    setForm(EMPTY);
    setSelected(code);
  };

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSave = async () => {
    if (saving || record || setup?.failed) return;
    const next = {};
    if (!form.code.trim()) next.code = "Please enter the code.";
    if (!form.fromDate) next.fromDate = "Please select the from date.";
    if (!form.toDate) next.toDate = "Please select the to date.";
    else if (form.fromDate && form.toDate <= form.fromDate) next.toDate = "To date must be after the from date.";
    if (!form.docPrefix.trim()) next.docPrefix = "Please enter the document prefix.";
    if (!form.status) next.status = "Please select the status.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const res = await saveAcctPeriod(form);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      const saved = res.data.record;
      setSetup((prev) => ({ ...prev, list: res.data.list }));
      setResult({ key: saved.code, data: saved });
      setForm(EMPTY);
      setSelected(saved.code);
      notifySuccess(res.message || "Saved successfully.");
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save account period", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  // Cancel clears everything: no period selected, all fields empty.
  const handleCancel = () => {
    if (saving) return;
    open(NEW);
  };

  // Table <-> form; back to the form shows the empty form.
  const toggleView = () => {
    if (saving) return;
    if (view === "table") open(NEW);
    setView(view === "table" ? "form" : "table");
  };
  const openFromTable = (code) => {
    open(code);
    setView("form");
  };

  const pageTitle = entry?.screen.name || "Account Period";

  if (setup === null) return <SDLPageLoader />;

  const dateField = (name, label) => (
    <>
      <label className="form-label">
        {label}
        {!record && <span className="text-danger ms-1">*</span>}
      </label>
      <SDLCalendar
        value={isoToDate(values[name])}
        onChange={(date) => setField(name, date ? toISODate(date) : "")}
        minDate={name === "toDate" ? isoToDate(values.fromDate) || undefined : undefined}
        allowAllDates
        showHolidays={false}
        disabled={locked}
        inputClassName={errors[name] ? "is-invalid" : ""}
      />
      {errors[name] && <div className="invalid-feedback d-block">{errors[name]}</div>}
    </>
  );

  const monthColumns = [
    { header: "#", body: (_row, options) => options.rowIndex + 1, style: { width: "60px" } },
    { header: "Period Code", field: "code", style: { width: "140px" } },
    { header: "From Date", field: "from", style: { width: "160px", whiteSpace: "nowrap" } },
    { header: "To Date", field: "to", style: { width: "160px", whiteSpace: "nowrap" } },
  ];

  const periods = setup.list || [];
  const recordsTable = (
    <EppRecordsTable
      rows={periods}
      columns={[
        {
          field: "code",
          header: "Accounting Year",
          sortable: true,
          className: "fw-semibold",
          style: { width: "150px" },
        },
        { field: "fromDate", header: "From Date", style: { whiteSpace: "nowrap" } },
        { field: "toDate", header: "To Date", style: { whiteSpace: "nowrap" } },
        { field: "docPrefix", header: "Document Prefix", sortable: true },
        { field: "status", header: "Status", sortable: true, body: (r) => statusLabel(r.status) },
      ]}
      openCode={view === "form" ? selected : null}
      onOpen={openFromTable}
      disabled={saving}
      view
    />
  );

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "System" },
            { text: entry?.menu.name || "FinEnt Master" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table"
                ? `All Account Periods (${periods.length})`
                : selected === NEW
                  ? "New Account Period"
                  : `Period ${selected}`}
              {view === "form" && record && (
                <Badge
                  text={statusLabel(record.status)}
                  className={`${record.status === "A" ? "bg-success" : "bg-secondary"} ms-2`}
                />
              )}
            </h5>
            <div className="epp-mst-actions epp-ct-actions">
              <EppChangeLogButton
                screen="acct_period"
                code={selected === NEW ? "" : selected}
                disabled={setup.failed}
              />
              <div className="epp-ct-picker">
                <SDLReactSelect
                  value={selected ?? ""}
                  options={listOptions}
                  onChange={(next) => next && (next !== selected || view === "table") && openFromTable(next)}
                  placeholder={`Account Period (${listOptions.length})`}
                  isClearable={false}
                  isDisabled={saving || setup.failed}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={saving || setup.failed} />
            </div>
          </div>

          {view === "table" && !setup.failed && recordsTable}

          {view === "form" && record?.changedOn && (
            <div className="epp-ct-changed">
              <i className="ti ti-history" /> Added on <b>{record.changedOn}</b>
              {record.changedBy && (
                <>
                  {" "}
                  by <b>{record.changedBy}</b>
                </>
              )}
              . A saved period can't be changed here.
            </div>
          )}

          {view === "form" && loading && <SDLPageLoader />}

          <form
            noValidate
            className={loading || view === "table" ? "d-none" : ""}
            onSubmit={(event) => {
              event.preventDefault();
              handleSave();
            }}
          >
            <div className="row g-3">
              {/* All on one row: the year code and the prefix are short (6 / 1 characters). */}
              <div className="col-lg-2 col-md-4">
                <SDLInput
                  id="epp-ap-code"
                  label="Accounting Year"
                  required={!record}
                  value={values.code}
                  onChange={(event) => setField("code", event.target.value.replace(/\s/g, ""))}
                  maxLength={setup.sizes?.CODE || undefined}
                  error={errors.code}
                  disabled={locked}
                  autoComplete="off"
                  className="epp-ct-upper"
                />
              </div>
              <div className="col-lg-3 col-md-4">{dateField("fromDate", "From Date")}</div>
              <div className="col-lg-3 col-md-4">{dateField("toDate", "To Date")}</div>
              <div className="col-lg-2 col-md-6">
                <SDLInput
                  id="epp-ap-prefix"
                  label="Document Prefix"
                  required={!record}
                  value={values.docPrefix}
                  onChange={(event) => setField("docPrefix", event.target.value.replace(/[^A-Za-z0-9]/g, ""))}
                  maxLength={setup.sizes?.DOC_PREFIX || undefined}
                  error={errors.docPrefix}
                  disabled={locked}
                  autoComplete="off"
                  className="epp-ct-upper"
                />
              </div>
              <div className="col-lg-2 col-md-6">
                <label className="form-label">
                  Status
                  {!record && <span className="text-danger ms-1">*</span>}
                </label>
                <SDLReactSelect
                  value={values.status}
                  options={setup.statuses || []}
                  onChange={(next) => setField("status", next || "")}
                  isClearable={false}
                  isDisabled={locked}
                  hasError={Boolean(errors.status)}
                />
                {errors.status && <div className="invalid-feedback d-block">{errors.status}</div>}
              </div>
              {!record && months > 0 && (
                <div className="col-12">
                  <div className="epp-ct-changed mb-0 w-100">
                    <i className="ti ti-calendar-month" /> Saving adds <b>{months}</b> accounting period
                    {months === 1 ? "" : "s"} (months) to the year.
                  </div>
                </div>
              )}
            </div>

            <div className="d-flex justify-content-center gap-2 mt-4">
              {!record && (
                <SaveButton
                  type="submit"
                  onClick={undefined}
                  isSubmitting={saving}
                  disabled={loading || setup.failed}
                />
              )}
              <CancelButton onClick={handleCancel} disabled={saving || loading} />
            </div>
          </form>

          {view === "form" && record && (
            <div className="epp-ct-extra">
              <h6 className="epp-ct-section">
                <i className="ti ti-calendar-month" /> Accounting Periods
                <span className="epp-mst-count">{record.months.length}</span>
              </h6>
              {/* Four short columns: a compact table, not stretched across the page. */}
              <div className="epp-ap-months">
                <SDLDataTable
                  data={record.months}
                  columns={monthColumns}
                  dataKey="code"
                  paginator={false}
                  tableStyle={{ width: "100%", minWidth: "480px" }}
                  emptyMessage="No accounting periods for this year."
                />
              </div>
            </div>
          )}

          {view === "form" && record && (
            <>
              <EppRecordsTitle>All Account Periods ({periods.length})</EppRecordsTitle>
              {recordsTable}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppAcctPeriod;
