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
import { getFileBinRemove, removeFileBin } from "../../services/eppFileBinService";
import { SelectField } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "./eppFileBin.css";

/*
 * EPP > Admin > Transaction > Remove BIN File (old file_bin_remove.php). Choose a bin: the
 * file volumes now in it are listed; tick the ones to take out of the bin and Remove. The
 * volume stays with the same holder, without a bin. Required fields have a red *, errors
 * show under the field.
 */
const EppFileBinRemove = ({ entry }) => {
  const [data, setData] = useState(null); // { bins, bin, rows } | { failed }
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
    getFileBinRemove()
      .then((res) => {
        if (active) setData(ok(res, "Unable to load the bins."));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Remove BIN File", fallback: "Unable to load the bins." });
        setData({ failed: true, bins: [], rows: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const chooseBin = async (value) => {
    setBin(value);
    setSelected([]);
    setSearch("");
    setErrors({});
    const mine = ++seq.current;
    if (!value) {
      setData((prev) => ({ ...prev, bin: "", rows: [] }));
      return;
    }
    setLoading(true);
    try {
      const res = ok(await getFileBinRemove(value), "Unable to load the files of the bin.");
      if (mine === seq.current) setData(res);
    } catch (error) {
      if (mine === seq.current)
        handleError(error, { context: "Bin files", fallback: "Unable to load the files of the bin." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const handleRemove = async () => {
    const next = {};
    if (!bin) next.bin = "Please select the bin.";
    else if (!selected.length) next.ids = "Please tick the files to remove from the bin.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    const yes = await confirmAction(
      `Remove ${selected.length} file(s) from ${bin}?`,
      "They stay with the same holder, without a bin."
    );
    if (!yes) return;
    setSaving(true);
    try {
      const res = await removeFileBin(
        bin,
        selected.map((r) => r.id)
      );
      const saved = ok(res, "Unable to remove the files.");
      notifySuccess(res.message);
      setData(saved);
      setSelected([]);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else handleError(error, { context: "Remove BIN File", fallback: "Unable to remove the files." });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "Remove BIN File";
  if (data === null) return <SDLPageLoader />;

  const binOptions = data.bins.map((b) => ({ value: b.value, label: `${b.label} (${b.count})` }));
  // A bin emptied by the removal drops out of the list: keep showing it as chosen.
  if (bin && !binOptions.some((o) => o.value === bin)) binOptions.unshift({ value: bin, label: `${bin} (0)` });
  const rows = data.bin === bin ? data.rows : [];
  const q = search.trim().toLowerCase();
  const shown = rows.filter(
    (r) => !q || [r.fileName, r.fileNo, r.empCode, r.empName].some((v) => String(v || "").toLowerCase().includes(q))
  );
  const busy = loading || saving || data.failed;

  const columns = [
    { selectionMode: "multiple", headerStyle: { width: "3rem" }, style: { width: "3rem" } },
    { field: "fileName", header: "File Name", sortable: true, className: "fw-semibold" },
    { field: "fileNo", header: "Associate File No", sortable: true, style: { width: "14%" }, className: "text-center" },
    {
      field: "openDate",
      header: "Open Date",
      sortable: true,
      style: { width: "11%" },
      className: "text-nowrap",
      body: (r) => showDate(r.openDate),
    },
    {
      field: "closeDate",
      header: "Close Date",
      sortable: true,
      style: { width: "11%" },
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
      style: { width: "18%" },
      body: (r) => (
        <span>
          {r.empName || r.empCode}
          {r.empName && <span className="text-muted ms-1">({r.empCode})</span>}
        </span>
      ),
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
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body" ref={boxRef}>
          <div className="row g-3 align-items-end">
            <div className="col-xl-4 col-md-6">
              <SelectField
                label="BIN No"
                required
                value={bin}
                options={binOptions}
                onChange={chooseBin}
                error={errors.bin}
                disabled={busy}
                placeholder="Select bin"
              />
            </div>
            <div className="col-xl-4 col-md-6">
              {bin && <SDLSearch value={search} onChange={setSearch} placeholder="Search files..." className="mb-0" />}
            </div>
          </div>

          <div className="epp-fbn-count">
            {bin ? (
              <>
                <b>{rows.length}</b> file(s) in {bin}
                {selected.length > 0 && <span className="epp-fbn-sel"> · {selected.length} ticked</span>}
                {q && ` · ${shown.length} match the search`}
              </>
            ) : (
              "Choose the bin to remove files from."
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
              tableStyle={{ minWidth: "1000px" }}
              className="epp-fbn-dt"
              emptyMessage={
                loading
                  ? "Loading..."
                  : bin
                    ? rows.length
                      ? "No file matches the search."
                      : "Data not found."
                    : "No bin chosen."
              }
            />
          </div>
          {errors.ids && <div className="invalid-feedback d-block">{errors.ids}</div>}

          {rows.length > 0 && (
            <div className="epp-fbn-btns">
              <SaveButton onClick={handleRemove} isSubmitting={saving} disabled={loading || data.failed}>
                Remove
              </SaveButton>
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppFileBinRemove;
