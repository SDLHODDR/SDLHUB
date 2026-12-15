import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactMultiSelect from "../../../../shared/components/form/SDLReactMultiSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getForm16, openForm16, sendForm16Mail, uploadForm16 } from "../../services/eppForm16Service";
import { FieldError, FieldLabel, SelectField } from "../attendance/AttendanceFields";
import { fieldErrors } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "../adminTran/eppAdminTran.css";

const TYPES = [
  { value: "1", label: "Employee" },
  { value: "2", label: "Supplier" },
];

/*
 * EPP > Admin > Transaction > Form 16 Upload - Mail (old form16_upld.php). Lists employees (of
 * the chosen process groups) or suppliers with their Form 16 PDFs (named from the PAN) of the
 * year; upload a PDF or a ZIP of PDFs; tick rows and Send Bulk Mail.
 */
const EppForm16 = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { fy, groups, mailOn } | { failed }
  const [type, setType] = useState("");
  const [groups, setGroups] = useState([]);
  const [rows, setRows] = useState(null);
  const [shownType, setShownType] = useState({ type: "", groups: [] }); // what the list is of
  const [ticked, setTicked] = useState(new Set());
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "data" | "upload" | "mail"
  const [file, setFile] = useState(null);
  const [fileKey, setFileKey] = useState(0);
  const [search, setSearch] = useState("");
  const boxRef = useRef(null);
  const upRef = useRef(null);

  useEffect(() => {
    let active = true;
    getForm16()
      .then((res) => active && setSetup(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Form 16", fallback: "Unable to load the page." });
        setSetup({ failed: true, groups: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const load = async (t, g) => {
    setBusy("data");
    try {
      const d = ok(await getForm16(t, g), "Unable to load the list.");
      setRows(d.rows || []);
      setShownType({ type: t, groups: g });
      setTicked(new Set());
      setSearch("");
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else handleError(error, { context: "Form 16", fallback: "Unable to load the list." });
    } finally {
      setBusy("");
    }
  };

  const getData = () => {
    const e = {};
    if (!type) e.type = "Please select the user type.";
    else if (type === "1" && !groups.length) e.groups = "Please select the process groups.";
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    load(type, type === "1" ? groups : []);
  };

  const reset = () => {
    setType("");
    setGroups([]);
    setRows(null);
    setTicked(new Set());
    setErrors({});
    setSearch("");
  };

  const upload = async () => {
    if (!file) {
      setErrors((p) => ({ ...p, DOC_PATH: "Please choose a PDF or ZIP file." }));
      focusFirstInvalid(upRef.current);
      return;
    }
    setBusy("upload");
    try {
      const res = await uploadForm16(file);
      ok(res, "Unable to upload the file.");
      setFile(null);
      setFileKey((k) => k + 1);
      notifySuccess(res.message || "File uploaded successfully.");
      if (rows) await load(shownType.type, shownType.groups);
    } catch (error) {
      const fe = fieldErrors(error);
      if (fe.DOC_PATH) {
        setErrors((p) => ({ ...p, DOC_PATH: fe.DOC_PATH }));
        focusFirstInvalid(upRef.current);
      } else handleError(error, { context: "Form 16", fallback: "Unable to upload the file." });
    } finally {
      setBusy("");
    }
  };

  const sendMail = async () => {
    if (!ticked.size) {
      setErrors((p) => ({ ...p, keys: "Please tick the rows to mail." }));
      return;
    }
    if (!(await confirmAction("Send the mails?", `Form 16 goes to the ${ticked.size} ticked row(s).`))) return;
    setBusy("mail");
    try {
      const res = await sendForm16Mail(shownType.type, shownType.groups, [...ticked]);
      const d = ok(res, "Unable to send the mails.");
      setRows(d.rows || []);
      setTicked(new Set());
      notifySuccess(res.message || "Mails queued.");
    } catch (error) {
      handleError(error, { context: "Form 16", fallback: "Unable to send the mails." });
    } finally {
      setBusy("");
    }
  };

  const openFile = (name) => openForm16(name).catch((error) => handleError(error, { context: "Open Form 16", fallback: "Unable to open the file." }));

  const pageTitle = entry?.screen.name || "Form 16 Data Upload / Send Mail";
  if (setup === null) return <SDLPageLoader />;

  const working = Boolean(busy);
  const q = search.trim().toLowerCase();
  const shown = (rows || []).filter((r) => !q || `${r.code} ${r.name} ${r.site}`.toLowerCase().includes(q));
  const eligible = shown.filter((r) => r.files.length);
  const allTicked = eligible.length > 0 && eligible.every((r) => ticked.has(r.key));
  const toggle = (key, on) =>
    setTicked((p) => {
      const n = new Set(p);
      if (on) n.add(key);
      else n.delete(key);
      return n;
    });

  const columns = [
    {
      header: (
        <input
          type="checkbox"
          className="form-check-input"
          aria-label="Tick all with Form 16"
          checked={allTicked}
          disabled={!eligible.length || working}
          onChange={(ev) => {
            const on = ev.target.checked;
            setTicked((p) => {
              const n = new Set(p);
              eligible.forEach((r) => (on ? n.add(r.key) : n.delete(r.key)));
              return n;
            });
            setErrors((p) => ({ ...p, keys: "" }));
          }}
        />
      ),
      style: { width: "7%" },
      body: (r, o) => (
        <span className="d-inline-flex align-items-center gap-2">
          <input
            type="checkbox"
            className="form-check-input"
            aria-label={`Tick ${r.code}`}
            checked={ticked.has(r.key)}
            disabled={!r.files.length || working}
            onChange={(ev) => {
              toggle(r.key, ev.target.checked);
              setErrors((p) => ({ ...p, keys: "" }));
            }}
          />
          {o.rowIndex + 1}
        </span>
      ),
    },
    { field: "code", header: "Code", sortable: true, style: { width: "10%" }, className: "text-center" },
    { field: "name", header: "Name", sortable: true, style: { width: "28%" }, body: (r) => (shownType.type === "2" ? `${r.name} (${r.site})` : r.name) },
    {
      header: "Form 16",
      body: (r) =>
        r.files.map((f) => (
          <div key={f}>
            <button type="button" className="btn btn-sm btn-link p-0 text-start" onClick={() => openFile(f)}>
              <i className="ti ti-file-type-pdf me-1" />
              {f}
            </button>
          </div>
        )),
    },
    {
      header: "Mail Sent On",
      style: { width: "16%" },
      body: (r) => (
        <>
          {r.mailed.map((d, i) => (
            <div key={i}>{d}</div>
          ))}
          {!r.email && <span className="badge bg-light text-dark border">No e-mail</span>}
        </>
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
          <div className="row g-3" ref={boxRef}>
            <div className="col-xl-3 col-md-4">
              <SelectField
                label="User Type"
                required
                value={type}
                options={TYPES}
                onChange={(v) => {
                  setType(v);
                  setErrors((p) => ({ ...p, type: "", groups: "" }));
                }}
                error={errors.type}
                disabled={working || setup.failed}
                placeholder="Please select"
              />
            </div>
            {type === "1" && (
              <div className="col-xl-5 col-md-8">
                <FieldLabel label="Process Group" required />
                <div className={errors.groups ? "is-invalid" : ""}>
                  <SDLReactMultiSelect
                    value={groups}
                    options={setup.groups}
                    onChange={(v) => {
                      setGroups(v);
                      setErrors((p) => ({ ...p, groups: "" }));
                    }}
                    hasError={Boolean(errors.groups)}
                    isDisabled={working}
                  />
                </div>
                <FieldError error={errors.groups} />
              </div>
            )}
          </div>
          <div className="d-flex justify-content-center gap-2 mt-3">
            <SaveButton onClick={getData} isSubmitting={busy === "data"} disabled={working || setup.failed}>
              Get Data
            </SaveButton>
            <CancelButton onClick={reset} disabled={working} />
          </div>

          <div className="row g-2 align-items-end mt-4" ref={upRef}>
            <div className="col-xl-5 col-md-7">
              <FieldLabel label={<><i className="ti ti-file me-1" />Can't find the file? Upload it here (FY {setup.fy})</>} htmlFor="f16-upload" />
              <input
                key={fileKey}
                id="f16-upload"
                type="file"
                accept=".zip,.pdf"
                className={`form-control${errors.DOC_PATH ? " is-invalid" : ""}`}
                onChange={(ev) => {
                  setFile(ev.target.files?.[0] || null);
                  setErrors((p) => ({ ...p, DOC_PATH: "" }));
                }}
                disabled={working || setup.failed}
              />
              {errors.DOC_PATH ? <FieldError error={errors.DOC_PATH} /> : <div className="form-text">A PDF, or a ZIP of PDFs named from the PAN; up to 2 MB.</div>}
            </div>
            <div className="col-auto" style={{ paddingBottom: errors.DOC_PATH ? 24 : 22 }}>
              <SaveButton onClick={upload} isSubmitting={busy === "upload"} disabled={working || setup.failed}>
                Upload File
              </SaveButton>
            </div>
          </div>

          {rows && (
            <>
              <div className="epp-atr-toolbar mt-4 mb-2">
                <h5 className="epp-atr-title">
                  {shownType.type === "1" ? "Employees" : "Suppliers"}
                  <span className="epp-atr-count">
                    {rows.length} · {rows.filter((r) => r.files.length).length} with Form 16 · {ticked.size} ticked
                  </span>
                </h5>
                <div style={{ minWidth: 260 }}>
                  <SDLSearch value={search} onChange={setSearch} placeholder="Search..." className="mb-0" />
                </div>
              </div>
              <SDLDataTable
                data={shown}
                columns={columns}
                dataKey="key"
                loading={busy === "data"}
                rows={25}
                removableSort
                tableStyle={{ minWidth: "900px" }}
                emptyMessage={q ? "Nothing matches the search." : "No data available."}
              />
              <div className="text-center mt-3">
                <SaveButton onClick={sendMail} isSubmitting={busy === "mail"} disabled={working || !setup.mailOn}>
                  Send Bulk Mail
                </SaveButton>
                <FieldError error={errors.keys} />
                {!setup.mailOn && <div className="form-text">Sending Form 16 mails from the new EPP isn't switched on yet.</div>}
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppForm16;
