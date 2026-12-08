import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { getSalCalcOptions, getSalCalcSetup, processSalCalc } from "../../services/eppSalCalcService";
import { EPP_HOME } from "../../menu/eppMenuData";
import VendorGrid from "../vendor/common/VendorGrid";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const EMPTY = {
  site: "",
  procDate: "",
  type: "",
  arrearMonth: "",
  monthFrom: "",
  monthTo: "",
  grpFrom: "",
  grpTo: "",
  empFrom: "",
  empTo: "",
};
const COL = "col-lg-3 col-md-6";
const REQUIRED = {
  site: "Please select the site code.",
  procDate: "Please enter the processing date.",
  type: "Please select the type.",
  monthFrom: "Please select Month From.",
  monthTo: "Please select Month To.",
};

/*
 * EPP > Admin > Payroll Process > Salary Calculation (old salary_cal.php): pick the site,
 * processing date, type and month range, optionally a process group range, an employee range and
 * the month arrears are taken in, and Process to queue the calculation; it runs in the
 * background and is ready in a few minutes. The group and employee lists follow the site and
 * Month To; the employee list also follows the group range.
 */
const EppSalaryCalculation = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [groups, setGroups] = useState([]);
  const [emps, setEmps] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [loadingEmps, setLoadingEmps] = useState(false);
  const [processing, setProcessing] = useState(false);
  const req = useRef({ group: 0, emp: 0 }); // only the latest answer of each list is used

  useEffect(() => {
    let active = true;
    getSalCalcSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load salary calculation", fallback: "Unable to load the page." });
        setSetup({ months: [], arrearMonths: [], sites: [], types: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const loadList = async (kind, values) => {
    const ticket = ++req.current[kind];
    const [setList, setBusy] = kind === "group" ? [setGroups, setLoadingGroups] : [setEmps, setLoadingEmps];
    setList([]);
    if (!values.site || !values.monthTo) {
      setBusy(false);
      return;
    }
    setBusy(true);
    try {
      const res = await getSalCalcOptions(kind, {
        period: values.monthTo,
        site: values.site,
        grpFrom: values.grpFrom,
        grpTo: values.grpTo,
      });
      if (!res?.status) throw new Error(res?.message || "Unable to load the list.");
      if (ticket === req.current[kind]) setList(res.data.options || []);
    } catch (error) {
      if (ticket === req.current[kind] && !error?.cancelled) {
        handleError(error, { context: "Load salary calculation list", fallback: "Unable to load the list." });
      }
    } finally {
      if (ticket === req.current[kind]) setBusy(false);
    }
  };

  const setField = (name, value) => {
    const next = { ...form, [name]: value };
    if (name === "site" || name === "monthTo") {
      Object.assign(next, { grpFrom: "", grpTo: "", empFrom: "", empTo: "" });
      loadList("group", next);
      loadList("emp", next);
    } else if (name === "grpFrom" || name === "grpTo") {
      Object.assign(next, { empFrom: "", empTo: "" });
      loadList("emp", next);
    }
    setForm(next);
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const validate = () => {
    const found = {};
    Object.entries(REQUIRED).forEach(([name, message]) => {
      if (!form[name]) found[name] = message;
    });
    if (form.monthFrom && form.monthTo && form.monthFrom > form.monthTo) {
      found.monthTo = "Month To can't be before Month From.";
    }
    if (form.grpFrom && form.grpTo && form.grpFrom > form.grpTo) {
      found.grpTo = "Process Group To can't be before Process Group From.";
    }
    if (form.empFrom && form.empTo && form.empFrom > form.empTo) {
      found.empTo = "Employee To can't be before Employee From.";
    }
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  const handleProcess = async () => {
    if (processing || !validate()) return;
    const label = (list, value) => list.find((o) => o.value === value)?.label || value;
    const ok = await confirmAction(
      `Calculate ${label(setup.types, form.type).toLowerCase()}?`,
      `${label(setup.months, form.monthFrom)} to ${label(setup.months, form.monthTo)}, site ${form.site}`,
      { note: "It runs in the background; the results are ready in a few minutes." },
    );
    if (!ok) return;
    setProcessing(true);
    try {
      const res = await processSalCalc(form);
      if (!res?.status) throw new Error(res?.message || "Unable to queue the salary calculation.");
      notifySuccess(res.message || "Queued.");
    } catch (error) {
      if (error?.data?.errors) setErrors(error.data.errors);
      handleError(error, { context: "Calculate salary", fallback: "Unable to queue the salary calculation." });
    } finally {
      setProcessing(false);
    }
  };

  const cancel = () => {
    req.current.group++;
    req.current.emp++;
    setForm(EMPTY);
    setErrors({});
    setGroups([]);
    setEmps([]);
    setLoadingGroups(false);
    setLoadingEmps(false);
  };

  const pageTitle = entry?.screen.name || "Salary Calculation";
  if (setup === null) return <SDLPageLoader />;

  const noScope = !form.site || !form.monthTo;
  const groupExtra = { disabled: noScope, loading: loadingGroups };
  const empExtra = { disabled: noScope, loading: loadingEmps };
  const fields = [
    ["site", "Site Code", "select", setup.sites, true, COL],
    ["procDate", "Processing Date", "date", null, true, COL],
    ["type", "Type", "select", setup.types, true, COL],
    ["arrearMonth", "Arrears Considered In Period", "select", setup.arrearMonths, false, COL],
    ["monthFrom", "Month From", "select", setup.months, true, COL],
    ["monthTo", "Month To", "select", setup.months, true, COL],
    ["grpFrom", "Process Group From", "select", groups, false, COL, groupExtra],
    ["grpTo", "Process Group To", "select", groups, false, COL, groupExtra],
    ["empFrom", "Employee From", "select", emps, false, COL, empExtra],
    ["empTo", "Employee To", "select", emps, false, COL, empExtra],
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
            { text: entry?.menu.name || "Payroll Process" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">Salary Calculation</h5>
          </div>

          <VendorGrid
            fields={fields}
            values={form}
            setField={setField}
            errors={errors}
            disabled={setup.failed || processing}
            idPrefix="epp-slc"
          />

          <div className="epp-vnd-form-actions">
            <SaveButton onClick={handleProcess} isSubmitting={processing} disabled={setup.failed}>
              Process
            </SaveButton>
            <CancelButton onClick={cancel} disabled={processing} />
          </div>
        </div>
      </div>
    </>
  );
};

export default EppSalaryCalculation;
