import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { formatDashDate } from "../../../../shared/utils/formatUtils";
import { getSalVouchOptions, getSalVouchSetup, processSalVouch } from "../../services/eppSalVouchService";
import { EPP_HOME } from "../../menu/eppMenuData";
import VendorGrid from "../vendor/common/VendorGrid";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const EMPTY = {
  site: "",
  procDate: "",
  type: "",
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
  monthFrom: "Please select Period From.",
  monthTo: "Please select Period To.",
};
const TYPE_LABEL = { PAY: "Salary", ARR: "Arrears" };
const COLUMNS = [
  { header: "Voucher No.", field: "tranId", style: { width: "140px" } },
  { header: "Date", body: (row) => formatDashDate(row.date), style: { width: "120px" } },
  { header: "Type", body: (row) => TYPE_LABEL[row.type] || row.type, style: { width: "100px" } },
  { header: "Code", field: "code", style: { width: "100px" } },
  { header: "Employee Name", field: "name" },
];

/*
 * EPP > Admin > Payroll Process > Salary Voucher (old salary_voucher.php): pick the site,
 * processing date, type and period range, optionally a process group range and an employee
 * range, and Create Voucher. Each voucher is sent for authorization; the ones made are listed
 * below. The group and employee lists follow the site and Period To; the employee list also
 * follows the group range.
 */
const EppSalaryVoucher = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [groups, setGroups] = useState([]);
  const [emps, setEmps] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [loadingEmps, setLoadingEmps] = useState(false);
  const [processing, setProcessing] = useState(false);
  const [made, setMade] = useState(null); // vouchers of the last run
  const req = useRef({ group: 0, emp: 0 }); // only the latest answer of each list is used

  const startForm = (data) => ({ ...EMPTY, monthFrom: data?.period || "", monthTo: data?.period || "" });

  useEffect(() => {
    let active = true;
    getSalVouchSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (!active) return;
        setSetup(res.data);
        setForm(startForm(res.data));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load salary voucher", fallback: "Unable to load the page." });
        setSetup({ months: [], sites: [], types: [], failed: true });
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
      const res = await getSalVouchOptions(kind, {
        period: values.monthTo,
        site: values.site,
        grpFrom: values.grpFrom,
        grpTo: values.grpTo,
      });
      if (!res?.status) throw new Error(res?.message || "Unable to load the list.");
      if (ticket === req.current[kind]) setList(res.data.options || []);
    } catch (error) {
      if (ticket === req.current[kind] && !error?.cancelled) {
        handleError(error, { context: "Load salary voucher list", fallback: "Unable to load the list." });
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
      found.monthTo = "Period To can't be before Period From.";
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

  const handleCreate = async () => {
    if (processing || !validate()) return;
    const label = (list, value) => list.find((o) => o.value === value)?.label || value;
    const ok = await confirmAction(
      `Create ${label(setup.types, form.type).toLowerCase()} vouchers?`,
      `${label(setup.months, form.monthFrom)} to ${label(setup.months, form.monthTo)}, site ${form.site}`,
      { note: "The payroll of the chosen employees is confirmed and each voucher is sent for authorization." },
    );
    if (!ok) return;
    setProcessing(true);
    try {
      const res = await processSalVouch(form);
      if (!res?.status) throw new Error(res?.message || "Unable to create the vouchers.");
      notifySuccess(res.message || "Created.");
      setMade(res.data.vouchers || []);
    } catch (error) {
      if (error?.data?.errors) setErrors(error.data.errors);
      handleError(error, { context: "Create salary vouchers", fallback: "Unable to create the vouchers." });
    } finally {
      setProcessing(false);
    }
  };

  const cancel = () => {
    req.current.group++;
    req.current.emp++;
    setForm(startForm(setup));
    setErrors({});
    setGroups([]);
    setEmps([]);
    setLoadingGroups(false);
    setLoadingEmps(false);
    setMade(null);
  };

  const pageTitle = entry?.screen.name || "Salary Voucher";
  if (setup === null) return <SDLPageLoader />;

  const noScope = !form.site || !form.monthTo;
  const groupExtra = { disabled: noScope, loading: loadingGroups };
  const empExtra = { disabled: noScope, loading: loadingEmps };
  const fields = [
    ["site", "Site Code", "select", setup.sites, true, COL],
    ["procDate", "Processing Date", "date", null, true, COL],
    ["type", "Type", "select", setup.types, true, COL],
    ["monthFrom", "Period From", "select", setup.months, true, COL],
    ["monthTo", "Period To", "select", setup.months, true, COL],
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
            <h5 className="epp-mst-title">Salary Voucher</h5>
          </div>

          <VendorGrid
            fields={fields}
            values={form}
            setField={setField}
            errors={errors}
            disabled={setup.failed || processing}
            idPrefix="epp-svc"
          />

          <div className="epp-vnd-form-actions">
            <SaveButton onClick={handleCreate} isSubmitting={processing} disabled={setup.failed}>
              Create Voucher
            </SaveButton>
            <CancelButton onClick={cancel} disabled={processing} />
          </div>

          {made && (
            <div className="mt-4">
              <div className="epp-vnd-sub-toolbar">
                <h6>
                  Vouchers created
                  <span className="epp-mst-count ms-2">{made.length}</span>
                </h6>
              </div>
              <SDLDataTable
                data={made}
                columns={COLUMNS}
                dataKey="tranId"
                rows={25}
                tableStyle={{ minWidth: "700px" }}
                emptyMessage="No vouchers were created for this selection."
              />
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppSalaryVoucher;
