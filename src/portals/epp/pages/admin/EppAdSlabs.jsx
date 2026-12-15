import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { formatDashDate } from "../../../../shared/utils/formatUtils";
import { deleteAdSlab, getAdSlabRows, getAdSlabs, getAdSlabSetup, saveAdSlab } from "../../services/eppAdSlabService";
import { EPP_HOME } from "../../menu/eppMenuData";
import VendorGrid from "../vendor/common/VendorGrid";
import VendorRowsTab from "../vendor/common/VendorRowsTab";
import EppRecordsTable, { EppViewToggle } from "../../components/common/EppRecordsTable";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const SLAB_OPTIONS = { N: "Not Applicable", D: "Direct Slab", C: "Cumulative Slab" };
const EMPTY = { EFF_DATE: "", EXP_DATE: "", AMOUNT: "", MIN_BASE_AMT: "", MAX_BASE_AMT: "" };
// [name, label, type, options, required, col], in one row as the old page.
const FIELDS = [
  ["EFF_DATE", "Effective Date", "date", null, true, "col-xl-2 col-md-4 col-sm-6"],
  ["EXP_DATE", "Expiry Date", "date", null, false, "col-xl-2 col-md-4 col-sm-6"],
  ["AMOUNT", "Amount", "number", null, false, "col-xl-2 col-md-4 col-sm-6"],
  ["MIN_BASE_AMT", "Minimum Base Amount", "number", null, true, "col-xl-3 col-md-6 col-sm-6"],
  ["MAX_BASE_AMT", "Maximum Base Amount", "number", null, true, "col-xl-3 col-md-6 col-sm-6"],
];

const money = (value) => (value === "" || value === null || value === undefined ? "" : Number(value).toFixed(2));
const num = (value) => Number(String(value || "").trim());
const isNum = (value) => /^\d+(\.\d+)?$/.test(String(value || "").trim());

const SlabForm = ({ values, setField, errors, disabled }) => (
  <VendorGrid
    fields={FIELDS}
    values={values}
    setField={setField}
    errors={errors}
    disabled={disabled}
    idPrefix="epp-ads"
  />
);

const validate = (values) => {
  const errors = {};
  FIELDS.forEach(([name, label, type, , required]) => {
    const value = String(values[name] || "").trim();
    if (required && !value) errors[name] = `Please ${type === "date" ? "select" : "enter"} the ${label.toLowerCase()}.`;
    else if (value && type === "number" && !isNum(value)) errors[name] = `${label} must be a number.`;
  });
  if (!errors.EXP_DATE && values.EXP_DATE && values.EFF_DATE && values.EXP_DATE < values.EFF_DATE)
    errors.EXP_DATE = "Expiry date can't be before the effective date.";
  if (!errors.MIN_BASE_AMT && !errors.MAX_BASE_AMT && num(values.MAX_BASE_AMT) < num(values.MIN_BASE_AMT))
    errors.MAX_BASE_AMT = "Maximum base amount can't be less than the minimum.";
  return errors;
};

const COLUMNS = [
  { header: "Slab No", field: "slabNo", style: { width: "90px" } },
  { header: "Effective Date", body: (row) => formatDashDate(row.EFF_DATE), style: { width: "140px" } },
  {
    header: "Expiry Date",
    body: (row) => (
      <>
        {row.EXP_DATE ? formatDashDate(row.EXP_DATE) : <span className="text-muted">-</span>}
        {!row.current && <Badge text="Expired" className="bg-secondary ms-1" />}
      </>
    ),
    style: { width: "170px", whiteSpace: "nowrap" },
  },
  ...[
    ["AMOUNT", "Amount"],
    ["MIN_BASE_AMT", "Minimum Base Amount"],
    ["MAX_BASE_AMT", "Maximum Base Amount"],
  ].map(([name, header]) => ({
    header,
    alignHeader: "right",
    body: (row) => money(row[name]),
    style: { textAlign: "right" },
  })),
];

/*
 * EPP > Admin > Masters > AD Slabs (old ad_slabs.php, BCS_AD_SLABS): pick an AD code, then add
 * its slabs with the form, or Edit / Delete a current one in the list below (expired slabs
 * are kept as they are). Opens on the empty form; Cancel on it closes the AD code.
 * The navy toggle beside the picker lists every slab of every AD code; Update / View opens its AD code.
 */

// The table view: the AD code first, then the slab's own columns.
const ALL_COLUMNS = [
  {
    header: "AD Code",
    field: "adCode",
    sortable: true,
    className: "fw-semibold",
    style: { width: "200px" },
    body: (row) => (
      <>
        {row.adCode}
        {row.adName && <div className="text-muted small fw-normal">{row.adName}</div>}
      </>
    ),
  },
  ...COLUMNS,
];
const EppAdSlabs = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState("");
  const [result, setResult] = useState({ code: "", data: null });
  const [view, setView] = useState("form"); // form | table
  const [rows, setRows] = useState({ data: [], loaded: false }); // every slab, for the table view

  useEffect(() => {
    let active = true;
    getAdSlabSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the AD slabs page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load AD slabs page", fallback: "Unable to load the AD slabs page." });
        setSetup({ canEdit: false, adCodes: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!code) return undefined;
    let active = true;
    getAdSlabs(code)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the slabs.");
        if (active) setResult({ code, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load AD slabs", fallback: "Unable to load the slabs." });
        setResult({ code, data: null });
      });
    return () => {
      active = false;
    };
  }, [code]);

  // Every slab: loaded when the table is opened (again after a slab changes).
  const rowsNeeded = view === "table" && setup !== null && !setup.failed && !rows.loaded;
  useEffect(() => {
    if (!rowsNeeded) return undefined;
    let active = true;
    getAdSlabRows()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the slabs.");
        if (active) setRows({ data: res.data || [], loaded: true });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load all AD slabs", fallback: "Unable to load the slabs." });
        setRows({ data: [], loaded: true });
      });
    return () => {
      active = false;
    };
  }, [rowsNeeded]);

  // Table <-> form; back to the form shows the empty form (no AD code).
  const toggleView = () => {
    if (view === "table") setCode("");
    setView(view === "table" ? "form" : "table");
  };
  const openAd = (adCode) => {
    setCode(adCode);
    setView("form");
  };

  const pageTitle = entry?.screen.name || "AD Slabs";
  if (setup === null) return <SDLPageLoader />;

  const readOnly = !setup.canEdit;
  const loading = Boolean(code) && result.code !== code;
  const ad = code && !loading ? result.data : null;
  const options = (setup.adCodes || []).map((c) => ({ value: c.code, label: c.label }));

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
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table" ? (
                `All AD Slabs (${rows.loaded ? rows.data.length : "..."})`
              ) : (
                <>
                  Slab Wise Earning/Deduction
                  {ad && <span className="epp-mst-count">{ad.rows.length}</span>}
                </>
              )}
            </h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppChangeLogButton screen="ad_slabs" code={code} disabled={setup.failed} />
              <div className="epp-vnd-picker">
                <SDLReactSelect
                  value={code}
                  options={options}
                  onChange={(next) => next && (next !== code || view === "table") && openAd(next)}
                  placeholder={`Select AD code (${options.length})`}
                  isClearable={false}
                  isDisabled={setup.failed}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={setup.failed} />
            </div>
          </div>

          {view === "table" && !setup.failed && (
            <EppRecordsTable
              rows={rows.data}
              columns={ALL_COLUMNS}
              loading={!rows.loaded}
              onOpen={(id, row) => openAd(row.adCode)}
              view={(row) => readOnly || !row.current}
            />
          )}

          {view === "form" && loading && <SDLPageLoader />}

          {view === "form" && code && !loading && !ad && (
            <div className="text-center text-muted py-5">Unable to load this AD code.</div>
          )}

          {view === "form" && ad && (
            <div className="epp-vnd-head">
              <span className="epp-vnd-code">
                {ad.code}
                {ad.name && <> - {ad.name}</>}
              </span>
              {ad.slabOption && (
                <span>
                  Slab <b>{SLAB_OPTIONS[ad.slabOption] || ad.slabOption}</b>
                </span>
              )}
            </div>
          )}

          {/* No AD code yet: the empty form, as the old page (Save comes with an AD code). */}
          {view === "form" && !code && (
            <>
              <div className="epp-vnd-note">
                <i className="ti ti-info-circle" />
                <span>Select an AD code to see its slabs and add new ones.</span>
              </div>
              {!readOnly && (
                <form className="epp-vnd-inline-form" onSubmit={(event) => event.preventDefault()}>
                  <SlabForm values={EMPTY} setField={() => {}} errors={{}} disabled />
                  <div className="epp-vnd-form-actions">
                    <SaveButton type="button" onClick={() => {}} disabled />
                    <CancelButton onClick={() => {}} disabled />
                  </div>
                </form>
              )}
            </>
          )}

          {view === "form" && ad && (
            <VendorRowsTab
              key={ad.code}
              inline
              rows={ad.rows}
              title="Slabs"
              noun="Slab"
              columns={COLUMNS}
              emptyRow={EMPTY}
              Form={SlabForm}
              validate={validate}
              describe={(row) => `${row.slabNo} (${formatDashDate(row.EFF_DATE)})`}
              save={(row) => saveAdSlab(ad.code, row)}
              remove={(id) => deleteAdSlab(ad.code, id)}
              recordOf={(data) => data}
              onChanged={(data) => {
                setResult({ code: data.code, data });
                setRows((prev) => ({ ...prev, loaded: false }));
              }}
              canEditRow={(row) => row.current}
              deleteNote="The slab will be deleted permanently."
              onCancelNew={() => setCode("")}
              readOnly={readOnly}
            />
          )}
        </div>
      </div>
    </>
  );
};

export default EppAdSlabs;
