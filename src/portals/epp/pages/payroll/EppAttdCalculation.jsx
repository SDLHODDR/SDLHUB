import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { getAttdCalcOptions, getAttdCalcSetup, processAttdCalc } from "../../services/eppAttdCalcService";
import { EPP_HOME } from "../../menu/eppMenuData";
import VendorGrid from "../vendor/common/VendorGrid";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const EMPTY = { period: "", site: "", grpFrom: "", grpTo: "", empFrom: "", empTo: "", consider: "N" };
const COL = "col-lg-3 col-md-6";

/*
 * EPP > Admin > Payroll Process > Attendance Calculation (old attd_summery.php): pick the month
 * and pay site, optionally a process group range and an employee range, and Process to work out
 * the month's attendance. The group list follows the site; the employee list follows the site
 * and the group range.
 */
const EppAttdCalculation = ({ entry }) => {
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
    getAttdCalcSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (!active) return;
        setSetup(res.data);
        setForm({ ...EMPTY, period: res.data.period || "" });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load attendance calculation", fallback: "Unable to load the page." });
        setSetup({ periods: [], sites: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const loadList = async (kind, params) => {
    const ticket = ++req.current[kind];
    const [setList, setBusy] = kind === "group" ? [setGroups, setLoadingGroups] : [setEmps, setLoadingEmps];
    setList([]);
    if (!params.period || !params.site) return;
    setBusy(true);
    try {
      const res = await getAttdCalcOptions(kind, params);
      if (!res?.status) throw new Error(res?.message || "Unable to load the list.");
      if (ticket === req.current[kind]) setList(res.data.options || []);
    } catch (error) {
      if (ticket === req.current[kind] && !error?.cancelled) {
        handleError(error, { context: "Load attendance calculation list", fallback: "Unable to load the list." });
      }
    } finally {
      if (ticket === req.current[kind]) setBusy(false);
    }
  };

  const setField = (name, value) => {
    const next = { ...form, [name]: value };
    if (name === "period" || name === "site") {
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
    if (!form.period) found.period = "Please select the month.";
    if (!form.site) found.site = "Please select the site code.";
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
    const month = setup.periods.find((p) => p.value === form.period)?.label || form.period;
    const ok = await confirmAction("Calculate attendance?", `${month}, site ${form.site}`, {
      note: "The attendance already calculated for the chosen employees is worked out again.",
    });
    if (!ok) return;
    setProcessing(true);
    try {
      const res = await processAttdCalc(form);
      if (!res?.status) throw new Error(res?.message || "Unable to calculate the attendance.");
      notifySuccess(res.message || "Processed.");
    } catch (error) {
      if (error?.data?.errors) setErrors(error.data.errors);
      handleError(error, { context: "Calculate attendance", fallback: "Unable to calculate the attendance." });
    } finally {
      setProcessing(false);
    }
  };

  const cancel = () => {
    req.current.group++;
    req.current.emp++;
    setForm({ ...EMPTY, period: setup?.period || "" });
    setErrors({});
    setGroups([]);
    setEmps([]);
    setLoadingGroups(false);
    setLoadingEmps(false);
  };

  const pageTitle = entry?.screen.name || "Attendance Calculation";
  if (setup === null) return <SDLPageLoader />;

  const off = setup.failed || processing;
  const noScope = !form.period || !form.site;
  const fields = [
    ["period", "Month", "select", setup.periods, true, COL],
    ["site", "Site Code", "select", setup.sites, true, COL],
    ["grpFrom", "Process Group From", "select", groups, false, COL, { disabled: noScope, loading: loadingGroups }],
    ["grpTo", "Process Group To", "select", groups, false, COL, { disabled: noScope, loading: loadingGroups }],
    ["empFrom", "Employee From", "select", emps, false, COL, { disabled: noScope, loading: loadingEmps }],
    ["empTo", "Employee To", "select", emps, false, COL, { disabled: noScope, loading: loadingEmps }],
    ["consider", "Consider Attendance", "check", null, false, COL],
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
            <h5 className="epp-mst-title">Attendance Calculation</h5>
          </div>

          <VendorGrid
            fields={fields}
            values={form}
            setField={setField}
            errors={errors}
            disabled={off}
            idPrefix="epp-atc"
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

export default EppAttdCalculation;
