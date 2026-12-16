import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";
import { deleteHolidayRule, getHolidayRuleSetup, saveHolidayRule } from "../../services/eppHolidayRuleService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import VendorField from "../vendor/common/VendorField";
import VendorRowsTab from "../vendor/common/VendorRowsTab";
import HolidayRuleEditor from "./holiday/HolidayRuleEditor";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./holiday/eppHoliday.css";

const thisYear = () => String(new Date().getFullYear());
const emptyRow = () => ({ HOL_YEAR: thisYear(), groups: [], DESCR: "" });
const plain = (html) => {
  const doc = new DOMParser().parseFromString(html || "", "text/html");
  return (doc.body.textContent || "").trim();
};

/* Year, group(s) (several when adding: a rule each; one when changing) and the instructions. */
const RuleForm = ({ values, setField, errors, disabled, isNew, row, years, groups }) => {
  const yearOptions =
    row && !years.some((y) => y.value === row.HOL_YEAR)
      ? [...years, { value: row.HOL_YEAR, label: row.HOL_YEAR }]
      : years;
  return (
    <div className="row g-3">
      <div className="col-xl-3 col-md-4">
        <VendorField
          type="select"
          name="HOL_YEAR"
          label="Holiday Year"
          value={values.HOL_YEAR}
          onChange={setField}
          options={yearOptions}
          required
          error={errors.HOL_YEAR}
          disabled={disabled}
          idPrefix="epp-hrl"
        />
      </div>
      <div className="col-xl-6 col-md-8">
        {isNew ? (
          <VendorField
            type="multi"
            name="groups"
            label="Holiday Group"
            value={values.groups}
            onChange={setField}
            options={groups}
            required
            error={errors.groups}
            disabled={disabled}
            idPrefix="epp-hrl"
          />
        ) : (
          <VendorField
            type="select"
            name="groups"
            label="Holiday Group"
            value={values.groups[0] || ""}
            onChange={(name, value) => setField(name, value ? [value] : [])}
            options={groups}
            required
            error={errors.groups}
            disabled={disabled}
            idPrefix="epp-hrl"
          />
        )}
      </div>
      <div className="col-xl-9">
        <label className="form-label">
          Instructions<b className="text-danger ms-1">*</b>
        </label>
        <HolidayRuleEditor
          value={values.DESCR}
          onChange={(html) => setField("DESCR", html)}
          disabled={disabled}
          hasError={Boolean(errors.DESCR)}
        />
        {errors.DESCR && <div className="invalid-feedback d-block">{errors.DESCR}</div>}
      </div>
    </div>
  );
};

const validate = (values) => {
  const errors = {};
  if (!values.HOL_YEAR) errors.HOL_YEAR = "Please select the holiday year.";
  if (!values.groups?.length) errors.groups = "Please select the holiday group.";
  if (!plain(values.DESCR)) errors.DESCR = "Please add the instructions.";
  return errors;
};

const COLUMNS = [
  { header: "Holiday Year", field: "HOL_YEAR", style: { width: "110px" } },
  {
    header: "Holiday Group",
    body: (row) => (
      <>
        <b>{row.HOL_GRP}</b>
        {row.groupName && <div className="text-muted small">{row.groupName}</div>}
      </>
    ),
    style: { width: "240px" },
  },
  {
    header: "Instructions",
    body: (row) => (
      <div className="epp-hrl-text" title={row.text}>
        {row.text || <span className="text-muted">-</span>}
      </div>
    ),
  },
];

/*
 * EPP > Admin > Masters > Holiday Rules (old holiday.php, BCS_HOLIDAYS_INSTR): a holiday group's
 * instructions for a year, shown in ePortal's Holiday Rules. Opens on the empty form; Edit fills
 * it from the list below (Cancel goes back to adding).
 */
const EppHolidayRules = ({ entry }) => {
  const [page, setPage] = useState(null); // { canEdit, years, groups, rules }

  useEffect(() => {
    let active = true;
    getHolidayRuleSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the holiday rules.");
        if (active) setPage(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load holiday rules", fallback: "Unable to load the holiday rules." });
        setPage({ canEdit: false, years: [], groups: [], rules: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const pageTitle = entry?.screen.name || "Holiday Rules";
  if (page === null) return <SDLPageLoader />;

  // Edit: the row's single group as the form's list.
  const rows = page.rules.map((r) => ({ ...r, groups: [r.HOL_GRP] }));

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
              Holiday Maintenance
              <span className="epp-mst-count">{page.rules.length}</span>
            </h5>
            <div className="epp-mst-actions">
              <EppChangeLogButton screen="holiday" />
            </div>
          </div>

          <VendorRowsTab
            inline
            rows={rows}
            title="Holiday Rules"
            noun="Rule"
            columns={COLUMNS}
            emptyRow={emptyRow()}
            Form={RuleForm}
            formProps={{ years: page.years, groups: page.groups }}
            validate={validate}
            describe={(row) => `${row.HOL_YEAR} - ${row.HOL_GRP}`}
            save={saveHolidayRule}
            remove={deleteHolidayRule}
            recordOf={(data) => data}
            onChanged={(data) => setPage((prev) => ({ ...prev, rules: data.rules }))}
            deleteNote="The rule is deleted permanently (ePortal stops showing it)."
            readOnly={!page.canEdit || page.failed}
          />
        </div>
      </div>
    </>
  );
};

export default EppHolidayRules;
