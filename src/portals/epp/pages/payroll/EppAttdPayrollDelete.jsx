import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { deleteAttdDel, getAttdDel, getAttdDelSetup } from "../../services/eppAttdDelService";
import { EPP_HOME } from "../../menu/eppMenuData";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const yes = (on) => (on ? <Badge text="Yes" className="bg-success" /> : <span className="text-muted">-</span>);
const center = { textAlign: "center" };
const SEARCH_FIELDS = ["code", "name", "site", "procGroup", "department", "voucher"];

/*
 * EPP > Admin > Payroll > Delete Attd-Payroll (old emp_attd_del.php): pick the period and Get
 * Data to list the employees with attendance, payroll or arrears for it; tick them and Delete
 * to remove those so they can be done again. Employees whose payroll voucher is made can't be
 * ticked.
 */
const EppAttdPayrollDelete = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [period, setPeriod] = useState("");
  const [periodError, setPeriodError] = useState("");
  const [loaded, setLoaded] = useState(null); // getAttdDel data
  const [loading, setLoading] = useState(false);
  const [picked, setPicked] = useState(() => new Set());
  const [search, setSearch] = useState("");
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    let active = true;
    getAttdDelSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load delete attendance page", fallback: "Unable to load the page." });
        setSetup({ periods: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const show = (data) => {
    setLoaded(data);
    setPicked(new Set());
  };

  const getData = async () => {
    if (!period) {
      setPeriodError("Please select the period code.");
      return;
    }
    if (loading) return;
    setLoading(true);
    try {
      const res = await getAttdDel(period);
      if (!res?.status) throw new Error(res?.message || "Unable to load the data.");
      show(res.data);
      setSearch("");
    } catch (error) {
      handleError(error, { context: "Load attendance and payroll", fallback: "Unable to load the data." });
    } finally {
      setLoading(false);
    }
  };

  const cancel = () => {
    setPeriod("");
    setPeriodError("");
    setLoaded(null);
    setPicked(new Set());
    setSearch("");
  };

  const shown = useMemo(() => {
    const rows = loaded?.rows || [];
    const q = search.trim().toLowerCase();
    return q
      ? rows.filter((r) =>
          SEARCH_FIELDS.some((f) =>
            String(r[f] || "")
              .toLowerCase()
              .includes(q),
          ),
        )
      : rows;
  }, [loaded, search]);
  const pickable = shown.filter((r) => !r.voucher);
  const allOn = pickable.length > 0 && pickable.every((r) => picked.has(r.code));

  const toggle = (code, on) =>
    setPicked((prev) => {
      const next = new Set(prev);
      if (on) next.add(code);
      else next.delete(code);
      return next;
    });
  const toggleAll = (on) =>
    setPicked((prev) => {
      const next = new Set(prev);
      pickable.forEach((r) => (on ? next.add(r.code) : next.delete(r.code)));
      return next;
    });

  const handleDelete = async () => {
    if (deleting || !picked.size) return;
    const ok = await confirmAction(`Delete ${picked.size} employee(s)?`, `Period ${loaded.period}`, {
      note: "Their attendance, payroll and arrears for this period are deleted permanently.",
      confirmButtonClass: "dreampos-btn-danger",
    });
    if (!ok) return;
    setDeleting(true);
    try {
      const res = await deleteAttdDel(loaded.period, [...picked]);
      if (!res?.status) throw new Error(res?.message || "Unable to delete.");
      notifySuccess(res.message || "Deleted.");
      show(res.data);
    } catch (error) {
      handleError(error, { context: "Delete attendance and payroll", fallback: "Unable to delete." });
    } finally {
      setDeleting(false);
    }
  };

  const pageTitle = entry?.screen.name || "Delete Attd-Payroll";
  if (setup === null) return <SDLPageLoader />;

  const columns = [
    {
      header: (
        <input
          type="checkbox"
          className="form-check-input"
          checked={allOn}
          onChange={(event) => toggleAll(event.target.checked)}
          disabled={!pickable.length || deleting}
          aria-label="Tick all"
        />
      ),
      body: (row) =>
        row.voucher ? null : (
          <input
            type="checkbox"
            className="form-check-input"
            checked={picked.has(row.code)}
            onChange={(event) => toggle(row.code, event.target.checked)}
            disabled={deleting}
            aria-label={`Tick ${row.code}`}
          />
        ),
      style: { width: "50px", ...center },
    },
    { header: "Site Code", field: "site", style: { width: "100px" } },
    { header: "Proc Group", field: "procGroup", style: { minWidth: "160px" } },
    { header: "Department", field: "department", style: { minWidth: "160px" } },
    { header: "Code", field: "code", style: { width: "90px" } },
    { header: "Employee Name", field: "name", style: { minWidth: "180px" } },
    {
      header: "Attendance",
      body: (row) => yes(row.attendance),
      alignHeader: "center",
      style: { width: "105px", ...center },
    },
    { header: "Payroll", body: (row) => yes(row.payroll), alignHeader: "center", style: { width: "90px", ...center } },
    { header: "Arrears", body: (row) => yes(row.arrears), alignHeader: "center", style: { width: "90px", ...center } },
    {
      header: "Voucher",
      body: (row) => row.voucher || <span className="text-muted">-</span>,
      style: { width: "130px" },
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
            { text: entry?.menu.name || "Payroll" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              Delete Attendance - Payroll
              {loaded && <span className="epp-mst-count">{loaded.rows.length}</span>}
            </h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <div className="epp-vnd-picker">
                <SDLReactSelect
                  value={period}
                  options={setup.periods}
                  onChange={(next) => {
                    setPeriod(next || "");
                    setPeriodError("");
                    setLoaded(null); // the list shown is of the period as it was
                  }}
                  placeholder={`Select period code (${setup.periods.length})`}
                  isClearable={false}
                  isDisabled={setup.failed || deleting}
                  hasError={Boolean(periodError)}
                />
                {periodError && <div className="invalid-feedback d-block">{periodError}</div>}
              </div>
              <SaveButton className="epp-vnd-btn" onClick={getData} isSubmitting={loading} disabled={setup.failed}>
                Get Data
              </SaveButton>
              <CancelButton className="epp-vnd-btn" onClick={cancel} disabled={loading || deleting} />
            </div>
          </div>

          {loading && <SDLPageLoader />}

          {!loading && !loaded && (
            <div className="text-center text-muted py-5">
              Select the period code and click Get Data to list the employees with attendance, payroll or arrears.
            </div>
          )}

          {!loading && loaded && (
            <>
              <div className="epp-vnd-sub-toolbar">
                <h6>
                  Period {loaded.period}
                  {picked.size > 0 && <span className="epp-mst-count ms-2">{picked.size} ticked</span>}
                </h6>
                <SDLSearch value={search} onChange={setSearch} placeholder="Find employee..." className="mb-0" />
              </div>
              <SDLDataTable
                data={shown}
                columns={columns}
                dataKey="code"
                paginator={shown.length > 50}
                rows={50}
                tableStyle={{ minWidth: "1100px" }}
                emptyMessage={search ? "No employee matches." : "No data found for this period."}
              />
              {loaded.rows.length > 0 && (
                <div className="epp-vnd-form-actions">
                  <button
                    type="button"
                    className="btn btn-danger"
                    onClick={handleDelete}
                    disabled={!picked.size || deleting}
                  >
                    {deleting ? "Processing..." : `Delete${picked.size ? ` (${picked.size})` : ""}`}
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppAttdPayrollDelete;
