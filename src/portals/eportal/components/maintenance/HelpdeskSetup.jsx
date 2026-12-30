import { useCallback, useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import ModalPortal from "../../../../shared/components/ModalPortal";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import Badge from "../../../../shared/components/Badge";
import {
  handleError,
  apiError,
} from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import {
  getHelpdeskSetup,
  saveHelpdeskDesk,
} from "../../services/helpdeskService";
import "../../assets/css/wideContentPages.css";
import "../../assets/css/helpdesk.css";

/*
 * Maintenance > Helpdesk Setup: which departments accept tickets and who manages them.
 * The manager sees every ticket of the department and assigns it to its staff (the department's
 * employees in HRMS) or to the extra members chosen here (guest users too, e.g. an outside vendor). A desk is never deleted (its tickets
 * keep it); made Inactive it is no longer offered to people raising tickets.
 * Ticket categories are in Maintenance > Masters (Helpdesk Category).
 */

const STATUS_OPTIONS = [
  { value: "A", label: "Active (accepts tickets)" },
  { value: "I", label: "Inactive" },
];

const DeskModal = ({ desk, departments, employees, guests, onClose, onSaved }) => {
  const isEdit = Boolean(desk?.id);
  const [form, setForm] = useState({
    deptId: desk?.deptId || "",
    managerCode: desk?.managerCode || "",
    status: desk?.status || "A",
    members: (desk?.members || []).map((m) => m.value),
  });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  // An inactive employee kept as manager/member still shows by name.
  const people = useMemo(() => {
    const known = new Set(employees.map((e) => e.value));
    const extra = [];
    if (desk?.managerCode && !known.has(desk.managerCode))
      extra.push({ value: desk.managerCode, label: desk.manager });
    (desk?.members || []).forEach((m) => !known.has(m.value) && extra.push(m));
    return [...extra, ...employees];
  }, [employees, desk]);

  // Extra members can also be guest users (an outside vendor); a guest is never the manager.
  const memberPeople = useMemo(() => {
    const known = new Set(people.map((p) => p.value));
    return [...people, ...guests.filter((g) => !known.has(g.value))];
  }, [people, guests]);

  const setField = (name, value) => {
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: "" }));
  };

  const save = async (event) => {
    event?.preventDefault();
    if (saving) return;
    const found = {};
    if (!isEdit && !form.deptId) found.deptId = "Please select the department.";
    if (!form.managerCode)
      found.managerCode = "Please select the helpdesk manager.";
    if (!form.status) found.status = "Please select the status.";
    setErrors(found);
    if (Object.keys(found).length) {
      focusFirstInvalid();
      return;
    }
    try {
      setSaving(true);
      const res = await saveHelpdeskDesk({
        id: desk?.id || "",
        deptId: form.deptId,
        managerCode: form.managerCode,
        status: form.status,
        members: form.members.filter((m) => m !== form.managerCode),
      });
      if (!res?.status) {
        if (res?.errors) setErrors(res.errors);
        throw apiError(res, "Unable to save the helpdesk.");
      }
      notifySuccess(res.message || "Saved.");
      onSaved?.();
    } catch (error) {
      const fieldErrors = error?.data?.errors;
      if (fieldErrors && typeof fieldErrors === "object") {
        setErrors((current) => ({ ...current, ...fieldErrors }));
        focusFirstInvalid();
      }
      handleError(error, {
        context: "Save helpdesk desk",
        fallback: "Unable to save the helpdesk.",
      });
    } finally {
      setSaving(false);
    }
  };

  const fieldError = (name) =>
    errors[name] && (
      <div className="invalid-feedback d-block">{errors[name]}</div>
    );

  return (
    <ModalPortal>
      <div
        className="modal fade show d-block"
        tabIndex="-1"
        role="dialog"
        style={{ backgroundColor: "rgba(0,0,0,0.5)" }}
      >
        <div className="modal-dialog modal-dialog-centered modal-lg">
          <div className="modal-content">
            <div className="modal-header">
              <h4 className="modal-title">
                {isEdit ? `Helpdesk: ${desk.dept}` : "Add Department"}
              </h4>
              <button
                type="button"
                className="btn-close custom-btn-close p-0"
                onClick={onClose}
                aria-label="Close"
                disabled={saving}
              >
                <i className="ti ti-x" />
              </button>
            </div>
            <form onSubmit={save} noValidate className="hd-modal-form">
              <div className="modal-body">
                <div className="row g-3">
                  {!isEdit && (
                    <div className="col-md-6">
                      <label className="form-label">
                        Department <span className="text-danger">*</span>
                      </label>
                      <SDLReactSelect
                        value={form.deptId}
                        options={departments}
                        onChange={(v) => setField("deptId", v)}
                        placeholder="Select the department"
                        hasError={Boolean(errors.deptId)}
                      />
                      {fieldError("deptId")}
                    </div>
                  )}
                  <div className="col-md-6">
                    <label className="form-label">
                      Helpdesk Manager <span className="text-danger">*</span>
                    </label>
                    <SDLReactSelect
                      value={form.managerCode}
                      options={people}
                      onChange={(v) => setField("managerCode", v)}
                      placeholder="Search by name"
                      hasError={Boolean(errors.managerCode)}
                      maxShown={200}
                    />
                    {fieldError("managerCode")}
                    {!errors.managerCode && (
                      <small className="d-block mt-1 text-muted">
                        Sees every ticket and assigns them
                      </small>
                    )}
                  </div>
                  <div className="col-md-6">
                    <label className="form-label">
                      Status <span className="text-danger">*</span>
                    </label>
                    <SDLReactSelect
                      value={form.status}
                      options={STATUS_OPTIONS}
                      onChange={(v) => setField("status", v)}
                      isClearable={false}
                      hasError={Boolean(errors.status)}
                    />
                    {fieldError("status")}
                  </div>
                  <div className="col-12">
                    <label className="form-label">Extra Members</label>
                    {/* Search and add one at a time: the list has every employee (over 1,000). */}
                    <SDLReactSelect
                      value=""
                      options={memberPeople.filter(
                        (p) =>
                          p.value !== form.managerCode &&
                          !form.members.includes(p.value),
                      )}
                      onChange={(v) =>
                        v && setField("members", [...form.members, v])
                      }
                      placeholder="Search by name to add"
                      hasError={Boolean(errors.members)}
                      maxShown={200}
                    />
                    {form.members.length > 0 && (
                      <div className="hd-chosen">
                        {form.members.map((code) => {
                          const label =
                            memberPeople.find((p) => p.value === code)?.label || code;
                          return (
                            <span key={code}>
                              {label}
                              <button
                                type="button"
                                onClick={() =>
                                  setField(
                                    "members",
                                    form.members.filter((m) => m !== code),
                                  )
                                }
                                aria-label={`Remove ${label}`}
                              >
                                <i className="ti ti-x" />
                              </button>
                            </span>
                          );
                        })}
                      </div>
                    )}
                    {fieldError("members")}
                    {!errors.members && (
                      <small className="d-block mt-1 text-muted">
                        Tickets can always be assigned to the department&apos;s
                        own staff; add people of other departments here.
                      </small>
                    )}
                  </div>
                </div>
              </div>
              <div className="modal-footer gap-2">
                <CancelButton onClick={onClose} disabled={saving} />
                <SaveButton
                  type="submit"
                  isSubmitting={saving}
                  isEditing={isEdit}
                />
              </div>
            </form>
          </div>
        </div>
      </div>
    </ModalPortal>
  );
};

const HelpdeskSetup = () => {
  const [data, setData] = useState({
    desks: [],
    departments: [],
    employees: [],
    guests: [],
  });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null); // desk, {} = new, null = closed

  const load = useCallback(async (signal) => {
    setLoading(true);
    try {
      const res = await getHelpdeskSetup({ signal });
      if (!res?.status) throw apiError(res, "Unable to load Helpdesk Setup.");
      setData({
        desks: res.data?.desks || [],
        departments: res.data?.departments || [],
        employees: res.data?.employees || [],
        guests: res.data?.guests || [],
      });
    } catch (error) {
      if (signal?.aborted) return;
      handleError(error, {
        context: "Load helpdesk setup",
        fallback: "Unable to load Helpdesk Setup.",
      });
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    load(controller.signal); // eslint-disable-line react-hooks/set-state-in-effect
    return () => controller.abort();
  }, [load]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return data.desks;
    return data.desks.filter((d) =>
      [d.dept, d.manager, ...d.members.map((m) => m.label)]
        .join(" ")
        .toLowerCase()
        .includes(q),
    );
  }, [data.desks, search]);

  const columns = [
    {
      header: "Department",
      field: "dept",
      sortable: true,
      style: { width: "22%" },
    },
    {
      header: "Helpdesk Manager",
      field: "manager",
      sortable: true,
      style: { width: "20%" },
    },
    {
      header: "Extra Members",
      field: "members",
      style: { width: "28%" },
      body: (d) =>
        d.members.length ? (
          <div className="hd-members">
            {d.members.map((m) => (
              <Badge
                key={m.value}
                text={m.label}
                className="bg-light text-dark border"
              />
            ))}
          </div>
        ) : (
          <span className="text-muted">-</span>
        ),
    },
    {
      header: "Status",
      field: "status",
      sortable: true,
      style: { width: "10%" },
      body: (d) =>
        d.status === "A" ? (
          <Badge text="Active" className="badge-success" />
        ) : (
          <Badge text="Inactive" className="bg-secondary" />
        ),
    },
    {
      header: "Tickets",
      field: "open",
      sortable: true,
      style: { width: "12%" },
      body: (d) => (
        <span>
          <strong>{d.open}</strong> open
          <div className="hd-sub">{d.total} in all</div>
        </span>
      ),
    },
    {
      header: "Action",
      align: "center",
      style: { width: "8%" },
      body: (d) => (
        <EditButton
          onClick={() => setEditing(d)}
          ariaLabel={`Edit ${d.dept}`}
        />
      ),
    },
  ];

  return (
    <div className="hd-page">
      <div className="page-header">
        <div className="page-title">
          <h4>Helpdesk Setup</h4>
          <h6>Departments that accept tickets and their managers</h6>
        </div>
        <div className="d-flex align-items-center gap-2 flex-wrap">
          <BreadcrumbNav
            items={[
              { text: "Home", link: "/eportal/dashboard" },
              { text: "Maintenance" },
              { text: "Helpdesk Setup" },
            ]}
          />
        </div>
      </div>

      <div className="card eportal-wide-card">
        <div className="card-body">
          <div className="row g-2 align-items-center mb-3">
            <div className="col-lg-4 col-md-6 col-12">
              <SDLSearch
                value={search}
                onChange={setSearch}
                placeholder="Search department, person..."
                className="mb-0"
              />
            </div>
            {/* Inside the card, top-right */}
            <div className="col-auto ms-auto">
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setEditing({})}
                disabled={loading || !data.departments.length}
              >
                <i className="ti ti-plus me-1" aria-hidden="true" />
                Add Department
              </button>
            </div>
          </div>
          <div className="company-policies-table">
            <SDLDataTable
              key={search}
              data={rows}
              columns={columns}
              loading={loading}
              emptyMessage={
                loading
                  ? " "
                  : data.desks.length
                    ? "No departments match."
                    : "No department accepts tickets yet. Use Add Department."
              }
              className="company-policies-grid"
              tableStyle={{ width: "100%", tableLayout: "fixed" }}
              removableSort
              paginator
              rows={10}
            />
          </div>
          <p className="hd-foot">
            <i className="ti ti-info-circle me-1" aria-hidden="true" />
            Ticket categories are maintained in Maintenance &gt; Masters
            (Helpdesk Category).
          </p>
        </div>
      </div>

      {editing && (
        <DeskModal
          desk={editing.id ? editing : null}
          departments={data.departments}
          employees={data.employees}
          guests={data.guests}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            load();
          }}
        />
      )}
    </div>
  );
};

export default HelpdeskSetup;
