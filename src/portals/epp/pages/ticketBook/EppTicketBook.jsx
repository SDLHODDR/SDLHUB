import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import Badge from "../../../../shared/components/Badge";
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import {
  deleteTicketDoc,
  getTicket,
  getTicketBookSetup,
  getTicketList,
  openTicketDoc,
  saveTicket,
  sendTicketConf,
} from "../../services/eppTicketService";
import { DateField, FieldError, SelectField } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import { CreatableField, TextField, TimeField } from "./ticketBookFields";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./eppTicketBook.css";

const TABS = [
  { key: "form", label: "Book" },
  { key: "list", label: "List" },
];
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
const emptyTicket = () => ({
  BOOK_DATE: today(),
  PERSON: "",
  EVENT_ID: "1",
  SUPP_CODE: "",
  TRVL_MODE: "F",
  TRVL_LOC_FROM: "",
  TRVL_LOC: "",
  TRVL_DESC: "",
  TRVL_DATE: today(),
  TRVL_DPAR: "",
  TRVL_ARVL: "",
  ARVL_TIME: "",
  TRVL_TFNO: "",
  TRVL_CLASS: "",
  TRVL_PNR: "",
  REMARKS: "",
  PERS_BOOK: "N",
  TRVL_CANCEL: "N",
  TRVL_NOTUSE: "N",
});
const REQUIRED = {
  BOOK_DATE: "Please select the date.",
  PERSON: "Please select the person.",
  EVENT_ID: "Please select the event.",
  SUPP_CODE: "Please select the supplier.",
  TRVL_MODE: "Please select the mode.",
  TRVL_LOC_FROM: "Please enter travelling from.",
  TRVL_LOC: "Please enter travelling to.",
  TRVL_DESC: "Please select the transportation name.",
  TRVL_DATE: "Please select the date of travelling.",
  TRVL_TFNO: "Please enter the train / flight number.",
  TRVL_CLASS: "Please select the class.",
  TRVL_PNR: "Please enter the PNR.",
};
const MAX_FILE = 2 * 1024 * 1024;
const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";

const validate = (v, files) => {
  const e = {};
  Object.entries(REQUIRED).forEach(([k, msg]) => {
    if (!String(v[k] ?? "").trim()) e[k] = msg;
  });
  if (v.ARVL_TIME && !v.TRVL_ARVL) e.TRVL_ARVL = "Please select the date of arrival for the arrival time.";
  if (files.some((f) => f.size > MAX_FILE)) e.DOC_PATH = "A file must not be larger than 2 MB.";
  return e;
};

/** A new option for a creatable list (value = label, in capitals). */
const newOption = (text, prefix = "") => {
  const label = String(text || "")
    .trim()
    .replace(/\s+/g, " ")
    .toUpperCase();
  return label ? { value: `${prefix}${label}`, label } : null;
};

const withOption = (options, value, label = value) =>
  value && !options.some((o) => o.value === value) ? [{ value, label }, ...options] : options;

/*
 * EPP > Admin > Transaction > Ticket Booking (old ticket_book.php): tickets booked for
 * employees and others, of the chosen EPP site.
 *   Book  add a ticket, or change the one opened from the list (Cancel = a new one). Person,
 *         transportation name and class can also be typed in. Documents (tickets) can be added
 *         several at a time. A saved ticket can be marked "Cancel Booking", or "Not in Use"
 *         while no supplier bill has it.
 *   List  tickets travelling between two dates (this month at first), by person / supplier:
 *         red = cancelled, blue = cancelled with a credit note; the envelope mails the booking
 *         confirmation with the documents (green once sent).
 */
const EppTicketBook = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [tab, setTab] = useState("form");
  const [record, setRecord] = useState(null); // the open ticket, null = new
  const [values, setValues] = useState(emptyTicket);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [opening, setOpening] = useState(false);
  const [added, setAdded] = useState({ persons: [], descs: [], classes: [] });
  const [filters, setFilters] = useState({ from: "", to: "", person: "", supp: "" });
  const [listErrors, setListErrors] = useState({});
  const [rows, setRows] = useState(null);
  const [listLoading, setListLoading] = useState(false);
  const [mailing, setMailing] = useState("");
  const [search, setSearch] = useState("");
  const formRef = useRef(null);
  const fileRef = useRef(null);
  const listSeq = useRef(0);

  const loadList = async (f) => {
    const mine = ++listSeq.current;
    setListLoading(true);
    try {
      const res = ok(await getTicketList(f), "Unable to load the tickets.");
      if (mine === listSeq.current) setRows(res);
    } catch (error) {
      if (mine !== listSeq.current) return;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setListErrors(fe);
      else handleError(error, { context: "Ticket list", fallback: "Unable to load the tickets." });
    } finally {
      if (mine === listSeq.current) setListLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    getTicketBookSetup()
      .then((res) => {
        if (!active) return;
        const data = ok(res, "Unable to load the ticket booking page.");
        setSetup(data);
        const f = { from: data.monthFrom, to: data.monthTo, person: "", supp: "" };
        setFilters(f);
        loadList(f);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Ticket Booking", fallback: "Unable to load the ticket booking page." });
        setSetup({ failed: true, options: {}, listOptions: {} });
      });
    return () => {
      active = false;
    };
  }, []);

  const clearFiles = () => {
    setFiles([]);
    if (fileRef.current) fileRef.current.value = "";
  };

  const show = (ticket) => {
    setRecord(ticket);
    setValues(ticket ? { ...emptyTicket(), ...ticket.values } : emptyTicket());
    setErrors({});
    clearFiles();
  };

  const openTicket = async (code) => {
    setTab("form");
    setOpening(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
    try {
      show(ok(await getTicket(code), "Unable to load the ticket."));
    } catch (error) {
      handleError(error, { context: "Open ticket", fallback: "Unable to load the ticket." });
    } finally {
      setOpening(false);
    }
  };

  const setField = (name, value) => {
    setValues((p) => {
      const next = { ...p, [name]: value };
      // As the old page: the arrival date follows the travelling date.
      if (name === "TRVL_DATE") next.TRVL_ARVL = value;
      if (name === "TRVL_NOTUSE" && value === "Y") next.TRVL_CANCEL = "Y";
      return next;
    });
    setErrors((p) => ({ ...p, [name]: "", ...(name === "TRVL_DATE" ? { TRVL_ARVL: "" } : {}) }));
  };

  const addOption = (list, name, prefix = "") => (text) => {
    const opt = newOption(text, prefix);
    if (!opt) return null;
    setAdded((p) => ({ ...p, [list]: p[list].some((o) => o.value === opt.value) ? p[list] : [opt, ...p[list]] }));
    setField(name, opt.value);
    return opt;
  };

  const handleSave = async () => {
    if (saving) return;
    const next = validate(values, files);
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setSaving(true);
    try {
      const res = await saveTicket(record?.code || "", values, files);
      const saved = ok(res, "Unable to save the ticket.");
      notifySuccess(res.message || "Saved.");
      show(saved);
      if (filters.from && filters.to) loadList(filters);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        setTimeout(() => focusFirstInvalid(formRef.current));
      } else handleError(error, { context: "Save ticket", fallback: "Unable to save the ticket." });
    } finally {
      setSaving(false);
    }
  };

  const removeDoc = async (doc) => {
    const yes = await confirmAction("Delete this document?", `${doc.name} - you won't be able to revert this.`);
    if (!yes) return;
    try {
      const res = await deleteTicketDoc(doc.id);
      const data = ok(res, "Unable to delete the document.");
      notifySuccess(res.message);
      setRecord((p) => (p ? { ...p, docs: data.docs } : p));
      if (filters.from && filters.to) loadList(filters);
    } catch (error) {
      handleError(error, { context: "Delete document", fallback: "Unable to delete the document." });
    }
  };

  const openDoc = (id) =>
    openTicketDoc(id).catch((error) => handleError(error, { context: "Open document", fallback: "Unable to open the document." }));

  const getData = () => {
    const e = {};
    if (!filters.from) e.from = "Please select the from date.";
    if (!filters.to) e.to = "Please select the to date.";
    else if (filters.from && filters.to < filters.from) e.to = "The to date can't be before the from date.";
    setListErrors(e);
    if (Object.keys(e).length) return;
    setSearch("");
    loadList(filters);
  };

  const mailConf = async (row) => {
    const yes = await confirmAction(
      "Send the booking confirmation?",
      `${row.person}: ${row.from} to ${row.to}, PNR ${row.pnr}. The ticket documents are attached.`,
    );
    if (!yes) return;
    setMailing(row.code);
    try {
      const res = await sendTicketConf(row.code);
      ok(res, "Mail send failed.");
      notifySuccess(res.message || "Mail sent successfully.");
      setRows((p) => p.map((r) => (r.code === row.code ? { ...r, mailed: true } : r)));
    } catch (error) {
      handleError(error, { context: "Booking confirmation", fallback: "Mail send failed." });
    } finally {
      setMailing("");
    }
  };

  const pageTitle = entry?.screen.name || "Ticket Booking";
  if (setup === null) return <SDLPageLoader />;

  const o = setup.options || {};
  const lo = setup.listOptions || {};
  const busy = saving || opening || setup.failed;
  const persons = withOption(
    [...added.persons, ...(o.persons || [])],
    values.PERSON,
    record?.personName || values.PERSON.replace(/^[EN]:/, ""),
  );
  const descs = withOption([...added.descs, ...(o.descs || [])], values.TRVL_DESC);
  const classes = withOption([...added.classes, ...(o.classes || [])], values.TRVL_CLASS);
  const suppliers = withOption(o.suppliers || [], values.SUPP_CODE);
  const col = "col-xl-3 col-md-4 col-sm-6";

  const q = search.trim().toLowerCase();
  const shown = (rows || []).filter(
    (r) =>
      !q ||
      [r.person, r.tfno, r.from, r.to, r.desc, r.pnr, r.remarks, r.invVoucher, r.cnNote, r.invRef, r.cnRef].some((v) =>
        String(v || "").toLowerCase().includes(q),
      ),
  );

  const statusCell = (r) => {
    const parts = [];
    if (r.invRef) parts.push(<Badge key="i" text={`Invoiced (${r.invRef})`} className="bg-success" />);
    if (r.cnRef) parts.push(<Badge key="c" text={`Credit Note (${r.cnRef})`} className="bg-info" />);
    if (!parts.length) {
      if (r.status === "X") parts.push(<Badge key="x" text="Not in Use" className="bg-secondary" />);
      else if (r.cancelled) parts.push(<Badge key="y" text="Cancelled" className="bg-danger" />);
      else parts.push(<Badge key="a" text="Booked" className="bg-primary" />);
    }
    return <div className="d-flex flex-column gap-1 align-items-start">{parts}</div>;
  };

  const columns = [
    { field: "travelIso", header: "Date of Travelling", sortable: true, style: { width: "10%" }, body: (r) => r.travelDate },
    { field: "person", header: "Person", sortable: true, className: "fw-semibold" },
    { field: "tfno", header: "Train / Flight No", style: { width: "8%" } },
    { header: "Location", style: { width: "12%" }, body: (r) => `${r.from} To ${r.to}` },
    { field: "desc", header: "Transportation Name", style: { width: "11%" } },
    { field: "pnr", header: "PNR", style: { width: "7%" } },
    { field: "remarks", header: "Remark", style: { width: "11%" } },
    { header: "Status", style: { width: "12%" }, body: statusCell },
    {
      header: "Voucher",
      style: { width: "11%" },
      body: (r) => (
        <>
          {r.invVoucher && <div>{`${r.invVoucher} : (${r.invAmt})`}</div>}
          {r.cnNote && <div>{`${r.cnNote} : (${r.cnAmt})`}</div>}
        </>
      ),
    },
    {
      header: "Mail",
      style: { width: "50px" },
      className: "text-center",
      body: (r) => (
        <button
          type="button"
          className={`epp-tkt-icon-btn ${r.mailed ? "text-success" : "text-danger"}`}
          title={
            !setup.mailOn
              ? "Sending ticket mails from the new EPP isn't switched on yet"
              : r.mailed
                ? "Confirmation sent - send again"
                : "Send booking confirmation"
          }
          onClick={() => mailConf(r)}
          disabled={!setup.mailOn || Boolean(mailing)}
        >
          {mailing === r.code ? (
            <span className="spinner-border spinner-border-sm" />
          ) : (
            <i className={`ti ${r.mailed ? "ti-mail-opened" : "ti-mail"}`} />
          )}
        </button>
      ),
    },
    {
      header: "Docs",
      style: { width: "60px" },
      className: "text-center",
      body: (r) =>
        r.docs.map((id) => (
          <button key={id} type="button" className="epp-tkt-icon-btn text-primary" title="Open document" onClick={() => openDoc(id)}>
            <i className="ti ti-download" />
          </button>
        )),
    },
    {
      header: "Edit",
      style: { width: "55px" },
      className: "text-center",
      body: (r) => <EditButton ariaLabel="Edit" onClick={() => openTicket(r.code)} disabled={busy} />,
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
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <SDLTabsComponent tabs={TABS} selectedTab={tab} onTabChange={setTab}>
            {tab === "form" && opening && <SDLPageLoader />}
            {tab === "form" && !opening && (
              <form
                ref={formRef}
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  handleSave();
                }}
              >
                {record && (
                  <div className="epp-vnd-note mb-3 d-flex gap-2 align-items-center">
                    <i className="ti ti-edit" />
                    <span>
                      Changing the ticket of <b>{record.personName}</b>
                      {record.changedOn && ` (last changed on ${record.changedOn}${record.changedBy ? ` by ${record.changedBy}` : ""})`}.
                      Cancel to book a new ticket.
                    </span>
                  </div>
                )}
                <div className="row g-3">
                  <div className={col}>
                    <DateField label="Date" required value={values.BOOK_DATE} onChange={(v) => setField("BOOK_DATE", v)} error={errors.BOOK_DATE} disabled={busy} />
                  </div>
                  <div className={col}>
                    <CreatableField
                      label="Person"
                      required
                      value={values.PERSON}
                      options={persons}
                      onChange={(v) => setField("PERSON", v)}
                      onAdd={addOption("persons", "PERSON", "N:")}
                      error={errors.PERSON}
                      disabled={busy}
                    />
                  </div>
                  <div className={col}>
                    <SelectField label="Event" required value={values.EVENT_ID} options={o.events || []} onChange={(v) => setField("EVENT_ID", v)} error={errors.EVENT_ID} disabled={busy} />
                  </div>
                  <div className={col}>
                    <SelectField label="Supplier" required value={values.SUPP_CODE} options={suppliers} onChange={(v) => setField("SUPP_CODE", v)} error={errors.SUPP_CODE} disabled={busy} />
                  </div>
                  <div className={col}>
                    <SelectField label="Mode" required value={values.TRVL_MODE} options={o.modes || []} onChange={(v) => setField("TRVL_MODE", v)} error={errors.TRVL_MODE} disabled={busy} />
                  </div>
                  <div className={col}>
                    <TextField id="tkt-from" label="Travelling From" required value={values.TRVL_LOC_FROM} onChange={(v) => setField("TRVL_LOC_FROM", v)} error={errors.TRVL_LOC_FROM} disabled={busy} maxLength={100} />
                  </div>
                  <div className={col}>
                    <TextField id="tkt-to" label="Travelling To" required value={values.TRVL_LOC} onChange={(v) => setField("TRVL_LOC", v)} error={errors.TRVL_LOC} disabled={busy} maxLength={100} />
                  </div>
                  <div className={col}>
                    <CreatableField
                      label="Transportation Name"
                      required
                      value={values.TRVL_DESC}
                      options={descs}
                      onChange={(v) => setField("TRVL_DESC", v)}
                      onAdd={addOption("descs", "TRVL_DESC")}
                      error={errors.TRVL_DESC}
                      disabled={busy}
                    />
                  </div>
                  <div className="col-xl-2 col-md-4 col-sm-6">
                    <DateField label="Date of Travelling" required value={values.TRVL_DATE} onChange={(v) => setField("TRVL_DATE", v)} error={errors.TRVL_DATE} disabled={busy} />
                  </div>
                  <div className="col-xl-1 col-md-2 col-sm-6">
                    <TimeField id="tkt-dpar" label="Time" value={values.TRVL_DPAR} onChange={(v) => setField("TRVL_DPAR", v)} error={errors.TRVL_DPAR} disabled={busy} />
                  </div>
                  <div className="col-xl-2 col-md-4 col-sm-6">
                    <DateField label="Date of Arrival" value={values.TRVL_ARVL} onChange={(v) => setField("TRVL_ARVL", v)} error={errors.TRVL_ARVL} disabled={busy} />
                  </div>
                  <div className="col-xl-1 col-md-2 col-sm-6">
                    <TimeField id="tkt-arvl" label="Time" value={values.ARVL_TIME} onChange={(v) => setField("ARVL_TIME", v)} error={errors.ARVL_TIME} disabled={busy} />
                  </div>
                  <div className={col}>
                    <TextField id="tkt-tfno" label="Train / Flight Number" required value={values.TRVL_TFNO} onChange={(v) => setField("TRVL_TFNO", v)} error={errors.TRVL_TFNO} disabled={busy} maxLength={50} />
                  </div>
                  <div className={col}>
                    <CreatableField
                      label="Class"
                      required
                      value={values.TRVL_CLASS}
                      options={classes}
                      onChange={(v) => setField("TRVL_CLASS", v)}
                      onAdd={addOption("classes", "TRVL_CLASS")}
                      error={errors.TRVL_CLASS}
                      disabled={busy}
                    />
                  </div>
                  <div className={col}>
                    <TextField id="tkt-pnr" label="PNR" required value={values.TRVL_PNR} onChange={(v) => setField("TRVL_PNR", v)} error={errors.TRVL_PNR} disabled={busy} maxLength={50} />
                  </div>
                  <div className="col-xl-6 col-md-8">
                    <TextField id="tkt-rem" label="Remarks" value={values.REMARKS} onChange={(v) => setField("REMARKS", v)} error={errors.REMARKS} disabled={busy} maxLength={100} />
                  </div>
                  <div className="col-xl-6 col-md-12">
                    <div className="epp-tkt-checks">
                      {[
                        ["PERS_BOOK", "Personal Booking", true],
                        ["TRVL_CANCEL", "Cancel Booking", Boolean(record)],
                        ["TRVL_NOTUSE", "Not in Use", Boolean(record) && !record.billed],
                      ]
                        .filter(([, , shownField]) => shownField)
                        .map(([name, label]) => (
                          <div className="form-check" key={name}>
                            <input
                              id={`tkt-${name}`}
                              type="checkbox"
                              className="form-check-input"
                              checked={values[name] === "Y"}
                              onChange={(event) => setField(name, event.target.checked ? "Y" : "N")}
                              disabled={busy}
                            />
                            <label className="form-check-label" htmlFor={`tkt-${name}`}>
                              {label}
                            </label>
                          </div>
                        ))}
                    </div>
                  </div>
                  <div className="col-xl-6 col-md-8">
                    <label className="form-label" htmlFor="tkt-docs">
                      Documents
                    </label>
                    <input
                      id="tkt-docs"
                      ref={fileRef}
                      type="file"
                      multiple
                      accept={DOC_ACCEPT}
                      className={`form-control${errors.DOC_PATH ? " is-invalid" : ""}`}
                      onChange={(event) => {
                        setFiles(Array.from(event.target.files || []));
                        setErrors((p) => ({ ...p, DOC_PATH: "" }));
                      }}
                      disabled={busy}
                    />
                    {errors.DOC_PATH ? (
                      <FieldError error={errors.DOC_PATH} />
                    ) : (
                      <div className="form-text">One or more files: PDF, Word, Excel, JPG or PNG, up to 2 MB each.</div>
                    )}
                    {record?.docs?.length > 0 && (
                      <div className="epp-tkt-docs">
                        {record.docs.map((d) => (
                          <span className="epp-tkt-doc" key={d.id}>
                            <button type="button" className="open" onClick={() => openDoc(d.id)} title="Open">
                              <i className="ti ti-download me-1" />
                              {d.name}
                            </button>
                            <button type="button" className="del" onClick={() => removeDoc(d)} title="Delete" disabled={busy}>
                              <i className="ti ti-trash" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
                <div className="epp-tkt-btns">
                  <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={Boolean(record)} disabled={opening || setup.failed} />
                  <CancelButton onClick={() => show(null)} disabled={saving} />
                </div>
              </form>
            )}

            {tab === "list" && (
              <>
                <div className="row g-3 align-items-end">
                  <div className="col-xl-2 col-md-3 col-sm-6">
                    <DateField label="From Date" required value={filters.from} onChange={(v) => { setFilters((p) => ({ ...p, from: v })); setListErrors((p) => ({ ...p, from: "" })); }} error={listErrors.from} />
                  </div>
                  <div className="col-xl-2 col-md-3 col-sm-6">
                    <DateField label="To Date" required value={filters.to} onChange={(v) => { setFilters((p) => ({ ...p, to: v })); setListErrors((p) => ({ ...p, to: "" })); }} error={listErrors.to} />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <SelectField label="Person" value={filters.person} options={lo.persons || []} onChange={(v) => setFilters((p) => ({ ...p, person: v }))} clearable placeholder="All" />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <SelectField label="Supplier" value={filters.supp} options={lo.suppliers || []} onChange={(v) => setFilters((p) => ({ ...p, supp: v }))} clearable placeholder="All" />
                  </div>
                  <div className="col-auto">
                    <SaveButton onClick={getData} isSubmitting={listLoading} disabled={setup.failed}>
                      Get Data
                    </SaveButton>
                  </div>
                </div>
                <div className="epp-tkt-legend">
                  <span>
                    <b>{rows?.length || 0}</b> ticket(s)
                    {filters.from && filters.to && ` travelling ${showDate(filters.from)} to ${showDate(filters.to)}`}
                  </span>
                  <span>
                    <span className="dot" style={{ background: "#d63939" }} />
                    Cancelled
                  </span>
                  <span>
                    <span className="dot" style={{ background: "#1e90ff" }} />
                    Cancelled, credit note made
                  </span>
                  <span className="ms-auto" style={{ minWidth: 260 }}>
                    <SDLSearch value={search} onChange={setSearch} placeholder="Search tickets..." className="mb-0" />
                  </span>
                </div>
                <SDLDataTable
                  data={shown}
                  columns={columns}
                  dataKey="code"
                  loading={listLoading}
                  rows={25}
                  removableSort
                  rowClassName={(r) => (r.cancelled ? (r.cnRef ? "epp-tkt-credit" : "epp-tkt-cancel") : "")}
                  className="epp-tkt-dt"
                  tableStyle={{ minWidth: "1250px" }}
                  emptyMessage={q ? "No ticket matches the search." : "No tickets."}
                />
              </>
            )}
          </SDLTabsComponent>
        </div>
      </div>
    </>
  );
};

export default EppTicketBook;
