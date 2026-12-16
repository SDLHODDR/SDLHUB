import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "react-router-dom";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import EditButton from "../../../../shared/components/buttons/EditButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { getEppMasterRows, getEppMasterTables, saveEppMasterRow } from "../../services/eppMasterService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import EppPickerLayout from "../../components/common/EppPickerLayout";

const NEW_ID = "__new"; // the inline "add" row
const PAGE_SIZES = [10, 25, 50, 100];

const compareText = (a, b) => String(a).localeCompare(String(b), undefined, { sensitivity: "base", numeric: true });

/*
 * System > Masters screens on simple lookup tables (old master.php / master_code.php):
 *   kind "master" - ID + description (Masters); entries are read-only once added
 *   kind "code"   - ID + code + description, in capitals; the code is set only when
 *                   adding (Master Code)
 *
 * Pick a table on the left; add or change its entries in the table itself (inline, as the
 * old grid): Edit turns the row into inputs with save / cancel, Add New puts an empty row
 * on top. Enter saves, Esc cancels. Entries are never deleted (as before). The open table
 * is kept in the address (?tab=) so a reload or link opens it again.
 */
const EppLookupScreen = ({ kind, entry, defaultTitle }) => {
  const hasCode = kind === "code";
  // Masters: entries can be added, not changed (no Edit; the Action column shows only while adding).
  const canEdit = kind !== "master";
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get("tab") || "";

  const [tables, setTables] = useState(null); // [{tab, title}]
  const [search, setSearch] = useState("");
  // Rows of the open table: {key: tab, data}; loading until key matches.
  const [result, setResult] = useState({ key: null, data: null });
  // Row being edited inline: {id (NEW_ID = adding), code, value, original, errors, saving}.
  const [edit, setEdit] = useState(null);
  const [paging, setPaging] = useState({ first: 0, rows: 25 });

  /* ---------- tables the user may edit ---------- */
  useEffect(() => {
    let active = true;
    getEppMasterTables(kind)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the masters.");
        if (active) setTables(res.data?.tables || []);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load EPP masters", fallback: "Unable to load the masters." });
        setTables([]);
      });
    return () => {
      active = false;
    };
  }, [kind]);

  // No table chosen yet (or not allowed): open the first one.
  const current = tables?.find((t) => t.tab === tab) || null;
  useEffect(() => {
    if (tables?.length && !tables.some((t) => t.tab === tab)) {
      setSearchParams({ tab: tables[0].tab }, { replace: true });
    }
  }, [tables, tab, setSearchParams]);

  /* ---------- rows of the open table ---------- */
  useEffect(() => {
    if (!current) return undefined;
    let active = true;
    getEppMasterRows(kind, current.tab)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the master.");
        if (active) setResult({ key: current.tab, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load EPP master rows", fallback: "Unable to load the master." });
        setResult({ key: current.tab, data: { rows: [] } });
      });
    return () => {
      active = false;
    };
  }, [kind, current]);

  const rowsLoading = Boolean(current) && result.key !== current.tab;
  const data = rowsLoading ? null : result.data;
  const rows = useMemo(() => data?.rows || [], [data]);

  const visibleRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return rows;
    return rows.filter(
      (r) => r.description.toLowerCase().includes(query) || (hasCode && r.code.toLowerCase().includes(query)),
    );
  }, [rows, search, hasCode]);

  const openTable = (nextTab) => {
    setSearch("");
    setEdit(null);
    setPaging((prev) => ({ ...prev, first: 0 }));
    setSearchParams({ tab: nextTab });
  };

  /* ---------- inline add / edit ---------- */
  const saving = Boolean(edit?.saving);
  const upper = (value) => (hasCode ? value.toUpperCase() : value);

  const startEdit = (row) => {
    if (saving) return;
    setEdit({ id: row.id, code: row.code || "", value: row.description, original: row.description, errors: {}, saving: false });
  };

  const startAdd = () => {
    if (saving) return;
    setSearch("");
    setPaging((prev) => ({ ...prev, first: 0 })); // the new row is on the first page
    setEdit({ id: NEW_ID, code: "", value: "", original: "", errors: {}, saving: false });
  };

  const cancelEdit = () => !saving && setEdit(null);

  const setField = (field, value) =>
    setEdit((prev) => ({ ...prev, [field]: upper(value), errors: { ...prev.errors, [field === "value" ? "description" : field]: "" } }));

  const saveEdit = async () => {
    if (!edit || saving || !current) return;
    const isNew = edit.id === NEW_ID;
    const clean = (v) => upper(v.trim().replace(/\s+/g, " "));
    const code = clean(edit.code);
    const description = clean(edit.value);

    const errors = {};
    if (hasCode && isNew && !code) errors.code = "Please enter the code.";
    if (!description) errors.description = "Please enter the description.";
    if (Object.keys(errors).length) {
      setEdit((prev) => ({ ...prev, errors }));
      return;
    }
    if (!isNew && description === edit.original) {
      setEdit(null); // nothing changed
      return;
    }

    setEdit((prev) => ({ ...prev, saving: true, errors: {} }));
    try {
      const res = await saveEppMasterRow({ kind, tab: current.tab, id: isNew ? "" : edit.id, code, description });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      const saved = res.data;
      notifySuccess(isNew ? "Entry added successfully." : "Entry updated successfully.");
      // Put the entry in the list without reloading it (same order as the server).
      setResult((prev) => {
        if (prev.key !== current.tab || !prev.data) return prev;
        const others = prev.data.rows.filter((r) => r.id !== saved.id);
        const sorted = [...others, saved].sort((a, b) =>
          hasCode ? compareText(a.code, b.code) : compareText(a.description, b.description),
        );
        return { ...prev, data: { ...prev.data, rows: sorted } };
      });
      setEdit(null);
    } catch (err) {
      const fieldErrors = err?.data?.errors || {};
      if (!fieldErrors.code && !fieldErrors.description) {
        handleError(err, { context: "Save EPP master entry", fallback: "Unable to save. Please try again." });
      }
      setEdit((prev) => prev && { ...prev, saving: false, errors: fieldErrors });
    }
  };

  const onEditKey = (event) => {
    if (event.key === "Enter") {
      event.preventDefault();
      saveEdit();
    } else if (event.key === "Escape") {
      event.preventDefault();
      cancelEdit();
    }
  };

  // The edited row carries the edit state (`_edit`): PrimeReact redraws a cell only when its
  // row data changes, so the inputs show each key typed.
  const isEditing = (row) => edit?.id === row.id;
  const withEdit = (row) => (isEditing(row) ? { ...row, _edit: edit } : row);
  const adding = edit?.id === NEW_ID;
  const tableRows = (adding ? [{ id: NEW_ID, code: "", description: "" }, ...visibleRows] : visibleRows).map(withEdit);

  const inlineInput = (row, field, { maxLength, placeholder, autoFocus, label }) => {
    const errorKey = field === "value" ? "description" : field;
    const error = row._edit.errors?.[errorKey];
    return (
      <div>
        <input
          type="text"
          className={`form-control form-control-sm epp-inline-input${hasCode ? " epp-upper" : ""}${error ? " is-invalid" : ""}`}
          value={row._edit[field]}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-label={label}
          autoFocus={autoFocus}
          disabled={row._edit.saving}
          onChange={(event) => setField(field, event.target.value)}
          onKeyDown={onEditKey}
        />
        {error && <div className="invalid-feedback d-block">{error}</div>}
      </div>
    );
  };

  const columns = [
    {
      header: "#",
      body: (row, options) =>
        row.id === NEW_ID ? <i className="ti ti-plus text-primary" /> : options.rowIndex + 1 - (adding ? 1 : 0),
      style: { width: "70px" },
    },
    ...(hasCode
      ? [
          {
            field: "code",
            header: "Code",
            sortable: !edit,
            body: (row) =>
              row._edit && row.id === NEW_ID
                ? inlineInput(row, "code", {
                    maxLength: data?.codeMax || undefined,
                    placeholder: "Code",
                    autoFocus: true,
                    label: "Code",
                  })
                : row.code,
            style: { width: "200px" },
          },
        ]
      : []),
    {
      field: "description",
      header: "Description",
      sortable: !edit,
      body: (row) =>
        row._edit
          ? inlineInput(row, "value", {
              maxLength: data?.descMax || undefined,
              placeholder: row.id === NEW_ID ? "Enter description" : "",
              autoFocus: !(hasCode && row.id === NEW_ID),
              label: "Description",
            })
          : row.description,
    },
    (canEdit || adding) && {
      header: "Action",
      alignHeader: "center",
      body: (row) =>
        row._edit ? (
          <div className="d-flex justify-content-center gap-2">
            <button
              type="button"
              className="btn btn-sm btn-success sdl-icon-btn"
              onClick={saveEdit}
              disabled={row._edit.saving}
              title={row.id === NEW_ID ? "Add" : "Update"}
              aria-label={row.id === NEW_ID ? "Add" : "Update"}
            >
              {row._edit.saving ? <span className="spinner-border spinner-border-sm" /> : <i className="ti ti-check" />}
            </button>
            <button
              type="button"
              className="btn btn-sm btn-outline-danger sdl-icon-btn"
              onClick={cancelEdit}
              disabled={row._edit.saving}
              title="Cancel"
              aria-label="Cancel"
            >
              <i className="ti ti-x" />
            </button>
          </div>
        ) : !canEdit ? null : (
          <div className="d-flex justify-content-center">
            <EditButton
              onClick={() => startEdit(row)}
              disabled={saving}
              ariaLabel={`Edit ${hasCode ? row.code : row.description}`}
            />
          </div>
        ),
      style: { width: "110px", textAlign: "center" },
    },
  ].filter(Boolean);

  const pageTitle = entry?.screen.name || defaultTitle;
  const crumbs = [
    { text: "Home", link: EPP_HOME },
    { text: entry?.module.name || "System" },
    { text: entry?.menu.name || "Masters" },
    { text: pageTitle },
  ];

  if (tables === null) return <SDLPageLoader />;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav items={crumbs} />
      </div>

      {!tables.length ? (
        <div className="card">
          <div className="epp-soon">
            <i className="ti ti-lock" />
            <h5>No masters</h5>
            <p>Your EPP profile doesn't give you access to any master here.</p>
          </div>
        </div>
      ) : (
        <EppPickerLayout
          items={tables.map((t) => ({ value: t.tab, label: t.title }))}
          selected={tab}
          onSelect={openTable}
          listTitle="Masters"
          title={current?.title || "Master"}
          count={rowsLoading ? null : rows.length}
          toolbar={
            <EppChangeLogButton
              screen={hasCode ? "master_code" : "master"}
              tab={current?.tab}
              disabled={!current}
            />
          }
          search={search}
          onSearch={(value) => {
            setSearch(value);
            setPaging((prev) => ({ ...prev, first: 0 }));
          }}
          searchPlaceholder={hasCode ? "Search code or description..." : "Search description..."}
          onAdd={startAdd}
          addDisabled={rowsLoading || adding}
        >
          <SDLDataTable
            data={tableRows}
            columns={columns}
            loading={rowsLoading}
            rows={paging.rows}
            first={paging.first}
            onPage={(event) => setPaging({ first: event.first, rows: event.rows })}
            rowsPerPageOptions={PAGE_SIZES}
            paginator={tableRows.length > PAGE_SIZES[0]}
            dataKey="id"
            rowClassName={(row) => (row._edit ? "epp-mst-editing" : "")}
            removableSort
            tableStyle={{ minWidth: "100%" }}
            emptyMessage={search ? `No entry matches "${search}".` : 'No entries yet. Click "Add New" to add one.'}
          />
        </EppPickerLayout>
      )}
    </>
  );
};

export default EppLookupScreen;
