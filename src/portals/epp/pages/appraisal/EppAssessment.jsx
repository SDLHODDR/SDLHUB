import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getAssessment, printAssessment } from "../../services/eppAppraisalService";
import { SelectField } from "../attendance/AttendanceFields";
import { showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "../adminTran/eppAdminTran.css";

/*
 * EPP > Admin > Transaction > Assessment Form (old assesmnt.php). Choose a site, payroll
 * group and department: its active employees are listed with their reporting head, each
 * with the printable assessment form (PDF) of the current accounting year.
 */
const EppAssessment = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { year, sites } | { failed }
  const [site, setSite] = useState("");
  const [group, setGroup] = useState("");
  const [dept, setDept] = useState("");
  const [groups, setGroups] = useState([]);
  const [depts, setDepts] = useState([]);
  const [rows, setRows] = useState(null);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [printing, setPrinting] = useState("");
  const [search, setSearch] = useState("");
  const boxRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getAssessment()
      .then((res) => active && setSetup(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Assessment Form", fallback: "Unable to load the page." });
        setSetup({ failed: true, sites: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const fetchList = async (s, g, d, apply) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const data = ok(await getAssessment(s, g, d), "Unable to load.");
      if (mine === seq.current) apply(data);
    } catch (error) {
      if (mine === seq.current) handleError(error, { context: "Assessment Form", fallback: "Unable to load." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const chooseSite = (v) => {
    setSite(v);
    setGroup("");
    setDept("");
    setGroups([]);
    setDepts([]);
    setRows(null);
    setErrors({});
    if (v) fetchList(v, "", "", (d) => setGroups(d.groups || []));
  };

  const chooseGroup = (v) => {
    setGroup(v);
    setDept("");
    setDepts([]);
    setRows(null);
    setErrors((p) => ({ ...p, group: "" }));
    if (v) fetchList(site, v, "", (d) => setDepts(d.depts || []));
  };

  const getData = () => {
    const e = {};
    if (!site) e.site = "Please select the site.";
    if (!group) e.group = "Please select the group.";
    if (!dept) e.dept = "Please select the department.";
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    setSearch("");
    fetchList(site, group, dept, (d) => setRows(d.rows || []));
  };

  const reset = () => {
    seq.current += 1;
    setLoading(false);
    chooseSite("");
    setSearch("");
  };

  const print = async (r) => {
    setPrinting(r.emp);
    try {
      await printAssessment(r.emp);
    } catch (error) {
      handleError(error, { context: "Assessment Form", fallback: "Unable to print the assessment form." });
    } finally {
      setPrinting("");
    }
  };

  const pageTitle = entry?.screen.name || "Assessment Form";
  if (setup === null) return <SDLPageLoader />;

  const q = search.trim().toLowerCase();
  const shown = (rows || []).filter((r) => !q || [r.emp, r.name, r.reportingTo].some((v) => String(v || "").toLowerCase().includes(q)));
  const groupLabel = groups.find((o) => o.value === group)?.label || group;

  const columns = [
    { header: "No", style: { width: "5%" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    { field: "emp", header: "Emp ID", sortable: true, style: { width: "9%" }, className: "text-center" },
    { field: "name", header: "Name", sortable: true, className: "fw-semibold" },
    { field: "doj", header: "Date Of Joining", sortable: true, style: { width: "12%" }, className: "text-center text-nowrap", body: (r) => showDate(r.doj) },
    { field: "doc", header: "Date Of Confirmation", sortable: true, style: { width: "13%" }, className: "text-center text-nowrap", body: (r) => showDate(r.doc) },
    { field: "reportingTo", header: "Reporting To", sortable: true, style: { width: "18%" } },
    {
      header: "File",
      style: { width: "22%" },
      body: (r) => (
        <button type="button" className="btn btn-sm btn-link p-0 text-start" onClick={() => print(r)} disabled={printing === r.emp}>
          <i className="ti ti-file-type-pdf me-1" />
          {printing === r.emp ? "Opening..." : `assessment_${r.name}_${setup.year || ""}`}
        </button>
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
            <div className="col-xl-3 col-md-4">
              <SelectField label="Site Code" required value={site} options={setup.sites || []} onChange={chooseSite} error={errors.site} disabled={loading || setup.failed} placeholder="Please select" />
            </div>
            <div className="col-xl-3 col-md-4">
              <SelectField label="Group From" required value={group} options={groups} onChange={chooseGroup} error={errors.group} disabled={loading || !site} placeholder="Please select" />
            </div>
            <div className="col-xl-3 col-md-4">
              <SelectField
                label="Department"
                required
                value={dept}
                options={depts}
                onChange={(v) => {
                  setDept(v);
                  setRows(null);
                  setErrors((p) => ({ ...p, dept: "" }));
                }}
                error={errors.dept}
                disabled={loading || !group}
                placeholder="Please select"
              />
            </div>
            <div className="col-auto d-flex gap-2">
              <SaveButton onClick={getData} isSubmitting={loading && Boolean(dept)} disabled={setup.failed}>
                Get Data
              </SaveButton>
              <CancelButton onClick={reset} />
            </div>
          </div>

          {rows && (
            <>
              <div className="epp-atr-toolbar mt-4 mb-2">
                <h5 className="epp-atr-title">
                  {groupLabel}
                  <span className="epp-atr-count">{rows.length} employee(s)</span>
                </h5>
                <div style={{ minWidth: 260 }}>
                  <SDLSearch value={search} onChange={setSearch} placeholder="Search employees..." className="mb-0" />
                </div>
              </div>
              <SDLDataTable
                data={shown}
                columns={columns}
                dataKey="emp"
                loading={loading}
                rows={50}
                removableSort
                tableStyle={{ minWidth: "900px" }}
                emptyMessage={q ? "No employee matches the search." : "No data found."}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppAssessment;
