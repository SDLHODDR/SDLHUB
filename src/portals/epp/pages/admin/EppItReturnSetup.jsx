import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { getItHeads, getItSetup, saveItLimits, saveItSetup } from "../../services/eppItSetupService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import VendorField from "../vendor/common/VendorField";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const EMPTY = { FY: "", SECTION: "", SUB_SECTION: "", heads: [] };
const COL = "col-xl-3 col-md-6";
const isNum = (v) => /^\d+(\.\d+)?$/.test(String(v).trim());

/*
 * EPP > Admin > Masters > It Return Setup (old it_return_setup.php, BCS_ITAX_SETUP).
 *   form   a financial year + section (and sub section): Save adds the chosen heads (those not
 *          yet set up for the year + section)
 *   list   the set-up heads, filtered by year / search; their limits are typed in the list and
 *          saved together (only the changed ones)
 */
const EppItReturnSetup = ({ entry }) => {
  const [page, setPage] = useState(null); // { canEdit, years, sections, subSections, rows }
  const [values, setValues] = useState(EMPTY);
  const [heads, setHeads] = useState({ key: "", list: [] });
  const [headsLoading, setHeadsLoading] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  // list
  const [fyFilter, setFyFilter] = useState("");
  const [search, setSearch] = useState("");
  const [edits, setEdits] = useState({}); // { id: limit typed }
  const [limitErrors, setLimitErrors] = useState({});
  const [savingLimits, setSavingLimits] = useState(false);

  useEffect(() => {
    let active = true;
    getItSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the IT return setup.");
        if (active) setPage(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load IT return setup", fallback: "Unable to load the IT return setup." });
        setPage({ canEdit: false, years: [], sections: [], subSections: [], rows: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  // Heads of the year + section (reloaded when either changes).
  const headsKey = values.FY && values.SECTION ? `${values.FY}/${values.SECTION}` : "";
  useEffect(() => {
    if (!headsKey) return undefined;
    let active = true;
    setHeadsLoading(true);
    const [fy, section] = [values.FY, values.SECTION];
    getItHeads(fy, section)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the heads.");
        if (active) setHeads({ key: `${fy}/${section}`, list: res.data || [] });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load heads", fallback: "Unable to load the heads." });
        setHeads({ key: `${fy}/${section}`, list: [] });
      })
      .finally(() => active && setHeadsLoading(false));
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [headsKey]);

  const rows = useMemo(() => page?.rows || [], [page]);
  const visibleRows = useMemo(() => {
    const query = search.trim().toLowerCase();
    return rows.filter(
      (r) =>
        (!fyFilter || r.FY === fyFilter) &&
        (!query || [r.FY, r.section, r.SUB_SECTION, r.head].some((v) => String(v).toLowerCase().includes(query))),
    );
  }, [rows, fyFilter, search]);
  const changed = Object.keys(edits).filter((id) => {
    const row = rows.find((r) => r.id === id);
    return row && String(edits[id]).trim() !== String(row.LIMIT);
  });

  const setField = (name, value) => {
    setValues((prev) => ({
      ...prev,
      [name]: value,
      // other year / section: other heads
      ...(name === "FY" || name === "SECTION" ? { heads: [] } : {}),
    }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const reset = () => {
    setValues(EMPTY);
    setErrors({});
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {};
    if (!values.FY) next.FY = "Please select the financial year.";
    if (!values.SECTION) next.SECTION = "Please select the section.";
    if (!values.heads.length) next.heads = "Please select the heads.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveItSetup(values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      setPage((prev) => ({ ...prev, rows: res.data.rows }));
      setFyFilter(values.FY); // show the year just set up
      setSearch("");
      reset();
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: "Save IT return setup", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveLimits = async () => {
    if (savingLimits || !changed.length) return;
    const next = {};
    changed.forEach((id) => {
      const v = String(edits[id]).trim();
      if (v && !isNum(v)) next[id] = "Must be a number.";
    });
    setLimitErrors(next);
    if (Object.keys(next).length) return;
    setSavingLimits(true);
    try {
      const res = await saveItLimits(Object.fromEntries(changed.map((id) => [id, String(edits[id]).trim()])));
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      setPage((prev) => ({ ...prev, rows: res.data.rows }));
      setEdits({});
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setLimitErrors(error.data.errors);
      else handleError(error, { context: "Save limits", fallback: "Unable to save the limits." });
    } finally {
      setSavingLimits(false);
    }
  };

  const pageTitle = entry?.screen.name || "It Return Setup";
  if (page === null) return <SDLPageLoader />;
  const readOnly = !page.canEdit || page.failed;
  const disabled = saving || readOnly;
  const headOptions = headsKey && heads.key === headsKey ? heads.list : [];

  const columns = [
    { header: "FY", field: "FY", style: { width: "90px" } },
    { header: "Section", field: "section", style: { minWidth: "150px" } },
    { header: "Sub Section", field: "SUB_SECTION", style: { minWidth: "180px" } },
    { header: "Head", field: "head", style: { minWidth: "260px" } },
    {
      header: "Limit",
      alignHeader: "right",
      body: (row) => {
        const value = edits[row.id] ?? row.LIMIT;
        const error = limitErrors[row.id];
        return readOnly ? (
          <div className="text-end">{row.LIMIT || "-"}</div>
        ) : (
          <>
            <input
              type="text"
              inputMode="decimal"
              className={`form-control form-control-sm text-end${error ? " is-invalid" : ""}`}
              value={value}
              onChange={(event) => {
                const v = event.target.value;
                setEdits((prev) => ({ ...prev, [row.id]: v }));
                setLimitErrors((prev) => ({ ...prev, [row.id]: "" }));
              }}
              disabled={savingLimits}
              aria-label={`Limit of ${row.head}`}
            />
            {error && <div className="invalid-feedback d-block">{error}</div>}
          </>
        );
      },
      style: { width: "150px" },
    },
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
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">It Return Setup</h5>
          </div>

          {!readOnly && (
            <form
              noValidate
              className="epp-vnd-inline-form"
              onSubmit={(event) => {
                event.preventDefault();
                handleSave();
              }}
            >
              <div className="row g-3">
                <div className={COL}>
                  <VendorField
                    type="select"
                    name="FY"
                    label="Financial Year"
                    value={values.FY}
                    onChange={setField}
                    options={page.years}
                    required
                    error={errors.FY}
                    disabled={disabled}
                    idPrefix="epp-its"
                  />
                </div>
                <div className={COL}>
                  <VendorField
                    type="select"
                    name="SECTION"
                    label="Section"
                    value={values.SECTION}
                    onChange={setField}
                    options={page.sections}
                    required
                    error={errors.SECTION}
                    disabled={disabled}
                    idPrefix="epp-its"
                  />
                </div>
                <div className={COL}>
                  <VendorField
                    type="select"
                    name="SUB_SECTION"
                    label="Sub Section"
                    value={values.SUB_SECTION}
                    onChange={setField}
                    options={page.subSections}
                    error={errors.SUB_SECTION}
                    disabled={disabled}
                    idPrefix="epp-its"
                  />
                </div>
                <div className={COL}>
                  <VendorField
                    type="multi"
                    name="heads"
                    label="Heads"
                    value={values.heads}
                    onChange={setField}
                    options={headOptions}
                    required
                    error={errors.heads}
                    disabled={disabled || !headsKey}
                    isLoading={headsLoading}
                    idPrefix="epp-its"
                  />
                  {!headsKey && <div className="form-text">Select the year and section first.</div>}
                  {headsKey && !headsLoading && heads.key === headsKey && !headOptions.length && (
                    <div className="form-text">Every head is already set up for this year and section.</div>
                  )}
                </div>
              </div>
              <div className="epp-vnd-form-actions">
                <SaveButton type="submit" onClick={undefined} isSubmitting={saving} />
                <CancelButton onClick={reset} disabled={saving} />
              </div>
            </form>
          )}

          <div className="epp-mst-toolbar mt-4">
            <h5 className="epp-mst-title">
              Heads and Limits
              <span className="epp-mst-count">{visibleRows.length}</span>
            </h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppChangeLogButton screen="it_return_setup" />
              <div className="epp-vnd-picker">
                <SDLReactSelect
                  value={fyFilter}
                  options={page.years}
                  onChange={(next) => setFyFilter(next || "")}
                  placeholder="All years"
                />
              </div>
              <SDLSearch value={search} onChange={setSearch} placeholder="Search head..." className="mb-0" />
            </div>
          </div>

          <SDLDataTable
            data={visibleRows}
            columns={columns}
            dataKey="id"
            paginator={visibleRows.length > 50}
            rows={50}
            rowClassName={(row) => (changed.includes(row.id) ? "epp-vnd-editing" : "")}
            tableStyle={{ minWidth: "900px" }}
            emptyMessage={rows.length ? "No head matches the filters." : "No heads set up yet."}
          />

          {!readOnly && rows.length > 0 && (
            <div className="epp-vnd-form-actions mt-3">
              <SaveButton onClick={handleSaveLimits} isSubmitting={savingLimits} disabled={!changed.length}>
                {changed.length ? `Save Limits (${changed.length})` : "Save Limits"}
              </SaveButton>
              <CancelButton
                onClick={() => {
                  setEdits({});
                  setLimitErrors({});
                }}
                disabled={savingLimits || !changed.length}
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppItReturnSetup;
