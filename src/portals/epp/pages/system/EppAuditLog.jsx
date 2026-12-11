import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLInput from "../../../../shared/components/form/SDLInput";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../shared/components/buttons/DeleteButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { deleteAuditColumn, getAuditTable, getAuditTables, saveAuditColumn } from "../../services/eppAuditLogService";
import { EPP_HOME } from "../../menu/eppMenuData";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import "../../components/common/eppPickerLayout.css";
import "./eppAuditLog.css";

const toOptions = (names) => names.map((name) => ({ value: name, label: name }));

/** Form values for a table, from its saved setup. */
const formFrom = (table, data) => ({
  table,
  group: data?.group || "",
  description: data?.description || "",
  column: "",
  columnDesc: "",
  keys: data?.keyColumns || [],
});

const triggerBadge = (data) => {
  const trigger = data?.trigger;
  if (!data?.configured || !trigger) return null;
  if (!trigger.exists) return { text: "No trigger", className: "bg-danger" };
  if (trigger.status !== "VALID") return { text: "Trigger invalid", className: "bg-danger" };
  if (!trigger.enabled) return { text: "Trigger disabled", className: "bg-warning" };
  return { text: "Trigger active", className: "bg-success" };
};

/*
 * EPP > System > Masters > Audit Log (old audit_log.php, "Audit Setup").
 * Chooses which columns of a table have their changes logged. Audited tables are in the
 * dropdown at the top right; the Table Name dropdown sets up another table. For a table:
 * group name, description and the columns that identify a row in the log (primary key
 * always included) apply to the whole table; each save adds one audited column. Saving or
 * deleting a column rebuilds the table's trigger on the server, as before. The audited columns
 * are listed with when / by whom auditing was set and their key (query) columns; the logged
 * changes are shown on the masters' own pages ("Last Update", e.g. Vendor Master > Customer).
 * The page opens empty, with nothing selected; Cancel goes back to that (no table, empty form).
 */
const EppAuditLog = ({ entry }) => {
  // The open table. Not kept in the address: the page always opens empty and the user picks.
  const [table, setTable] = useState("");

  const [tables, setTables] = useState(null); // {audited, candidates}
  const [tablesVersion, setTablesVersion] = useState(0);
  const [tableVersion, setTableVersion] = useState(0); // bumped to reload the open table
  // The open table: {key: table, data}; loading until key matches.
  const [result, setResult] = useState({ key: null, data: null });
  const [form, setForm] = useState(() => formFrom(table, null));
  const [errors, setErrors] = useState({});
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState("");

  /* ---------- tables ---------- */
  useEffect(() => {
    let active = true;
    getAuditTables()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the tables.");
        if (active) setTables(res.data || { audited: [], candidates: [] });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load audit tables", fallback: "Unable to load the tables." });
        setTables({ audited: [], candidates: [] });
      });
    return () => {
      active = false;
    };
  }, [tablesVersion]);

  /* ---------- the open table ---------- */
  const tableKey = table ? `${table}#${tableVersion}` : null;
  useEffect(() => {
    if (!tableKey) return undefined;
    let active = true;
    getAuditTable(table)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the table.");
        if (!active) return;
        const data = res.data;
        setResult({ key: tableKey, data });
        // Keep a group / description typed before the table was picked, for a new table.
        setForm((prev) => {
          const next = formFrom(table, data);
          if (!data.configured && prev.table === table) {
            next.group = prev.group;
            next.description = prev.description;
          }
          return next;
        });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load audit table", fallback: "Unable to load the table." });
        setResult({ key: tableKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [table, tableKey]);

  const loading = Boolean(tableKey) && result.key !== tableKey;
  const data = table && !loading ? result.data : null;
  // The form belongs to the open table (it resets when another table opens).
  const values = form.table === table ? form : formFrom(table, data);

  const audited = useMemo(() => data?.audited || [], [data]);
  const visibleAudited = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return audited;
    return audited.filter(
      (row) => row.column.toLowerCase().includes(query) || row.description.toLowerCase().includes(query),
    );
  }, [audited, search]);

  // Every audited table in the picker (no module filter).
  const listItems = useMemo(
    () =>
      (tables?.audited || []).map((t) => ({
        value: t.table,
        label: t.description ? `${t.table} - ${t.description}` : t.table,
      })),
    [tables],
  );
  const tableOptions = useMemo(() => toOptions(tables?.candidates || []), [tables]);
  const columnOptions = useMemo(() => toOptions(data?.available || []), [data]);

  /* ---------- actions ---------- */
  const openTable = (next, keep = {}) => {
    if (saving) return;
    setErrors({});
    setSearch("");
    setForm({ ...formFrom(next, null), ...keep });
    setTable(next);
  };

  const setField = (field, value) => {
    setForm({ ...values, [field]: value });
    setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const toggleKey = (name) => {
    const keys = values.keys.includes(name) ? values.keys.filter((k) => k !== name) : [...values.keys, name];
    setField("keys", keys);
    setErrors((prev) => ({ ...prev, keyColumns: "" }));
  };

  const handleSave = async () => {
    if (saving) return;
    const pk = data?.pkColumns || [];
    const keys = [...new Set([...pk, ...values.keys])];
    const next = {
      group: values.group.trim() ? "" : "Please enter the table group name.",
      table: table ? "" : "Please select the table.",
      description: values.description.trim() ? "" : "Please enter the table description.",
      column: values.column ? "" : "Please select the column.",
      columnDesc: values.columnDesc.trim() ? "" : "Please enter the column description.",
      keyColumns: !table || keys.length ? "" : "Please tick at least one column that identifies a row.",
    };
    setErrors(next);
    if (Object.values(next).some(Boolean)) return;

    setSaving(true);
    try {
      const res = await saveAuditColumn({
        table,
        group: values.group,
        description: values.description,
        column: values.column,
        columnDesc: values.columnDesc,
        keyColumns: keys,
      });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      setResult({ key: tableKey, data: res.data });
      setForm(formFrom(table, res.data));
      setTablesVersion((v) => v + 1);
      notifySuccess(`${values.column} is now audited.`);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save audit column", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  // Cancel clears everything: no table open (nothing picked at the top right), an empty form.
  const handleCancel = () => openTable("");

  const handleDelete = async (row) => {
    if (deleting || saving) return;
    const ok = await confirmAction(
      "Stop auditing this column?",
      `Changes to ${row.column} will no longer be logged. Entries already logged are kept.`,
      { confirmButtonClass: "dreampos-btn-danger" },
    );
    if (!ok) return;
    setDeleting(row.column);
    try {
      const res = await deleteAuditColumn(table, row.column);
      if (!res?.status) throw new Error(res?.message || "Unable to delete.");
      setResult({ key: tableKey, data: res.data });
      setTablesVersion((v) => v + 1);
      notifySuccess(`${row.column} is no longer audited.`);
    } catch (error) {
      handleError(error, { context: "Delete audit column", fallback: "Unable to delete." });
      setTableVersion((v) => v + 1); // reload: the server may have changed part of it
      setTablesVersion((v) => v + 1);
    } finally {
      setDeleting("");
    }
  };

  /* ---------- view ---------- */
  const pageTitle = entry?.screen.name || "Audit Log";
  const badge = triggerBadge(data);
  const busy = saving || Boolean(deleting);

  const columns = [
    { field: "description", header: "Column Desc.", body: (row) => row.description || "-" },
    { field: "column", header: "Column Name" },
    {
      field: "setOn",
      header: "Audited From",
      body: (row) => row.setOn || "-",
      style: { width: "170px", whiteSpace: "nowrap" },
    },
    { field: "setBy", header: "Audit Set By", body: (row) => row.setBy || "-", style: { minWidth: "150px" } },
    { field: "queryCols", header: "Query Columns", body: (row) => row.queryCols || "-" },
    {
      header: "Action",
      alignHeader: "center",
      style: { width: "90px", textAlign: "center" },
      body: (row) => (
        <DeleteButton
          ariaLabel={`Stop auditing ${row.column}`}
          onClick={() => handleDelete(row)}
          loading={deleting === row.column}
          disabled={busy}
        />
      ),
    },
  ];

  if (tables === null) return <SDLPageLoader />;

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
          {/* Title on the left; the audited tables list on the right (no Add New: Cancel gives an empty form). */}
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {table ? data?.description || table : "New Audit Setup"}
              {data?.configured && <span className="epp-mst-count">{audited.length}</span>}
              {badge && <Badge text={badge.text} className={`${badge.className} ms-2`} />}
            </h5>
            <div className="epp-mst-actions epp-audit-actions">
              <div className="epp-audit-picker">
                <SDLReactSelect
                  value={tables.audited.some((t) => t.table === table) ? table : ""}
                  options={listItems}
                  onChange={(next) => next && next !== table && openTable(next)}
                  placeholder={`Audited tables (${listItems.length})`}
                  isClearable={false}
                  isDisabled={busy}
                />
              </div>
            </div>
          </div>

        <form
          noValidate
          className="epp-audit-form"
          onSubmit={(event) => {
            event.preventDefault();
            handleSave();
          }}
        >
          <div className="row g-3">
            <div className="col-lg-4 col-md-6">
              <SDLInput
                id="epp-audit-group"
                label="Table Group Name"
                required
                value={values.group}
                onChange={(event) => setField("group", event.target.value)}
                error={errors.group}
                autoComplete="off"
              />
            </div>
            <div className="col-lg-4 col-md-6">
              <label className="form-label">
                Table Name<span className="text-danger ms-1">*</span>
              </label>
              <SDLReactSelect
                value={table}
                options={tableOptions}
                onChange={(next) => next && next !== table && openTable(next, { group: values.group, description: values.description })}
                placeholder="Please Select"
                isClearable={false}
                isDisabled={busy}
                hasError={Boolean(errors.table)}
              />
              {errors.table && <div className="invalid-feedback d-block">{errors.table}</div>}
            </div>
            <div className="col-lg-4 col-md-6">
              <SDLInput
                id="epp-audit-desc"
                label="Table Description"
                required
                value={values.description}
                onChange={(event) => setField("description", event.target.value)}
                error={errors.description}
                autoComplete="off"
              />
            </div>
            <div className="col-lg-4 col-md-6">
              <label className="form-label">
                Column Name<span className="text-danger ms-1">*</span>
              </label>
              <SDLReactSelect
                value={values.column}
                options={columnOptions}
                onChange={(next) => setField("column", next || "")}
                placeholder={table ? (columnOptions.length ? "Please Select" : "No more columns") : "Select the table first"}
                isDisabled={!data || busy}
                hasError={Boolean(errors.column)}
              />
              {errors.column && <div className="invalid-feedback d-block">{errors.column}</div>}
            </div>
            <div className="col-lg-4 col-md-6">
              <SDLInput
                id="epp-audit-col-desc"
                label="Column Description"
                required
                value={values.columnDesc}
                onChange={(event) => setField("columnDesc", event.target.value)}
                error={errors.columnDesc}
                autoComplete="off"
              />
            </div>
          </div>

          {loading && <SDLPageLoader />}

          {data && (
            <fieldset className="epp-audit-keys">
              <legend className="form-label">
                Row Key Columns<span className="text-danger ms-1">*</span>
              </legend>
              <p className="epp-audit-hint">
                Tick the columns that identify a row in the log. Primary key columns are always included.
              </p>
              <div className="epp-audit-key-grid">
                {data.columns.map((col) => {
                  const pk = data.pkColumns.includes(col.name);
                  return (
                    <div className="form-check" key={col.name}>
                      <input
                        className="form-check-input"
                        type="checkbox"
                        id={`epp-audit-key-${col.name}`}
                        checked={pk || values.keys.includes(col.name)}
                        disabled={pk || busy}
                        onChange={() => toggleKey(col.name)}
                      />
                      <label className="form-check-label" htmlFor={`epp-audit-key-${col.name}`} title={col.type}>
                        {col.name}
                        {pk && <span className="epp-audit-pk">PK</span>}
                      </label>
                    </div>
                  );
                })}
              </div>
              {errors.keyColumns && <div className="invalid-feedback d-block">{errors.keyColumns}</div>}
            </fieldset>
          )}

          <div className="d-flex justify-content-center gap-2 mt-3">
            <SaveButton type="submit" onClick={undefined} isSubmitting={saving} disabled={loading || Boolean(deleting)} />
            <CancelButton onClick={handleCancel} disabled={busy} />
          </div>
        </form>

        {/* The record's changes are shown on its own page (e.g. Customer's "Last Update"), not here. */}
        {data?.configured && (
          <div className="epp-audit-list">
            <div className="epp-audit-list-head">
              <h6>
                Audit Set on Columns
                <span className="epp-mst-count">{audited.length}</span>
              </h6>
              <SDLSearch value={search} onChange={setSearch} placeholder="Search columns..." className="mb-0" />
            </div>
            <SDLDataTable
              data={visibleAudited}
              columns={columns}
              paginator={false}
              tableStyle={{ minWidth: "980px" }}
              emptyMessage={search ? `No column matches "${search}".` : "No data found"}
            />
          </div>
        )}
        {!table && (
          <p className="epp-audit-hint mt-4 mb-0">
            Choose an audited table from the list at the top right, or pick a table above to start auditing it.
          </p>
        )}
        </div>
      </div>
    </>
  );
};

export default EppAuditLog;
