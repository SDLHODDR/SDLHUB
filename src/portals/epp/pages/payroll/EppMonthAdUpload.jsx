import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { getMonthAdSaved, getMonthAdSetup, previewMonthAd, processMonthAd } from "../../services/eppMonthAdService";
import { EPP_HOME } from "../../menu/eppMenuData";
import VendorField from "../vendor/common/VendorField";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const money = (value) => {
  const n = Number(value);
  return value === null || value === undefined || value === "" || !Number.isFinite(n) ? value || "" : n.toFixed(2);
};
const dash = <span className="text-muted">-</span>;

const COLUMNS = [
  { header: "Line", field: "line", style: { width: "70px" } },
  { header: "Code", body: (row) => row.code || row.typed || dash, style: { width: "110px" } },
  { header: "Employee Name", body: (row) => row.name || dash, style: { minWidth: "200px" } },
  {
    header: "Amount",
    alignHeader: "right",
    body: (row) => money(row.amount) || dash,
    style: { width: "130px", textAlign: "right" },
  },
  {
    header: "Current Amount",
    alignHeader: "right",
    body: (row) => (row.current === null || row.current === undefined ? dash : money(row.current)),
    style: { width: "140px", textAlign: "right" },
  },
  {
    header: "Status",
    body: (row) =>
      row.ok ? (
        <Badge text={row.current === null || row.current === undefined ? "New" : "Replaces"} className="bg-success" />
      ) : (
        <span className="text-danger">{row.message}</span>
      ),
    style: { minWidth: "170px" },
  },
];

// The amounts already saved for the period + AD code.
const SAVED_COLUMNS = [
  { header: "#", body: (_row, options) => options.rowIndex + 1, style: { width: "60px" } },
  { header: "Code", field: "code", style: { width: "110px" } },
  { header: "Employee Name", body: (row) => row.name || dash, style: { minWidth: "200px" } },
  {
    header: "Amount",
    alignHeader: "right",
    body: (row) => money(row.amount) || dash,
    style: { width: "130px", textAlign: "right" },
  },
  {
    header: "Status",
    body: (row) =>
      row.confirmed ? (
        <Badge text="Confirmed" className="bg-success" />
      ) : (
        <Badge text="Unconfirmed" className="bg-warning" />
      ),
    style: { width: "120px" },
  },
  {
    header: "Last Changed",
    body: (row) =>
      row.changedOn ? (
        <span className="small">
          {row.changedOn}
          {row.changedBy && <span className="text-muted"> by {row.changedBy}</span>}
        </span>
      ) : (
        dash
      ),
    style: { minWidth: "220px" },
  },
];

// A two-line sample a user can fill in Excel and save as CSV.
const downloadSample = () => {
  const blob = new Blob(["Employee Code,Amount\n05831,1500.00\n"], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "month_ad_sample.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

/*
 * EPP > Admin > Payroll > Upload Month AD File (old upload_adcode_data.php, BCS_EMP_MONTH_AD):
 * pick the period and AD code, choose a CSV file (employee code, amount) and Upload: the rows
 * are listed checked (unknown employees, bad amounts and repeats are left out). Process saves
 * the good rows; each replaces the employee's amount for that period + AD code. Before an
 * upload (and after Process), the amounts already saved for the period + AD code are listed.
 */
const EppMonthAdUpload = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [values, setValues] = useState({ period: "", adCode: "" });
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [preview, setPreview] = useState(null); // previewMonthAd data
  const [problemsOnly, setProblemsOnly] = useState(false);
  const [saved, setSaved] = useState({ key: "", rows: null, loading: false }); // getMonthAdSaved rows
  const [uploading, setUploading] = useState(false);
  const [processing, setProcessing] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    let active = true;
    getMonthAdSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load month AD upload page", fallback: "Unable to load the page." });
        setSetup({ periods: [], adCodes: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  // The saved amounts of a period + AD code (older answers are ignored).
  const loadSaved = async (period, adCode) => {
    const key = period && adCode ? `${period}/${adCode}` : "";
    setSaved({ key, rows: null, loading: Boolean(key) });
    if (!key) return;
    try {
      const res = await getMonthAdSaved(period, adCode);
      if (!res?.status) throw new Error(res?.message || "Unable to load the saved amounts.");
      setSaved((prev) => (prev.key === key ? { key, rows: res.data.rows || [], loading: false } : prev));
    } catch (error) {
      handleError(error, { context: "Load month AD amounts", fallback: "Unable to load the saved amounts." });
      setSaved((prev) => (prev.key === key ? { ...prev, loading: false } : prev));
    }
  };

  const setField = (name, value) => {
    const next = { ...values, [name]: value };
    setValues(next);
    setErrors((prev) => ({ ...prev, [name]: "" }));
    setPreview(null); // the list shown was checked for the old choice
    loadSaved(next.period, next.adCode);
  };

  const clearFile = () => {
    setFile(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const reset = () => {
    setValues({ period: "", adCode: "" });
    clearFile();
    setSaved({ key: "", rows: null, loading: false });
    setErrors({});
    setPreview(null);
    setProblemsOnly(false);
  };

  const handleUpload = async () => {
    if (uploading) return;
    const next = {};
    if (!values.period) next.period = "Please select the period code.";
    if (!values.adCode) next.adCode = "Please select the ad code.";
    if (!file) next.file = "Please choose the CSV file.";
    else if (!/\.csv$/i.test(file.name)) next.file = "Please upload a .csv file.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setUploading(true);
    try {
      const res = await previewMonthAd(values.period, values.adCode, file);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to read the file."), { data: res });
      setPreview(res.data);
      setProblemsOnly(false);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Upload month AD file", fallback: "Unable to read the file." });
    } finally {
      setUploading(false);
    }
  };

  const good = useMemo(() => (preview?.rows || []).filter((r) => r.ok), [preview]);
  const problems = (preview?.rows.length || 0) - good.length;
  const replaces = good.filter((r) => r.current !== null && r.current !== undefined).length;
  const total = good.reduce((sum, r) => sum + Number(r.amount || 0), 0);

  const handleProcess = async () => {
    if (processing || !good.length) return;
    const adLabel = setup.adCodes.find((o) => o.value === preview.adCode)?.label || preview.adCode;
    const ok = await confirmAction("Process the file?", `${adLabel}, period ${preview.period}`, {
      note: `${good.length} employee(s) will be saved${replaces ? `, ${replaces} replacing their current amount` : ""}.${
        problems ? ` ${problems} row(s) with problems are left out.` : ""
      }`,
      confirmButtonClass: "dreampos-btn-primary",
    });
    if (!ok) return;
    setProcessing(true);
    try {
      const res = await processMonthAd(
        preview.period,
        preview.adCode,
        good.map((r) => ({ code: r.code, amount: r.amount })),
      );
      if (!res?.status) throw new Error(res?.message || "Unable to process the file.");
      notifySuccess(res.message || "Processed.");
      // Stays on the period + AD code, now listing what was saved.
      clearFile();
      setPreview(null);
      setProblemsOnly(false);
      loadSaved(preview.period, preview.adCode);
    } catch (error) {
      handleError(error, { context: "Process month AD file", fallback: "Unable to process the file." });
    } finally {
      setProcessing(false);
    }
  };

  const pageTitle = entry?.screen.name || "Upload Month AD File";
  if (setup === null) return <SDLPageLoader />;
  const disabled = uploading || processing || setup.failed;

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
            <h5 className="epp-mst-title">Month AD Data Upload</h5>
          </div>

          <form
            noValidate
            className="epp-vnd-inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              handleUpload();
            }}
          >
            <div className="row g-3">
              <div className="col-md-3">
                <VendorField
                  type="select"
                  name="period"
                  label="Period Code"
                  value={values.period}
                  onChange={setField}
                  options={setup.periods}
                  required
                  error={errors.period}
                  disabled={disabled}
                  idPrefix="epp-mad"
                />
              </div>
              <div className="col-md-5">
                <VendorField
                  type="select"
                  name="adCode"
                  label="Ad Code"
                  value={values.adCode}
                  onChange={setField}
                  options={setup.adCodes}
                  required
                  error={errors.adCode}
                  disabled={disabled}
                  idPrefix="epp-mad"
                />
              </div>
              <div className="col-md-4">
                <label className="form-label" htmlFor="epp-mad-file">
                  Upload File<span className="text-danger ms-1">*</span>
                </label>
                <input
                  id="epp-mad-file"
                  ref={fileRef}
                  type="file"
                  accept=".csv,text/csv"
                  className={`form-control${errors.file ? " is-invalid" : ""}`}
                  onChange={(event) => {
                    setFile(event.target.files?.[0] || null);
                    setErrors((prev) => ({ ...prev, file: "" }));
                    setPreview(null);
                  }}
                  disabled={disabled}
                />
                {errors.file && <div className="invalid-feedback d-block">{errors.file}</div>}
                <div className="form-text">
                  CSV: employee code, amount (a heading line is skipped).{" "}
                  <button type="button" className="btn btn-link btn-sm p-0 align-baseline" onClick={downloadSample}>
                    Sample file
                  </button>
                </div>
              </div>
            </div>
            <div className="epp-vnd-form-actions">
              <SaveButton
                type="submit"
                onClick={undefined}
                isSubmitting={uploading}
                disabled={processing || setup.failed}
              >
                Upload
              </SaveButton>
              <CancelButton onClick={reset} disabled={uploading || processing} />
            </div>
          </form>

          {!preview && (
            <>
              <div className="epp-vnd-sub-toolbar">
                <h6>
                  Saved Amounts
                  {saved.rows && <span className="epp-mst-count ms-2">{saved.rows.length}</span>}
                </h6>
                {saved.rows?.length > 0 && (
                  <span className="text-muted small">
                    Total <b>{saved.rows.reduce((sum, r) => sum + Number(r.amount || 0), 0).toFixed(2)}</b>
                  </span>
                )}
              </div>
              {saved.loading ? (
                <SDLPageLoader />
              ) : (
                <SDLDataTable
                  data={saved.rows || []}
                  columns={SAVED_COLUMNS}
                  dataKey="code"
                  paginator={(saved.rows?.length || 0) > 50}
                  rows={50}
                  tableStyle={{ minWidth: "800px" }}
                  emptyMessage={
                    saved.key
                      ? "Nothing saved yet for this period and AD code. Upload a file to add the amounts."
                      : "Select the period and AD code to see the amounts already saved."
                  }
                />
              )}
            </>
          )}

          {preview && (
            <>
              <div className="epp-vnd-head">
                <span className="epp-vnd-code">
                  {preview.adCode} · Period {preview.period}
                </span>
                <span>
                  Rows <b>{preview.rows.length}</b>
                </span>
                <span>
                  To save <b>{good.length}</b>
                  {replaces > 0 && <> ({replaces} replacing)</>}
                </span>
                <span>
                  Total <b>{total.toFixed(2)}</b>
                </span>
                {problems > 0 && (
                  <>
                    <Badge text={`${problems} with problems`} className="bg-danger" />
                    <label className="form-check mb-0 ms-auto">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={problemsOnly}
                        onChange={(event) => setProblemsOnly(event.target.checked)}
                      />
                      Show only problems
                    </label>
                  </>
                )}
              </div>

              {problems > 0 && (
                <div className="epp-vnd-note">
                  <i className="ti ti-alert-triangle" />
                  <span>Rows with problems are left out. Correct the file and upload it again to include them.</span>
                </div>
              )}

              <SDLDataTable
                data={problemsOnly ? preview.rows.filter((r) => !r.ok) : preview.rows}
                columns={COLUMNS}
                dataKey="line"
                paginator={preview.rows.length > 50}
                rows={50}
                tableStyle={{ minWidth: "800px" }}
                emptyMessage="No rows."
              />

              <div className="epp-vnd-form-actions">
                <SaveButton onClick={handleProcess} isSubmitting={processing} disabled={!good.length || uploading}>
                  Process
                </SaveButton>
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppMonthAdUpload;
