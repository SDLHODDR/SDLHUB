import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLInput from "../../../../shared/components/form/SDLInput";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { getRefIdAcctInst, getRefIdOptions } from "../../services/eppRefIdService";
import { EPP_CONTEXT_CHANGED } from "../../services/eppContextService";
import { EPP_HOME } from "../../menu/eppMenuData";
import { formatMoney } from "../../utils/eppFormat";
import "./eppRefId.css";

const STATUS_BADGE = { O: "bg-warning", C: "bg-success", X: "bg-danger" };
const REF_ID_MAX = 10;

/*
 * EPP > System > Masters > Ref ID A/c Instruction (old ref_id_acct_inst.php). Read-only.
 * Pick the transaction series and enter the transaction no (the year is the chosen EPP
 * year); Get Data shows the transaction's accounting entries with debit / credit totals
 * and its authorization log. The search is kept in the address (?series=&id=).
 */
const EppRefIdAcctInst = ({ entry }) => {
  const [searchParams, setSearchParams] = useSearchParams();
  const series = searchParams.get("series") || "";
  const refId = searchParams.get("id") || "";

  const [options, setOptions] = useState(null); // {year, series}
  const [form, setForm] = useState({ series, refId });
  const [errors, setErrors] = useState({});
  const [version, setVersion] = useState(0); // bumped when the EPP year / company changes
  // Result of the last search: {key, data}; loading until key matches.
  const [result, setResult] = useState({ key: null, data: null });

  const requestKey = series && refId ? `${series}|${refId}|${version}` : null;

  /* ---------- form options (year, series) ---------- */
  useEffect(() => {
    let active = true;
    getRefIdOptions()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the transaction series.");
        if (active) setOptions(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load Ref ID options", fallback: "Unable to load the transaction series." });
        setOptions({ year: null, series: [] });
      });
    return () => {
      active = false;
    };
  }, [version]);

  useEffect(() => {
    const reload = () => setVersion((v) => v + 1);
    window.addEventListener(EPP_CONTEXT_CHANGED, reload);
    return () => window.removeEventListener(EPP_CONTEXT_CHANGED, reload);
  }, []);

  /* ---------- the transaction ---------- */
  useEffect(() => {
    if (!requestKey) return undefined;
    let active = true;
    getRefIdAcctInst(series, refId)
      .then((res) => {
        if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to load the transaction."), { data: res });
        if (active) setResult({ key: requestKey, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        if (error?.data?.errors) setErrors(error.data.errors);
        else handleError(error, { context: "Load Ref ID transaction", fallback: "Unable to load the transaction." });
        setResult({ key: requestKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [requestKey, series, refId]);

  const loading = Boolean(requestKey) && result.key !== requestKey;
  const data = requestKey && !loading ? result.data : null;

  /* ---------- actions ---------- */
  const setField = (field, value) => {
    setForm((prev) => ({ ...prev, [field]: value }));
    setErrors((prev) => ({ ...prev, [field]: "" }));
  };

  const handleGet = () => {
    const next = {
      series: form.series ? "" : "Please select the transaction series.",
      refId: form.refId.trim() ? "" : "Please enter the transaction no.",
    };
    setErrors(next);
    if (next.series || next.refId) return;
    const id = form.refId.trim();
    if (id === refId && form.series === series) setVersion((v) => v + 1); // same search: fetch again
    else setSearchParams({ series: form.series, id });
  };

  const handleCancel = () => {
    setForm({ series: "", refId: "" });
    setErrors({});
    setSearchParams({});
  };

  /* ---------- tables ---------- */
  const amountColumn = (field, header, total) => ({
    field,
    header,
    alignHeader: "right",
    body: (row) => formatMoney(row[field]),
    footer: data ? <strong>{formatMoney(total)}</strong> : null,
    style: { width: "140px", textAlign: "right" },
    footerStyle: { textAlign: "right" },
  });

  const lineColumns = [
    { field: "no", header: "No", style: { width: "60px" } },
    { field: "refSeries", header: "Ref Series", style: { width: "110px" } },
    { field: "accountCode", header: "A/c Code", style: { width: "110px" } },
    {
      field: "account",
      header: "Account Name",
      body: (row) => row.account || "-",
    },
    { field: "cctrCode", header: "Cost Centre", body: (row) => row.cctrCode || "-", style: { width: "110px" } },
    {
      field: "analCode",
      header: "Analysis Code",
      body: (row) => row.analCode || "-",
      footer: data ? <strong>Total</strong> : null,
      footerStyle: { textAlign: "right" },
      style: { width: "120px" },
    },
    amountColumn("debit", "Debit Amt", data?.totals?.debit),
    amountColumn("credit", "Credit Amt", data?.totals?.credit),
  ];

  // Authorisation log: one line per task (no wrapping).
  const nowrap = { whiteSpace: "nowrap" };
  const logColumns = [
    { field: "taskId", header: "Task Id", style: { width: "80px", ...nowrap } },
    { field: "createdOn", header: "Created On", style: nowrap },
    { field: "createdBy", header: "Created By", body: (row) => row.createdBy || "-", style: nowrap },
    { field: "authOn", header: "Auth On", body: (row) => row.authOn || "-", style: nowrap },
    {
      field: "authBy",
      header: "Auth By",
      body: (row) =>
        row.status === "C" ? (
          row.authBy || "-"
        ) : (
          // Still open or rejected: say so (a rejection isn't an authorization).
          <>
            {row.authBy && <span className="me-2">{row.authBy}</span>}
            <Badge text={row.statusText} className={STATUS_BADGE[row.status] || "bg-secondary"} />
          </>
        ),
      style: nowrap,
    },
    { field: "remarks", header: "Auth Remarks", body: (row) => row.remarks || "-", style: nowrap },
  ];
  // "66 - Purchase Receipt" (each task once) for the title.
  const logTasks = [...new Set((data?.log || []).map((row) => row.task))].join(", ");

  const pageTitle = entry?.screen.name || "Ref ID A/c Instruction";
  const balanced = data && Math.abs((data.totals?.debit || 0) - (data.totals?.credit || 0)) < 0.005;

  if (options === null) return <SDLPageLoader />;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "System" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              handleGet();
            }}
          >
            <div className="row g-3 align-items-start">
              <div className="col-lg-3 col-md-4">
                <SDLInput
                  id="epp-refid-fy"
                  label="FY"
                  required
                  value={options.year ? `${options.year.code} (${options.year.label})` : ""}
                  disabled
                  readOnly
                />
              </div>
              <div className="col-lg-4 col-md-4">
                <label className="form-label">
                  Tran Series<span className="text-danger ms-1">*</span>
                </label>
                <SDLReactSelect
                  value={form.series}
                  options={options.series}
                  onChange={(value) => setField("series", value || "")}
                  placeholder="Please Select"
                  hasError={Boolean(errors.series)}
                />
                {errors.series && <div className="invalid-feedback d-block">{errors.series}</div>}
              </div>
              <div className="col-lg-3 col-md-4">
                <SDLInput
                  id="epp-refid-no"
                  name="refId"
                  label="Transaction No"
                  required
                  value={form.refId}
                  maxLength={REF_ID_MAX}
                  onChange={(event) => setField("refId", event.target.value)}
                  error={errors.refId}
                  autoComplete="off"
                />
              </div>
              {/* Get Data / Cancel on the same line as the inputs (an empty label keeps them level). */}
              <div className="col-lg-2 col-md-12">
                <label className="form-label d-none d-lg-block" aria-hidden="true">
                  &nbsp;
                </label>
                <div className="d-flex gap-2 justify-content-center justify-content-lg-start">
                  <SaveButton type="submit" onClick={undefined} isSubmitting={loading}>
                    Get Data
                  </SaveButton>
                  <CancelButton onClick={handleCancel} disabled={loading} />
                </div>
              </div>
            </div>
          </form>
        </div>
      </div>

      {loading && <SDLPageLoader />}

      {data && (
        <>
          <div className="card">
            <div className="card-body">
              <div className="epp-refid-head">
                <h5>
                  Account Entries
                  <span className="text-muted fw-normal ms-2">
                    {data.series} / {data.refId}
                  </span>
                </h5>
                <div className="epp-refid-facts">
                  {data.found && (
                    <Badge
                      text={balanced ? "Balanced" : "Not balanced"}
                      className={balanced ? "bg-success" : "bg-danger"}
                    />
                  )}
                </div>
              </div>
              <SDLDataTable
                data={data.lines}
                columns={lineColumns}
                paginator={false}
                tableStyle={{ minWidth: "900px" }}
                emptyMessage="No accounting entries found for this transaction in this year."
              />
            </div>
          </div>

          <div className="card">
            <div className="card-body">
              <div className="epp-refid-head">
                <h5>
                  Authorisation Log
                  {logTasks && <span className="text-muted fw-normal ms-2">( {logTasks} )</span>}
                </h5>
              </div>
              <SDLDataTable
                data={data.log}
                columns={logColumns}
                tableStyle={{ minWidth: "900px" }}
                emptyMessage="No authorisation log for this transaction."
              />
            </div>
          </div>
        </>
      )}
    </>
  );
};

export default EppRefIdAcctInst;
