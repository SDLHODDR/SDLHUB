import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLInput from "../../../../../shared/components/form/SDLInput";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import {
  getCodeTable,
  getCodeTableRow,
  getCodeTableRows,
  saveCodeTableRow,
} from "../../../services/eppCodeTableService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTabs from "../../../components/common/EppTabs";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import "../../../components/common/eppPickerLayout.css";
import "./eppCodeTable.css";

const NEW = null; // `selected` while adding

// kind -> the page's menu name, for its change log.
const LOG_SCREEN = {
  state: "edit_state",
  station: "edit_station",
  country: "edit_country",
  currency: "edit_currency",
  tranref: "edit_tran_ref",
  distorder: "edit_distorder_type",
  finent: "finent",
  site: "site",
  location: "edit_location",
};

/** What a field accepts while typing: whole numbers, decimals (up to `scale` places) or text. */
const typed = (field, text) => {
  if (field.type === "number" || field.format === "pin") return text.replace(/\D/g, "");
  if (field.type === "decimal") {
    const [whole = "", ...rest] = text.replace(/[^\d.]/g, "").split(".");
    if (!rest.length) return whole;
    return `${whole}.${rest.join("").slice(0, field.scale ?? 6)}`;
  }
  return text;
};
const isNumeric = (field) => field.type === "number" || field.type === "decimal";

/** Empty form for the configured fields. */
const emptyForm = (config) => ({
  code: "",
  values: Object.fromEntries((config?.fields || []).map((f) => [f.name, ""])),
});

/** The fields in their sections, in order: [{title, fields}] (one untitled group when none has a section). */
const sectionsOf = (fields) =>
  fields.reduce((list, f) => {
    const title = f.section || "";
    const last = list[list.length - 1];
    if (last && last.title === title) last.fields.push(f);
    else list.push({ title, fields: [f] });
    return list;
  }, []);

/*
 * System code tables kept one record at a time (old "Maintenance" pages): State, Station,
 * Dist Order A/c Inst, Companies, Sites ... The fields come from the server (getCodeTable.php),
 * so one screen serves them all. Pick a record from the dropdown at the top right to change
 * it (the page opens on an empty form for a new one; no Add New); a typed code is set only when adding, an automatic one (config.autoKey) is
 * never shown. Text is saved in capitals, as before (keepCase fields as typed). Fields may sit
 * under section headings; read-only ones are shown, not saved. `extra({code, record})` adds
 * a panel below the form for an open record. The page opens empty, with nothing selected.
 * The toggle next to the dropdown swaps the form for a table of every record with its values
 * (selects shown by their option text); a row's Update button opens it in the form, and
 * toggling back shows the empty form.
 * recentFirst: the tables start with the last changed record and have a wider Last Changed column (Location).
 * Opt-in layout (Sites):
 *   fieldCols  { [fieldName | "code"]: "col-..." } column classes in place of the defaults
 *   tabs       { formLabel, label, render({ code, record }) } the form on a first tab, and a second tab
 *              (disabled until a record is open) with render's content; the section heading named
 *              like the first tab is left out (the tab says it)
 */
const EppCodeTableScreen = ({ kind, entry, defaultTitle, extra, fieldCols = null, tabs = null, recentFirst = false }) => {
  const [setup, setSetup] = useState(null); // {config, options, list}
  const [selected, setSelected] = useState(NEW); // record code, NEW = adding
  // The open record: {key: code, data}; loading until key matches.
  const [result, setResult] = useState({ key: undefined, data: null });
  const [form, setForm] = useState({ key: NEW, ...emptyForm(null) });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState("form"); // form | table
  const [tab, setTab] = useState("form"); // form | extra (with `tabs`)
  // Every record for the table view: loaded when the table is opened (again after a save).
  const [rows, setRows] = useState({ data: [], loaded: false, loading: false });

  /* ---------- setup and records ---------- */
  useEffect(() => {
    let active = true;
    getCodeTable(kind)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the records.");
        if (!active) return;
        setSetup(res.data);
        setForm({ key: NEW, ...emptyForm(res.data.config) });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, {
          context: `Load ${kind}`,
          fallback: "Unable to load the records.",
        });
        setSetup({
          config: { fields: [] },
          options: {},
          list: [],
          failed: true,
        });
      });
    return () => {
      active = false;
    };
  }, [kind]);

  /* ---------- the open record ---------- */
  const loadedKey = result.key;
  useEffect(() => {
    if (selected === NEW || loadedKey === selected) return undefined;
    let active = true;
    getCodeTableRow(kind, selected)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the record.");
        if (!active) return;
        setResult({ key: selected, data: res.data });
        setForm({
          key: selected,
          code: res.data.code,
          values: { ...res.data.values },
        });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, {
          context: `Load ${kind} record`,
          fallback: "Unable to load the record.",
        });
        setSelected(NEW);
      });
    return () => {
      active = false;
    };
  }, [kind, selected, loadedKey]);

  /* ---------- every record (table view) ---------- */
  // Shown in the table view, and below the form while a record is open (Cancel clears it).
  const rowsNeeded = setup !== null && !setup.failed && !rows.loaded && (view === "table" || selected !== NEW);
  useEffect(() => {
    if (!rowsNeeded) return undefined;
    let active = true;
    getCodeTableRows(kind)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the records.");
        if (active) setRows({ data: res.data || [], loaded: true, loading: false });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: `Load ${kind} records`, fallback: "Unable to load the records." });
        if (active) setRows({ data: [], loaded: true, loading: false });
      });
    return () => {
      active = false;
    };
  }, [kind, rowsNeeded]);

  const config = setup?.config;
  const fields = useMemo(() => config?.fields || [], [config]);
  const sections = useMemo(() => sectionsOf(fields), [fields]);
  const loading = selected !== NEW && result.key !== selected;
  const record = selected !== NEW && !loading ? result.data : null;
  const values =
    form.key === selected ? form : record ? { code: record.code, values: record.values } : emptyForm(config);

  const listOptions = useMemo(() => (setup?.list || []).map((r) => ({ value: r.code, label: r.label })), [setup]);

  /** A select's options, plus the record's own value when it is no longer offered (inactive). */
  const optionsFor = (field) => {
    const list = setup?.options?.[field.options] || [];
    const own = values.values[field.name];
    return own && !list.some((o) => o.value === own) ? [...list, { value: own, label: `${own} (inactive)` }] : list;
  };

  /* ---------- actions ---------- */
  const open = (code) => {
    if (saving) return;
    setErrors({});
    if (code !== NEW && code === result.key && result.data) {
      setForm({
        key: code,
        code: result.data.code,
        values: { ...result.data.values },
      });
    } else {
      setForm({ key: code, ...emptyForm(config) });
    }
    setSelected(code);
  };

  const setCode = (code) => {
    setForm({ ...values, key: selected, code });
    setErrors((prev) => ({ ...prev, code: "" }));
  };

  const setField = (name, value) => {
    setForm({
      ...values,
      key: selected,
      values: { ...values.values, [name]: value },
    });
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSave = async () => {
    if (saving || loading || !config) return;
    const isNew = selected === NEW;
    const next = {};
    if (isNew && !config.autoKey && !values.code.trim())
      next.code = `Please enter the ${config.keyLabel.toLowerCase()}.`;
    fields.forEach((f) => {
      if (f.required && !f.readonly && !String(values.values[f.name] ?? "").trim()) {
        next[f.name] = `Please ${f.type === "select" ? "select" : "enter"} the ${f.label.toLowerCase()}.`;
      }
    });
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const res = await saveCodeTableRow({
        kind,
        isNew,
        code: isNew ? values.code : selected,
        values: values.values,
      });
      if (!res?.status)
        throw Object.assign(new Error(res?.message || "Unable to save."), {
          data: res,
        });
      const saved = res.data.record;
      setSetup((prev) => ({ ...prev, list: res.data.list }));
      setResult({ key: saved.code, data: saved });
      setForm({
        key: saved.code,
        code: saved.code,
        values: { ...saved.values },
      });
      setSelected(saved.code);
      setRows((prev) => ({ ...prev, loaded: false }));
      notifySuccess(res.message || "Saved successfully.");
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else
        handleError(error, {
          context: `Save ${kind}`,
          fallback: "Unable to save.",
        });
    } finally {
      setSaving(false);
    }
  };

  // Cancel clears everything: no record selected in the top dropdown, all fields empty.
  const handleCancel = () => {
    if (saving) return;
    setErrors({});
    setForm({ key: NEW, ...emptyForm(config) });
    setSelected(NEW);
    setTab("form");
  };

  // Table <-> form; back to the form shows the empty form (as the HRMS screens).
  const toggleView = () => {
    if (saving) return;
    if (view === "table") {
      handleCancel();
      setView("form");
    } else {
      setView("table");
    }
  };

  // A row's Update button: that record in the form.
  const editFromTable = (code) => {
    open(code);
    setView("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  /* ---------- view ---------- */
  const pageTitle = entry?.screen.name || config?.title || defaultTitle;
  const busy = saving || loading;

  if (setup === null) return <SDLPageLoader />;

  /** A value as the table shows it: a select's option text, else the value itself. */
  const shown = (f, value) => {
    if (value === "" || value == null) return "";
    if (f.type !== "select") return value;
    const opt = (setup?.options?.[f.options] || []).find((o) => o.value === value);
    return opt ? opt.label : value;
  };

  // Short-valued columns: Yes/No and rounding choices, tiny codes, and small-scale decimals like Round To.
  const narrow = (f) =>
    ["yesNo", "round"].includes(f.options) || (f.max && f.max <= 4) || (f.type === "decimal" && (f.scale ?? 6) <= 3);
  const showChanged = rows.data.some((r) => r.changedOn);

  const tableColumns = [
    ...(config?.autoKey
      ? []
      : [
          {
            field: "code",
            header: config?.keyLabel || "Code",
            sortable: true,
            style: { width: "110px" },
            className: "fw-semibold",
            body: (r) => r.code.trim() || "(blank)",
          },
        ]),
    ...fields.map((f) => ({
      field: `values.${f.name}`,
      header: f.label,
      sortable: true,
      ...(narrow(f) ? { style: { width: "90px" } } : {}),
      // Short values (Round To etc.) read better left-aligned with their headers; wide numbers stay right.
      className: isNumeric(f) && !narrow(f) ? "text-end" : "",
      body: (r) => shown(f, r.values?.[f.name]),
    })),
    ...(showChanged
      ? [
          {
            header: "Last Changed",
            style: { width: recentFirst ? "18%" : "110px" },
            className: recentFirst ? "text-nowrap" : "",
            body: (r) =>
              r.changedOn && (
                <>
                  {r.changedOn}
                  {r.changedBy && <div className="text-muted small">{r.changedBy}</div>}
                </>
              ),
          },
        ]
      : []),
    {
      header: "Action",
      style: { width: "70px" },
      className: "text-center",
      body: (r) => <EditButton ariaLabel="Update" onClick={() => editFromTable(r.code)} disabled={saving} />,
    },
  ];
  // Fits the card; only a table with many columns (e.g. Sites) keeps a minimum width and scrolls.
  const columnCount = fields.length + (config?.autoKey ? 0 : 1) + (showChanged ? 1 : 0) + 1;
  const tableStyle = columnCount > 10 ? { minWidth: `${columnCount * 115}px` } : { width: "100%", minWidth: 0 };

  const recordsTable = (
    <SDLDataTable
      data={recentFirst ? lastChangedFirst(rows.data) : rows.data}
      columns={tableColumns}
      dataKey="code"
      loading={!rows.loaded}
      emptyMessage="No records."
      removableSort
      tableStyle={tableStyle}
      rowClassName={(r) => (view === "form" && selected !== NEW && r.code === selected ? "epp-ct-row-open" : "")}
    />
  );

  const colOf = (name, fallback) => fieldCols?.[name] || fallback;

  const renderField = (f) => {
    const value = values.values[f.name] ?? "";
    const error = errors[f.name];
    if (f.type === "select") {
      return (
        <>
          <label className="form-label">
            {f.label}
            {f.required && <span className="text-danger ms-1">*</span>}
          </label>
          <SDLReactSelect
            value={value}
            options={optionsFor(f)}
            onChange={(next) => setField(f.name, next || "")}
            isClearable={!f.required}
            isDisabled={busy}
            hasError={Boolean(error)}
          />
          {error && <div className="invalid-feedback d-block">{error}</div>}
        </>
      );
    }
    if (f.readonly) {
      return (
        <SDLInput
          id={`epp-ct-${kind}-${f.name}`}
          label={f.label}
          value={value}
          placeholder="None"
          disabled
          readOnly
          title={value}
        />
      );
    }
    return (
      <SDLInput
        id={`epp-ct-${kind}-${f.name}`}
        label={f.label}
        required={f.required}
        value={value}
        onChange={(event) => setField(f.name, typed(f, event.target.value))}
        maxLength={f.max || undefined}
        inputMode={f.type === "number" ? "numeric" : f.type === "decimal" ? "decimal" : undefined}
        error={error}
        disabled={busy}
        autoComplete="off"
        className={isNumeric(f) || f.keepCase ? "" : "epp-ct-upper"}
      />
    );
  };

  const formView = (
    <form
      noValidate
      className={loading ? "d-none" : ""}
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      {(sections.length ? sections : [{ title: "", fields: [] }]).map((section, index) => (
        <div className="epp-ct-sec" key={section.title || index}>
          {section.title && section.title !== tabs?.formLabel && (
            <h6 className="epp-ct-section">
              <i className="ti ti-edit" /> {section.title}
            </h6>
          )}
          <div className="row g-3">
            {index === 0 && !config?.autoKey && (
              <div className={colOf("code", "col-lg-3 col-md-6")}>
                <SDLInput
                  id={`epp-ct-${kind}-code`}
                  label={config?.keyLabel || "Code"}
                  required={selected === NEW}
                  value={selected === NEW ? values.code : values.code.trim() || "(blank)"}
                  onChange={(event) => setCode(event.target.value.replace(/\s/g, ""))}
                  maxLength={config?.keyMax || undefined}
                  error={errors.code}
                  disabled={selected !== NEW || busy}
                  autoComplete="off"
                  className="epp-ct-upper"
                />
              </div>
            )}
            {section.fields.map((f) => (
              <div className={colOf(f.name, f.wide ? "col-lg-6 col-md-12" : "col-lg-3 col-md-6")} key={f.name}>
                {renderField(f)}
              </div>
            ))}
          </div>
        </div>
      ))}

      <div className="d-flex justify-content-center gap-2 mt-4">
        <SaveButton type="submit" onClick={undefined} isSubmitting={saving} disabled={loading || setup.failed} />
        <CancelButton onClick={handleCancel} disabled={busy} />
      </div>
    </form>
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
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table"
                ? `All ${config?.title || defaultTitle} (${rows.loaded ? rows.data.length : listOptions.length})`
                : selected === NEW
                  ? `New ${config?.title || defaultTitle}`
                  : listOptions.find((o) => o.value === selected)?.label || selected}
            </h5>
            <div className="epp-mst-actions epp-ct-actions">
              <EppChangeLogButton
                screen={LOG_SCREEN[kind]}
                code={selected ?? ""}
                title={listOptions.find((o) => o.value === selected)?.label}
                disabled={setup.failed}
              />
              <div className="epp-ct-picker">
                <SDLReactSelect
                  value={selected ?? ""}
                  options={listOptions}
                  onChange={(next) => next != null && next !== "" && next !== selected && open(next)}
                  placeholder={`${config?.title || defaultTitle} (${listOptions.length})`}
                  isClearable={false}
                  isDisabled={saving || setup.failed}
                />
              </div>
              {/* Table / form toggle: filled navy (btn-secondary, as the Cancel button). */}
              <button
                type="button"
                className="btn btn-secondary epp-ct-view-btn"
                onClick={toggleView}
                disabled={saving || setup.failed}
                title={view === "table" ? "Switch to form view" : "Switch to table view"}
                aria-label={view === "table" ? "Switch to form view" : "Switch to table view"}
              >
                <i className={`ti ${view === "table" ? "ti-forms" : "ti-table"}`} />
              </button>
            </div>
          </div>

          {view === "table" ? (
            recordsTable
          ) : (
            <>
              {record?.changedOn && (
                <div className="epp-ct-changed">
                  <i className="ti ti-history" /> Last changed on <b>{record.changedOn}</b>
                  {record.changedBy && (
                    <>
                      {" "}
                      by <b>{record.changedBy}</b>
                    </>
                  )}
                </div>
              )}

              {loading && <SDLPageLoader />}

              {tabs ? (
                <EppTabs
                  tabs={[
                    { key: "form", label: tabs.formLabel },
                    { key: "extra", label: tabs.label, disabled: !record },
                  ]}
                  active={record ? tab : "form"}
                  onChange={setTab}
                >
                  {record && tab === "extra" ? tabs.render({ code: selected, record }) : formView}
                </EppTabs>
              ) : (
                formView
              )}

              {record && extra && extra({ code: selected, record })}

              {/* Every record below the form while one is open (the open one highlighted); Cancel clears it. */}
              {selected !== NEW && (
                <>
                  <h6 className="epp-ct-list-title">
                    All {config?.title || defaultTitle} ({rows.loaded ? rows.data.length : listOptions.length})
                  </h6>
                  {recordsTable}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppCodeTableScreen;
