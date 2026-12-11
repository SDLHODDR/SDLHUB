import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { getEppContext, setEppContext } from "../services/eppContextService";
import { notifyError } from "../../../shared/services/alertService";

/*
 * EPP entry popup ("Select FY and Site"): the accounting year and site to work in, as on the old EPP
 * login page. The choice is kept in the server session for this login.
 * onSuccess(context) runs after it is saved; onClose when cancelled.
 */
const EppEntryModal = ({ onSuccess, onClose }) => {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [years, setYears] = useState([]);
  const [sites, setSites] = useState([]);
  const [year, setYear] = useState("");
  const [site, setSite] = useState("");
  const [yearLocked, setYearLocked] = useState(false); // year already chosen in this login
  const [errors, setErrors] = useState({});

  useEffect(() => {
    let active = true;
    getEppContext()
      .then((res) => {
        if (!active) return;
        if (!res?.status) throw new Error(res?.message || "Unable to load EPP years and sites.");
        setYears(res.data?.years || []);
        setSites(res.data?.sites || []);
        setYear(res.data?.selected?.year || "");
        setSite(res.data?.selected?.site || "");
        setYearLocked(Boolean(res.data?.context?.year));
      })
      .catch((error) => {
        if (active && !error?.cancelled) notifyError(error?.message || "Unable to load EPP years and sites.");
      })
      .finally(() => active && setLoading(false));
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (event) => {
    event.preventDefault();
    const next = {};
    if (!year) next.year = "Please select a year.";
    if (!site) next.site = "Please select a site.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const res = await setEppContext({ year, site });
      if (!res?.status) throw new Error(res?.message || "Unable to set the EPP year and site.");
      onSuccess(res.data);
    } catch (error) {
      setErrors(error?.data?.errors || {});
      notifyError(error?.message || "Unable to set the EPP year and site.");
      setSaving(false);
    }
  };

  const noSites = !loading && !sites.length;

  // Rendered on <body>, so a header or menu around the caller cannot clip it.
  return createPortal(
    <div className="modal fade show d-block" tabIndex="-1" role="dialog" style={{ backgroundColor: "rgba(0,0,0,0.5)" }}>
      <div className="modal-dialog modal-dialog-centered" style={{ maxWidth: 440 }}>
        <form className="modal-content" onSubmit={handleSubmit} noValidate>
          <div className="modal-header">
            <h4 className="modal-title">Select FY and Site</h4>
            <button type="button" className="btn-close custom-btn-close p-0" onClick={onClose} disabled={saving} aria-label="Close">
              <i className="ti ti-x" />
            </button>
          </div>

          <div className="modal-body">
            {loading ? (
              <div className="text-center py-4">
                <span className="spinner-border spinner-border-sm me-2" role="status" aria-hidden="true" />
                Loading...
              </div>
            ) : noSites ? (
              <div className="alert alert-warning mb-0">
                You don't have access to any EPP site. Please contact the administrator.
              </div>
            ) : (
              <>
                <div className="mb-3">
                  <label className="form-label" htmlFor="epp-year">
                    Year <span className="text-danger">*</span>
                  </label>
                  <select
                    id="epp-year"
                    className={`form-select${errors.year ? " is-invalid" : ""}`}
                    value={year}
                    onChange={(event) => setYear(event.target.value)}
                    disabled={saving || yearLocked}
                    autoFocus
                  >
                    <option value="">Select year</option>
                    {years.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {errors.year && <div className="invalid-feedback">{errors.year}</div>}
                  {yearLocked && (
                    <div className="form-text">The year is fixed until you log out.</div>
                  )}
                </div>

                <div>
                  <label className="form-label" htmlFor="epp-site">
                    Site <span className="text-danger">*</span>
                  </label>
                  <select
                    id="epp-site"
                    className={`form-select${errors.site ? " is-invalid" : ""}`}
                    value={site}
                    onChange={(event) => setSite(event.target.value)}
                    disabled={saving}
                  >
                    <option value="">Select site</option>
                    {sites.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                  {errors.site && <div className="invalid-feedback">{errors.site}</div>}
                </div>
              </>
            )}
          </div>

          <div className="modal-footer gap-2">
            <button type="submit" className="btn btn-primary" disabled={loading || noSites || saving}>
              {saving ? "Opening..." : "Submit"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body,
  );
};

export default EppEntryModal;
