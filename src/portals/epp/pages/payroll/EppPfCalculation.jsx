import { useCallback, useEffect, useState } from "react";
import { ColumnGroup } from "primereact/columngroup";
import { Row } from "primereact/row";
import { Column } from "primereact/column";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { formatDashDate } from "../../../../shared/utils/formatUtils";
import { calculatePf, getPf, getPfEmployees, getPfSetup } from "../../services/eppPfService";
import { EPP_HOME } from "../../menu/eppMenuData";
import PfEntryModal from "./pf/PfEntryModal";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./pf/eppPf.css";

const money = (value) => Number(value || 0).toFixed(2);
const right = { textAlign: "right" };

const HEADER = (
  <ColumnGroup>
    <Row>
      <Column header="Particulars" rowSpan={2} />
      <Column header="Interest %" rowSpan={2} alignHeader="right" />
      <Column header="Deposit (Share)" colSpan={3} alignHeader="center" />
      <Column header="Withdrawal (Share)" colSpan={2} alignHeader="center" />
      <Column header="Pension Contr." rowSpan={2} alignHeader="right" />
      <Column header="Edit" rowSpan={2} alignHeader="center" />
    </Row>
    <Row>
      <Column header="Employee" alignHeader="right" />
      <Column header="Employer" alignHeader="right" />
      <Column header="Total" alignHeader="right" />
      <Column header="Employee" alignHeader="right" />
      <Column header="Employer" alignHeader="right" />
    </Row>
  </ColumnGroup>
);

/*
 * EPP > Admin > Payroll > PF Calculation (old pf_contribution.php, "PF Orgnisation"): pick the
 * site and employee to see their PF ledger: yearly openings ("Interest Updated on ..."), months
 * and withdrawals, with the balance as on the last month. Opening (pre-2009 joiners) and PF (For
 * Month) add entries; Edit changes a month or an opening's adjustments. Calculate rebuilds the
 * months from payroll; Recalculate works the interest up to Period Upto (see payroll/pfCommon.php).
 */
const EppPfCalculation = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [site, setSite] = useState("");
  const [employees, setEmployees] = useState({ site: "", list: [], loading: false });
  const [emp, setEmp] = useState("");
  const [ledger, setLedger] = useState(null); // getPf data
  const [loading, setLoading] = useState(false);
  const [upto, setUpto] = useState("");
  const [busy, setBusy] = useState(""); // "calculate" | "recalculate" while running
  const [popup, setPopup] = useState(null); // { kind, id }

  useEffect(() => {
    let active = true;
    getPfSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load PF page", fallback: "Unable to load the page." });
        setSetup({ sites: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const showLedger = (data) => {
    setLedger(data);
    setUpto(data?.upto || "");
  };

  const pickSite = async (next) => {
    if (!next || next === site) return;
    setSite(next);
    setEmp("");
    setLedger(null);
    setEmployees({ site: next, list: [], loading: true });
    try {
      const res = await getPfEmployees(next);
      if (!res?.status) throw new Error(res?.message || "Unable to load the employees.");
      setEmployees((prev) => (prev.site === next ? { site: next, list: res.data || [], loading: false } : prev));
    } catch (error) {
      handleError(error, { context: "Load employees", fallback: "Unable to load the employees." });
      setEmployees((prev) => (prev.site === next ? { ...prev, loading: false } : prev));
    }
  };

  const pickEmployee = async (next) => {
    if (!next || next === emp) return;
    setEmp(next);
    setLoading(true);
    try {
      const res = await getPf(next);
      if (!res?.status) throw new Error(res?.message || "Unable to load the PF details.");
      showLedger(res.data);
    } catch (error) {
      handleError(error, { context: "Load PF details", fallback: "Unable to load the PF details." });
      setLedger(null);
    } finally {
      setLoading(false);
    }
  };

  const run = async (mode) => {
    if (busy || !ledger) return;
    if (!upto) {
      handleError(new Error("Please select the period upto."), { context: "PF calculation" });
      return;
    }
    const month = ledger.uptoOptions.find((o) => o.value === upto)?.label || upto;
    const ok = await confirmAction(
      mode === "calculate" ? "Calculate from payroll?" : "Recalculate?",
      `${ledger.employee.code} - ${ledger.employee.name}, up to ${month}`,
      {
        note:
          mode === "calculate"
            ? "The months are rebuilt from the confirmed payroll vouchers; months keyed in by hand are replaced. Then the interest and yearly balances are worked out."
            : "The interest and yearly balances are worked out again up to this month.",
        confirmButtonClass: "dreampos-btn-primary",
      },
    );
    if (!ok) return;
    setBusy(mode);
    try {
      const res = await calculatePf(ledger.employee.code, mode, upto);
      if (!res?.status) throw new Error(res?.message || "Unable to calculate.");
      notifySuccess(res.message || "Done.");
      showLedger(res.data);
    } catch (error) {
      handleError(error, { context: "PF calculation", fallback: "Unable to calculate." });
    } finally {
      setBusy("");
    }
  };

  const closePopup = useCallback(() => setPopup(null), []);

  const pageTitle = entry?.screen.name || "PF Calculation";
  if (setup === null) return <SDLPageLoader />;

  const columns = [
    { field: "label", body: (row) => (row.opening ? <b>{row.label}</b> : row.label), style: { minWidth: "200px" } },
    { body: (row) => (row.opening ? "" : money(row.rate)), style: { width: "95px", ...right } },
    { body: (row) => money(row.pf), style: { width: "115px", ...right } },
    { body: (row) => money(row.epf), style: { width: "115px", ...right } },
    { body: (row) => money(row.pf + row.epf), style: { width: "120px", ...right } },
    { body: (row) => money(row.wpf), style: { width: "115px", ...right } },
    { body: (row) => money(row.wepf), style: { width: "115px", ...right } },
    { body: (row) => money(row.efpf), style: { width: "120px", ...right } },
    {
      body: (row) => (
        <div className="d-flex justify-content-center">
          <EditButton
            onClick={() => setPopup({ kind: row.opening ? "adjust" : "month", id: row.id })}
            ariaLabel={row.opening ? "Adjust opening balance" : "Edit month"}
          />
        </div>
      ),
      style: { width: "70px", textAlign: "center" },
    },
  ];

  const t = ledger?.totals;
  const footer = t && (
    <ColumnGroup>
      <Row>
        <Column footer={`Interest Updated as on ${ledger.lastMonth || "-"}`} />
        <Column footer="" />
        <Column footer={money(t.pf)} footerStyle={right} />
        <Column footer={money(t.epf)} footerStyle={right} />
        <Column footer={money(t.pf + t.epf)} footerStyle={right} />
        <Column footer={money(t.wpf)} footerStyle={right} />
        <Column footer={money(t.wepf)} footerStyle={right} />
        <Column footer={money(t.efpf)} footerStyle={right} />
        <Column footer="" />
      </Row>
    </ColumnGroup>
  );

  const e = ledger?.employee;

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
            <h5 className="epp-mst-title">PF Organisation</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <div className="epp-vnd-picker">
                <SDLReactSelect
                  value={site}
                  options={setup.sites}
                  onChange={pickSite}
                  placeholder={`Select site (${setup.sites.length})`}
                  isClearable={false}
                  isDisabled={setup.failed}
                />
              </div>
              <div className="epp-vnd-picker">
                <SDLReactSelect
                  value={emp}
                  options={employees.list}
                  onChange={pickEmployee}
                  placeholder={site ? `Select employee (${employees.list.length})` : "Select employee"}
                  isClearable={false}
                  isLoading={employees.loading}
                  isDisabled={setup.failed || !site || employees.loading}
                />
              </div>
            </div>
          </div>

          {loading && <SDLPageLoader />}

          {!loading && !ledger && (
            <div className="text-center text-muted py-5">Select the site and employee to see their PF details.</div>
          )}

          {!loading && ledger && (
            <>
              <div className="epp-vnd-head">
                <span className="epp-vnd-code">
                  {e.code} - {e.name}
                </span>
                <span>
                  Date of Join <b>{e.doj ? formatDashDate(e.doj) : "-"}</b>
                </span>
                <span>
                  PF Account No <b>{e.pfNo || "-"}</b>
                </span>
                <span>
                  UAN No <b>{e.uanNo || "-"}</b>
                </span>
                <span className="epp-pf-links">
                  {ledger.hasOpening && (
                    <button
                      type="button"
                      className="btn btn-outline-primary btn-sm"
                      onClick={() => setPopup({ kind: "opening" })}
                    >
                      <i className="ti ti-plus me-1" />
                      Opening
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-sm"
                    onClick={() => setPopup({ kind: "month" })}
                  >
                    <i className="ti ti-plus me-1" />
                    PF (For Month)
                  </button>
                </span>
              </div>

              <SDLDataTable
                data={ledger.rows}
                columns={columns}
                dataKey="id"
                headerColumnGroup={HEADER}
                footerColumnGroup={footer}
                rowClassName={(row) => (row.opening ? "epp-pf-opening" : "")}
                paginator={false}
                rows={ledger.rows.length || 10}
                tableStyle={{ minWidth: "1000px" }}
                emptyMessage="No PF entries yet. Calculate from payroll, or add the opening / a month."
                className="epp-pf-table"
              />

              <div className="epp-pf-actions">
                <span className="epp-pf-upto-label">Period Upto</span>
                <div className="epp-pf-upto">
                  <SDLReactSelect
                    value={upto}
                    options={ledger.uptoOptions}
                    onChange={(next) => setUpto(next || "")}
                    isClearable={false}
                    isDisabled={Boolean(busy)}
                  />
                </div>
                <SaveButton
                  onClick={() => run("calculate")}
                  isSubmitting={busy === "calculate"}
                  disabled={Boolean(busy)}
                >
                  Calculate from Payroll
                </SaveButton>
                {ledger.monthRows > 0 && (
                  <SaveButton
                    onClick={() => run("recalculate")}
                    isSubmitting={busy === "recalculate"}
                    disabled={Boolean(busy)}
                  >
                    Recalculate
                  </SaveButton>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {popup && ledger && (
        <PfEntryModal
          key={`${popup.kind}/${popup.id || ""}`}
          employee={ledger.employee}
          entry={popup}
          onClose={closePopup}
          onSaved={(data) => {
            setPopup(null);
            showLedger(data);
          }}
        />
      )}
    </>
  );
};

export default EppPfCalculation;
