import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getAnnualAppraisal } from "../../services/eppAppraisalService";
import { showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "../adminTran/eppAdminTran.css";

const money = (v) => (v === null || v === undefined || v === "" ? "" : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const pct = (v) => (v === null || v === undefined ? "-" : `${Number(v).toFixed(2)} %`);
const RATINGS = ["Poor", "Average", "Good", "Excellent"];
const SECTIONS = [
  ["info", "Information"],
  ["history", "History Of Increments"],
  ["attributes", "Attributes"],
  ["remark", "Appraisers Remark"],
];

/* One collapsible section of an employee's form. */
const Section = ({ id, title, shut, onToggle, children }) => (
  <div className="epp-atr-sub">
    <button type="button" onClick={() => onToggle(id)}>
      {title}
      <i className={`ti ti-chevron-${shut ? "down" : "up"}`} />
    </button>
    {!shut && <div>{children}</div>}
  </div>
);

const Facts = ({ info }) => (
  <div className="epp-atr-facts">
    {[
      ["Employee Code", info.emp],
      ["Name", info.name],
      ["Designation", info.designation],
      ["Reporting To", info.reportingTo],
      ["Date Of Joining", showDate(info.doj)],
      ["Tenure", info.tenure],
      [info.confTitle, showDate(info.doc)],
      ["Work Site", info.workSite],
      ["Last Increment", showDate(info.lastIncrement)],
      ["Next Increment Due", showDate(info.nextIncrement)],
      ["Assessed On", showDate(info.assessedOn)],
    ].map(([label, value]) => (
      <div key={label}>
        <span>{label}</span>
        <b>{value || "-"}</b>
      </div>
    ))}
  </div>
);

const History = ({ h }) => {
  const cells = (arr, fmt = money) => (arr || []).map((v, i) => <td key={i} className="num">{fmt(v)}</td>);
  return (
    <div className="epp-atr-scroll">
      <table className="epp-atr-grid" style={{ minWidth: 820 }}>
        <thead>
          <tr>
            <th>Salary Head</th>
            {h.columns.map((c) => (
              <th key={c} className="text-center">{c}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {h.heads.map((r) => (
            <tr key={r.name}>
              <td>{r.name}</td>
              {cells(r.amounts)}
            </tr>
          ))}
          {h.heads.length === 0 && (
            <tr>
              <td colSpan={h.columns.length + 1} className="text-center text-muted">No salary heads found.</td>
            </tr>
          )}
          <tr className="epp-atr-total">
            <td>Total</td>
            {cells(h.total)}
          </tr>
          <tr>
            <td>Indirect Benefits</td>
            {cells(h.indirect, (v) => (v ? `${money(v.amount)}${v.pct !== null ? ` (${v.pct}% of basic)` : ""}` : ""))}
          </tr>
          <tr className="epp-atr-total">
            <td>Cost To Company (p.m.)</td>
            {cells(h.ctc)}
          </tr>
          <tr>
            <td>Increment</td>
            {cells(h.increment)}
          </tr>
        </tbody>
      </table>
    </div>
  );
};

const Attributes = ({ attendance, attributes }) => (
  <>
    <div className="epp-atr-facts mb-3">
      <div>
        <span>Punctuality</span>
        <b>{pct(attendance.punctuality)}</b>
      </div>
      <div>
        <span>Attendance</span>
        <b>{pct(attendance.attendance)}</b>
      </div>
      <div>
        <span>Period</span>
        <b>
          {showDate(attendance.from)} - {showDate(attendance.to)}
        </b>
      </div>
    </div>
    <div className="epp-atr-scroll">
      <table className="epp-atr-grid" style={{ minWidth: 720 }}>
        <thead>
          <tr>
            <th style={{ width: 50 }}>No</th>
            <th>Attribute</th>
            {RATINGS.map((r) => (
              <th key={r} className="text-center" style={{ width: 90 }}>{r}</th>
            ))}
            <th style={{ width: "25%" }}>Remark</th>
          </tr>
        </thead>
        <tbody>
          {attributes.map((a, i) => (
            <tr key={a}>
              <td className="text-center">{i + 1}</td>
              <td>{a}</td>
              {RATINGS.map((r) => (
                <td key={r} />
              ))}
              <td />
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  </>
);

/*
 * EPP > Admin > Transaction > Annual Appraisal Form (old annual_appraisal.php). Lists the
 * user's direct reports; opening one shows their read-only appraisal form for the current
 * accounting year: information, history of increments, attendance and the attribute sheet.
 */
const EppAnnualAppraisal = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { year, reports } | { failed }
  const [open, setOpen] = useState("");
  const [forms, setForms] = useState({}); // emp -> form | "loading"
  const [shut, setShut] = useState({}); // `${emp}_${section}` -> true
  const loaded = useRef(new Set());

  useEffect(() => {
    let active = true;
    getAnnualAppraisal()
      .then((res) => active && setSetup(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Annual Appraisal Form", fallback: "Unable to load the page." });
        setSetup({ failed: true, reports: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const toggle = async (emp) => {
    if (open === emp) {
      setOpen("");
      return;
    }
    setOpen(emp);
    if (loaded.current.has(emp)) return;
    loaded.current.add(emp);
    setForms((p) => ({ ...p, [emp]: "loading" }));
    try {
      const form = ok(await getAnnualAppraisal(emp), "Unable to load the appraisal form.");
      setForms((p) => ({ ...p, [emp]: form }));
    } catch (error) {
      loaded.current.delete(emp);
      setForms((p) => ({ ...p, [emp]: null }));
      handleError(error, { context: "Annual Appraisal Form", fallback: "Unable to load the appraisal form." });
    }
  };

  const flip = (key) => setShut((p) => ({ ...p, [key]: !p[key] }));

  const pageTitle = entry?.screen.name || "Annual Appraisal Form";
  if (setup === null) return <SDLPageLoader />;

  const body = (emp) => {
    const f = forms[emp];
    if (f === "loading") return <div className="text-center text-muted py-3">Loading...</div>;
    if (!f) return <div className="text-center text-muted py-3">Unable to load the form.</div>;
    const content = {
      info: <Facts info={f.info} />,
      history: <History h={f.history} />,
      attributes: <Attributes attendance={f.attendance} attributes={f.attributes} />,
      remark: <div className="text-muted" style={{ minHeight: 60 }} />,
    };
    return SECTIONS.map(([id, title]) => (
      <Section key={id} id={`${emp}_${id}`} title={title} shut={shut[`${emp}_${id}`]} onToggle={flip}>
        {content[id]}
      </Section>
    ));
  };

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
          <div className="epp-atr-toolbar mb-3">
            <h5 className="epp-atr-title">
              Annual Appraisal Form FY :- {setup.year || ""}
              <span className="epp-atr-count">{setup.reports.length}</span>
            </h5>
          </div>

          {setup.reports.map((r) => (
            <div key={r.emp} className={`epp-atr-acc${open === r.emp ? " open" : ""}`}>
              <button type="button" onClick={() => toggle(r.emp)}>
                <span>
                  <b>{r.name}</b> ({r.emp})
                </span>
                <i className="ti ti-chevron-down" />
              </button>
              {open === r.emp && <div className="epp-atr-acc-body">{body(r.emp)}</div>}
            </div>
          ))}
          {!setup.failed && setup.reports.length === 0 && <div className="text-center text-muted py-4">No employees report to you.</div>}
        </div>
      </div>
    </>
  );
};

export default EppAnnualAppraisal;
