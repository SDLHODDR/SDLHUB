import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import {
  generatePayslips,
  getPayslipGenFiles,
  getPayslipGenGroups,
  getPayslipGenSetup,
  openPayslipFile,
  sendPayslipMail,
} from "../../services/eppPayslipGenService";
import { EPP_HOME } from "../../menu/eppMenuData";
import VendorGrid from "../vendor/common/VendorGrid";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const EMPTY = { site: "", period: "", grpFrom: "", grpTo: "" };
const COL = "col-lg-3 col-md-6";
const REQUIRED = {
  site: "Please select the site code.",
  period: "Please select the month.",
  grpFrom: "Please select Group From.",
  grpTo: "Please select Group To.",
};
const SEARCH_FIELDS = ["code", "name", "groupLabel", "file"];

/*
 * EPP > Admin > Payroll Process > Generate Payslip (old payslip_gen.php): pick the site, month
 * and process group range; Generate PDF makes a payslip PDF for each employee whose payroll
 * voucher is made, Get Data lists the month's PDFs, and Send Mail mails each employee not mailed
 * yet their payslip. The group list follows the site and month.
 */
const EppPayslipGenerate = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [groups, setGroups] = useState([]);
  const [loadingGroups, setLoadingGroups] = useState(false);
  const [busy, setBusy] = useState(""); // "get" | "generate" | "mail"
  const [list, setList] = useState(null); // { scope, rows } of the last Get Data / Generate
  const [search, setSearch] = useState("");
  const req = useRef(0);

  const loadGroups = async (values) => {
    const ticket = ++req.current;
    setGroups([]);
    if (!values.site || !values.period) {
      setLoadingGroups(false);
      return;
    }
    setLoadingGroups(true);
    try {
      const res = await getPayslipGenGroups(values.site, values.period);
      if (!res?.status) throw new Error(res?.message || "Unable to load the groups.");
      if (ticket === req.current) setGroups(res.data.options || []);
    } catch (error) {
      if (ticket === req.current && !error?.cancelled) {
        handleError(error, { context: "Load payslip groups", fallback: "Unable to load the groups." });
      }
    } finally {
      if (ticket === req.current) setLoadingGroups(false);
    }
  };

  useEffect(() => {
    let active = true;
    getPayslipGenSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (!active) return;
        setSetup(res.data);
        setForm({ ...EMPTY, period: res.data.period || "" });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load generate payslip", fallback: "Unable to load the page." });
        setSetup({ periods: [], sites: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const setField = (name, value) => {
    const next = { ...form, [name]: value };
    if (name === "site" || name === "period") {
      Object.assign(next, { grpFrom: "", grpTo: "" });
      loadGroups(next);
    }
    setForm(next);
    setErrors((prev) => ({ ...prev, [name]: "" }));
    setList(null); // the list shown is of the selection as it was
  };

  const validate = () => {
    const found = {};
    Object.entries(REQUIRED).forEach(([name, message]) => {
      if (!form[name]) found[name] = message;
    });
    if (form.grpFrom && form.grpTo && form.grpFrom > form.grpTo) found.grpTo = "Group To can't be before Group From.";
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  const run = async (kind, call, context, fallback) => {
    setBusy(kind);
    try {
      const res = await call();
      if (!res?.status) throw new Error(res?.message || fallback);
      return res;
    } catch (error) {
      if (error?.data?.errors) setErrors(error.data.errors);
      handleError(error, { context, fallback });
      return null;
    } finally {
      setBusy("");
    }
  };

  const getData = async () => {
    if (busy || !validate()) return;
    const scope = { ...form };
    const res = await run("get", () => getPayslipGenFiles(scope), "Load payslips", "Unable to load the payslips.");
    if (res) {
      setList({ scope, rows: res.data.rows || [] });
      setSearch("");
    }
  };

  const generate = async () => {
    if (busy || !validate()) return;
    const ok = await confirmAction(
      "Generate payslips?",
      `${form.site}, ${monthLabel}, groups ${form.grpFrom} to ${form.grpTo}`,
      {
        note: "Payslips already generated for these employees are made again.",
      },
    );
    if (!ok) return;
    const scope = { ...form };
    const res = await run(
      "generate",
      () => generatePayslips(scope),
      "Generate payslips",
      "Unable to generate the payslips.",
    );
    if (res) {
      notifySuccess(res.message);
      setList({ scope, rows: res.data.rows || [] });
      setSearch("");
    }
  };

  const sendMail = async () => {
    if (busy || !list) return;
    const ok = await confirmAction(`Mail ${pending} payslip(s)?`, "Each employee gets their payslip by e-mail.", {
      confirmButtonClass: "btn-success",
    });
    if (!ok) return;
    const res = await run("mail", () => sendPayslipMail(list.scope), "Send payslip mails", "Unable to send the mails.");
    if (res) {
      notifySuccess(res.message);
      setList((prev) => ({ ...prev, rows: res.data.rows || [] }));
    }
  };

  const cancel = () => {
    req.current++;
    setForm({ ...EMPTY, period: setup?.period || "" });
    setErrors({});
    setGroups([]);
    setLoadingGroups(false);
    setList(null);
    setSearch("");
  };

  const shown = useMemo(() => {
    const rows = list?.rows || [];
    const q = search.trim().toLowerCase();
    return q
      ? rows.filter((r) =>
          SEARCH_FIELDS.some((f) =>
            String(r[f] || "")
              .toLowerCase()
              .includes(q),
          ),
        )
      : rows;
  }, [list, search]);

  const pageTitle = entry?.screen.name || "Generate Payslip";
  if (setup === null) return <SDLPageLoader />;

  const monthLabel = setup.periods.find((p) => p.value === form.period)?.label || form.period;
  const pending = (list?.rows || []).filter((r) => !r.mailed).length;
  const off = setup.failed || Boolean(busy);
  const groupExtra = { disabled: !form.site || !form.period, loading: loadingGroups };
  const fields = [
    ["site", "Site Code", "select", setup.sites, true, COL],
    ["period", "Month", "select", setup.periods, true, COL],
    ["grpFrom", "Group From", "select", groups, true, COL, groupExtra],
    ["grpTo", "Group To", "select", groups, true, COL, groupExtra],
  ];
  const open = (row) =>
    openPayslipFile(list.scope.period, row.file).catch((error) =>
      handleError(error, { context: "Open payslip", fallback: "Unable to open the payslip." }),
    );
  const columns = [
    { header: "Process Group", field: "groupLabel", style: { minWidth: "200px" } },
    { header: "Code", field: "code", style: { width: "90px" } },
    { header: "Employee Name", field: "name", style: { minWidth: "180px" } },
    {
      header: "File",
      body: (row) => (
        <button type="button" className="btn btn-link p-0 text-start" onClick={() => open(row)}>
          {row.file}
        </button>
      ),
      style: { minWidth: "240px" },
    },
    { header: "Size (KB)", field: "size", style: { width: "100px", textAlign: "right" }, alignHeader: "right" },
    {
      header: "Mail",
      body: (row) =>
        row.mailed ? <Badge text="Sent" className="bg-success" /> : <span className="text-muted">Not sent</span>,
      style: { width: "100px", textAlign: "center" },
      alignHeader: "center",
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
            { text: entry?.menu.name || "Payroll Process" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">Generate Payslip PDF &amp; Send Mail</h5>
          </div>

          <VendorGrid
            fields={fields}
            values={form}
            setField={setField}
            errors={errors}
            disabled={off}
            idPrefix="epp-psg"
          />

          <div className="epp-vnd-form-actions">
            <button type="button" className="btn btn-warning" onClick={getData} disabled={off}>
              {busy === "get" ? "Loading..." : "Get Data"}
            </button>
            <SaveButton onClick={generate} isSubmitting={busy === "generate"} disabled={off}>
              Generate PDF
            </SaveButton>
            <CancelButton onClick={cancel} disabled={Boolean(busy)} />
          </div>

          {busy === "generate" && (
            <div className="text-center text-muted mt-3">Generating the payslips; this can take a few minutes...</div>
          )}

          {list && (
            <div className="mt-4">
              <div className="epp-vnd-sub-toolbar">
                <h6>
                  Payslips
                  <span className="epp-mst-count ms-2">{list.rows.length}</span>
                </h6>
                <SDLSearch value={search} onChange={setSearch} placeholder="Find employee..." className="mb-0" />
              </div>
              <SDLDataTable
                data={shown}
                columns={columns}
                dataKey="code"
                rows={50}
                tableStyle={{ minWidth: "950px" }}
                emptyMessage={search ? "No payslip matches." : "No payslips found. Click Generate PDF to make them."}
              />
              {pending > 0 && (
                <div className="epp-vnd-form-actions flex-column align-items-center">
                  <button type="button" className="btn btn-success" onClick={sendMail} disabled={off || !setup.mailOn}>
                    {busy === "mail" ? "Sending..." : `Send Mail (${pending})`}
                  </button>
                  {!setup.mailOn && (
                    <small className="text-muted">
                      Sending payslip mails from the new EPP isn&apos;t switched on yet.
                    </small>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
};

export default EppPayslipGenerate;
