import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getFileDiscard, saveFileDiscard } from "../../services/eppFileDiscardService";
import { SelectField } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "./eppFileBin.css";

const TYPES = [
  { value: "file", label: "File", hint: "not in a bin" },
  { value: "bin", label: "Bin", hint: "in a bin" },
  { value: "retention", label: "Retention", hint: "retention date passed" },
];

/*
 * EPP > Admin > File Label > Discard - Empty File (old file_bin_discard.php). Choose File (not in a
 * bin), Bin or Retention (retention date passed) and the file owner: their associate files are
 * listed. Tick them and mark them Empty or Discard them. In Bin, ticking a file ticks the rest of
 * its bin. Required fields have a red *, errors show under the field.
 */
const EppFileDiscard = ({ entry }) => {
  const [data, setData] = useState(null); // getFileDiscard response | { failed }
  const [selected, setSelected] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(""); // "empty" | "discard" while saving
  const [search, setSearch] = useState("");
  const boxRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getFileDiscard()
      .then((res) => {
        if (active) setData(ok(res, "Unable to load the file owners."));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Discard - Empty File", fallback: "Unable to load the file owners." });
        setData({ failed: true, owners: [], type: "", emp: "", rows: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  /* Type or owner changed: the list is reloaded once both are chosen. */
  const choose = async (name, value) => {
    const picks = { type: data.type, emp: data.emp, [name]: value };
    setData((prev) => ({ ...prev, ...picks, rows: [] }));
    setSelected([]);
    setSearch("");
    setErrors((p) => ({ ...p, [name]: "", ids: "" }));
    const mine = ++seq.current;
    if (!picks.type || !picks.emp) return;
    setLoading(true);
    try {
      const res = ok(await getFileDiscard(picks.type, picks.emp), "Unable to load the files.");
      if (mine === seq.current) setData(res);
    } catch (error) {
      if (mine === seq.current)
        handleError(error, { context: "Discard - Empty File", fallback: "Unable to load the files." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  /* In Bin, a newly ticked file ticks the rest of its bin. */
  const onSelect = (next) => {
    let value = next;
    if (data.type === "bin") {
      const had = new Set(selected.map((r) => r.id));
      const bins = new Set(next.filter((r) => !had.has(r.id) && r.binNo).map((r) => r.binNo));
      if (bins.size) {
        const ids = new Set(next.map((r) => r.id));
        value = [...next, ...data.rows.filter((r) => bins.has(r.binNo) && !ids.has(r.id))];
      }
    }
    setSelected(value);
    setErrors((p) => ({ ...p, ids: "" }));
  };

  const handleSave = async (action) => {
    const next = {};
    if (!data.type) next.type = "Please choose File, Bin or Retention.";
    if (!data.emp) next.emp = "Please select the file owner.";
    if (!Object.keys(next).length && !selected.length) next.ids = "Please tick the files.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    const discard = action === "discard";
    const yes = await confirmAction(
      discard ? `Discard ${selected.length} file(s)?` : `Mark ${selected.length} file(s) as empty?`,
      selected.map((r) => r.fileNo).join(", ") + (discard ? ". This can't be undone." : ""),
      discard ? {} : { confirmButtonClass: "dreampos-btn-primary" },
    );
    if (!yes) return;
    setSaving(action);
    try {
      const res = await saveFileDiscard(
        action,
        data.type,
        data.emp,
        selected.map((r) => r.id),
      );
      const saved = ok(res, "Unable to save.");
      notifySuccess(res.message);
      setData(saved);
      setSelected([]);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else handleError(error, { context: "Discard - Empty File", fallback: "Unable to save." });
    } finally {
      setSaving("");
    }
  };

  const pageTitle = entry?.screen.name || "Discard - Empty File";
  if (data === null) return <SDLPageLoader />;

  const rows = data.rows || [];
  const q = search.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      !q ||
      [r.fileName, r.fileNo, r.binNo].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      ),
  );
  const busy = loading || Boolean(saving) || data.failed;
  const ready = Boolean(data.type && data.emp);
  const typeLabel = TYPES.find((t) => t.value === data.type);

  const columns = [
    { header: "No", body: (r, o) => o.rowIndex + 1, style: { width: "60px" }, className: "text-center" },
    { selectionMode: "multiple", headerStyle: { width: "3rem" }, style: { width: "3rem" } },
    {
      field: "binNo",
      header: "Bin No",
      sortable: true,
      style: { width: "17%" },
      body: (r) => r.binNo || <span className="text-muted">-</span>,
    },
    { field: "fileName", header: "File Name", sortable: true, className: "fw-semibold" },
    { field: "fileNo", header: "Associate File No", sortable: true, style: { width: "11%" }, className: "text-center" },
    {
      field: "openDate",
      header: "Open Date",
      sortable: true,
      style: { width: "10%" },
      className: "text-nowrap",
      body: (r) => showDate(r.openDate),
    },
    {
      field: "closeDate",
      header: "Close Date",
      sortable: true,
      style: { width: "10%" },
      className: "text-nowrap",
      body: (r) => showDate(r.closeDate),
    },
    {
      field: "retDate",
      header: "Retention Date",
      sortable: true,
      style: { width: "11%" },
      className: "text-nowrap",
      body: (r) => showDate(r.retDate),
    },
    { field: "empName", header: "Owner Name", sortable: true, style: { width: "14%" } },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Admin" },
            { text: entry?.menu.name || "File Label" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body" ref={boxRef}>
          <div className="row g-3 align-items-end">
            <div className="col-xl-6 col-md-12">
              <label className="form-label">
                Type <span className="text-danger">*</span>
              </label>
              <div className={`epp-fds-types${errors.type ? " is-invalid" : ""}`} role="radiogroup">
                {TYPES.map((t) => (
                  <label key={t.value} className={`epp-fds-type${data.type === t.value ? " active" : ""}`}>
                    <input
                      type="radio"
                      name="epp-fds-type"
                      value={t.value}
                      checked={data.type === t.value}
                      onChange={() => choose("type", t.value)}
                      disabled={busy}
                    />
                    <span>
                      {t.label} <small>({t.hint})</small>
                    </span>
                  </label>
                ))}
              </div>
              {errors.type && <div className="invalid-feedback d-block">{errors.type}</div>}
            </div>
            <div className="col-xl-3 col-md-6">
              <SelectField
                label="File Owner"
                required
                value={data.emp}
                options={data.owners.map((o) => ({ value: o.value, label: `${o.label} (${o.count})` }))}
                onChange={(v) => choose("emp", v)}
                error={errors.emp}
                disabled={busy}
                placeholder={`Select owner (${data.owners.length})`}
              />
            </div>
            <div className="col-xl-3 col-md-6">
              {ready && (
                <SDLSearch value={search} onChange={setSearch} placeholder="Search files..." className="mb-0" />
              )}
            </div>
          </div>

          <div className="epp-fbn-count">
            {ready ? (
              <>
                <b>{rows.length}</b> file(s) · {typeLabel?.label} ({typeLabel?.hint})
                {selected.length > 0 && <span className="epp-fbn-sel"> · {selected.length} ticked</span>}
                {q && ` · ${shown.length} match the search`}
                {data.type === "bin" && <span> · ticking a file ticks the rest of its bin</span>}
              </>
            ) : (
              "Choose the type and the file owner."
            )}
          </div>
          <div className={errors.ids ? "is-invalid" : ""}>
            <SDLDataTable
              data={loading ? [] : shown}
              columns={columns}
              dataKey="id"
              loading={loading}
              rows={25}
              removableSort
              selectionMode="checkbox"
              selection={selected}
              onSelectionChange={(e) => onSelect(e.value)}
              tableStyle={{ minWidth: "1050px" }}
              className="epp-fbn-dt epp-ftr-dt"
              emptyMessage={
                loading
                  ? "Loading..."
                  : ready
                    ? rows.length
                      ? "No file matches the search."
                      : "Data not found."
                    : "Choose the type and the file owner."
              }
            />
          </div>
          {errors.ids && <div className="invalid-feedback d-block">{errors.ids}</div>}

          {rows.length > 0 && (
            <div className="epp-fbn-btns">
              <button type="button" className="btn btn-warning" onClick={() => handleSave("empty")} disabled={busy}>
                {saving === "empty" && <span className="spinner-border spinner-border-sm me-2" />}
                Empty
              </button>
              <button type="button" className="btn btn-danger" onClick={() => handleSave("discard")} disabled={busy}>
                {saving === "discard" && <span className="spinner-border spinner-border-sm me-2" />}
                Discard
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppFileDiscard;
