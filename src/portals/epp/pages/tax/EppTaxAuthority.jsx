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
import VendorField from "../vendor/common/VendorField";
import {
  getTaxAuthority,
  getTaxAuthorityCctrs,
  getTaxAuthoritySetup,
  saveTaxAuthority,
} from "../../services/eppTaxAuthorityService";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const NEW = "__new__";
const STATUS = { A: ["Active", "bg-success"], N: ["Inactive", "bg-secondary"] };

// [name, label, type (text | number | select), optionsKey, required, col], by section, in the
// old page's order. "cctr" is loaded for the chosen account. number = digits only.
const COL = "col-xl-3 col-md-4 col-sm-6";
const SECTIONS = [
  {
    fields: [
      ["TAUTH_CODE", "Code", "text", null, true, "col-xl-2 col-md-4 col-sm-6"],
      ["TAUTH_NAME", "Name", "text", null, true, "col-xl-4 col-md-8"],
      ["SH_NAME", "Short Name", "text", null, true],
      ["TAUTH_TYPE", "Authority Type", "select", "types", true],
      ["PAY_MODE", "Pay Mode", "select", "payModes"],
      ["CR_TERM", "Credit Term", "select", "creditTerms"],
      ["CREDIT_PRD", "Credit Period", "number"],
    ],
  },
  {
    title: "A/c Information",
    icon: "ti ti-building-bank",
    fields: [
      ["ACCT_CODE_AP", "A/c Payable", "select", "accounts"],
      ["CCTR_CODE_AP", "Cost Center Payable", "select", "cctr"],
      ["CHQ_NAME", "Cheque Name", "text", null, false, "col-xl-6 col-md-8"],
    ],
  },
  {
    title: "Address",
    icon: "ti ti-map-pin",
    fields: [
      ["ADDR1", "Address 1", "text", null, false, "col-xl-6 col-md-8"],
      ["ADDR2", "Address 2", "text", null, false, "col-xl-6 col-md-8"],
      ["CITY", "City", "text"],
      ["PIN", "Pin", "number"],
      ["STATE_CODE", "State", "select", "states"],
      ["COUNT_CODE", "Country", "select", "countries"],
      ["STAN_CODE", "Station", "select", "stations"],
      ["CONT_PERS", "Contact Person", "text"],
    ],
  },
  {
    title: "Bank Details",
    icon: "ti ti-credit-card",
    fields: [
      ["BANK_REF", "Bank Ref", "text", null, false, "col-xl-6 col-md-8"],
      ["AC_NO", "A/c No", "text"],
      ["AC_IFSC_NO", "IFSC Code", "text"],
    ],
  },
];
const ALL_FIELDS = SECTIONS.flatMap((s) => s.fields);
const emptyValues = () => Object.fromEntries(ALL_FIELDS.map(([name]) => [name, ""]));

/*
 * The form of one tax authority (`authority` null = new). The code is typed for a new one and
 * fixed afterwards. Cancel puts back the saved values. onSaved(data) gets
 * { authority, authorities } from the server.
 */
const TaxAuthorityForm = ({ authority, setup, onSaved }) => {
  const initial = useMemo(() => ({ ...emptyValues(), ...(authority?.values || {}) }), [authority]);
  const [values, setValues] = useState(initial);
  const [cctr, setCctr] = useState(() => authority?.cctr || []);
  const [cctrLoading, setCctrLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [cancelKey, setCancelKey] = useState(0);
  const formRef = useRef(null);
  const cctrRequest = useRef(0);
  const sizes = setup.sizes || {};
  const isNew = !authority;

  const loadCctr = (acct) => {
    const ticket = ++cctrRequest.current;
    if (!acct) {
      setCctr([]);
      return;
    }
    setCctrLoading(true);
    getTaxAuthorityCctrs(acct)
      .then((res) => ticket === cctrRequest.current && setCctr(res?.status ? res.data || [] : []))
      .catch((error) => !error?.cancelled && ticket === cctrRequest.current && setCctr([]))
      .finally(() => ticket === cctrRequest.current && setCctrLoading(false));
  };

  const setField = (name, raw) => {
    const type = ALL_FIELDS.find((f) => f[0] === name)?.[2];
    const value = type === "number" ? String(raw).replace(/\D/g, "") : raw;
    setValues((prev) => ({ ...prev, [name]: value, ...(name === "ACCT_CODE_AP" ? { CCTR_CODE_AP: "" } : {}) }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
    if (name === "ACCT_CODE_AP") loadCctr(value);
  };

  const showErrors = (next) => {
    setErrors(next);
    focusFirstInvalid(formRef.current);
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {};
    ALL_FIELDS.forEach(([name, label, type, , required]) => {
      if (required && !String(values[name] || "").trim())
        next[name] = `Please ${type === "select" ? "select" : "enter"} the ${label.toLowerCase()}.`;
    });
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }

    setSaving(true);
    try {
      const res = await saveTaxAuthority(authority?.code || "", values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) showErrors(error.data.errors);
      else handleError(error, { context: "Save tax authority", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const optionsFor = (key) => (key === "cctr" ? cctr : setup.options?.[key] || []);

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      {SECTIONS.map((section, index) => (
        <div className="epp-ct-sec" key={section.title || index}>
          {section.title && (
            <div className="epp-ct-section">
              <i className={section.icon} />
              {section.title}
            </div>
          )}
          <div className="row g-3">
            {section.fields.map(([name, label, type, optionsKey, required, col]) => (
              <div className={col || COL} key={name}>
                <VendorField
                  key={`${name}-${cancelKey}`}
                  idPrefix="epp-tauth"
                  type={type}
                  name={name}
                  label={label}
                  value={values[name]}
                  onChange={setField}
                  options={optionsKey ? optionsFor(optionsKey) : undefined}
                  isLoading={optionsKey === "cctr" && cctrLoading}
                  required={required}
                  error={errors[name]}
                  disabled={saving || (name === "TAUTH_CODE" && !isNew)}
                  maxLength={sizes[name]}
                />
              </div>
            ))}
          </div>
        </div>
      ))}

      <div className="epp-vnd-form-actions">
        <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={!isNew} />
        <CancelButton
          onClick={() => {
            cctrRequest.current += 1;
            setValues(initial);
            setErrors({});
            setCctr(authority?.cctr || []);
            setCctrLoading(false);
            setCancelKey((k) => k + 1);
          }}
          disabled={saving}
        />
      </div>
    </form>
  );
};

/*
 * EPP > System > Tax Master > Tax Authority (old tax_authority.php). Opens on an empty
 * new-authority form; pick an authority from the list to change it.
 */
const EppTaxAuthority = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState(NEW);
  const [result, setResult] = useState({ key: null, data: null }); // the loaded authority

  useEffect(() => {
    let active = true;
    getTaxAuthoritySetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the Tax Authority page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load tax authority page", fallback: "Unable to load the Tax Authority page." });
        setSetup({ authorities: [], options: {}, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const requestKey = selected !== NEW ? selected : null;
  useEffect(() => {
    if (!requestKey) return undefined;
    let active = true;
    getTaxAuthority(requestKey)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the tax authority.");
        if (active) setResult({ key: requestKey, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load tax authority", fallback: "Unable to load the tax authority." });
        setResult({ key: requestKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [requestKey]);

  const authorities = useMemo(
    () => (setup?.authorities || []).map((a) => ({ value: a.code, label: a.label })),
    [setup],
  );

  const handleSaved = ({ authority, authorities: list }) => {
    if (list) setSetup((prev) => ({ ...prev, authorities: list }));
    setResult({ key: authority.code, data: authority });
    setSelected(authority.code);
  };

  const pageTitle = entry?.screen.name || "Tax Authority";
  if (setup === null) return <SDLPageLoader />;

  const isNew = selected === NEW;
  const loading = Boolean(requestKey) && result.key !== requestKey;
  const authority = !isNew && !loading ? result.data : null;
  const status = STATUS[authority?.status] || [authority?.status || "-", "bg-secondary"];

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
            { text: entry?.menu.name || "Tax Master" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{isNew ? "New Tax Authority" : "Tax Authority Details"}</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppChangeLogButton screen="tax_authority" code={isNew ? "" : selected} disabled={setup.failed} />
              <div className="epp-vnd-picker">
                <SDLReactSelect
                  value={isNew ? "" : selected}
                  options={authorities}
                  onChange={(next) => next && next !== selected && setSelected(next)}
                  placeholder={`Select tax authority (${authorities.length})`}
                  isClearable={false}
                  isDisabled={setup.failed}
                />
              </div>
              <EppAddButton onClick={() => setSelected(NEW)} disabled={setup.failed || isNew} />
            </div>
          </div>

          {loading && <SDLPageLoader />}

          {!isNew && !loading && !authority && (
            <div className="text-center text-muted py-5">Unable to load this tax authority.</div>
          )}

          {authority && (
            <div className="epp-vnd-head">
              <span className="epp-vnd-code">
                {authority.code}
                {authority.values?.TAUTH_NAME && <> - {authority.values.TAUTH_NAME}</>}
              </span>
              <Badge text={status[0]} className={status[1]} />
              {authority.changedOn && (
                <span>
                  <i className="ti ti-history" /> Last changed on <b>{authority.changedOn}</b>
                  {authority.changedBy && (
                    <>
                      {" "}
                      by <b>{authority.changedBy}</b>
                    </>
                  )}
                </span>
              )}
            </div>
          )}

          {!setup.failed && (isNew || authority) && (
            <TaxAuthorityForm
              key={isNew ? NEW : `${authority.code}/${authority.changedOn}`}
              authority={isNew ? null : authority}
              setup={setup}
              onSaved={handleSaved}
            />
          )}
        </div>
      </div>
    </>
  );
};

export default EppTaxAuthority;
