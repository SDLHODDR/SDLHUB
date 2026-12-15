import { Fragment, useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { generateInsurance, getInsurance, openInsuranceLetter, sendInsuranceMail } from "../../services/eppInsuranceService";
import { DateField, FieldError, FieldLabel, SelectField } from "../attendance/AttendanceFields";
import { fieldErrors } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "../adminTran/eppAdminTran.css";

const DATES = [
  ["letterDate", "Letter Date"],
  ["policyFrom", "Policy From"],
  ["policyTo", "Policy To"],
  ["circularDate", "Circular Date"],
  ["emailDate", "E-mail Date"],
];

/*
 * EPP > Admin > Transaction > Insurance (old insurance.php): "Generate Insurance PDF & Send
 * Mail". Choose a site and payroll group range, Get Data lists the year's insured employees with
 * their letters; Generate PDF makes the cover letters from the letter details entered here
 * (kept for the year); Send Mail queues the mail to those not mailed yet (shown in red when mailed).
 */
const EppInsurance = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { fy, sites, mailOn, letter } | { failed }
  const [scope, setScope] = useState({ site: "", groupFrom: "", groupTo: "" });
  const [groups, setGroups] = useState([]);
  const [rows, setRows] = useState(null);
  const [company, setCompany] = useState("");
  const [letter, setLetter] = useState({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "groups" | "data" | "pdf" | "mail"
  const boxRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getInsurance()
      .then((res) => {
        if (!active) return;
        const d = ok(res, "Unable to load the page.");
        setSetup(d);
        setLetter(d.letter || {});
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Insurance", fallback: "Unable to load the page." });
        setSetup({ failed: true, sites: [], letter: {} });
      });
    return () => {
      active = false;
    };
  }, []);

  const clearList = () => {
    setRows(null);
    setCompany("");
  };

  const chooseSite = async (site) => {
    setScope({ site, groupFrom: "", groupTo: "" });
    setGroups([]);
    clearList();
    setErrors({});
    if (!site) return;
    const mine = ++seq.current;
    setBusy("groups");
    try {
      const d = ok(await getInsurance(site), "Unable to load the groups.");
      if (mine === seq.current) setGroups(d.groups || []);
    } catch (error) {
      if (mine === seq.current) handleError(error, { context: "Insurance", fallback: "Unable to load the groups." });
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const setGroup = (key, v) => {
    setScope((p) => ({ ...p, [key]: v }));
    setErrors((p) => ({ ...p, [key]: "" }));
    clearList();
  };

  const checkScope = () => {
    const e = {};
    if (!scope.site) e.site = "Please select the site.";
    if (!scope.groupFrom) e.groupFrom = "Please select the group.";
    if (!scope.groupTo) e.groupTo = "Please select the group.";
    if (!e.groupFrom && !e.groupTo && scope.groupFrom > scope.groupTo) e.groupTo = "Group To must not be before Group From.";
    return e;
  };

  const showErrors = (e) => {
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(boxRef.current);
      return true;
    }
    return false;
  };

  const failed = (error, fallback) => {
    const fe = fieldErrors(error);
    if (Object.keys(fe).length) showErrors(fe);
    else handleError(error, { context: "Insurance", fallback });
  };

  const getData = async () => {
    if (showErrors(checkScope())) return;
    const mine = ++seq.current;
    setBusy("data");
    try {
      const d = ok(await getInsurance(scope.site, scope.groupFrom, scope.groupTo), "Unable to load the list.");
      if (mine !== seq.current) return;
      setRows(d.rows || []);
      setCompany(d.company || "");
    } catch (error) {
      if (mine === seq.current) failed(error, "Unable to load the list.");
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const generate = async () => {
    const e = checkScope();
    if (rows && company) {
      if (!(letter[`ref${company}`] || "").trim()) e[`ref${company}`] = "Please enter the reference number.";
      DATES.forEach(([k]) => {
        if (!letter[k]) e[k] = "Please select the date.";
      });
      if (!e.policyFrom && !e.policyTo && letter.policyTo <= letter.policyFrom) e.policyTo = "Policy To must be after Policy From.";
      if (!(letter.insurer || "").trim()) e.insurer = "Please enter the insurer.";
    } else if (!Object.keys(e).length) {
      e.data = rows && !company ? "No insurance letter is set up for this site's company." : "Please get the data first.";
    }
    if (showErrors(e)) return;
    if (!(await confirmAction("Generate the letters?", `The cover letters of the ${rows.length} employee(s) listed are made again.`))) return;
    setBusy("pdf");
    try {
      const res = await generateInsurance(scope, letter);
      const d = ok(res, "Unable to generate the letters.");
      setRows(d.rows || []);
      setLetter(d.letter || letter);
      notifySuccess(res.message || "Letters generated.");
    } catch (error) {
      failed(error, "Unable to generate the letters.");
    } finally {
      setBusy("");
    }
  };

  const sendMail = async () => {
    if (!(await confirmAction("Send the mails?", "Every employee listed who isn't mailed yet gets the letter and documents."))) return;
    setBusy("mail");
    try {
      const res = await sendInsuranceMail(scope);
      const d = ok(res, "Unable to send the mails.");
      setRows(d.rows || []);
      notifySuccess(res.message || "Mails queued.");
    } catch (error) {
      failed(error, "Unable to send the mails.");
    } finally {
      setBusy("");
    }
  };

  const reset = () => {
    seq.current += 1;
    setBusy("");
    setScope({ site: "", groupFrom: "", groupTo: "" });
    setGroups([]);
    clearList();
    setErrors({});
  };

  const openLetter = (code) =>
    openInsuranceLetter(code).catch((error) => handleError(error, { context: "Open letter", fallback: "Unable to open the letter." }));

  const pageTitle = entry?.screen.name || "Generate Insurance PDF & Send Mail";
  if (setup === null) return <SDLPageLoader />;

  const working = Boolean(busy);
  const toMail = (rows || []).filter((r) => !r.mailed).length;
  const setL = (k, v) => {
    setLetter((p) => ({ ...p, [k]: v }));
    setErrors((p) => ({ ...p, [k]: "" }));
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
        <div className="card-body" ref={boxRef}>
          <div className="row g-3">
            <div className="col-xl-3 col-md-4">
              <SelectField label="Site Code" required value={scope.site} options={setup.sites} onChange={chooseSite} error={errors.site} disabled={working || setup.failed} placeholder="Please select" />
            </div>
            <div className="col-xl-3 col-md-4">
              <SelectField label="Group From" required value={scope.groupFrom} options={groups} onChange={(v) => setGroup("groupFrom", v)} error={errors.groupFrom} disabled={working || !scope.site} placeholder="Please select" />
            </div>
            <div className="col-xl-3 col-md-4">
              <SelectField label="Group To" required value={scope.groupTo} options={groups} onChange={(v) => setGroup("groupTo", v)} error={errors.groupTo} disabled={working || !scope.site} placeholder="Please select" />
            </div>
          </div>
          <div className="d-flex justify-content-center gap-2 mt-3">
            <button type="button" className="btn btn-warning" onClick={getData} disabled={working || setup.failed}>
              {busy === "data" ? "Processing..." : "Get Data"}
            </button>
            <SaveButton onClick={generate} isSubmitting={busy === "pdf"} disabled={working || setup.failed}>
              Generate PDF
            </SaveButton>
            <CancelButton onClick={reset} disabled={busy === "pdf" || busy === "mail"} />
          </div>
          <FieldError error={errors.data} />

          {rows && company && (
            <>
              <h6 className="epp-atr-section mt-4">Letter details ({setup.fy})</h6>
              <div className="row g-3">
                <div className="col-xl-3 col-md-4">
                  <FieldLabel label={`Reference No (${company})`} required htmlFor="ins-ref" />
                  <input
                    id="ins-ref"
                    type="text"
                    maxLength={100}
                    className={`form-control${errors[`ref${company}`] ? " is-invalid" : ""}`}
                    value={letter[`ref${company}`] || ""}
                    onChange={(ev) => setL(`ref${company}`, ev.target.value)}
                    disabled={working}
                  />
                  <FieldError error={errors[`ref${company}`]} />
                </div>
                {DATES.map(([k, label]) => (
                  <div className="col-xl-2 col-md-4" key={k}>
                    <DateField label={label} required value={letter[k] || ""} onChange={(v) => setL(k, v)} error={errors[k]} disabled={working} />
                  </div>
                ))}
                <div className="col-xl-4 col-md-6">
                  <FieldLabel label="Insurer" required htmlFor="ins-insurer" />
                  <input
                    id="ins-insurer"
                    type="text"
                    maxLength={100}
                    className={`form-control${errors.insurer ? " is-invalid" : ""}`}
                    value={letter.insurer || ""}
                    onChange={(ev) => setL("insurer", ev.target.value)}
                    disabled={working}
                  />
                  <FieldError error={errors.insurer} />
                </div>
              </div>
              <div className="form-text">Used in the letter (reference, date, policy period, circular and e-mail dates, insurer) and kept for {setup.fy}.</div>
            </>
          )}

          {rows && (
            <>
              <div className="epp-atr-toolbar mt-4 mb-2">
                <h5 className="epp-atr-title">
                  Employees
                  <span className="epp-atr-count">
                    {rows.length} · {rows.length - toMail} mailed
                  </span>
                </h5>
                <span className="text-muted small">
                  <span className="text-danger">Red</span>: already mailed for {setup.fy}
                </span>
              </div>
              <div className="epp-atr-scroll" style={{ maxHeight: 460 }}>
                <table className="epp-atr-grid" style={{ minWidth: 760 }}>
                  <thead>
                    <tr>
                      <th style={{ width: 50 }}>No</th>
                      <th>Employee</th>
                      <th style={{ width: "32%" }}>File</th>
                      <th style={{ width: 90 }} className="text-end">
                        Size (kb)
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => {
                      const head = i === 0 || r.group !== rows[i - 1].group;
                      return (
                        <Fragment key={r.code}>
                          {head && (
                            <tr className="epp-atr-total">
                              <td colSpan={4}>
                                {r.group} - {r.groupName}
                              </td>
                            </tr>
                          )}
                          <tr>
                            <td className="text-center">{i + 1}</td>
                            <td className={r.mailed ? "text-danger" : ""}>
                              {r.code} - {r.name}
                              {!r.email && <span className="badge bg-light text-dark border ms-2">No e-mail</span>}
                            </td>
                            <td>
                              {r.file ? (
                                <button type="button" className="btn btn-sm btn-link p-0 text-start" onClick={() => openLetter(r.code)}>
                                  <i className="ti ti-file-type-pdf me-1" />
                                  {r.file}
                                </button>
                              ) : (
                                <span className="text-muted">Not generated</span>
                              )}
                            </td>
                            <td className="num">{r.sizeKb ?? ""}</td>
                          </tr>
                        </Fragment>
                      );
                    })}
                    {rows.length === 0 && (
                      <tr>
                        <td colSpan={4} className="text-center text-muted">
                          Data not found
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              {rows.length > 0 && toMail > 0 && (
                <div className="text-center mt-3">
                  <button type="button" className="btn btn-success" onClick={sendMail} disabled={working || !setup.mailOn}>
                    {busy === "mail" ? "Sending..." : `Send Mail (${toMail})`}
                  </button>
                  {!setup.mailOn && <div className="form-text">Sending insurance mails from the new EPP isn't switched on yet.</div>}
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppInsurance;
