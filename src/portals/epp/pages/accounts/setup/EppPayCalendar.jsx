import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import SDLTabsComponent from "../../../../hrms/components/tabs/SDLTabsComponent";
import EppModal from "../../../components/common/EppModal";
import EppAddButton from "../../../components/common/EppAddButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { deletePayCal, getPayCal, getPayCalLog, getPayCals, openPayCalDoc, savePayCal } from "../../../services/eppAcctSetupService";
import { ok } from "../../outward/outwardUtils";
import { formatMoney } from "../../../utils/eppFormat";
import { optLabel, requireFields, useCoaForm } from "../chart/coaUtils";
import PayCalTask from "./PayCalTask";
import SetupHeader from "./SetupHeader";
import { isoText, pickable, todayIso, useEppContextVersion } from "./setupUtils";
import "../accounts.css";

const TABS = [
  { key: "data", label: "Data" },
  { key: "list", label: "List" },
];
const STATUS = { A: ["Active", "bg-success"], N: ["Inactive", "bg-secondary"] };
const ITEM_BADGE = { O: "bg-warning", P: "bg-info", C: "bg-success" };

const blank = (site) => ({
  TITLE: "",
  SITE_CODE: site || "",
  DESCR: "",
  TASK_TYPE: "I",
  GROUP_ID: "",
  FREQ: "D",
  PRD_MNTH: "",
  DUE_DT: todayIso(),
  REMINDER: "",
  TASK_FROM_EMP: "",
  TASK_TO_EMP: "",
  VIEWERS: [],
  STATUS: "A",
});

/** The entry form; `entry` null = new. */
const EntryForm = ({ entry, site, options, sizes, onSaved, onCancel }) => {
  const [f, bindForm] = useCoaForm(
    entry ? entry.values : blank(site),
    (v) => ({
      ...requireFields(v, {
        TITLE: "Please enter the title.",
        SITE_CODE: "Please select the site.",
        DESCR: "Please enter the description.",
        TASK_TYPE: "Please select the type.",
        GROUP_ID: "Please select the category.",
        FREQ: "Please select the frequency.",
        DUE_DT: "Please select the due date.",
        REMINDER: "Please enter the reminder days.",
        TASK_FROM_EMP: "Please select the task from employee.",
        TASK_TO_EMP: "Please select the task to employee.",
        STATUS: "Please select the status.",
        ...(v.FREQ === "P" ? { PRD_MNTH: "Please enter the number of months." } : {}),
      }),
      ...(v.REMINDER && !/^\d{1,2}$/.test(String(v.REMINDER).trim()) ? { REMINDER: "Reminder days must be a whole number up to 99." } : {}),
      ...(v.FREQ === "P" && v.PRD_MNTH && !/^[1-9]\d{0,2}$/.test(String(v.PRD_MNTH).trim())
        ? { PRD_MNTH: "Number of months must be a whole number from 1 to 999." }
        : {}),
    }),
    "Save statutory calendar",
  );
  const v = f.values;
  const employees = (current) => pickable(options.employees, current);

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => savePayCal(entry?.id || "", values), onSaved);
      }}
    >
      <VendorGrid
        idPrefix="epp-pcal"
        fields={[
          ["TITLE", "Title", "text", null, true, "col-lg-3 col-md-6"],
          ["SITE_CODE", "Site Code", "select", options.sites, true, "col-lg-3 col-md-6"],
          ["DESCR", "Description", "text", null, true, "col-lg-6"],
          ["TASK_TYPE", "Type", "select", options.types, true, "col-lg-3 col-md-6"],
          ["GROUP_ID", "Category", "select", options.groups, true, "col-lg-3 col-md-6"],
          ["FREQ", "Frequency", "select", options.freqs, true, "col-lg-3 col-md-6"],
          ...(v.FREQ === "P" ? [["PRD_MNTH", "No of Month", "number", null, true, "col-lg-3 col-md-6"]] : []),
          ["DUE_DT", "Due Date", "date", null, true, "col-lg-3 col-md-6"],
          ["REMINDER", "Reminder Days", "number", null, true, "col-lg-3 col-md-6"],
          ["TASK_FROM_EMP", "Task From", "select", employees(v.TASK_FROM_EMP), true, "col-lg-3 col-md-6"],
          ["TASK_TO_EMP", "Task To", "select", employees(v.TASK_TO_EMP), true, "col-lg-3 col-md-6"],
          ["VIEWERS", "Task Viewer", "multi", employees(v.VIEWERS), false, "col-lg-6"],
          ["STATUS", "Status", "select", options.statuses, true, "col-lg-3 col-md-6"],
        ]}
        values={v}
        setField={f.setField}
        errors={f.errors}
        disabled={f.saving}
        sizes={{ TITLE: sizes.TITLE || 50, DESCR: sizes.DESCR || 500, PRD_MNTH: 3, REMINDER: 2 }}
      />
      <p className="text-muted small mt-2 mb-0">
        From the reminder days before the due date, the daily job raises a task for the "Task To" employee and moves the due date on by the
        frequency.
      </p>
      <div className="d-flex gap-2 justify-content-center mt-3">
        <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(entry)} />
        <CancelButton onClick={onCancel} disabled={f.saving} />
      </div>
    </form>
  );
};

/** An entry's due items (old "Payment Log"). */
const LogModal = ({ entry, onClose }) => {
  const [log, setLog] = useState(null);
  useEffect(() => {
    let active = true;
    getPayCalLog(entry.id)
      .then((res) => active && setLog(ok(res, "Unable to load the log.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Payment log", fallback: "Unable to load the log." });
        setLog({ items: [] });
      });
    return () => {
      active = false;
    };
  }, [entry.id]);

  return (
    <EppModal title="Payment Log" subtitle={entry.title} size="xl" onClose={onClose} footer={<CancelButton onClick={onClose}>Close</CancelButton>}>
      {log === null ? (
        <SDLPageLoader />
      ) : (
        <SDLDataTable
          data={log.items}
          dataKey="id"
          columns={[
            { field: "due", header: "Due Date", style: { width: "120px" }, body: (r) => isoText(r.due) },
            { field: "refNo", header: "Reference No", body: (r) => r.refNo || "-" },
            { field: "refDate", header: "Reference Date", style: { width: "130px" }, body: (r) => isoText(r.refDate) || "-" },
            { field: "amount", header: "Amount", alignHeader: "right", style: { width: "120px", textAlign: "right" }, body: (r) => (r.amount !== "" ? formatMoney(r.amount) : "-") },
            { field: "remarks", header: "Remarks", body: (r) => r.remarks || "-" },
            { field: "payNo", header: "Payment", body: (r) => (r.payNo ? `${r.payNo}${r.payDate ? ` (${isoText(r.payDate)})` : ""}` : "-") },
            { field: "status", header: "Status", body: (r) => <Badge text={r.statusText} className={ITEM_BADGE[r.status] || "bg-secondary"} /> },
            {
              header: "Document",
              style: { width: "100px" },
              body: (r) =>
                r.hasDoc ? (
                  <button
                    type="button"
                    className="btn btn-link p-0"
                    onClick={() => openPayCalDoc(r.id).catch((error) => handleError(error, { context: "Document", fallback: "Unable to open the document." }))}
                  >
                    View
                  </button>
                ) : (
                  "-"
                ),
            },
          ]}
          tableStyle={{ minWidth: "1000px" }}
          emptyMessage="No due items yet. The daily job adds them from the reminder days before the due date."
        />
      )}
    </EppModal>
  );
};

/*
 * EPP > Accounts > Transaction Setup > Statutory Calendar (old pay_calendar.php): what falls due,
 * how often, and who is told. Data: add or change an entry; List: the entries the user raises,
 * does, made or views. Opened from its task, it shows the due item and the form to close it.
 */
const EppPayCalendar = ({ entry, task, onTaskChange }) => {
  const version = useEppContextVersion();
  const [data, setData] = useState({ version: -1, value: null }); // { company, site, list, options, sizes }
  const [tab, setTab] = useState("data");
  const [openId, setOpenId] = useState("");
  const [open, setOpen] = useState(null); // { entry, options } of openId
  const [search, setSearch] = useState("");
  const [logOf, setLogOf] = useState(null);
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    if (task) return undefined;
    let active = true;
    getPayCals()
      .then((res) => active && setData({ version, value: ok(res, "Unable to load the statutory calendar.") }))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Statutory Calendar", fallback: "Unable to load the statutory calendar." });
        setData({ version, value: { company: "", site: "", list: [], options: {}, sizes: {}, failed: true } });
      });
    return () => {
      active = false;
    };
  }, [task, version]);

  useEffect(() => {
    if (task || !openId) return undefined;
    let active = true;
    getPayCal(openId)
      .then((res) => active && setOpen(ok(res, "Unable to load the entry.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Statutory Calendar", fallback: "Unable to load the entry." });
        setOpenId("");
      });
    return () => {
      active = false;
    };
  }, [task, openId]);

  if (task) {
    return (
      <>
        <SetupHeader entry={entry} title="Statutory Calendar" />
        <PayCalTask task={task} onTaskChange={onTaskChange} />
      </>
    );
  }
  if (data.version !== version || !data.value) return <SDLPageLoader />;
  const d = data.value;
  const shownEntry = openId && open?.entry.id === openId ? open : null;

  const startNew = () => {
    setOpenId("");
    setOpen(null);
    setTab("data");
  };
  const edit = (row) => {
    setOpenId(row.id);
    setTab("data");
  };
  const remove = async (row) => {
    if (!(await confirmAction("Delete this entry?", row.title, { confirmButtonClass: "btn-danger" }))) return;
    setBusyId(row.id);
    try {
      const res = await deletePayCal(row.id);
      const saved = ok(res, "Unable to delete.");
      setData((prev) => ({ ...prev, value: { ...prev.value, list: saved.list } }));
      if (openId === row.id) startNew();
      notifySuccess(res.message || "Deleted.");
    } catch (error) {
      handleError(error, { context: "Delete entry", fallback: "Unable to delete." });
    } finally {
      setBusyId(null);
    }
  };

  const q = search.trim().toLowerCase();
  const list = q
    ? d.list.filter((r) => [r.site, r.title, r.descr, r.group].join(" ").toLowerCase().includes(q))
    : d.list;
  const opts = d.options || {};

  const columns = [
    { field: "group", header: "Category", sortable: true, body: (r) => r.group || "-" },
    { field: "site", header: "Site", sortable: true, style: { width: "90px" } },
    { field: "type", header: "Type", sortable: true, style: { width: "110px" }, body: (r) => optLabel(opts.types, r.type) },
    { field: "title", header: "Title", sortable: true },
    { field: "descr", header: "Description" },
    { field: "freq", header: "Frequency", style: { width: "120px" }, body: (r) => optLabel(opts.freqs, r.freq) },
    { field: "due", header: "Due Date", sortable: true, style: { width: "120px" }, body: (r) => isoText(r.due) },
    { field: "reminder", header: "Reminder Days", style: { width: "100px" } },
    {
      field: "status",
      header: "Status",
      style: { width: "100px" },
      body: (r) => <Badge text={STATUS[r.status]?.[0] || r.status || "-"} className={STATUS[r.status]?.[1] || "bg-secondary"} />,
    },
    {
      header: "Action",
      style: { width: "150px" },
      body: (r) => (
        <div className="d-flex align-items-center gap-2">
          <SDLActionButtons
            row={r}
            align="start"
            actions={[
              { key: "edit", label: "Change this entry", onClick: edit, disabled: () => busyId !== null },
              {
                key: "delete",
                label: "Delete this entry",
                onClick: remove,
                show: (row) => row.items === 0,
                loading: (row) => busyId === row.id,
                disabled: () => busyId !== null,
              },
            ]}
          />
          <button type="button" className="btn btn-sm btn-outline-secondary" title="Payment log" aria-label="Payment log" onClick={() => setLogOf(r)}>
            <i className="ti ti-list-details" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <>
      <SetupHeader entry={entry} title="Statutory Calendar" />
      <div className="card">
        <div className="card-body">
          <SDLTabsComponent tabs={TABS} selectedTab={tab} onTabChange={setTab}>
            {tab === "data" ? (
              <>
                <div className="epp-ts-toolbar">
                  <h5 className="mb-0">{openId ? "Entry Details" : "New Entry"}</h5>
                  {openId && <EppAddButton onClick={startNew}>New</EppAddButton>}
                </div>
                {openId && !shownEntry ? (
                  <SDLPageLoader />
                ) : (
                  <EntryForm
                    key={shownEntry ? `${shownEntry.entry.id}/${JSON.stringify(shownEntry.entry.values)}` : `new/${d.site}`}
                    entry={shownEntry?.entry || null}
                    site={d.site}
                    options={shownEntry ? { ...opts, employees: shownEntry.options.employees } : opts}
                    sizes={d.sizes?.BCS_PAY_CALENDAR || {}}
                    onSaved={(saved) => {
                      setData((prev) => ({ ...prev, value: { ...prev.value, list: saved.list } }));
                      setOpen({ entry: saved.entry, options: shownEntry?.options || { employees: opts.employees } });
                      setOpenId(saved.id);
                    }}
                    onCancel={startNew}
                  />
                )}
              </>
            ) : (
              <>
                <div className="epp-ts-toolbar">
                  <h5 className="mb-0">Entries ({d.list.length})</h5>
                  <div className="epp-ts-toolbar-actions">
                    <SDLSearch value={search} onChange={setSearch} placeholder="Search title, site, category..." className="mb-0" />
                    <EppAddButton onClick={startNew} disabled={d.failed} />
                  </div>
                </div>
                <SDLDataTable
                  data={list}
                  columns={columns}
                  dataKey="id"
                  tableStyle={{ minWidth: "1200px" }}
                  emptyMessage={q ? "No entries match the search." : "No entries yet."}
                />
              </>
            )}
          </SDLTabsComponent>
        </div>
      </div>
      {logOf && <LogModal entry={logOf} onClose={() => setLogOf(null)} />}
    </>
  );
};

export default EppPayCalendar;
