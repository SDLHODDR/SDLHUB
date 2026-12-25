import { useEffect, useRef, useState } from "react";
import EditButton from "../../../../shared/components/buttons/EditButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import {
  addDynamicFormRow,
  getDynamicFormLog,
  getDynamicFormPage,
  getDynamicFormTable,
  saveDynamicFormRow,
  searchDynamicForm,
} from "../../services/eppDynamicFormService";
import EppPageHeader from "../../components/common/EppPageHeader";
import DataEditableLogModal from "./dataEditable/DataEditableLogModal";
import DataEditableRowModal from "./dataEditable/DataEditableRowModal";
import { NUMERIC, typeLabel } from "./dataEditable/dataEditableUtils";
import "../../components/common/eppPickerLayout.css";
import "./codeTable/eppCodeTable.css";
import "./dataEditable/eppDataEditable.css";
import "./eppDynamicForm.css";

const TITLE = "Dynamic Form";
const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};
const EMPTY_FIND = { column: "", criteria: "", value: "" };

/*
 * EPP > System > Data Process > Dynamic Form (old dynamic_form.php): pick an EPP table with a
 * primary key (top right), find its rows by one column (Exactly, Starts with, Contains,
 * Greater Than, Is Null, ...), then change a row (Edit, or double-click it) or add one
 * (Add Row). The search is shown as SQL, to copy. Rows are changed by their key only, the key
 * can't be changed, password / OTP columns are never shown, and every change is logged with
 * the row's key (Change History). The server shows at most `maxRows` rows of a search.
 */
const EppDynamicForm = ({ entry }) => {
  const [page, setPage] = useState(null); // { tables, criteria, maxRows } | { failed }
  const [table, setTable] = useState("");
  const [meta, setMeta] = useState(null); // getDynamicFormTable's data, for `table`
  const [metaLoading, setMetaLoading] = useState(false);
  const [find, setFind] = useState(EMPTY_FIND);
  const [errors, setErrors] = useState({});
  const [result, setResult] = useState(null); // { sql, rows, more }
  const [searching, setSearching] = useState(false);
  const [modal, setModal] = useState(null); // { row, index } | { isNew: true }
  const [log, setLog] = useState(false);
  const [flash, setFlash] = useState(-1);
  const [copied, setCopied] = useState(false);
  const formRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    getDynamicFormPage()
      .then((res) => setPage(ok(res, "Unable to load the tables.")))
      .catch((error) => {
        if (error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the tables." });
        setPage({ failed: true, tables: [], criteria: [] });
      });
  }, []);

  const openTable = async (name) => {
    const mine = ++seq.current;
    setTable(name);
    setMeta(null);
    setResult(null);
    setFind(EMPTY_FIND);
    setErrors({});
    setFlash(-1);
    if (!name) return;
    setMetaLoading(true);
    try {
      const data = ok(await getDynamicFormTable(name), "Unable to load the table.");
      if (mine === seq.current) setMeta(data);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the table." });
      setTable("");
    } finally {
      if (mine === seq.current) setMetaLoading(false);
    }
  };

  if (!page) return <SDLPageLoader />;

  const criteria = page.criteria.find((c) => c.value === find.criteria);
  const needsValue = criteria ? criteria.needsValue : true;
  const setField = (name, value) => {
    setFind((prev) => ({ ...prev, [name]: value, ...(name === "criteria" && !page.criteria.find((c) => c.value === value)?.needsValue && value ? { value: "" } : {}) }));
    setErrors((prev) => ({ ...prev, [name]: "", ...(name === "criteria" ? { value: "" } : {}) }));
  };
  const showErrors = (next) => {
    setErrors(next);
    setTimeout(() => focusFirstInvalid(formRef.current), 0);
  };

  const search = async () => {
    if (searching) return;
    const next = {};
    if (!find.column) next.column = "Please pick the column.";
    if (!find.criteria) next.criteria = "Please pick the criteria.";
    if (needsValue && !find.value.trim()) next.value = "Please enter the value.";
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }
    const mine = seq.current;
    setSearching(true);
    setFlash(-1);
    try {
      const data = ok(await searchDynamicForm({ table, ...find, value: find.value.trim() }), "Unable to search.");
      if (mine === seq.current) setResult(data);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      const fieldErrors = error?.data?.errors || {};
      if (Object.keys(fieldErrors).some((k) => ["column", "criteria", "value"].includes(k))) showErrors(fieldErrors);
      else handleError(error, { context: TITLE, fallback: "Unable to search." });
    } finally {
      if (mine === seq.current) setSearching(false);
    }
  };

  const copySql = async () => {
    try {
      await navigator.clipboard.writeText(result.sql);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {
      const box = document.getElementById("epp-df-sql");
      if (box) window.getSelection()?.selectAllChildren(box);
    }
  };

  const onSaved = (row) => {
    const current = modal;
    setModal(null);
    if (!row) return;
    if (current.isNew) {
      setResult((prev) => ({ sql: prev?.sql || "", more: prev?.more || false, rows: [row, ...(prev?.rows || [])] }));
      setFlash(0);
    } else {
      setResult((prev) => ({ ...prev, rows: prev.rows.map((r, i) => (i === current.index ? row : r)) }));
      setFlash(current.index);
    }
  };

  const searchColumns = (meta?.columns || [])
    .filter((c) => c.searchable)
    .map((c) => ({ value: c.name, label: `${c.name}${c.key ? " (key)" : ""} · ${typeLabel(c)}` }));
  const column = meta?.columns.find((c) => c.name === find.column);
  const hint = column?.type === "DATE" ? "dd-Mon-yyyy, e.g. 25-Dec-2026" : column && NUMERIC.includes(column.type) ? "A number" : "Not case-sensitive";

  const cellBody = (c) => (row) => {
    const v = row[c.name];
    if (c.secret) return <span className="epp-de-null">hidden</span>;
    if (v === "" || v == null) return <span className="epp-de-null">—</span>;
    const text = c.type === "DATE" && v.endsWith(" 00:00:00") ? v.slice(0, 10) : v;
    return <span title={v.length > 30 ? v : undefined}>{text}</span>;
  };
  const rows = result?.rows || [];
  const columns = meta
    ? [
        ...(meta.editable
          ? [
              {
                key: "__edit",
                header: "",
                frozen: true,
                className: "epp-de-act",
                headerClassName: "epp-de-act",
                body: (row) => (
                  <EditButton onClick={() => setModal({ row, index: rows.indexOf(row) })} ariaLabel={`Edit row ${rows.indexOf(row) + 1}`} />
                ),
              },
            ]
          : []),
        ...meta.columns.map((c) => ({
          field: c.name,
          header: (
            <span title={`${c.name} · ${typeLabel(c)}`}>
              {c.key && <i className="ti ti-key me-1" />}
              {c.name}
            </span>
          ),
          sortable: !c.secret,
          body: cellBody(c),
          className: `${NUMERIC.includes(c.type) ? "text-end" : ""}${c.key ? " is-key" : ""}`,
          headerClassName: `${NUMERIC.includes(c.type) ? "epp-de-num-head" : ""}${c.key ? " epp-df-key-head" : ""}`,
        })),
      ]
    : [];

  return (
    <>
      <EppPageHeader
        title={entry?.screen.name || TITLE}
        meta={`${page.tables.length.toLocaleString()} tables`}
        note={meta && !meta.editable ? meta.reason : undefined}
        noteIcon="ti-eye"
      >
        <div className="epp-page-picker">
          <SDLReactSelect
            value={table}
            options={page.tables}
            onChange={(v) => openTable(v || "")}
            placeholder="Pick a table..."
            isLoading={metaLoading}
            isDisabled={page.failed}
            maxShown={100}
          />
        </div>
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {!meta && (
            <div className="epp-de-empty">
              <b>{metaLoading ? "Loading the table..." : "Pick a table at the top right"}</b>
              <span>Then find its rows by a column, change a row, or add one. Only tables with a primary key are listed.</span>
            </div>
          )}

          {meta && (
            <>
              <div className="epp-de-info">
                <span className="epp-de-table">
                  <i className="ti ti-table me-1" />
                  {meta.table}
                </span>
                <span className="epp-mst-count">{meta.columns.length} columns</span>
                {meta.editable ? (
                  <span className="epp-de-badge is-ok">Editable · key {meta.keys.join(", ")}</span>
                ) : (
                  <span className="epp-de-badge is-view">View only</span>
                )}
                <button type="button" className="btn btn-sm epp-de-log-btn" onClick={() => setLog(true)}>
                  <i className="ti ti-history me-1" />
                  Change History
                </button>
                {meta.editable && (
                  <div className="epp-de-tools">
                    <button type="button" className="btn btn-sm btn-primary" onClick={() => setModal({ isNew: true })}>
                      <i className="ti ti-plus me-1" />
                      Add Row
                    </button>
                  </div>
                )}
              </div>

              <form
                ref={formRef}
                className="row g-3 align-items-start mb-3"
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  search();
                }}
              >
                <div className="col-md-4 col-lg-3">
                  <label className="form-label">
                    Column Name<span className="text-danger ms-1">*</span>
                  </label>
                  <div className={errors.column ? "is-invalid" : ""}>
                    <SDLReactSelect
                      value={find.column}
                      options={searchColumns}
                      onChange={(v) => setField("column", v || "")}
                      hasError={Boolean(errors.column)}
                      maxShown={100}
                    />
                  </div>
                  {errors.column && <div className="invalid-feedback d-block">{errors.column}</div>}
                </div>
                <div className="col-md-4 col-lg-3">
                  <label className="form-label">
                    Criteria<span className="text-danger ms-1">*</span>
                  </label>
                  <div className={errors.criteria ? "is-invalid" : ""}>
                    <SDLReactSelect
                      value={find.criteria}
                      options={page.criteria}
                      onChange={(v) => setField("criteria", v || "")}
                      hasError={Boolean(errors.criteria)}
                    />
                  </div>
                  {errors.criteria && <div className="invalid-feedback d-block">{errors.criteria}</div>}
                </div>
                <div className="col-md-4 col-lg-3">
                  <label className="form-label" htmlFor="epp-df-value">
                    Value{needsValue && <span className="text-danger ms-1">*</span>}
                  </label>
                  <input
                    id="epp-df-value"
                    className={`form-control${errors.value ? " is-invalid" : ""}`}
                    value={find.value}
                    maxLength={200}
                    autoComplete="off"
                    disabled={!needsValue}
                    placeholder={needsValue ? hint : "No value needed"}
                    onChange={(event) => setField("value", event.target.value)}
                  />
                  {errors.value && <div className="invalid-feedback d-block">{errors.value}</div>}
                </div>
                <div className="col-md-12 col-lg-3 epp-df-btns">
                  <button type="submit" className="btn btn-primary" disabled={searching}>
                    <i className="ti ti-search me-1" />
                    {searching ? "Searching..." : "Search"}
                  </button>
                </div>
              </form>

              {result?.sql && (
                <div className="epp-df-sql-row">
                  <code id="epp-df-sql" className="epp-df-sql">
                    {result.sql}
                  </code>
                  <button type="button" className="btn btn-sm btn-outline-secondary" onClick={copySql} aria-label="Copy the SQL">
                    <i className={`ti ${copied ? "ti-check" : "ti-copy"} me-1`} />
                    {copied ? "Copied" : "Copy"}
                  </button>
                </div>
              )}

              {result && (
                <>
                  <SDLDataTable
                    data={rows}
                    columns={columns}
                    loading={searching}
                    paginator
                    rows={25}
                    rowsPerPageOptions={[10, 25, 50, 100]}
                    removableSort
                    scrollHeight="calc(100vh - 420px)"
                    tableStyle={{ minWidth: "900px" }}
                    rowClassName={(row) => (rows.indexOf(row) === flash ? "is-flash" : "")}
                    onRowDoubleClick={(event) => meta.editable && setModal({ row: event.data, index: rows.indexOf(event.data) })}
                    emptyMessage="No rows match the search."
                    className="epp-de-dt"
                  />
                  {result.more && (
                    <div className="epp-de-filtered">
                      The first {page.maxRows.toLocaleString()} rows (by key) are shown. Please narrow the search to see the rest.
                    </div>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </div>

      {log && meta && <DataEditableLogModal table={meta.table} load={getDynamicFormLog} onClose={() => setLog(false)} />}

      {modal && meta && (
        <DataEditableRowModal
          meta={meta}
          row={modal.row}
          isNew={Boolean(modal.isNew)}
          save={(key, changes) => saveDynamicFormRow(meta.table, key, changes)}
          add={(values) => addDynamicFormRow(meta.table, values)}
          onClose={() => setModal(null)}
          onSaved={onSaved}
        />
      )}
    </>
  );
};

export default EppDynamicForm;
