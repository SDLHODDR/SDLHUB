import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import Badge from "../../../../shared/components/Badge";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppAddButton from "../../components/common/EppAddButton";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import ItemField from "./ItemField";
import { ITEM_STATUS_BADGE, maxLengthOf, requiredMessage, withGroups } from "./itemConfig";
import { getItemCctrs, getItemSeries, getItemSeriesSetup, saveItemSeries } from "../../services/eppItemService";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./eppItem.css";

const NEW = "__new__";
const C3 = "col-xl-3 col-md-4 col-sm-6";

// The series' accounts, as the old page: [account field, label, cost-centre field, label].
const ACCOUNTS = [
  ["ACCT_CODE_AP", "A/c Payable", "CCTR_CODE_AP", "Cost Center Payable"],
  ["ACCT_CODE_IN", "A/c Inventory", "CCTR_CODE_IN", "Cost Center Inventory"],
  ["ACCT_CODE_WP", "A/c WIP", "CCTR_CODE_WP", "Cost Center WIP"],
  ["ACCT_CODE_LOSS", "A/c Loss", "CCTR_CODE_LOSS", "Cost Center Loss"],
  ["ACCT_CODE_TRF", "A/c Stock Transfer", "CCTR_CODE_TRF", "Cost Center Stock Transfer"],
];
const CCTR_OF = Object.fromEntries(ACCOUNTS.map(([acct, , cctr]) => [acct, cctr]));

// Site grid columns: Y / N flags, then locations.
const SITE_FLAGS = [
  ["BOM_ENABLE", "BOM Enable"],
  ["SELLABLE", "Sellable"],
  ["PURCHASABLE", "Purchasable"],
  ["QC_REQD", "QC"],
  ["STK_OPT", "Stock"],
  ["BIN_NO_REQD", "Stock Bin Required"],
];
const SITE_LOCS = [
  ["LOC_CODE_APRV", "Location Approved"],
  ["LOC_CODE_INSP", "Location Inspection"],
  ["LOC_CODE_REJ", "Location Rejection"],
  ["LOC_CODE_WIP", "Location WIP"],
  ["LOC_CODE_LOSS", "Location Loss"],
];
const emptySiteRow = () => ({
  ...Object.fromEntries(SITE_FLAGS.map(([f]) => [f, "N"])),
  ...Object.fromEntries(SITE_LOCS.map(([f]) => [f, ""])),
});

const emptyValues = () => ({
  ITEM_SER: "",
  DESCR: "",
  ...Object.fromEntries(ACCOUNTS.flatMap(([acct, , cctr]) => [[acct, ""], [cctr, ""]])),
});

/*
 * The form of one item series (`series` null = new): code and description, its accounts,
 * then what its items are at each site. One Save keeps all of it.
 */
const ItemSeriesForm = ({ series, setup, onSaved }) => {
  const sites = useMemo(() => withGroups(setup.options?.sites || []), [setup]);
  const initialValues = useMemo(() => ({ ...emptyValues(), ...(series?.values || {}) }), [series]);
  const initialSites = useMemo(
    () => Object.fromEntries(sites.map((s) => [s.code, { ...emptySiteRow(), ...(series?.sites?.[s.code] || {}) }])),
    [series, sites],
  );
  const [values, setValues] = useState(initialValues);
  const [siteRows, setSiteRows] = useState(initialSites);
  const [cctr, setCctr] = useState(() => series?.cctr || {});
  const [cctrLoading, setCctrLoading] = useState({});
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [cancelKey, setCancelKey] = useState(0);
  const formRef = useRef(null);
  const cctrTickets = useRef({});
  const sizes = setup.sizes?.BCS_ITEMSER || {};
  const locations = setup.options?.locations || [];

  const loadCctr = (cctrField, acct) => {
    const ticket = (cctrTickets.current[cctrField] || 0) + 1;
    cctrTickets.current[cctrField] = ticket;
    const mine = () => cctrTickets.current[cctrField] === ticket;
    if (!acct) {
      setCctr((prev) => ({ ...prev, [cctrField]: [] }));
      return;
    }
    setCctrLoading((prev) => ({ ...prev, [cctrField]: true }));
    getItemCctrs(acct)
      .then((res) => mine() && setCctr((prev) => ({ ...prev, [cctrField]: res?.status ? res.data || [] : [] })))
      .catch((error) => !error?.cancelled && mine() && setCctr((prev) => ({ ...prev, [cctrField]: [] })))
      .finally(() => mine() && setCctrLoading((prev) => ({ ...prev, [cctrField]: false })));
  };

  const setField = (name, value) => {
    const cctrField = CCTR_OF[name];
    setValues((prev) => ({ ...prev, [name]: value, ...(cctrField ? { [cctrField]: "" } : {}) }));
    setErrors((prev) => ({ ...prev, [name]: "", ...(cctrField ? { [cctrField]: "" } : {}) }));
    if (cctrField) loadCctr(cctrField, value);
  };

  const setSite = (site, name, value) => {
    setSiteRows((prev) => ({ ...prev, [site]: { ...prev[site], [name]: value } }));
    setErrors((prev) => ({ ...prev, [`${site}.${name}`]: "" }));
  };

  const showErrors = (next) => {
    setErrors(next);
    focusFirstInvalid(formRef.current);
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {};
    if (!values.ITEM_SER.trim()) next.ITEM_SER = requiredMessage("Item Series");
    if (!values.DESCR.trim()) next.DESCR = requiredMessage("Description");
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }
    setSaving(true);
    try {
      const res = await saveItemSeries(series?.code || "", values, siteRows);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) showErrors(error.data.errors);
      else handleError(error, { context: "Save item series", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const field = (name, label, props = {}) => (
    <ItemField
      key={`${name}-${cancelKey}`}
      idPrefix="epp-iser"
      name={name}
      label={label}
      value={values[name]}
      onChange={setField}
      error={errors[name]}
      maxLength={maxLengthOf(sizes, name)}
      {...props}
      disabled={saving || props.disabled}
    />
  );

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      <div className="epp-ct-sec">
        <div className="row g-3">
          <div className="col-xl-2 col-md-4 col-sm-6">
            {field("ITEM_SER", "Item Series", { required: true, disabled: Boolean(series) })}
          </div>
          <div className="col-xl-4 col-md-8">{field("DESCR", "Description", { required: true })}</div>
        </div>
      </div>

      <div className="epp-ct-sec">
        <div className="epp-ct-section">
          <i className="ti ti-building-bank" />
          Accounts
        </div>
        <div className="row g-3">
          {ACCOUNTS.map(([acct, acctLabel, cctrField, cctrLabel]) => [
            <div className={C3} key={acct}>
              {field(acct, acctLabel, { type: "select", options: setup.options?.accounts || [] })}
            </div>,
            <div className={C3} key={cctrField}>
              {field(cctrField, cctrLabel, {
                type: "select",
                options: cctr[cctrField] || [],
                isLoading: Boolean(cctrLoading[cctrField]),
              })}
            </div>,
          ])}
        </div>
      </div>

      <div className="epp-ct-sec">
        <div className="epp-ct-section">
          <i className="ti ti-building-warehouse" />
          Site Item Series
        </div>
        <div className="epp-vnd-note mb-2">
          <i className="ti ti-info-circle" />
          <span>
            What this series' items are at each site, and their default locations. Site Items take these when an item
            is added to a site. A site with nothing ticked or chosen isn't kept.
          </span>
        </div>
        <div className="epp-item-grid-wrap">
          <table className="table table-bordered table-sm epp-item-grid">
            <thead>
              <tr>
                <th>Site</th>
                {SITE_FLAGS.map(([f, label]) => (
                  <th key={f} className="text-center">
                    {label}
                  </th>
                ))}
                {SITE_LOCS.map(([f, label]) => (
                  <th key={f}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sites.flatMap((s) => {
                const row = siteRows[s.code] || emptySiteRow();
                const on = SITE_FLAGS.some(([f]) => row[f] === "Y") || SITE_LOCS.some(([f]) => row[f]);
                const rows = [];
                if (s.firstOfGroup) {
                  rows.push(
                    <tr className="epp-item-group" key={`g-${s.finEntity}`}>
                      <td colSpan={1 + SITE_FLAGS.length + SITE_LOCS.length}>{s.finEntity || "-"}</td>
                    </tr>,
                  );
                }
                rows.push(
                  <tr key={s.code} className={on ? "is-on" : undefined}>
                    <td className="fw-semibold">{s.code}</td>
                    {SITE_FLAGS.map(([f, label]) => (
                      <td key={f} className="text-center">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          checked={row[f] === "Y"}
                          onChange={(event) => setSite(s.code, f, event.target.checked ? "Y" : "N")}
                          disabled={saving}
                          aria-label={`${label} at ${s.code}`}
                        />
                      </td>
                    ))}
                    {SITE_LOCS.map(([f, label]) => {
                      const error = errors[`${s.code}.${f}`];
                      return (
                        <td key={f}>
                          <select
                            className={`form-select form-select-sm epp-item-loc${error ? " is-invalid" : ""}`}
                            value={row[f]}
                            onChange={(event) => setSite(s.code, f, event.target.value)}
                            disabled={saving}
                            aria-label={`${label} at ${s.code}`}
                          >
                            <option value="">-</option>
                            {row[f] && !locations.some((l) => l.value === row[f]) && (
                              <option value={row[f]}>{row[f]}</option>
                            )}
                            {locations.map((l) => (
                              <option key={l.value} value={l.value}>
                                {l.label}
                              </option>
                            ))}
                          </select>
                          {error && <div className="epp-item-err">{error}</div>}
                        </td>
                      );
                    })}
                  </tr>,
                );
                return rows;
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="epp-vnd-form-actions">
        <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={Boolean(series)} />
        <CancelButton
          onClick={() => {
            Object.keys(cctrTickets.current).forEach((k) => (cctrTickets.current[k] += 1));
            setValues(initialValues);
            setSiteRows(initialSites);
            setCctr(series?.cctr || {});
            setCctrLoading({});
            setErrors({});
            setCancelKey((k) => k + 1);
          }}
          disabled={saving}
        />
      </div>
    </form>
  );
};

/*
 * EPP > Item Series (old item_series.php). Opens on an empty new-series form; pick a series
 * to change it.
 */
const EppItemSeries = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState(NEW);
  const [result, setResult] = useState({ key: null, data: null });

  useEffect(() => {
    let active = true;
    getItemSeriesSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the Item Series page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load item series page", fallback: "Unable to load the Item Series page." });
        setSetup({ series: [], options: {}, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const requestKey = selected !== NEW ? selected : null;
  useEffect(() => {
    if (!requestKey) return undefined;
    let active = true;
    getItemSeries(requestKey)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the item series.");
        if (active) setResult({ key: requestKey, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load item series", fallback: "Unable to load the item series." });
        setResult({ key: requestKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [requestKey]);

  const options = useMemo(() => (setup?.series || []).map((s) => ({ value: s.code, label: s.label })), [setup]);

  const pageTitle = entry?.screen.name || "Item Series";
  if (setup === null) return <SDLPageLoader />;

  const isNew = selected === NEW;
  const loading = Boolean(requestKey) && result.key !== requestKey;
  const series = !isNew && !loading ? result.data : null;
  const status = ITEM_STATUS_BADGE[series?.status] || [series?.status || "-", "bg-secondary"];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Inventory" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{isNew ? "New Item Series" : "Item Series Details"}</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppChangeLogButton screen="item_series" code={isNew ? "" : selected} disabled={setup.failed} />
              <div className="epp-vnd-picker">
                <SDLReactSelect
                  value={isNew ? "" : selected}
                  options={options}
                  onChange={(next) => next && next !== selected && setSelected(next)}
                  placeholder={`Select item series (${options.length})`}
                  isClearable={false}
                  isDisabled={setup.failed}
                />
              </div>
              <EppAddButton onClick={() => setSelected(NEW)} disabled={setup.failed || isNew} />
            </div>
          </div>

          {loading && <SDLPageLoader />}

          {!isNew && !loading && !series && (
            <div className="text-center text-muted py-5">Unable to load this item series.</div>
          )}

          {series && (
            <div className="epp-vnd-head">
              <span className="epp-vnd-code">
                {series.code}
                {series.values?.DESCR && <> - {series.values.DESCR}</>}
              </span>
              <Badge text={status[0]} className={status[1]} />
              {series.changedOn && (
                <span>
                  <i className="ti ti-history" /> Last changed on <b>{series.changedOn}</b>
                  {series.changedBy && (
                    <>
                      {" "}
                      by <b>{series.changedBy}</b>
                    </>
                  )}
                </span>
              )}
            </div>
          )}

          {!setup.failed && (isNew || series) && (
            <ItemSeriesForm
              key={isNew ? NEW : `${series.code}/${series.changedOn}`}
              series={isNew ? null : series}
              setup={setup}
              onSaved={({ series: saved, list }) => {
                if (list) setSetup((prev) => ({ ...prev, series: list }));
                setResult({ key: saved.code, data: saved });
                setSelected(saved.code);
              }}
            />
          )}
        </div>
      </div>
    </>
  );
};

export default EppItemSeries;
