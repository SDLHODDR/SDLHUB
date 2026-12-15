import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import { notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getInsuranceDocs, openInsuranceDoc, saveInsuranceDocs } from "../../services/eppInsuranceService";
import { FieldError, FieldLabel } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "../adminTran/eppAdminTran.css";

const TABS = [
  { key: "form", label: "Add Docs" },
  { key: "list", label: "List" },
];
const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";

/*
 * EPP > Admin > Transaction > Insurance Docs (old insurance_docs.php). For the current
 * accounting year, tick the policy's documents, each with a common file and/or an individual-
 * file flag; a document is added once a year. List shows every year's documents.
 */
const EppInsuranceDocs = ({ entry }) => {
  const [data, setData] = useState(null); // { fy, rows, list } | { failed }
  const [tab, setTab] = useState("form");
  const [pick, setPick] = useState({}); // docId -> { on, flag, file }
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const [formKey, setFormKey] = useState(0); // resets the file inputs
  const boxRef = useRef(null);

  useEffect(() => {
    let active = true;
    getInsuranceDocs()
      .then((res) => active && setData(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Insurance Docs", fallback: "Unable to load the page." });
        setData({ failed: true, fy: "", rows: [], list: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const update = (docId, patch) => {
    setPick((p) => ({ ...p, [docId]: { ...(p[docId] || {}), ...patch } }));
    setErrors((p) => ({ ...p, docs: "", [`flag_${docId}`]: "", [`FILE_${docId}`]: "" }));
  };

  const reset = () => {
    setPick({});
    setErrors({});
    setFormKey((k) => k + 1);
  };

  const save = async () => {
    const chosen = Object.entries(pick).filter(([, v]) => v.on);
    if (!chosen.length) {
      setErrors({ docs: "Please tick the documents to add." });
      focusFirstInvalid(boxRef.current);
      return;
    }
    const docs = chosen.map(([docId, v]) => ({ docId, flag: v.file ? "" : (v.flag || "").trim() }));
    const files = Object.fromEntries(chosen.filter(([, v]) => v.file).map(([docId, v]) => [`FILE_${docId}`, v.file]));
    setSaving(true);
    try {
      const res = await saveInsuranceDocs(docs, files);
      setData(ok(res, "Unable to save the documents."));
      reset();
      notifySuccess(res.message || "Saved successfully.");
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else handleError(error, { context: "Insurance Docs", fallback: "Unable to save the documents." });
    } finally {
      setSaving(false);
    }
  };

  const openDoc = (id) =>
    openInsuranceDoc(id).catch((error) => handleError(error, { context: "Open document", fallback: "Unable to open the document." }));

  const pageTitle = entry?.screen.name || "Insurance Docs";
  if (data === null) return <SDLPageLoader />;

  const q = search.trim().toLowerCase();
  const shownList = data.list.filter((r) => !q || `${r.fy} ${r.title} ${r.fileName} ${r.by}`.toLowerCase().includes(q));
  const listColumns = [
    { header: "Sr.No.", style: { width: "6%" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    { field: "fy", header: "Financial Year", sortable: true, style: { width: "10%" } },
    { field: "title", header: "Document", sortable: true, style: { width: "20%" } },
    {
      field: "fileName",
      header: "Doc File",
      body: (r) =>
        r.fileName ? (
          <button type="button" className="btn btn-sm btn-link p-0 text-start" onClick={() => openDoc(r.id)}>
            <i className="ti ti-download me-1" />
            {r.fileName}
          </button>
        ) : r.flag ? (
          <span className="text-muted">Individual files ({r.flag})</span>
        ) : (
          ""
        ),
    },
    { field: "by", header: "Upload By", sortable: true, style: { width: "16%" } },
    { field: "on", header: "Upload On", sortable: true, style: { width: "11%" }, className: "text-nowrap", body: (r) => showDate(r.on) },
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
          <SDLTabsComponent tabs={TABS} selectedTab={tab} onTabChange={setTab}>
            {tab === "form" && (
              <div ref={boxRef} key={formKey}>
                <div className="row g-3 mb-3">
                  <div className="col-xl-3 col-md-4">
                    <FieldLabel label="Financial Year" htmlFor="insd-fy" />
                    <input id="insd-fy" type="text" className="form-control" value={data.fy} readOnly disabled />
                  </div>
                </div>
                <div className="epp-atr-scroll">
                  <table className="epp-atr-grid" style={{ minWidth: 820 }}>
                    <thead>
                      <tr>
                        <th style={{ width: "40%" }}>Title</th>
                        <th style={{ width: "32%" }}>Common File</th>
                        <th>For Individual File Flag</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.map((r) => {
                        const p = pick[r.docId] || {};
                        const locked = r.checked || saving;
                        return (
                          <tr key={r.docId}>
                            <td>
                              <div className="form-check mb-0">
                                <input
                                  id={`insd-doc-${r.docId}`}
                                  type="checkbox"
                                  className={`form-check-input${errors.docs ? " is-invalid" : ""}`}
                                  checked={r.checked || Boolean(p.on)}
                                  onChange={(ev) => update(r.docId, { on: ev.target.checked })}
                                  disabled={locked}
                                />
                                <label className="form-check-label" htmlFor={`insd-doc-${r.docId}`}>
                                  {r.title}
                                  {r.checked && <span className="badge bg-light text-dark border ms-2">Added</span>}
                                </label>
                              </div>
                            </td>
                            <td>
                              {r.checked ? (
                                r.fileName ? (
                                  <button type="button" className="btn btn-sm btn-link p-0 text-start" onClick={() => openDoc(r.id)}>
                                    <i className="ti ti-download me-1" />
                                    {r.fileName}
                                  </button>
                                ) : (
                                  <span className="text-muted">-</span>
                                )
                              ) : (
                                <>
                                  <input
                                    type="file"
                                    accept={DOC_ACCEPT}
                                    aria-label={`Common file of ${r.title}`}
                                    className={`form-control form-control-sm${errors[`FILE_${r.docId}`] ? " is-invalid" : ""}`}
                                    onChange={(ev) => update(r.docId, { file: ev.target.files?.[0] || null, ...(ev.target.files?.[0] ? { on: true } : {}) })}
                                    disabled={saving}
                                  />
                                  <FieldError error={errors[`FILE_${r.docId}`]} />
                                </>
                              )}
                            </td>
                            <td>
                              <input
                                type="text"
                                maxLength={200}
                                aria-label={`Individual file flag of ${r.title}`}
                                className={`form-control form-control-sm${errors[`flag_${r.docId}`] ? " is-invalid" : ""}`}
                                value={r.checked ? r.flag : p.flag || ""}
                                onChange={(ev) => update(r.docId, { flag: ev.target.value })}
                                disabled={locked || Boolean(p.file)}
                              />
                              <FieldError error={errors[`flag_${r.docId}`]} />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                <FieldError error={errors.docs} />
                <div className="form-text">Common files: PDF, Word, Excel, JPG or PNG, up to 2 MB. The flag is for documents sent as individual files; it can't go with a common file.</div>
                <div className="d-flex justify-content-center gap-2 mt-3">
                  <SaveButton onClick={save} isSubmitting={saving} disabled={data.failed} />
                  <CancelButton onClick={reset} disabled={saving} />
                </div>
              </div>
            )}
            {tab === "list" && (
              <>
                <div className="epp-atr-toolbar mb-2">
                  <h5 className="epp-atr-title">
                    Documents
                    <span className="epp-atr-count">{data.list.length}</span>
                  </h5>
                  <div style={{ minWidth: 260 }}>
                    <SDLSearch value={search} onChange={setSearch} placeholder="Search documents..." className="mb-0" />
                  </div>
                </div>
                <SDLDataTable data={shownList} columns={listColumns} dataKey="id" rows={25} removableSort emptyMessage={q ? "No document matches the search." : "No documents yet."} />
              </>
            )}
          </SDLTabsComponent>
        </div>
      </div>
    </>
  );
};

export default EppInsuranceDocs;
