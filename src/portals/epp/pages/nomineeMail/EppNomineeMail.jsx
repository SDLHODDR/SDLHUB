import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getNomineeMail, sendNomineeMail } from "../../services/eppNomineeMailService";
import { SelectField } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "./eppNomineeMail.css";

/*
 * EPP > Admin > Transaction > Nominee Mail (old nominee_mail.php). Choose one of your sites
 * and a payroll group: its active employees are listed (green = mailed before, pink = no
 * office e-mail). Tick employees, choose ESI / NON ESI and Send Mail: each gets the cover
 * letter mail with the link to their nomination form, as before.
 */
const EppNomineeMail = ({ entry }) => {
  const [data, setData] = useState(null); // { sites, mailOn, groups?, rows? } | { failed }
  const [site, setSite] = useState("");
  const [group, setGroup] = useState("");
  const [rows, setRows] = useState(null); // null = not loaded yet
  const [esi, setEsi] = useState({}); // code -> ESI | NON_ESI
  const [selected, setSelected] = useState([]);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [search, setSearch] = useState("");
  const boxRef = useRef(null);
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getNomineeMail()
      .then((res) => active && setData(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Nominee Mail", fallback: "Unable to load the page." });
        setData({ failed: true, sites: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const showRows = (list) => {
    setRows(list);
    setEsi(Object.fromEntries(list.map((r) => [r.code, r.esi])));
    setSelected([]);
  };

  const load = async (nextSite, nextGroup) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getNomineeMail(nextSite, nextGroup), "Unable to load.");
      if (mine !== seq.current) return;
      setData((p) => ({ ...p, groups: res.groups || [] }));
      if (nextGroup) showRows(res.rows || []);
    } catch (error) {
      if (mine === seq.current) handleError(error, { context: "Nominee Mail", fallback: "Unable to load." });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  const chooseSite = (value) => {
    setSite(value);
    setGroup("");
    setRows(null);
    setSelected([]);
    setSearch("");
    setErrors({});
    setData((p) => ({ ...p, groups: [] }));
    if (value) load(value, "");
  };

  const getData = () => {
    const next = {};
    if (!site) next.site = "Please select the site.";
    if (!group) next.group = "Please select the group.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    setSearch("");
    load(site, group);
  };

  const reset = () => {
    seq.current += 1;
    setLoading(false);
    setSite("");
    setGroup("");
    setRows(null);
    setSelected([]);
    setSearch("");
    setErrors({});
  };

  const handleSend = async () => {
    if (!selected.length) {
      setErrors({ emps: "Please tick the employees to mail." });
      return;
    }
    const yes = await confirmAction("Are you sure?", `Send the nominee mail to ${selected.length} employee(s).`);
    if (!yes) return;
    setSending(true);
    try {
      const emps = Object.fromEntries(selected.map((r) => [r.code, esi[r.code] || "ESI"]));
      const res = await sendNomineeMail(site, group, emps);
      const saved = ok(res, "Unable to send the mails.");
      notifySuccess(res.message);
      showRows(saved.rows || []);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Nominee Mail", fallback: "Unable to send the mails." });
    } finally {
      setSending(false);
    }
  };

  const pageTitle = entry?.screen.name || "Nominee Mail";
  if (data === null) return <SDLPageLoader />;

  const q = search.trim().toLowerCase();
  const shown = (rows || []).filter(
    (r) => !q || [r.code, r.name, r.email].some((v) => String(v || "").toLowerCase().includes(q)),
  );
  const busy = loading || sending || data.failed;

  const columns = [
    { selectionMode: "multiple", headerStyle: { width: "3rem" }, style: { width: "3rem" } },
    { field: "code", header: "Code", sortable: true, style: { width: "9%" }, className: "text-center" },
    { field: "name", header: "Employee Name", sortable: true, className: "fw-semibold" },
    {
      field: "email",
      header: "Email Id",
      sortable: true,
      style: { width: "24%" },
      bodyClassName: (r) => (r.email ? "" : "epp-nom-noemail"),
    },
    {
      field: "doj",
      header: "DOJ",
      sortable: true,
      style: { width: "11%" },
      className: "text-center text-nowrap",
      body: (r) => showDate(r.doj),
    },
    {
      header: "ESI Status",
      style: { width: "18%" },
      body: (r) => (
        <div className="epp-nom-esi">
          {[
            ["ESI", "ESI"],
            ["NON_ESI", "NON ESI"],
          ].map(([value, label]) => (
            <label className="form-check form-check-inline m-0" key={value}>
              <input
                type="radio"
                className="form-check-input"
                name={`esi-${r.code}`}
                checked={(esi[r.code] || "ESI") === value}
                onChange={() => setEsi((p) => ({ ...p, [r.code]: value }))}
                disabled={sending}
              />
              <span className="form-check-label">{label}</span>
            </label>
          ))}
        </div>
      ),
    },
    {
      field: "mailedOn",
      header: "Mailed On",
      style: { width: "11%" },
      className: "text-center text-nowrap",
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
          {!data.failed && !data.mailOn && (
            <div className="alert alert-warning py-2">
              Sending nominee mails from the new EPP isn't switched on yet (EPP_NOMINEE_MAIL in the server settings).
            </div>
          )}
          <div className="row g-3 align-items-end">
            <div className="col-xl-3 col-md-4">
              <SelectField
                label="Site Code"
                required
                value={site}
                options={data.sites || []}
                onChange={chooseSite}
                error={errors.site}
                disabled={busy}
                placeholder="Please select"
              />
            </div>
            <div className="col-xl-4 col-md-5">
              <SelectField
                label="Group"
                required
                value={group}
                options={data.groups || []}
                onChange={(v) => {
                  setGroup(v);
                  setRows(null);
                  setErrors((p) => ({ ...p, group: "" }));
                }}
                error={errors.group}
                disabled={busy || !site}
                placeholder="Please select"
              />
            </div>
            <div className="col-auto d-flex gap-2">
              <SaveButton onClick={getData} isSubmitting={loading} disabled={sending || data.failed}>
                Get Data
              </SaveButton>
              <CancelButton onClick={reset} disabled={sending} />
            </div>
          </div>

          {rows && (
            <>
              <div className="epp-nom-legend">
                <span>
                  <b>{rows.length}</b> employee(s)
                  {selected.length > 0 && ` · ${selected.length} ticked`}
                </span>
                <span>
                  <span className="swatch" style={{ background: "#dff5e1" }} />
                  Mailed before
                </span>
                <span>
                  <span className="swatch" style={{ background: "#fde2e7" }} />
                  No e-mail
                </span>
                <span className="ms-auto" style={{ minWidth: 260 }}>
                  <SDLSearch value={search} onChange={setSearch} placeholder="Search employees..." className="mb-0" />
                </span>
              </div>
              <div className={errors.emps ? "is-invalid" : ""}>
                <SDLDataTable
                  data={shown}
                  columns={columns}
                  dataKey="code"
                  loading={loading}
                  rows={50}
                  removableSort
                  selectionMode="checkbox"
                  selection={selected}
                  onSelectionChange={(e) => {
                    setSelected(e.value);
                    setErrors((p) => ({ ...p, emps: "" }));
                  }}
                  rowClassName={(r) => (r.mailedOn ? "epp-nom-mailed" : "")}
                  className="epp-nom-dt"
                  tableStyle={{ minWidth: "950px" }}
                  emptyMessage={q ? "No employee matches the search." : "No data found."}
                />
              </div>
              {errors.emps && <div className="invalid-feedback d-block">{errors.emps}</div>}
              {rows.length > 0 && (
                <div className="epp-nom-btns">
                  <SaveButton onClick={handleSend} isSubmitting={sending} disabled={loading || !data.mailOn}>
                    Send Mail
                  </SaveButton>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppNomineeMail;
