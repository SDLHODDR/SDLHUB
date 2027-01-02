import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SDLSelect from "../../../../../shared/components/form/SDLSelect";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import {
  deleteMasterRow,
  getMasterLists,
  saveMasterRow,
} from "../../../services/mastersService";
import EportalPageLoader from "../../loader/EportalPageLoader";
import { MasterModal } from "./MasterLayout";
import { fieldErrors } from "./masterUtils";
import SysParamsPanel from "./SysParamsPanel";
import "../../../assets/css/wideContentPages.css";

/*
 * Maintenance > Masters: the lists of the single master table (EPT_MASTER_DATA).
 * Left: the categories (from the API). Right: the chosen category's rows with Add / Edit / Delete.
 */

const NAME_MAX = 50;
const DISPLAY_MAX = 100;
const ORDER_MAX = 99999;

const clean = (text) => (text || "").trim().replace(/\s+/g, " ");
const same = (a, b) => clean(a).toLowerCase() === clean(b).toLowerCase();

const NO_ROWS = [];

// The left-list entry for System Parameters (EPT_SYS_PARAM), shown after the master lists.
const SYS_PARAMS_KEY = "__SYS_PARAMS";

// The lists as last loaded: shown at once when the page is opened again, while they are refreshed.
let lastLists = [];

const DescriptionMasters = () => {
  const [categories, setCategories] = useState(lastLists); // [{ key, title, nameMax, coded, rows }]
  const [loading, setLoading] = useState(true);
  const [activeKey, setActiveKey] = useState(null); // null = the first list
  const [searchQuery, setSearchQuery] = useState("");
  const [form, setForm] = useState(null); // null = closed, { id, name, displayValue, displayOrder, status, nameLock }
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState(null);

  const showSysParams = activeKey === SYS_PARAMS_KEY;
  const active = showSysParams ? null : categories.find((c) => c.key === activeKey) || categories[0] || null;
  const rows = active?.rows || NO_ROWS;

  const showLists = (lists) => {
    lastLists = Array.isArray(lists) ? lists : [];
    setCategories(lastLists);
  };

  // Every list comes in this one request; choosing another list needs no request.
  useEffect(() => {
    let cancelled = false;
    getMasterLists()
      .then((res) => {
        if (!cancelled) showLists(res?.status ? res.data : []);
      })
      .catch((err) => {
        if (cancelled) return;
        showLists([]);
        notifyError(err?.message || "Unable to load the masters.");
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const selectCategory = (category) => {
    setActiveKey(category.key);
    setSearchQuery("");
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q
      ? rows.filter((r) => `${r.name} ${r.displayValue} ${r.status === "A" ? "active" : "inactive"}`.toLowerCase().includes(q))
      : rows;
  }, [rows, searchQuery]);

  const openAdd = () => {
    // Next free number; 99 is kept for "Other", which stays last.
    const orders = rows.map((r) => r.displayOrder).filter((n) => n < 99);
    setForm({ id: null, name: "", displayValue: "", displayOrder: String(Math.max(0, ...orders) + 1), status: "A" });
    setErrors({});
  };

  const openEdit = (row) => {
    setForm({ ...row, displayOrder: String(row.displayOrder) });
    setErrors({});
  };

  const setField = (field, value) => {
    setForm((f) => ({ ...f, [field]: value }));
    setErrors((e) => ({ ...e, [field]: undefined }));
  };

  const validate = () => {
    const e = {};
    const others = rows.filter((r) => r.id !== form.id);
    if (!clean(form.name)) e.name = "Enter the name.";
    else if (others.some((r) => same(r.name, form.name))) e.name = `"${clean(form.name)}" already exists.`;
    if (!clean(form.displayValue)) e.displayValue = "Enter the display value.";
    else if (others.some((r) => same(r.displayValue, form.displayValue))) e.displayValue = `"${clean(form.displayValue)}" already exists.`;
    if (form.displayOrder === "") e.displayOrder = "Enter the display order.";
    return e;
  };

  const save = async () => {
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirstInvalid();
      return;
    }

    setSaving(true);
    try {
      const res = await saveMasterRow({
        category: active.key,
        id: form.id || undefined,
        name: clean(form.name),
        displayValue: clean(form.displayValue),
        displayOrder: form.displayOrder,
        status: form.status,
      });
      if (!res?.status) {
        notifyError(res?.message || "Unable to save.");
        return;
      }
      notifySuccess(res.message);
      setForm(null);
      showLists(res.data);
    } catch (err) {
      const fe = fieldErrors(err);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid();
      } else {
        notifyError(err?.message || "Unable to save.");
      }
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    const ok = await confirmAction("Delete entry?", `"${row.displayValue}" will be deleted from ${active.title}.`);
    if (!ok) return;
    setDeletingId(row.id);
    try {
      const res = await deleteMasterRow(active.key, row.id);
      if (!res?.status) {
        notifyError(res?.message || "Unable to delete.");
        return;
      }
      notifySuccess(res.message);
      showLists(res.data);
    } catch (err) {
      notifyError(err?.message || "Unable to delete.");
    } finally {
      setDeletingId(null);
    }
  };

  const columns = [
    { field: "name", header: "Name", sortable: true, style: { width: "26%" }, body: (r) => <span className="text-break">{r.name}</span> },
    { field: "displayValue", header: "Display Value", sortable: true, style: { width: "30%" }, body: (r) => <span className="text-break">{r.displayValue}</span> },
    { field: "displayOrder", header: "Display Order", sortable: true, style: { width: "16%" } },
    {
      field: "status",
      header: "Status",
      sortable: true,
      style: { width: "13%" },
      body: (r) => <span className={`mst-pill ${r.status === "A" ? "is-on" : "is-off"}`}>{r.status === "A" ? "Active" : "Inactive"}</span>,
    },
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

  // First visit only; later visits show the last lists at once.
  if (loading && !categories.length) return <EportalPageLoader />;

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
            {/* Left: the categories */}
            <div className="col-lg-3 col-md-4 col-12">
              <div className="dm-tables">
                {!loading && !categories.length && <div className="text-muted small p-2">No masters available.</div>}
                {categories.map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    className={`dm-table-item${active?.key === t.key ? " is-active" : ""}`}
                    onClick={() => active?.key !== t.key && selectCategory(t)}
                  >
                    <i className="ti ti-table me-2" aria-hidden="true" />
                    {t.title}
                  </button>
                ))}
                {/* Not a master list: the system's settings (EPT_SYS_PARAM), edit only. */}
                {(categories.length > 0 || !loading) && (
                  <button
                    type="button"
                    className={`dm-table-item dm-sys-item${showSysParams ? " is-active" : ""}`}
                    onClick={() => !showSysParams && selectCategory({ key: SYS_PARAMS_KEY })}
                  >
                    <i className="ti ti-settings me-2" aria-hidden="true" />
                    System Parameters
                  </button>
                )}
              </div>
            </div>

            {/* Right: the rows of the chosen category */}
            <div className="col-lg-9 col-md-8 col-12">
              {showSysParams && <SysParamsPanel />}
              {active && (
                <>
                  <div className="row g-2 mb-3 align-items-center">
                    <div className="col-12 col-xl">
                      <h5 className="mb-0 fw-semibold">{active.title}</h5>
                    </div>
                    <div className="col-md col-xl-5">
                      <SDLSearch value={searchQuery} onChange={setSearchQuery} placeholder="Search name or display value..." />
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
                      emptyMessage={searchQuery ? "No entries match your search." : "No entries yet."}
                      className="company-policies-grid"
                      tableStyle={{ width: "100%", minWidth: "640px", tableLayout: "fixed" }}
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
          <div className="row g-3">
            <div className="col-12">
              <label className="form-label" htmlFor="dm-name">
                Name <span className="text-danger">*</span>
              </label>
              {/* A name already stored in records cannot be changed: shown locked (nameLock from the API). */}
              <div className={form.nameLock ? "dm-locked" : undefined}>
                <input
                  id="dm-name"
                  className={`form-control ${errors.name ? "is-invalid" : ""}`}
                  value={form.name}
                  maxLength={active.nameMax || NAME_MAX}
                  onChange={(e) => setField("name", e.target.value)}
                  disabled={saving || Boolean(form.nameLock)}
                  aria-describedby={form.nameLock ? "dm-name-lock" : undefined}
                  placeholder="Short code"
                  autoFocus={!form.nameLock}
                />
                {form.nameLock && <i className="ti ti-lock" aria-hidden="true" />}
              </div>
              {errors.name && <div className="invalid-feedback d-block">{errors.name}</div>}
              {form.nameLock && (
                <div className="dm-lock-note" id="dm-name-lock">
                  {form.nameLock === "fixed" ? "The system needs this name" : "Already used in saved records"}, so it can&apos;t be changed. You can change the display value.
                </div>
              )}
              {active.coded && !form.nameLock && (
                <div className="form-text">
                  Saved with each record{active.nameMax ? ` (max ${active.nameMax} ${active.nameMax === 1 ? "character" : "characters"})` : ""}; it can&apos;t be changed once used.
                </div>
              )}
            </div>
            <div className="col-12">
              <label className="form-label" htmlFor="dm-display">
                Display Value <span className="text-danger">*</span>
              </label>
              <input
                id="dm-display"
                className={`form-control ${errors.displayValue ? "is-invalid" : ""}`}
                value={form.displayValue}
                maxLength={DISPLAY_MAX}
                onChange={(e) => setField("displayValue", e.target.value)}
                disabled={saving}
                placeholder="Text shown on the forms"
                autoFocus={Boolean(form.nameLock)}
              />
              {errors.displayValue && <div className="invalid-feedback">{errors.displayValue}</div>}
            </div>
            <div className="col-md-6">
              <label className="form-label" htmlFor="dm-order">
                Display Order <span className="text-danger">*</span>
              </label>
              <input
                id="dm-order"
                className={`form-control ${errors.displayOrder ? "is-invalid" : ""}`}
                value={form.displayOrder}
                inputMode="numeric"
                maxLength={String(ORDER_MAX).length}
                onChange={(e) => setField("displayOrder", e.target.value.replace(/\D/g, ""))}
                disabled={saving}
              />
              {errors.displayOrder && <div className="invalid-feedback">{errors.displayOrder}</div>}
            </div>
            <div className="col-md-6">
              <label className="form-label">
                Status <span className="text-danger">*</span>
              </label>
              <SDLSelect value={form.status} onChange={(e) => setField("status", e.target.value)} disabled={saving}>
                <option value="A">Active</option>
                <option value="I">Inactive</option>
              </SDLSelect>
              {errors.status && <div className="invalid-feedback d-block">{errors.status}</div>}
            </div>
          </div>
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
        .dm-table-item.dm-sys-item { margin-top: 8px; border-top: 1px solid #eceef1; border-radius: 0 0 8px 8px; padding-top: 11px; }
        .dm-table-item.dm-sys-item.is-active { border-radius: 8px; }
        .dm-locked { position: relative; }
        .dm-locked .form-control:disabled {
          background: #eef0f3; border-color: #cbd5e1; color: #4b5563;
          padding-right: 38px; cursor: not-allowed; opacity: 1;
        }
        .dm-locked .ti-lock { position: absolute; right: 13px; top: 50%; transform: translateY(-50%); color: #6b7280; font-size: 17px; pointer-events: none; }
        .dm-lock-note { margin-top: 5px; color: #b45309; font-size: 12.5px; }
      `}</style>
    </>
  );
};

export default DescriptionMasters;
