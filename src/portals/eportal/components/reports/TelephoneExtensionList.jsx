import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLReactMultiSelect from "../../../../shared/components/form/SDLReactMultiSelect";
import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import { handleError } from "../../../../shared/services/errorHandler";
import {
  exportTelephoneExtensions,
  getTelephoneExtensionFilters,
  getTelephoneExtensions,
} from "../../services/telephoneExtensionService";
import EportalPageLoader from "../loader/EportalPageLoader";
import "../../assets/css/wideContentPages.css";

const TITLE = "Telephone Extension List";
const FILTERS_FAILED = "Unable to load the departments and employees.";
const LIST_FAILED = "Unable to load the telephone extension list.";
const EXPORT_FAILED = "Unable to export the telephone extension list.";

const ALL = "ALL"; // the "All ..." option of both filters
const ALL_DEPARTMENTS = { value: ALL, label: "All Departments" };
const ALL_EMPLOYEES = { value: ALL, label: "All Employees" };

const COLUMNS = [
  {
    header: "Sr. No.",
    style: { width: "90px" },
    // rowIndex counts across pages and follows the sorting.
    body: (_row, { rowIndex }) => rowIndex + 1,
  },
  { field: "empName", header: "Employee Name", sortable: true },
  {
    field: "extension",
    header: "Extension No.",
    sortable: true,
    style: { width: "30%" },
    body: (row) => row.extension || "-",
  },
];

/*
 * ePortal > Reports > Telephone Extension List: Show Data lists the active employees' extensions.
 * The filters work alone or together, and list everyone who matches ("-" without an extension);
 * without a filter only employees who have an extension are listed. "All" in either filter gives
 * the complete list. Several departments can be chosen; they also limit the employees offered.
 * Export to PDF downloads the list for the chosen filters.
 */
const TelephoneExtensionList = () => {
  const [filters, setFilters] = useState(null); // { departments, employees }, null while loading
  const [departments, setDepartments] = useState([]); // chosen department ids, or [ALL]
  const [employee, setEmployee] = useState("");
  const [rows, setRows] = useState(null); // null until Show Data
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);

  const portalHome = `/${getPortalFromPath(window.location.pathname).key}/dashboard`;

  useEffect(() => {
    let active = true;
    getTelephoneExtensionFilters()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || FILTERS_FAILED);
        if (active) setFilters(res.data);
      })
      .catch((error) => {
        if (!active) return;
        handleError(error, { context: TITLE, fallback: FILTERS_FAILED });
        setFilters({ departments: [], employees: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const departmentOptions = useMemo(() => [ALL_DEPARTMENTS, ...(filters?.departments || [])], [filters]);

  const employeeOptions = useMemo(() => {
    const all = filters?.employees || [];
    const chosen = departments.filter((d) => d !== ALL);
    const offered = chosen.length ? all.filter((e) => e.depts.some((d) => chosen.includes(d))) : all;
    return [ALL_EMPLOYEES, ...offered];
  }, [filters, departments]);

  // Sent as one comma separated value: "4,31", or "ALL".
  const department = departments.join(",");

  // A changed filter clears the table, so it never shows another selection's data.
  const changeDepartment = (values) => {
    // "All Departments" and single departments exclude each other: the one picked last wins.
    const picked = values.filter((v) => !departments.includes(v));
    const next = picked.includes(ALL) ? [ALL] : values.filter((v) => v !== ALL);
    setDepartments(next);
    // Keep the chosen employee when they belong to one of the departments.
    const ids = next.filter((d) => d !== ALL);
    if (ids.length && employee && employee !== ALL) {
      const chosen = (filters?.employees || []).find((e) => e.value === employee);
      if (!chosen?.depts.some((d) => ids.includes(d))) setEmployee("");
    }
    setRows(null);
  };

  const changeEmployee = (value) => {
    setEmployee(value);
    setRows(null);
  };

  const showData = async () => {
    setLoading(true);
    try {
      const res = await getTelephoneExtensions({ department, employee });
      if (!res?.status) throw new Error(res?.message || LIST_FAILED);
      setRows(res.data || []);
    } catch (error) {
      setRows(null);
      handleError(error, { context: TITLE, fallback: LIST_FAILED });
    } finally {
      setLoading(false);
    }
  };

  const exportPdf = async () => {
    setExporting(true);
    try {
      await exportTelephoneExtensions({ department, employee });
    } catch (error) {
      handleError(error, { context: TITLE, fallback: EXPORT_FAILED });
    } finally {
      setExporting(false);
    }
  };

  const busy = !filters || loading || exporting;

  return (
    <>
      {busy && <EportalPageLoader />}
      <div className="page-header">
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>{TITLE}</h4>
          </div>
        </div>
        <BreadcrumbNav items={[{ text: "Home", link: portalHome }, { text: "Reports" }, { text: TITLE }]} />
      </div>

      <div className="card eportal-wide-card">
        <div className="card-body">
          <div className="row g-3 align-items-end">
            <div className="col-12 col-md-4">
              <label className="form-label mb-2">Department</label>
              <SDLReactMultiSelect
                value={departments}
                options={departmentOptions}
                onChange={changeDepartment}
                placeholder="Select Departments"
                isDisabled={busy}
              />
            </div>
            <div className="col-12 col-md-4">
              <label className="form-label mb-2">Employee</label>
              <SDLReactSelect
                value={employee}
                options={employeeOptions}
                onChange={changeEmployee}
                placeholder="Select Employee"
                isDisabled={busy}
              />
            </div>
            <div className="col-12 col-md-auto d-flex gap-2">
              {/* Same height as the select lists. */}
              <button
                type="button"
                className="btn btn-primary text-nowrap"
                style={{ height: "40px" }}
                onClick={showData}
                disabled={busy}
              >
                Show Data
              </button>
              <button
                type="button"
                className="btn btn-success d-inline-flex align-items-center text-nowrap"
                style={{ height: "40px" }}
                onClick={exportPdf}
                disabled={busy}
                title="Download the list for the chosen filters as a PDF"
              >
                <i className="ti ti-file-type-pdf me-2" aria-hidden="true" />
                Export to PDF
              </button>
            </div>
          </div>

          {rows && (
            <div className="mt-3">
              <SDLDataTable
                data={rows}
                columns={COLUMNS}
                dataKey="empCode"
                emptyMessage="No employees found"
                tableStyle={{ width: "100%" }}
                removableSort
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default TelephoneExtensionList;
