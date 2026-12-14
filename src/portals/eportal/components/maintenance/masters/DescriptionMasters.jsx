import { useCallback, useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import {
  deleteDescriptionMasterRow,
  getDescriptionMasterRows,
  getDescriptionMasterTables,
  saveDescriptionMasterRow,
} from "../../../services/mastersService";
import { MasterModal } from "./MasterLayout";
import { cutToBytes, fieldErrors } from "./masterUtils";
import "../../../assets/css/wideContentPages.css";

/*
 * Maintenance > Masters: tables that hold only a description.
 * Left: the tables (from the API). Right: the chosen table's rows with Add / Edit / Delete.
 */

const DescriptionMasters = () => {
  const [tables, setTables] = useState([]);
  const [tablesLoading, setTablesLoading] = useState(true);
  const [active, setActive] = useState(null); // { key, title, maxBytes }
  const [rows, setRows] = useState([]);
  const [rowsLoading, setRowsLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [form, setForm] = useState(null); // null = closed, { id?, description }
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const loadRows = useCallback(async (master) => {
    setRowsLoading(true);
    try {
      const res = await getDescriptionMasterRows(master.key);
      setRows(res?.status && Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      setRows([]);
      notifyError(err?.message || "Unable to load the entries.");
    } finally {
      setRowsLoading(false);
    }
  }, []);

  const selectTable = useCallback(
    (master) => {
      setActive(master);
      setSearchQuery("");
      setRows([]);
      loadRows(master);
    },
    [loadRows]
  );

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await getDescriptionMasterTables();
        const list = res?.status && Array.isArray(res.data) ? res.data : [];
        if (cancelled) return;
        setTables(list);
        if (list.length) selectTable(list[0]);
      } catch (err) {
        if (!cancelled) notifyError(err?.message || "Unable to load the masters.");
      } finally {
        if (!cancelled) setTablesLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectTable]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q ? rows.filter((r) => (r.description || "").toLowerCase().includes(q)) : rows;
  }, [rows, searchQuery]);

  const openAdd = () => {
    setForm({ id: null, description: "" });
    setError("");
  };

  const openEdit = (row) => {
    setForm({ id: row.id, description: row.description || "" });
    setError("");
  };

  const save = async () => {
    const description = form.description.trim().replace(/\s+/g, " ");
    if (!description) {
      setError("Enter the description.");
      focusFirstInvalid();
      return;
    }
    const duplicate = rows.some(
      (r) => r.id !== form.id && (r.description || "").trim().toLowerCase() === description.toLowerCase()
    );
    if (duplicate) {
      setError(`"${description}" already exists.`);
      focusFirstInvalid();
      return;
    }

    setSaving(true);
    try {
      const res = await saveDescriptionMasterRow({ master: active.key, id: form.id || undefined, description });
      if (!res?.status) {
        notifyError(res?.message || "Unable to save.");
        return;
      }
      notifySuccess(res.message);
      setForm(null);
      loadRows(active);
    } catch (err) {
      const fe = fieldErrors(err);
      if (fe.description) {
        setError(fe.description);
        focusFirstInvalid();
      } else {
        notifyError(err?.message || "Unable to save.");
      }
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    const ok = await confirmAction("Delete entry?", `"${row.description}" will be deleted from ${active.title}.`);
    if (!ok) return;
    setDeletingId(row.id);
    try {
      const res = await deleteDescriptionMasterRow(active.key, row.id);
      if (!res?.status) {
        notifyError(res?.message || "Unable to delete.");
        return;
      }
      notifySuccess(res.message);
      loadRows(active);
    } catch (err) {
      notifyError(err?.message || "Unable to delete.");
    } finally {
      setDeletingId(null);
    }
  };

  const columns = [
    { field: "description", header: "Description", sortable: true },
    {
      header: "Action",
      style: { width: "110px" },
      body: (r) => (
        <SDLActionButtons
          row={r}
          align="start"
          actions={[
            { key: "edit", label: "Edit", onClick: openEdit },
            { key: "delete", label: "Delete", onClick: remove, loading: (x) => deletingId === x.id },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>Masters</h4>
        </div>
        <BreadcrumbNav
          items={[{ text: "Home", link: "/eportal/dashboard" }, { text: "Maintenance" }, { text: "Masters" }]}
        />
      </div>

      <div className="card eportal-wide-card">
        <div className="card-body">
          <div className="row g-3">
            {/* Left: the tables */}
            <div className="col-lg-3 col-md-4 col-12">
              <div className="dm-tables">
                {tablesLoading && <div className="text-muted small p-2">Loading...</div>}
                {!tablesLoading && !tables.length && <div className="text-muted small p-2">No masters available.</div>}
                {tables.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className={`dm-table-item${active?.key === t.key ? " is-active" : ""}`}
                    onClick={() => active?.key !== t.key && selectTable(t)}
                  >
                    <i className="ti ti-table me-2" aria-hidden="true" />
                    {t.title}
                  </button>
                ))}
              </div>
            </div>

            {/* Right: the rows of the chosen table */}
            <div className="col-lg-9 col-md-8 col-12">
              {active && (
                <>
                  <div className="row g-2 mb-3 align-items-center">
                    <div className="col-12 col-xl">
                      <h5 className="mb-0 fw-semibold">{active.title}</h5>
                    </div>
                    <div className="col-md col-xl-5">
                      <SDLSearch value={searchQuery} onChange={setSearchQuery} placeholder="Search description..." />
                    </div>
                    <div className="col-auto">
                      <button type="button" className="btn btn-primary" onClick={openAdd}>
                        <i className="ti ti-circle-plus me-1" aria-hidden="true" />
                        Add
                      </button>
                    </div>
                  </div>

                  <div className="company-policies-table">
                    <SDLDataTable
                      data={filtered}
                      columns={columns}
                      loading={rowsLoading}
                      emptyMessage={rowsLoading ? " " : searchQuery ? "No entries match your search." : "No entries yet."}
                      className="company-policies-grid"
                      tableStyle={{ width: "100%", tableLayout: "fixed" }}
                      removableSort
                      paginator
                      rows={10}
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {form && active && (
        <MasterModal
          title={`${form.id ? "Edit" : "Add"} - ${active.title}`}
          onClose={() => setForm(null)}
          onSave={save}
          saving={saving}
          isEditing={Boolean(form.id)}
        >
          <label className="form-label" htmlFor="dm-description">
            Description <span className="text-danger">*</span>
          </label>
          <input
            id="dm-description"
            className={`form-control ${error ? "is-invalid" : ""}`}
            value={form.description}
            onChange={(e) => {
              setForm((f) => ({ ...f, description: cutToBytes(e.target.value, active.maxBytes || 100) }));
              setError("");
            }}
            disabled={saving}
            autoFocus
          />
          {error && <div className="invalid-feedback">{error}</div>}
        </MasterModal>
      )}

      <style>{`
        .dm-tables { border: 1px solid #eceef1; border-radius: 10px; padding: 6px; background: #fafbfc; }
        .dm-table-item {
          display: flex; align-items: center; width: 100%; text-align: left;
          border: 0; background: transparent; border-radius: 8px;
          padding: 9px 12px; color: #374151; font-size: 13.5px; font-weight: 500;
        }
        .dm-table-item + .dm-table-item { margin-top: 2px; }
        .dm-table-item:hover { background: #fff3e6; color: #d9630b; }
        .dm-table-item.is-active { background: #fe9f43; color: #fff; }
      `}</style>
    </>
  );
};

export default DescriptionMasters;
