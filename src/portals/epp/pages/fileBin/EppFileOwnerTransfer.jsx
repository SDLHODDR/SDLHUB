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
import { getFileOwnerTransfer, saveFileOwnerTransfer } from "../../services/eppFileOwnerService";
import { SelectField } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "./eppFileBin.css";

/*
 * EPP > Admin > File Label > File Owner Transfer (old file_owner_transfer.php). Choose the employee
 * to hand over from: the associate files they hold at the EPP site are listed; tick the ones to
 * hand over, choose the employee to hand over to and Transfer. Files kept inside a ticked one
 * (File-Associate Transfer) go along. Required fields have a red *, errors show under the field.
 */
const EppFileOwnerTransfer = ({ entry }) => {
  const [data, setData] = useState(null); // { fromEmps, toEmps, emp, rows } | { failed }
  const [empFrom, setEmpFrom] = useState("");
  const [empTo, setEmpTo] = useState("");
  const [selected, setSelected] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const boxRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getFileOwnerTransfer()
      .then((res) => {
        if (active) setData(ok(res, "Unable to load the employees."));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "File Owner Transfer", fallback: "Unable to load the employees." });
        setData({ failed: true, fromEmps: [], toEmps: [], rows: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const chooseFrom = async (emp) => {
    setEmpFrom(emp);
    setSelected([]);
    setSearch("");
    setErrors((p) => ({
      ...p,
      empFrom: "",
      ids: "",
      empTo: empTo && empTo === emp ? "Please select a different employee." : p.empTo,
    }));
    const mine = ++seq.current;
    if (!emp) {
      setData((prev) => ({ ...prev, emp: "", rows: [] }));
      return;
    }
    setLoading(true);
    try {
      const res = ok(await getFileOwnerTransfer(emp), "Unable to load the employee's files.");
      if (mine === seq.current) setData(res);
    } catch (error) {
      if (mine === seq.current)
        handleError(error, { context: "Employee files", fallback: "Unable to load the employee's files." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const handleTransfer = async () => {
    const next = {};
    if (!empFrom) next.empFrom = "Please select the employee to hand over from.";
    if (!empTo) next.empTo = "Please select the employee to hand over to.";
    else if (empTo === empFrom) next.empTo = "Please select a different employee.";
    if (!next.empFrom && !selected.length) next.ids = "Please tick the files to hand over.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    const labelOf = (list, v) => list.find((o) => o.value === v)?.label || v;
    const inside = selected.reduce((n, r) => n + (r.moved || 0), 0);
    const yes = await confirmAction(
      `Hand over ${selected.length} file(s) to ${labelOf(data.toEmps, empTo)}?`,
      `From ${labelOf(data.fromEmps, empFrom)}.` + (inside ? ` ${inside} file(s) kept inside them go along.` : ""),
    );
    if (!yes) return;
    setSaving(true);
    try {
      const res = await saveFileOwnerTransfer(
        empFrom,
        empTo,
        selected.map((r) => r.id),
      );
      const saved = ok(res, "Unable to hand over the files.");
      notifySuccess(res.message);
      setData(saved);
      setSelected([]);
      if (!saved.emp) setEmpFrom(""); // nothing left with that employee
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else handleError(error, { context: "File Owner Transfer", fallback: "Unable to hand over the files." });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "File Owner Transfer";
  if (data === null) return <SDLPageLoader />;

  const fromOptions = data.fromEmps.map((e) => ({ value: e.value, label: `${e.label} (${e.count})` }));
  const toOptions = data.toEmps.filter((e) => e.value !== empFrom);
  const rows = data.emp === empFrom ? data.rows : [];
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
  const busy = loading || saving || data.failed;

  const columns = [
    { selectionMode: "multiple", headerStyle: { width: "3rem" }, style: { width: "3rem" } },
    { field: "fileNo", header: "File No", sortable: true, style: { width: "12%" }, className: "text-center" },
    {
      field: "fileName",
      header: "File Name",
      sortable: true,
      className: "fw-semibold",
      body: (r) => (
        <span>
          {r.fileName}
          {r.moved > 0 && (
            <span className="text-muted fw-normal ms-2" title="Associate files kept inside this one go along">
              (+{r.moved} inside)
            </span>
          )}
        </span>
      ),
    },
    {
      field: "binNo",
      header: "Bin No",
      sortable: true,
      style: { width: "22%" },
      body: (r) => r.binNo || <span className="text-muted">-</span>,
    },
    {
      field: "openDate",
      header: "Open Date",
      sortable: true,
      style: { width: "13%" },
      className: "text-nowrap",
      body: (r) => showDate(r.openDate),
    },
    {
      field: "closeDate",
      header: "Close Date",
      sortable: true,
      style: { width: "13%" },
      className: "text-nowrap",
      body: (r) => showDate(r.closeDate),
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
            <div className="col-xl-4 col-md-6">
              <SelectField
                label="Employee From"
                required
                value={empFrom}
                options={fromOptions}
                onChange={chooseFrom}
                error={errors.empFrom}
                disabled={busy}
                placeholder={`Select employee (${fromOptions.length})`}
              />
            </div>
            <div className="col-xl-4 col-md-6">
              <SelectField
                label="Employee To"
                required
                value={empTo}
                options={toOptions}
                onChange={(v) => {
                  setEmpTo(v);
                  setErrors((p) => ({ ...p, empTo: "" }));
                }}
                error={errors.empTo}
                disabled={busy}
                placeholder="Select employee"
              />
            </div>
            <div className="col-xl-4">
              {empFrom && (
                <SDLSearch value={search} onChange={setSearch} placeholder="Search files..." className="mb-0" />
              )}
            </div>
          </div>

          <div className="epp-fbn-count">
            {empFrom ? (
              <>
                <b>{rows.length}</b> file(s) held by {data.fromEmps.find((e) => e.value === empFrom)?.label || empFrom}
                {selected.length > 0 && <span className="epp-fbn-sel"> · {selected.length} ticked</span>}
                {q && ` · ${shown.length} match the search`}
              </>
            ) : (
              "Choose the employee to hand files over from."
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
              tableStyle={{ minWidth: "900px" }}
              className="epp-fbn-dt epp-ftr-dt"
              emptyMessage={
                loading
                  ? "Loading..."
                  : empFrom
                    ? rows.length
                      ? "No file matches the search."
                      : "Data not found."
                    : "No employee chosen."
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

export default EppFileOwnerTransfer;
