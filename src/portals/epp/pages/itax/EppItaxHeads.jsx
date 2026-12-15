import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getItaxHeads, saveItaxHead } from "../../services/eppItaxService";
import { FieldError, FieldLabel, SelectField } from "../attendance/AttendanceFields";
import { fieldErrors } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "../adminTran/eppAdminTran.css";

const EMPTY = { TYPE: "A", DESCR: "" };

/*
 * EPP > Admin > Transaction > Income Tax Other Heads (old itax_heads_edit.php). Adds an
 * allowance / deduction head employees can declare on the e-portal IT return, and lists them.
 */
const EppItaxHeads = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { types, rows } | { failed }
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState("");
  const boxRef = useRef(null);

  useEffect(() => {
    let active = true;
    getItaxHeads()
      .then((res) => active && setSetup(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Income Tax Other Heads", fallback: "Unable to load the page." });
        setSetup({ failed: true, types: [], rows: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const set = (key, v) => {
    setValues((p) => ({ ...p, [key]: v }));
    setErrors((p) => ({ ...p, [key]: "" }));
  };

  const save = async () => {
    const e = {};
    if (!values.TYPE) e.TYPE = "Please select the type.";
    if (!values.DESCR.trim()) e.DESCR = "Please enter the description.";
    setErrors(e);
    if (Object.keys(e).length) {
      focusFirstInvalid(boxRef.current);
      return;
    }
    setSaving(true);
    try {
      const res = await saveItaxHead({ TYPE: values.TYPE, DESCR: values.DESCR.trim() });
      const data = ok(res, "Unable to save the head.");
      setSetup((p) => ({ ...p, rows: data.rows }));
      setValues(EMPTY);
      notifySuccess(res.message || "Saved successfully.");
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(boxRef.current);
      } else handleError(error, { context: "Income Tax Other Heads", fallback: "Unable to save the head." });
    } finally {
      setSaving(false);
    }
  };

  const pageTitle = entry?.screen.name || "Income Tax Other Heads";
  if (setup === null) return <SDLPageLoader />;

  const q = search.trim().toLowerCase();
  const shown = setup.rows.filter((r) => !q || `${r.description} ${r.typeName}`.toLowerCase().includes(q));
  const columns = [
    { header: "No", style: { width: "6%" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    { field: "description", header: "Description", sortable: true },
    { field: "typeName", header: "Type", sortable: true, style: { width: "30%" } },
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
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <form
            ref={boxRef}
            noValidate
            className="row g-3 align-items-start"
            onSubmit={(ev) => {
              ev.preventDefault();
              save();
            }}
          >
            <div className="col-xl-3 col-md-4">
              <SelectField label="Type" required value={values.TYPE} options={setup.types} onChange={(v) => set("TYPE", v)} error={errors.TYPE} disabled={saving || setup.failed} placeholder="Please select" />
            </div>
            <div className="col-xl-4 col-md-5">
              <FieldLabel label="Description" required htmlFor="ith-descr" />
              <input
                id="ith-descr"
                type="text"
                maxLength={40}
                className={`form-control${errors.DESCR ? " is-invalid" : ""}`}
                value={values.DESCR}
                onChange={(ev) => set("DESCR", ev.target.value)}
                disabled={saving || setup.failed}
              />
              <FieldError error={errors.DESCR} />
            </div>
            <div className="col-auto d-flex gap-2" style={{ paddingTop: 29 }}>
              <SaveButton type="submit" isSubmitting={saving} disabled={setup.failed} />
              <CancelButton
                onClick={() => {
                  setValues(EMPTY);
                  setErrors({});
                }}
                disabled={saving}
              />
            </div>
          </form>

          <div className="epp-atr-toolbar mt-4 mb-2">
            <h5 className="epp-atr-title">
              Other Heads
              <span className="epp-atr-count">{setup.rows.length}</span>
            </h5>
            <div style={{ minWidth: 260 }}>
              <SDLSearch value={search} onChange={setSearch} placeholder="Search heads..." className="mb-0" />
            </div>
          </div>
          <SDLDataTable data={shown} columns={columns} dataKey="id" rows={25} removableSort emptyMessage={q ? "No head matches the search." : "No heads yet."} />
        </div>
      </div>
    </>
  );
};

export default EppItaxHeads;
