import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getItVerify, saveItVerify } from "../../services/eppItaxService";
import { FieldError, SelectField } from "../attendance/AttendanceFields";
import { fieldErrors } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "../adminTran/eppAdminTran.css";

const money = (v) => (v === null || v === undefined ? "" : Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 }));

/*
 * EPP > Admin > Transaction > Income Tax Verify (old it_verify.php). The year's employees of
 * the user's pay sites who chose a tax regime: regime, gross salary, the e-portal IT summary,
 * their proofs, and Send Remarks / Verify (after Verify the row is closed).
 */
const EppItVerify = ({ entry }) => {
  const [data, setData] = useState(null); // { years, fy, rows } | { failed }
  const [loading, setLoading] = useState(false);
  const [remarks, setRemarks] = useState({}); // emp -> text
  const [errors, setErrors] = useState({}); // emp -> error
  const [busy, setBusy] = useState(""); // `${emp}:${action}`
  const [search, setSearch] = useState("");
  const seq = useRef(0);

  const load = async (fy) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const d = ok(await getItVerify(fy), "Unable to load the list.");
      if (mine !== seq.current) return;
      setData(d);
      setRemarks(Object.fromEntries(d.rows.map((r) => [r.code, r.remarks])));
      setErrors({});
    } catch (error) {
      if (mine !== seq.current) return;
      handleError(error, { context: "Income Tax Verify", fallback: "Unable to load the list." });
      setData((p) => p || { failed: true, years: [], fy: "", rows: [] });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    load(""); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);

  const act = async (r, action) => {
    const text = (remarks[r.code] || "").trim();
    if (action === "remarks" && !text) {
      setErrors((p) => ({ ...p, [r.code]: "Please enter the remarks." }));
      document.getElementById(`itv-rem-${r.code}`)?.focus();
      return;
    }
    if (action === "verify" && !(await confirmAction("Verify?", `Verify the income tax of ${r.code} - ${r.name}? It can't be changed after this.`))) return;
    setBusy(`${r.code}:${action}`);
    try {
      const res = await saveItVerify(data.fy, r.code, action, text);
      const { row } = ok(res, "Unable to save.");
      if (row) {
        setData((p) => ({ ...p, rows: p.rows.map((x) => (x.code === row.code ? row : x)) }));
        setRemarks((p) => ({ ...p, [row.code]: row.remarks }));
      }
      setErrors((p) => ({ ...p, [r.code]: "" }));
      notifySuccess(res.message || "Saved.");
    } catch (error) {
      const fe = fieldErrors(error);
      if (fe.remarks) setErrors((p) => ({ ...p, [r.code]: fe.remarks }));
      else handleError(error, { context: "Income Tax Verify", fallback: "Unable to save." });
    } finally {
      setBusy("");
    }
  };

  const pageTitle = entry?.screen.name || "Income Tax Verify";
  if (data === null) return <SDLPageLoader />;

  const q = search.trim().toLowerCase();
  const shown = data.rows.filter((r) => !q || `${r.site} ${r.code} ${r.name} ${r.regime}`.toLowerCase().includes(q));
  const columns = [
    { field: "site", header: "Site Code", sortable: true, style: { width: "7%" } },
    { field: "code", header: "Employee", sortable: true, style: { width: "16%" }, body: (r) => `${r.code} - ${r.name}` },
    { field: "regime", header: "Regime", sortable: true, style: { width: "6%" }, className: "text-center" },
    { field: "gross", header: "Gross Salary", sortable: true, style: { width: "9%" }, className: "text-end", body: (r) => money(r.gross) },
    {
      header: "View",
      style: { width: "5%" },
      className: "text-center",
      body: (r) => (
        <a href={r.summaryUrl} target="_blank" rel="noopener noreferrer" title="IT summary" aria-label={`IT summary of ${r.code}`}>
          <i className="ti ti-eye" />
        </a>
      ),
    },
    {
      header: "Attachments",
      style: { width: "15%" },
      body: (r) =>
        r.files.map((f) => (
          <div key={f.name}>
            <a href={f.url} target="_blank" rel="noopener noreferrer">
              {f.name}
            </a>
          </div>
        )),
    },
    {
      header: "Remarks",
      style: { width: "24%" },
      body: (r) => (
        <>
          <input
            id={`itv-rem-${r.code}`}
            type="text"
            maxLength={500}
            className={`form-control form-control-sm${errors[r.code] ? " is-invalid" : ""}`}
            value={remarks[r.code] ?? ""}
            onChange={(ev) => {
              const v = ev.target.value;
              setRemarks((p) => ({ ...p, [r.code]: v }));
              setErrors((p) => ({ ...p, [r.code]: "" }));
            }}
            disabled={r.verified || Boolean(busy)}
          />
          <FieldError error={errors[r.code]} />
        </>
      ),
    },
    {
      header: "Verify",
      style: { width: "18%" },
      body: (r) =>
        r.verified ? (
          <span className="badge bg-success">Verified</span>
        ) : (
          <div className="d-flex gap-2 flex-wrap">
            <button type="button" className="btn btn-sm btn-primary" onClick={() => act(r, "remarks")} disabled={Boolean(busy)}>
              {busy === `${r.code}:remarks` ? "Sending..." : "Send Remarks"}
            </button>
            <button type="button" className="btn btn-sm btn-secondary" onClick={() => act(r, "verify")} disabled={Boolean(busy)}>
              {busy === `${r.code}:verify` ? "Verifying..." : "Verify"}
            </button>
          </div>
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
        <div className="card-body">
          <div className="epp-atr-toolbar mb-2">
            <div style={{ width: 200 }}>
              <SelectField label="Financial Year" required value={data.fy} options={data.years} onChange={(v) => v && load(v)} disabled={loading || Boolean(busy)} />
            </div>
            <div className="d-flex align-items-end gap-3">
              <span className="epp-atr-count">{data.rows.length} employee(s)</span>
              <div style={{ minWidth: 260 }}>
                <SDLSearch value={search} onChange={setSearch} placeholder="Search employees..." className="mb-0" />
              </div>
            </div>
          </div>
          <SDLDataTable
            data={shown}
            columns={columns}
            dataKey="code"
            loading={loading}
            rows={25}
            removableSort
            tableStyle={{ minWidth: "1200px" }}
            emptyMessage={q ? "No employee matches the search." : "No employees for this year."}
          />
        </div>
      </div>
    </>
  );
};

export default EppItVerify;
