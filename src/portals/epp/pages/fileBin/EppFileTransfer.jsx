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
import { getFileTransfer, saveFileTransfer } from "../../services/eppFileTransferService";
import { SelectField } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "./eppFileBin.css";

const EMPTY = { sites: [], site: "", files: [], file: "", targets: [], det: "", rows: [] };

/*
 * EPP > Admin > File Label > File-Associate Transfer (old file_transfer.php). Choose the site, the
 * file and its associate file to move into: the closed associate files you hold at the site are
 * listed; tick the ones now kept inside it and Transfer. Moved ones drop off the list (File Label
 * shows them as "Transferred To"). Required fields have a red *, errors show under the field.
 */
const EppFileTransfer = ({ entry }) => {
  const [data, setData] = useState(null); // getFileTransfer response | { failed }
  const [selected, setSelected] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const boxRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getFileTransfer()
      .then((res) => {
        if (active) setData(ok(res, "Unable to load the files."));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "File-Associate Transfer", fallback: "Unable to load the files." });
        setData({ ...EMPTY, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  /* A pick changed: the later picks are reset and the lists reloaded. */
  const choose = async (name, value) => {
    const picks = {
      site: name === "site" ? value : data.site,
      file: name === "site" ? "" : name === "file" ? value : data.file,
      det: name === "det" ? value : "",
    };
    setData((prev) => ({ ...prev, ...picks, ...(name !== "det" && { targets: [] }), rows: [] }));
    setSelected([]);
    setSearch("");
    setErrors({});
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getFileTransfer(picks.site, picks.file, picks.det), "Unable to load the files.");
      if (mine === seq.current) setData(res);
    } catch (error) {
      if (mine === seq.current)
        handleError(error, { context: "File-Associate Transfer", fallback: "Unable to load the files." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const handleTransfer = async () => {
    const next = {};
    if (!data.site) next.site = "Please select the site.";
    else if (!data.file) next.file = "Please select the file.";
    else if (!data.det) next.det = "Please select the associate file to move into.";
    else if (!selected.length) next.ids = "Please tick the associate files to move.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    const target = data.targets.find((t) => t.value === data.det)?.label || "";
    const yes = await confirmAction(
      `Move ${selected.length} associate file(s) into ${target}?`,
      selected.map((r) => r.fileNo).join(", "),
    );
    if (!yes) return;
    setSaving(true);
    try {
      const res = await saveFileTransfer(
        data.site,
        data.file,
        data.det,
        selected.map((r) => r.id),
      );
      const saved = ok(res, "Unable to move the associate files.");
      notifySuccess(res.message);
      setData(saved);
      setSelected([]);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else
        handleError(error, { context: "File-Associate Transfer", fallback: "Unable to move the associate files." });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "File-Associate Transfer";
  if (data === null) return <SDLPageLoader />;

  const rows = data.rows || [];
  const q = search.trim().toLowerCase();
  const shown = rows.filter(
    (r) =>
      !q ||
      [r.fileName, r.fileNo, r.binNo, r.empCode, r.empName].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      ),
  );
  const busy = loading || saving || data.failed;
  const target = data.targets.find((t) => t.value === data.det)?.label || "";

  const columns = [
    { selectionMode: "multiple", headerStyle: { width: "3rem" }, style: { width: "3rem" } },
    { field: "fileName", header: "File Name", sortable: true, className: "fw-semibold" },
    { field: "fileNo", header: "Associate No", sortable: true, style: { width: "12%" }, className: "text-center" },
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
      style: { width: "12%" },
      className: "text-nowrap",
      body: (r) => showDate(r.retDate),
    },
    {
      field: "binNo",
      header: "Bin No",
      sortable: true,
      style: { width: "15%" },
      body: (r) => r.binNo || <span className="text-muted">-</span>,
    },
    {
      field: "empName",
      header: "Owner",
      sortable: true,
      style: { width: "16%" },
      body: (r) => r.empName || r.empCode,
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
                label="File Name"
                required
                value={data.file}
                options={data.files}
                onChange={(v) => choose("file", v)}
                error={errors.file}
                disabled={busy || !data.site}
                placeholder={`Select file (${data.files.length})`}
              />
            </div>
            <div className="col-xl-3 col-md-6">
              <SelectField
                label="Associate File"
                required
                value={data.det}
                options={data.targets}
                onChange={(v) => choose("det", v)}
                error={errors.det}
                disabled={busy || !data.file}
                placeholder="Move into"
              />
            </div>
            <div className="col-xl-3 col-md-6">
              {data.det && (
                <SDLSearch value={search} onChange={setSearch} placeholder="Search files..." className="mb-0" />
              )}
            </div>
          </div>

          <div className="epp-fbn-count">
            {data.det ? (
              <>
                <b>{rows.length}</b> closed associate file(s) can be moved into {target}
                {selected.length > 0 && <span className="epp-fbn-sel"> · {selected.length} ticked</span>}
                {q && ` · ${shown.length} match the search`}
              </>
            ) : (
              "Choose the site, file and the associate file to move files into."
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
              className="epp-fbn-dt epp-ftr-dt"
              emptyMessage={
                loading
                  ? "Loading..."
                  : data.det
                    ? rows.length
                      ? "No file matches the search."
                      : "Data not found."
                    : "No associate file chosen."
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

export default EppFileTransfer;
