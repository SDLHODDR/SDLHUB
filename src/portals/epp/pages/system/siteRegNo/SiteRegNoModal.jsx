import { useMemo, useState } from "react";
import SDLInput from "../../../../../shared/components/form/SDLInput";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import { saveSiteRegNo } from "../../../services/eppSiteRegNoService";
import EppModal from "../../../components/common/EppModal";

const DISPLAY = [
  { value: "Y", label: "Yes" },
  { value: "N", label: "No" },
];
const DATES = [
  ["regDate", "Registration Date"],
  ["validUpto", "Valid Upto"],
  ["renewDate", "Renewal Date"],
  ["renewApplied", "Renewal Applied On"],
];

/*
 * Add / edit popup for one site registration. `row` is the registration being changed, or
 * null to add (`siteCode` then preselects the site the list is filtered to). Site and
 * reference code are set when adding only (with the company they form the record's key).
 * onSaved(pageData) gets the reloaded list from the server.
 */
const SiteRegNoModal = ({ row, siteCode, page, onClose, onSaved }) => {
  const isNew = !row;
  const [values, setValues] = useState(() => ({
    siteCode: row?.siteCode ?? siteCode ?? "",
    refCode: row?.refCode ?? "",
    regNo: row?.regNo ?? "",
    usage: row?.usage ?? "",
    regDate: row?.regDate ?? "",
    validUpto: row?.validUpto ?? "",
    renewDate: row?.renewDate ?? "",
    renewApplied: row?.renewApplied ?? "",
    display: row?.display ?? "",
  }));
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  const site = page.sites.find((s) => s.value === values.siteCode);
  // New: active sites only; reference codes the site doesn't have yet (under its company).
  const siteOptions = useMemo(() => (isNew ? page.sites.filter((s) => s.active) : page.sites), [isNew, page.sites]);
  const refOptions = useMemo(() => {
    if (!isNew) return page.refCodes;
    const taken = new Set(
      page.rows.filter((r) => r.siteCode === values.siteCode && r.finEntity === site?.finEntity).map((r) => r.refCode),
    );
    return page.refCodes.filter((o) => !taken.has(o.value));
  }, [isNew, page, values.siteCode, site]);

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value, ...(name === "siteCode" ? { refCode: "" } : {}) }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {};
    if (isNew && !values.siteCode) next.siteCode = "Please select the site.";
    if (isNew && !values.refCode) next.refCode = "Please select the reference code.";
    if (!values.regNo.trim()) next.regNo = "Please enter the registration no.";
    if (!values.display) next.display = "Please select whether to display it.";
    if (values.regDate && values.validUpto && values.validUpto < values.regDate)
      next.validUpto = "Valid upto can't be before the registration date.";
    setErrors(next);
    if (Object.keys(next).length) return;

    setSaving(true);
    try {
      const res = await saveSiteRegNo({ id: row?.id || "", ...values });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved successfully.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save site registration", fallback: "Unable to save." });
      setSaving(false);
    }
  };

  const select = (name, label, options, { required, disabled, clearable } = {}) => (
    <>
      <label className="form-label">
        {label}
        {required && <span className="text-danger ms-1">*</span>}
      </label>
      <SDLReactSelect
        value={values[name]}
        options={options}
        onChange={(next) => setField(name, next || "")}
        isClearable={Boolean(clearable)}
        isDisabled={saving || disabled}
        hasError={Boolean(errors[name])}
      />
      {errors[name] && <div className="invalid-feedback d-block">{errors[name]}</div>}
    </>
  );

  return (
    <EppModal
      title={isNew ? "Add Registration" : "Edit Registration"}
      subtitle={isNew ? undefined : `${row.siteCode} - ${row.refCode}`}
      size="lg"
      busy={saving}
      onClose={onClose}
      onSubmit={handleSave}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={saving} />
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      <div className="row g-3">
        <div className="col-md-6">
          {select("siteCode", "Site", siteOptions, { required: isNew, disabled: !isNew })}
          {(site || row) && (
            <div className="epp-srn-company">
              Company: <b>{row?.finEntity || site?.finEntity || "-"}</b>
            </div>
          )}
        </div>
        <div className="col-md-6">
          {select("refCode", "Reference Code", refOptions, { required: isNew, disabled: !isNew || !values.siteCode })}
        </div>
        <div className="col-md-6">
          <SDLInput
            id="epp-srn-regno"
            label="Registration No."
            required
            value={values.regNo}
            onChange={(event) => setField("regNo", event.target.value)}
            maxLength={page.sizes?.REG_NO || undefined}
            error={errors.regNo}
            disabled={saving}
            autoComplete="off"
            className="epp-ct-upper"
          />
        </div>
        <div className="col-md-3 col-6">{select("display", "Display", DISPLAY, { required: true })}</div>
        {DATES.map(([name, label]) => (
          <div className="col-md-3 col-6" key={name}>
            <label className="form-label">{label}</label>
            <SDLCalendar
              value={isoToDate(values[name])}
              onChange={(date) => setField(name, date ? toISODate(date) : "")}
              minDate={name === "validUpto" ? isoToDate(values.regDate) || undefined : undefined}
              allowAllDates
              showHolidays={false}
              disabled={saving}
              inputClassName={errors[name] ? "is-invalid" : ""}
            />
            {errors[name] && <div className="invalid-feedback d-block">{errors[name]}</div>}
          </div>
        ))}
        <div className="col-12">
          <label className="form-label" htmlFor="epp-srn-usage">
            Usage Description
          </label>
          <textarea
            id="epp-srn-usage"
            className={`form-control epp-srn-usage epp-ct-upper${errors.usage ? " is-invalid" : ""}`}
            rows={3}
            value={values.usage}
            onChange={(event) => setField("usage", event.target.value)}
            maxLength={page.sizes?.USAGE_DESC || undefined}
            disabled={saving}
          />
          {errors.usage && <div className="invalid-feedback d-block">{errors.usage}</div>}
        </div>
      </div>
    </EppModal>
  );
};

export default SiteRegNoModal;
