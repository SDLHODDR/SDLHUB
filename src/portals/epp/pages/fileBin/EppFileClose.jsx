import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getFileClose, saveFileClose } from "../../services/eppFileCloseService";
import { SelectField } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "./eppFileBin.css";

const EMPTY = { sites: [], site: "", depts: [], dept: "", emps: [], emp: "", bins: [], defaultBin: "", rows: [] };
const withCount = (list) => list.map((o) => ({ value: o.value, label: `${o.label} (${o.count})` }));

/*
 * EPP > Admin > File Label > File-Bin Transfer (old file_label_close.php "Close File"). Choose the
 * site (and, to narrow it, the department and holder): the closed associate files not in a bin yet
 * are listed. Tick the ones to store, choose the bin (the next empty one is suggested) and Transfer.
 * Required fields have a red *, errors show under the field.
 */
const EppFileClose = ({ entry }) => {
  const [data, setData] = useState(null); // getFileClose response | { failed }
  const [bin, setBin] = useState("");
  const [selected, setSelected] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const boxRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getFileClose()
      .then((res) => {
        if (!active) return;
        const loaded = ok(res, "Unable to load the files.");
        setData(loaded);
        setBin(loaded.defaultBin);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "File-Bin Transfer", fallback: "Unable to load the files." });
        setData({ ...EMPTY, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  /* A pick changed: the later picks are reset and the list reloaded. */
  const choose = async (name, value) => {
    const picks = {
      site: name === "site" ? value : data.site,
      dept: name === "site" ? "" : name === "dept" ? value : data.dept,
      emp: name === "emp" ? value : "",
    };
    setData((prev) => ({ ...prev, ...picks, rows: [] }));
    setSelected([]);
    setSearch("");
    setErrors({});
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getFileClose(picks.site, picks.dept, picks.emp), "Unable to load the files.");
      if (mine !== seq.current) return;
      setData(res);
      if (name === "site") setBin(res.defaultBin);
    } catch (error) {
      if (mine === seq.current)
        handleError(error, { context: "File-Bin Transfer", fallback: "Unable to load the files." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const handleTransfer = async () => {
    const next = {};
    if (!data.site) next.site = "Please select the site.";
    if (!bin) next.bin = "Please select the bin.";
    if (!next.site && !selected.length) next.ids = "Please tick the files to put in the bin.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    const yes = await confirmAction(
      `Put ${selected.length} file(s) in ${bin}?`,
      selected.map((r) => r.fileNo).join(", "),
    );
    if (!yes) return;
    setSaving(true);
    try {
      const res = await saveFileClose(
        data.site,
        data.dept,
        data.emp,
        bin,
        selected.map((r) => r.id),
      );
      const saved = ok(res, "Unable to put the files in the bin.");
      notifySuccess(res.message);
      setData(saved);
      setSelected([]);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else handleError(error, { context: "File-Bin Transfer", fallback: "Unable to put the files in the bin." });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "File-Bin Transfer";
  if (data === null) return <SDLPageLoader />;

  const rows = data.rows || [];
  const q = search.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      !q ||
      [r.fileName, r.fileNo, r.empCode, r.empName, r.remarks].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      ),
  );
  const busy = loading || saving || data.failed;

  const columns = [
    { selectionMode: "multiple", headerStyle: { width: "3rem" }, style: { width: "3rem" } },
    { field: "fileNo", header: "Associate File No", sortable: true, style: { width: "11%" }, className: "text-center" },
    { field: "fileName", header: "File Name", sortable: true, className: "fw-semibold" },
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
    {
      field: "empName",
      header: "Owner Name",
      sortable: true,
      style: { width: "15%" },
      body: (r) => r.empName || r.empCode,
    },
    {
      field: "remarks",
      header: "Remarks",
      style: { width: "18%" },
      body: (r) => r.remarks || <span className="text-muted">-</span>,
    },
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
            <div className="col-xl-3 col-md-6">
              <SelectField
                label="Site Code"
                required
                value={data.site}
                options={data.sites}
                onChange={(v) => choose("site", v)}
                error={errors.site}
                disabled={busy}
                placeholder="Select site"
              />
            </div>
            <div className="col-xl-3 col-md-6">
              <SelectField
                label="Department"
                value={data.dept}
                options={withCount(data.depts)}
                onChange={(v) => choose("dept", v)}
                disabled={busy || !data.site}
                placeholder={`All departments (${data.depts.length})`}
              />
            </div>
            <div className="col-xl-3 col-md-6">
              <SelectField
                label="Employee"
                value={data.emp}
                options={withCount(data.emps)}
                onChange={(v) => choose("emp", v)}
                disabled={busy || !data.site}
                placeholder={`All employees (${data.emps.length})`}
              />
            </div>
            <div className="col-xl-3 col-md-6">
              <SelectField
                label="Bin No"
                required
                value={bin}
                options={data.bins}
                onChange={(v) => {
                  setBin(v);
                  setErrors((p) => ({ ...p, bin: "" }));
                }}
                error={errors.bin}
                disabled={busy || !data.site}
                placeholder="Select bin"
              />
            </div>
          </div>

          <div className="epp-fcl-bar">
            <div className="epp-fbn-count m-0">
              {data.site ? (
                <>
                  <b>{rows.length}</b> closed file(s) not in a bin yet
                  {selected.length > 0 && <span className="epp-fbn-sel"> · {selected.length} ticked</span>}
                  {q && ` · ${shown.length} match the search`}
                  {bin && bin === data.defaultBin && <span> · {bin} is the next empty bin</span>}
                </>
              ) : (
                "Choose the site."
              )}
            </div>
            {rows.length > 0 && (
              <div className="epp-fcl-search">
                <SDLSearch value={search} onChange={setSearch} placeholder="Search files..." className="mb-0" />
              </div>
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
              onSelectionChange={(e) => {
                setSelected(e.value);
                setErrors((p) => ({ ...p, ids: "" }));
              }}
              tableStyle={{ minWidth: "1050px" }}
              className="epp-fbn-dt epp-ftr-dt"
              emptyMessage={
                loading
                  ? "Loading..."
                  : data.site
                    ? rows.length
                      ? "No file matches the search."
                      : "Data not found."
                    : "No site chosen."
              }
            />
          </div>
          {errors.ids && <div className="invalid-feedback d-block">{errors.ids}</div>}

          {rows.length > 0 && (
            <div className="epp-fbn-btns">
              <SaveButton onClick={handleTransfer} isSubmitting={saving} disabled={loading || data.failed}>
                Transfer
              </SaveButton>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppFileClose;
