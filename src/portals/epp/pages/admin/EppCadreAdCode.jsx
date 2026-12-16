import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { formatDashDate } from "../../../../shared/utils/formatUtils";
import { deleteCadreAd, getCadreAds, getCadreAdSetup, saveCadreAd } from "../../services/eppCadreAdService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppTabs from "../../components/common/EppTabs";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import VendorGrid from "../vendor/common/VendorGrid";
import VendorRowsTab from "../vendor/common/VendorRowsTab";
import CadreCopyTab from "./cadreAd/CadreCopyTab";
import { cadreAdColumns } from "./cadreAd/cadreAdColumns";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const EMPTY = { AD_CODE: "", EFF_DATE: "", EXP_DATE: "", AMOUNT: "" };
const COLUMNS = cadreAdColumns(true);
const COL = "col-xl-3 col-md-6";

/* The AD code form: the code is picked only when adding (codes not yet on the pay table + cadre). */
const AdForm = ({ values, setField, errors, disabled, isNew, row, available = [] }) => (
  <VendorGrid
    fields={[
      [
        "AD_CODE",
        "Ad Code",
        "select",
        isNew ? available : [{ value: row.AD_CODE, label: `${row.AD_CODE} - ${row.DESCR}` }],
        true,
        COL,
        { disabled: !isNew },
      ],
      ["EFF_DATE", "Effective From", "date", null, true, COL],
      ["EXP_DATE", "Effective To", "date", null, false, COL],
      ["AMOUNT", "Amount", "number", null, false, COL],
    ]}
    values={values}
    setField={setField}
    errors={errors}
    disabled={disabled}
    idPrefix="epp-cad"
  />
);

const validate = (values, isNew) => {
  const errors = {};
  if (isNew && !values.AD_CODE) errors.AD_CODE = "Please select the ad code.";
  if (!values.EFF_DATE) errors.EFF_DATE = "Please select the effective from date.";
  if (values.EXP_DATE && values.EFF_DATE && values.EXP_DATE < values.EFF_DATE)
    errors.EXP_DATE = "Effective to can't be before effective from.";
  const amount = String(values.AMOUNT || "").trim();
  if (amount && !/^\d+(\.\d+)?$/.test(amount)) errors.AMOUNT = "Amount must be a number.";
  return errors;
};

/*
 * EPP > Admin > Masters > Cadre Ad Code (old cadre_allw_dedn.php, BCS_CADRE_ALLW_DEDN): pick the
 * pay table and cadre, Get Data, then
 *   Allowance and Deduction  add an AD code (with its period and amount), Edit / Delete the rows
 *                            (confirmed rows can be edited, not deleted, as before)
 *   Copy Pay Table           copy one pay table + cadre's AD codes onto another
 * Opens on the empty form; Cancel on it closes the pay table + cadre.
 */
const EppCadreAdCode = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [pick, setPick] = useState({ payTable: "", cadre: "" });
  const [pickErrors, setPickErrors] = useState({});
  const [loaded, setLoaded] = useState(null); // getCadreAds data
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState("ad");

  useEffect(() => {
    let active = true;
    getCadreAdSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load cadre AD codes page", fallback: "Unable to load the page." });
        setSetup({ canEdit: false, payTables: [], cadres: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const load = async (payTable, cadre) => {
    setLoading(true);
    try {
      const res = await getCadreAds(payTable, cadre);
      if (!res?.status) throw new Error(res?.message || "Unable to load the data.");
      setLoaded(res.data);
    } catch (error) {
      handleError(error, { context: "Load cadre AD codes", fallback: "Unable to load the data." });
    } finally {
      setLoading(false);
    }
  };

  const getData = () => {
    const next = {};
    if (!pick.payTable) next.payTable = "Please select the pay table.";
    if (!pick.cadre) next.cadre = "Please select the cadre.";
    setPickErrors(next);
    if (Object.keys(next).length || loading) return;
    setTab("ad");
    load(pick.payTable, pick.cadre);
  };

  const setPicked = (name, value) => {
    setPick((prev) => ({ ...prev, [name]: value || "" }));
    setPickErrors((prev) => ({ ...prev, [name]: "" }));
    setLoaded(null); // the list shown is of the pair as it was
  };

  const close = () => {
    setPick({ payTable: "", cadre: "" });
    setLoaded(null);
  };

  const pageTitle = entry?.screen.name || "Cadre Ad Code";
  if (setup === null) return <SDLPageLoader />;

  const readOnly = !setup.canEdit;
  const labelOf = (list, code) => list.find((o) => o.value === code)?.label || code;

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
              Cadre Wise Allowance and Deduction
              {loaded && <span className="epp-mst-count">{loaded.rows.length}</span>}
            </h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppChangeLogButton screen="cadre_allw_dedn" disabled={setup.failed} />
              {[
                ["payTable", "Pay Table", setup.payTables],
                ["cadre", "Cadre", setup.cadres],
              ].map(([name, text, options]) => (
                <div className="epp-vnd-picker" key={name}>
                  <SDLReactSelect
                    value={pick[name]}
                    options={options}
                    onChange={(next) => setPicked(name, next)}
                    placeholder={`Select ${text.toLowerCase()} (${options.length})`}
                    isClearable={false}
                    isDisabled={setup.failed}
                    hasError={Boolean(pickErrors[name])}
                  />
                  {pickErrors[name] && <div className="invalid-feedback d-block">{pickErrors[name]}</div>}
                </div>
              ))}
              <SaveButton className="epp-vnd-btn" onClick={getData} isSubmitting={loading} disabled={setup.failed}>
                Get Data
              </SaveButton>
            </div>
          </div>

          <EppTabs
            tabs={[
              { key: "ad", label: "Allowance and Deduction", count: loaded?.rows.length },
              { key: "copy", label: "Copy Pay Table" },
            ]}
            active={tab}
            onChange={setTab}
          >
            <>
              {tab === "copy" && (
                <CadreCopyTab
                  setup={setup}
                  readOnly={readOnly}
                  onCopied={(payTable, cadre) =>
                    loaded?.payTable === payTable && loaded?.cadre === cadre && load(payTable, cadre)
                  }
                />
              )}

              {tab === "ad" && loading && <SDLPageLoader />}

              {/* No pay table + cadre yet: the empty form (Save comes with Get Data). */}
              {tab === "ad" && !loading && !loaded && (
                <>
                  <div className="epp-vnd-note">
                    <i className="ti ti-info-circle" />
                    <span>Select the pay table and cadre, then click Get Data to see and add their AD codes.</span>
                  </div>
                  {!readOnly && (
                    <form className="epp-vnd-inline-form" onSubmit={(event) => event.preventDefault()}>
                      <AdForm values={EMPTY} setField={() => {}} errors={{}} disabled isNew />
                      <div className="epp-vnd-form-actions">
                        <SaveButton onClick={() => {}} disabled />
                        <CancelButton onClick={() => {}} disabled />
                      </div>
                    </form>
                  )}
                </>
              )}

              {tab === "ad" && !loading && loaded && (
                <>
                  <div className="epp-vnd-head">
                    <span className="epp-vnd-code">{labelOf(setup.payTables, loaded.payTable)}</span>
                    <span>
                      Cadre <b>{labelOf(setup.cadres, loaded.cadre)}</b>
                    </span>
                  </div>
                  <VendorRowsTab
                    key={`${loaded.payTable}/${loaded.cadre}`}
                    inline
                    rows={loaded.rows}
                    title="AD Codes"
                    noun="AD Code"
                    columns={COLUMNS}
                    emptyRow={EMPTY}
                    Form={AdForm}
                    formProps={{ available: loaded.available }}
                    validate={validate}
                    describe={(row) => `${row.AD_CODE} (${formatDashDate(row.EFF_DATE)})`}
                    save={(row) => saveCadreAd(loaded.payTable, loaded.cadre, row)}
                    remove={(id) => deleteCadreAd(loaded.payTable, loaded.cadre, id)}
                    recordOf={(data) => data}
                    onChanged={setLoaded}
                    canDeleteRow={(row) => !row.confirmed}
                    deleteNote="The row will be deleted permanently."
                    onCancelNew={close}
                    readOnly={readOnly}
                  />
                </>
              )}
            </>
          </EppTabs>
        </div>
      </div>
    </>
  );
};

export default EppCadreAdCode;
