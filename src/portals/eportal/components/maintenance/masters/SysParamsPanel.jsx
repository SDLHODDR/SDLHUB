import { useEffect, useMemo, useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import { notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { getSysParams, saveSysParam } from "../../../services/mastersService";
import { MasterModal } from "./MasterLayout";
import { fieldErrors } from "./masterUtils";

/*
 * Maintenance > Masters > System Parameters: the values of EPT_SYS_PARAM (backend masters/sysParams.php).
 * Edit only: the code reads each parameter by its label, so labels stay and rows are not added or deleted.
 * The server checks each value's format (days, date ranges, e-mail addresses) again on save.
 */

const VALUE_MAX = 500;
// A real calendar date as YYYY-MM-DD (2026-02-30 is refused).
const isDate = (t) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(t)) return false;
  const [y, m, d] = t.split("-").map(Number);
  const date = new Date(y, m - 1, d);
  return date.getFullYear() === y && date.getMonth() === m - 1 && date.getDate() === d;
};

/* The same checks as the server (sysParamCheck), so the message shows at once. */
const checkValue = (type, raw) => {
  const value = raw.trim().replace(/\s*([,;])\s*/g, "$1");
  if (value.length > VALUE_MAX) return `Must not exceed ${VALUE_MAX} characters.`;
  if (type === "days") {
    return /^\d{1,3}$/.test(value) && Number(value) <= 365 ? "" : "Enter a whole number of days from 0 to 365.";
  }
  if (type === "range") {
    const [from, to, more] = value.split(",");
    if (more !== undefined || !isDate(from || "") || !isDate(to || "")) return "Enter the from and to dates as YYYY-MM-DD,YYYY-MM-DD.";
    return from <= to ? "" : "The from date must not be after the to date.";
  }
  if (type === "ranges") {
    if (!value) return "";
    for (const range of value.split(";")) {
      const [from, to = from, more] = range.split(",");
      if (more !== undefined || !isDate(from || "") || !isDate(to)) {
        return `Enter dates as YYYY-MM-DD,YYYY-MM-DD (or one day YYYY-MM-DD), several separated by ;. Check "${range}".`;
      }
      if (from > to) return `The from date must not be after the to date in "${range}".`;
    }
    return "";
  }
  if (type === "emails") {
    return value.split(",").every((m) => /^[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+$/.test(m)) ? "" : "Enter valid e-mail addresses, separated by commas.";
  }
  return "";
};

const PLACEHOLDER = {
  days: "e.g. 15",
  range: "YYYY-MM-DD,YYYY-MM-DD",
  ranges: "Empty, or e.g. 2026-12-01,2026-12-10",
  emails: "name@example.com",
};

// Example dates for the help box, taken from last month so they never look stale.
const exampleDay = (day) => {
  const d = new Date();
  const m = new Date(d.getFullYear(), d.getMonth() - 1, day);
  return `${m.getFullYear()}-${String(m.getMonth() + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
};

// "How to enter" rows for each value type: [what you want, what to type].
const formatRows = (type) => {
  const a = exampleDay(1), b = exampleDay(10), one = exampleDay(5), c = exampleDay(24);
  if (type === "ranges") {
    return [
      ["Nothing extra", null],
      ["One day", one],
      ["A range (from,to)", `${a},${b}`],
      ["Several (separate with ;)", `${a},${b};${c}`],
    ];
  }
  if (type === "range") return [["From,to", `${a},${b}`]];
  if (type === "days") {
    return [
      ["Current month only", "0"],
      ["Also the last 15 days", "15"],
    ];
  }
  if (type === "emails") {
    return [
      ["One address", "name@example.com"],
      ["Several (separate with ,)", "a@example.com,b@example.com"],
    ];
  }
  return [];
};

const ValueHelp = ({ hint, type }) => {
  const rows = formatRows(type);
  return (
    <div className="sp-help">
      {hint && <div className="sp-help-text">{hint}</div>}
      {rows.length > 0 && (
        <table className="sp-help-table">
          <caption>How to enter</caption>
          <tbody>
            {rows.map(([what, example]) => (
              <tr key={what}>
                <th scope="row">{what}</th>
                <td>{example === null ? <em>leave empty</em> : <code>{example}</code>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {(type === "range" || type === "ranges") && <div className="sp-help-note">Dates are written as YYYY-MM-DD.</div>}
    </div>
  );
};

// The list as last loaded: shown at once when the panel is opened again, while it is refreshed.
let lastParams = [];

const SysParamsPanel = () => {
  const [params, setParams] = useState(lastParams);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [form, setForm] = useState(null); // null = closed, { id, label, title, hint, type, value }
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  const show = (list) => {
    lastParams = Array.isArray(list) ? list : [];
    setParams(lastParams);
  };

  useEffect(() => {
    let cancelled = false;
    getSysParams()
      .then((res) => !cancelled && show(res?.status ? res.data : []))
      .catch((err) => {
        if (cancelled) return;
        notifyError(err?.message || "Unable to load the system parameters.");
      })
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return q ? params.filter((p) => `${p.label} ${p.title} ${p.value}`.toLowerCase().includes(q)) : params;
  }, [params, searchQuery]);

  const openEdit = (row) => {
    setForm({ ...row });
    setError("");
  };

  const save = async () => {
    const found = checkValue(form.type, form.value);
    setError(found);
    if (found) {
      focusFirstInvalid();
      return;
    }
    setSaving(true);
    try {
      const res = await saveSysParam({ id: form.id, value: form.value.trim() });
      if (!res?.status) {
        notifyError(res?.message || "Unable to save.");
        return;
      }
      notifySuccess(res.message);
      setForm(null);
      show(res.data);
    } catch (err) {
      const fe = fieldErrors(err);
      if (fe.value) {
        setError(fe.value);
        focusFirstInvalid();
      } else {
        notifyError(err?.message || "Unable to save.");
      }
    } finally {
      setSaving(false);
    }
  };

  const columns = [
    {
      field: "title",
      header: "Parameter",
      sortable: true,
      style: { width: "30%" },
      body: (r) => (
        <>
          <div className="fw-semibold text-break">{r.title}</div>
          <small className="text-muted text-break">{r.label}</small>
        </>
      ),
    },
    {
      field: "value",
      header: "Value",
      style: { width: "32%" },
      body: (r) => (r.value ? <code className="sp-value text-break">{r.value}</code> : <span className="text-muted">(empty)</span>),
    },
    {
      field: "chgOn",
      header: "Last Changed",
      style: { width: "24%" },
      body: (r) => (
        <>
          <div>{r.chgOn || "-"}</div>
          {r.chgBy && <small className="text-muted">{r.chgBy}</small>}
        </>
      ),
    },
    {
      header: "Action",
      style: { width: "90px" },
      body: (r) => <SDLActionButtons row={r} align="start" actions={[{ key: "edit", label: "Edit", onClick: openEdit }]} />,
    },
  ];

  return (
    <>
      <div className="row g-2 mb-3 align-items-center">
        <div className="col-12 col-xl">
          <h5 className="mb-0 fw-semibold">System Parameters</h5>
          <small className="text-muted">Settings the system reads, e.g. the dates Outdoor Duty and Leave can be applied for. A change applies at once.</small>
        </div>
        <div className="col-md col-xl-5">
          <SDLSearch value={searchQuery} onChange={setSearchQuery} placeholder="Search parameter or value..." />
        </div>
      </div>

      <div className="company-policies-table">
        <SDLDataTable
          data={filtered}
          columns={columns}
          loading={loading && !params.length}
          emptyMessage={searchQuery ? "No parameters match your search." : "No parameters."}
          className="company-policies-grid"
          tableStyle={{ width: "100%", minWidth: "640px", tableLayout: "fixed" }}
          removableSort
          paginator
          rows={10}
        />
      </div>

      {form && (
        <MasterModal
          title={`Edit - ${form.title}`}
          onClose={() => setForm(null)}
          onSave={save}
          saving={saving}
          isEditing
        >
          <div className="row g-3">
            <div className="col-12">
              <label className="form-label" htmlFor="sp-label">Parameter</label>
              <input id="sp-label" className="form-control" value={form.label} disabled />
              <div className="form-text">Read by the system under this name, so it can&apos;t be changed.</div>
            </div>
            <div className="col-12">
              <label className="form-label" htmlFor="sp-value">
                Value
                {form.type !== "ranges" && form.type !== "text" && <span className="text-danger"> *</span>}
              </label>
              <input
                id="sp-value"
                className={`form-control ${error ? "is-invalid" : ""}`}
                value={form.value}
                maxLength={VALUE_MAX}
                inputMode={form.type === "days" ? "numeric" : undefined}
                placeholder={PLACEHOLDER[form.type] || ""}
                onChange={(e) => {
                  setForm((f) => ({ ...f, value: e.target.value }));
                  setError("");
                }}
                disabled={saving}
                autoFocus
              />
              {error && <div className="invalid-feedback">{error}</div>}
              <ValueHelp hint={form.hint} type={form.type} />
            </div>
          </div>
        </MasterModal>
      )}

      <style>{`
        .sp-value { color: #0d2b4d; background: #f3f5f8; padding: 2px 6px; border-radius: 4px; font-size: 12.5px; }
        .sp-help { margin-top: 10px; font-size: 13px; color: #4a5568; }
        .sp-help-text { margin-bottom: 8px; line-height: 1.45; }
        .sp-help-table { width: 100%; border: 1px solid #e3e8ef; border-radius: 6px; border-collapse: separate; border-spacing: 0; overflow: hidden; }
        .sp-help-table caption { caption-side: top; padding: 0 0 4px; font-size: 12px; font-weight: 600; color: #0d2b4d; text-transform: uppercase; letter-spacing: .03em; }
        .sp-help-table th, .sp-help-table td { padding: 6px 10px; border-top: 1px solid #eef1f5; vertical-align: middle; }
        .sp-help-table tr:first-child th, .sp-help-table tr:first-child td { border-top: 0; }
        .sp-help-table th { width: 45%; font-weight: 500; color: #4a5568; background: #f8fafc; }
        .sp-help-table code { color: #0d2b4d; background: #f3f5f8; padding: 1px 6px; border-radius: 4px; font-size: 12.5px; white-space: nowrap; }
        .sp-help-table em { color: #8a94a6; }
        .sp-help-note { margin-top: 6px; font-size: 12px; color: #8a94a6; }
      `}</style>
    </>
  );
};

export default SysParamsPanel;
