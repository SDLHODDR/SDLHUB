import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../shared/components/buttons/DeleteButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import {
  confirmAction,
  notifySuccess,
  notifyWarning,
} from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import EppFilePicker from "../../components/common/EppFilePicker";
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import { EPP_HOME } from "../../menu/eppMenuData";
import {
  deleteOutward,
  deleteOutwardDoc,
  getOutwardList,
  getOutwardOptions,
  getOutwardRefs,
  openOutwardDocument,
  saveOutward,
} from "../../services/eppOutwardService";
import {
  DateField,
  FieldError,
  FieldLabel,
  SelectField,
} from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import OutwardReceipts from "./OutwardReceipts";
import { TextField } from "./outwardFields";
import { ok, statusLabel, withValue } from "./outwardUtils";
import "../../components/common/eppPickerLayout.css";
import "./eppOutward.css";

const TABS = [
  { key: "form", label: "Outward" },
  { key: "receipt", label: "Receipt" },
  { key: "list", label: "List" },
];
const MAX = {
  to: 100,
  place: 100,
  subject: 500,
  remarks: 500,
  receiptNo: 50,
  dlvDescr: 100,
};
const AMOUNT_MAX = 99999999.99;
const blankForm = (today) => ({
  id: "",
  date: today,
  docRef: "",
  mode: "",
  dept: "",
  fromEmp: "",
  fromName: "",
  to: "",
  place: "",
  thru: "",
  subject: "",
  remarks: "",
  receiptNo: "",
  amount: "0.00",
  dlvStatus: "P",
  dlvDescr: "",
  docs: [],
});

/*
 * EPP > Admin > Transaction > Outward (old outward.php). Outward tab: record a letter / courier
 * sent (date, reference no from Outward Reference, mode, department, employee, to whom, place,
 * through, subject, remark) with documents and its receipt / delivery details; choosing a
 * reference no fills in what it was made with. Receipt tab: delivery status and receipt numbers
 * of the couriers of a period. List tab: the outwards of a period (of the EPP site), searchable,
 * with Edit / Delete. Required fields have a red *, errors show under the field.
 */
const EppOutward = ({ entry }) => {
  const [options, setOptions] = useState(null);
  const [tab, setTab] = useState("form");
  const [form, setForm] = useState(null);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [refOpts, setRefOpts] = useState([]);
  const [refLoading, setRefLoading] = useState(false);
  const [filter, setFilter] = useState({ from: "", to: "", emp: "" });
  const [filterErrors, setFilterErrors] = useState({});
  const [list, setList] = useState(null); // { from, to, emp, rows }
  const [listLoading, setListLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState("");
  const formRef = useRef(null);
  const listRef = useRef(null);
  const refTimer = useRef(null);
  const refSeq = useRef(0);

  useEffect(() => {
    let active = true;
    getOutwardOptions()
      .then((res) => {
        const data = ok(res, "Unable to load the outward form.");
        if (!active) return;
        setOptions(data);
        setForm(blankForm(data.today));
        setFilter({ from: data.today, to: data.today, emp: "" });
        getOutwardRefs("")
          .then((r) => {
            if (active && refSeq.current === 0)
              setRefOpts(ok(r, "Unable to load the reference numbers.").refs);
          })
          .catch((error) => {
            if (active && !error?.cancelled)
              handleError(error, {
                context: "Reference numbers",
                fallback: "Unable to load the reference numbers.",
              });
          });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, {
          context: "Load outward",
          fallback: "Unable to load the outward form.",
        });
        setOptions(
          (prev) =>
            prev || {
              failed: true,
              modes: [],
              thrus: [],
              depts: [],
              emps: [],
              statuses: [],
              today: "",
            },
        );
      });
    return () => {
      active = false;
      clearTimeout(refTimer.current);
    };
  }, []);

  /* Reference no: searched on the server as the user types (a year has thousands). */
  const searchRefs = (text) => {
    clearTimeout(refTimer.current);
    const mine = ++refSeq.current;
    refTimer.current = setTimeout(async () => {
      setRefLoading(true);
      try {
        const data = ok(
          await getOutwardRefs(text.trim()),
          "Unable to load the reference numbers.",
        );
        if (mine === refSeq.current) setRefOpts(data.refs);
      } catch (error) {
        if (mine === refSeq.current)
          handleError(error, {
            context: "Reference numbers",
            fallback: "Unable to load the reference numbers.",
          });
      } finally {
        if (mine === refSeq.current) setRefLoading(false);
      }
    }, 300);
  };

  // Choosing a reference no fills in what it was made with (as the old page).
  const pickRef = (value, opt) => {
    const filled = {};
    if (value && opt) {
      if (opt.dept && options.depts.some((d) => d.value === opt.dept))
        filled.dept = opt.dept;
      if (opt.from && options.emps.some((e) => e.value === opt.from))
        filled.fromEmp = opt.from;
      if (opt.to) filled.to = opt.to.toUpperCase();
      if (opt.place) filled.place = opt.place.toUpperCase();
      if (opt.remarks && !form.remarks.trim())
        filled.remarks = opt.remarks.toUpperCase();
    }
    setForm((prev) => ({ ...prev, docRef: value || "", ...filled }));
    setErrors((prev) => {
      const next = { ...prev, docRef: "" };
      Object.keys(filled).forEach((k) => (next[k] = ""));
      return next;
    });
  };

  const loadList = async (f) => {
    setListLoading(true);
    try {
      setList(
        ok(
          await getOutwardList(f.from, f.to, f.emp),
          "Unable to load the outward list.",
        ),
      );
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setFilterErrors(fe);
        focusFirstInvalid(listRef.current);
      } else
        handleError(error, {
          context: "Outward list",
          fallback: "Unable to load the outward list.",
        });
    } finally {
      setListLoading(false);
    }
  };

  const showTab = (key) => {
    setTab(key);
    if (key === "list" && !list && !listLoading && filter.from)
      loadList(filter);
  };

  const setFilterField = (name, value) => {
    const next = { ...filter, [name]: value };
    setFilter(next);
    const e = {};
    if (!next.from) e.from = "Please select the from date.";
    if (!next.to) e.to = "Please select the to date.";
    if (next.from && next.to && next.to < next.from)
      e.to = "The to date can't be before the from date.";
    setFilterErrors(e);
    if (Object.keys(e).length) return;
    loadList(next);
  };

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const resetForm = () => {
    setForm(blankForm(options.today));
    setFiles([]);
    setErrors({});
  };

  const editRecord = (r) => {
    setForm({
      ...blankForm(options.today),
      ...r,
      amount: r.amount || "0.00",
      dlvStatus: r.dlvStatus || "P",
    });
    setFiles([]);
    setErrors({});
    setTab("form");
  };

  // The list shows the saved / changed outward without reloading.
  const putInList = (record) =>
    setList((prev) => {
      if (!prev) return prev;
      const inRange =
        record.date >= prev.from &&
        record.date <= prev.to &&
        (!prev.emp || record.fromEmp === prev.emp);
      const rest = prev.rows.filter((r) => r.id !== record.id);
      if (!inRange) return { ...prev, rows: rest };
      const rows = prev.rows.some((r) => r.id === record.id)
        ? prev.rows.map((r) => (r.id === record.id ? record : r))
        : [record, ...rest];
      return { ...prev, rows };
    });

  const handleSave = async () => {
    const next = {};
    if (!form.date) next.date = "Please select the date.";
    else if (form.date > options.today)
      next.date = "The date can't be in the future.";
    if (!form.mode) next.mode = "Please select the mode.";
    if (!form.dept) next.dept = "Please select the department.";
    if (!form.fromEmp) next.fromEmp = "Please select the employee.";
    if (!form.to.trim()) next.to = "Please enter whom it is sent to.";
    if (!form.place.trim()) next.place = "Please enter the place.";
    if (!form.thru) next.thru = "Please select through whom it is sent.";
    if (!form.subject.trim()) next.subject = "Please enter the subject.";
    const amount = String(form.amount).trim() || "0";
    if (!/^\d+(\.\d{1,2})?$/.test(amount))
      next.amount =
        "Please enter the amount as a number with at most 2 decimals.";
    else if (Number(amount) > AMOUNT_MAX)
      next.amount = "The amount is too large.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setSaving(true);
    try {
      const fields = {
        id: form.id,
        date: form.date,
        docRef: form.docRef,
        dept: form.dept,
        mode: form.mode,
        thru: form.thru,
        fromEmp: form.fromEmp,
        to: form.to,
        place: form.place,
        subject: form.subject,
        remarks: form.remarks,
        receiptNo: form.receiptNo,
        amount,
        dlvStatus: form.dlvStatus,
        dlvDescr: form.dlvDescr,
      };
      const res = await saveOutward(fields, files);
      const data = ok(res, "Unable to save the outward.");
      notifySuccess(res.message);
      putInList(data.record);
      if (form.docRef && !form.id)
        setRefOpts((prev) => prev.filter((o) => o.value !== form.docRef));
      resetForm();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
      } else
        handleError(error, {
          context: "Save outward",
          fallback: "Unable to save the outward.",
        });
    } finally {
      setSaving(false);
    }
  };

  const openDoc = (doc) =>
    openOutwardDocument(doc.id).catch((error) =>
      handleError(error, {
        context: "Open document",
        fallback: "Unable to open the document.",
      }),
    );

  const removeDoc = async (doc) => {
    const yes = await confirmAction(
      `Remove the document ${doc.name}?`,
      "It is no longer listed with this outward.",
    );
    if (!yes) return;
    setBusyId(`doc-${doc.id}`);
    try {
      const res = await deleteOutwardDoc(doc.id);
      const data = ok(res, "Unable to remove the document.");
      setForm((prev) => ({ ...prev, docs: data.record.docs }));
      putInList(data.record);
      notifySuccess(res.message);
    } catch (error) {
      handleError(error, {
        context: "Remove document",
        fallback: "Unable to remove the document.",
      });
    } finally {
      setBusyId("");
    }
  };

  const handleDelete = async (r) => {
    const yes = await confirmAction(
      `Delete the outward to ${r.to}?`,
      `${showDate(r.date)} · ${r.subject}`,
    );
    if (!yes) return;
    setBusyId(r.id);
    try {
      const res = await deleteOutward(r.id);
      ok(res, "Unable to delete the outward.");
      setList((prev) =>
        prev ? { ...prev, rows: prev.rows.filter((x) => x.id !== r.id) } : prev,
      );
      if (form.id === r.id) resetForm();
      notifySuccess(res.message);
    } catch (error) {
      handleError(error, {
        context: "Delete outward",
        fallback: "Unable to delete the outward.",
      });
    } finally {
      setBusyId("");
    }
  };

  // Receipts saved on the Receipt tab: the list and an outward being edited show them.
  const receiptsSaved = (records) => {
    records.forEach(putInList);
    const mine = records.find((r) => r.id === form?.id);
    if (mine)
      setForm((prev) => ({
        ...prev,
        receiptNo: mine.receiptNo,
        dlvStatus: mine.dlvStatus || "P",
      }));
  };

  const pageTitle = entry?.screen.name || "Outward";
  if (options === null) return <SDLPageLoader />;

  const disabled = saving || options.failed;
  const q = search.trim().toLowerCase();
  const rows = (list?.rows || []).filter(
    (r) =>
      !q ||
      [
        showDate(r.date),
        r.docRef,
        r.mode,
        r.thru,
        r.fromEmp,
        r.fromName,
        r.to,
        r.place,
        r.subject,
        r.remarks,
        r.receiptNo,
        r.deptName,
      ].some((v) =>
        String(v || "")
          .toLowerCase()
          .includes(q),
      ),
  );

  const columns = [
    {
      field: "date",
      header: "Date",
      sortable: true,
      style: { width: "7%" },
      className: "text-nowrap",
      body: (r) => showDate(r.date),
    },
    { field: "docRef", header: "Reference No", style: { width: "11%" } },
    {
      field: "mode",
      header: "Mode - Through",
      sortable: true,
      style: { width: "9%" },
      body: (r) => [r.mode, r.thru].filter(Boolean).join(" - "),
    },
    {
      field: "fromName",
      header: "From",
      sortable: true,
      style: { width: "10%" },
      body: (r) => (
        <span>
          {r.fromName || r.fromEmp}
          {r.fromName && <span className="text-muted ms-1">({r.fromEmp})</span>}
        </span>
      ),
    },
    {
      field: "to",
      header: "To",
      sortable: true,
      style: { width: "11%" },
      className: "fw-semibold",
    },
    { field: "place", header: "Place", sortable: true, style: { width: "7%" } },
    { field: "subject", header: "Subject", style: { width: "13%" } },
    { field: "remarks", header: "Remark", style: { width: "9%" } },
    {
      field: "receiptNo",
      header: "Receipt No",
      style: { width: "8%" },
      body: (r) => (
        <>
          <div>{r.receiptNo}</div>
          <span
            className={`epp-out-status epp-out-status-${r.dlvStatus || "P"}`}
          >
            {statusLabel(options.statuses, r.dlvStatus)}
          </span>
        </>
      ),
    },
    {
      key: "docs",
      header: "Docs",
      style: { width: "5%" },
      className: "text-center",
      body: (r) =>
        r.docs.length ? (
          <div className="epp-out-doc-icons">
            {r.docs.map((d) => (
              <button
                key={d.id}
                type="button"
                className="btn btn-link p-0"
                title={d.name}
                aria-label={`Open ${d.name}`}
                onClick={() => openDoc(d)}
              >
                <i className="ti ti-file-download" />
              </button>
            ))}
          </div>
        ) : null,
    },
    {
      key: "act",
      header: "",
      style: { width: "7%" },
      className: "text-nowrap",
      body: (r) => (
        <div className="d-flex gap-2 justify-content-center">
          <EditButton
            onClick={() => editRecord(r)}
            ariaLabel={`Edit the outward to ${r.to}`}
          />
          <DeleteButton
            onClick={() => handleDelete(r)}
            loading={busyId === r.id}
            disabled={Boolean(busyId)}
            ariaLabel={`Delete the outward to ${r.to}`}
          />
        </div>
      ),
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
          <SDLTabsComponent tabs={TABS} selectedTab={tab} onTabChange={showTab}>
            {tab === "form" && form && (
              <form
                ref={formRef}
                className="epp-out-form"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSave();
                }}
              >
                {form.id && (
                  <div className="epp-out-note mb-3">
                    Editing the outward to {form.to || "..."} of{" "}
                    {showDate(form.date)}. Cancel to add a new outward.
                  </div>
                )}
                <div className="row g-3">
                  <div className="col-xl-3 col-md-6">
                    <DateField
                      label="Date"
                      required
                      value={form.date}
                      maxDate={options.today}
                      onChange={(v) => setField("date", v)}
                      error={errors.date}
                      disabled={disabled}
                    />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <FieldLabel label="Reference No" />
                    <div className={errors.docRef ? "is-invalid" : ""}>
                      <SDLReactSelect
                        value={form.docRef}
                        options={withValue(refOpts, form.docRef)}
                        onChange={pickRef}
                        onFilterChange={searchRefs}
                        isLoading={refLoading}
                        isClearable
                        isDisabled={disabled}
                        hasError={Boolean(errors.docRef)}
                        placeholder="Type to search"
                      />
                    </div>
                    <FieldError error={errors.docRef} />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <SelectField
                      label="Mode"
                      required
                      value={form.mode}
                      options={withValue(options.modes, form.mode)}
                      onChange={(v) => setField("mode", v)}
                      error={errors.mode}
                      disabled={disabled}
                      placeholder="Select mode"
                    />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <SelectField
                      label="Department"
                      required
                      value={form.dept}
                      options={withValue(
                        options.depts,
                        form.dept,
                        form.deptName || form.dept,
                      )}
                      onChange={(v) => setField("dept", v)}
                      error={errors.dept}
                      disabled={disabled}
                      placeholder="Select department"
                    />
                  </div>

                  <div className="col-xl-3 col-md-6">
                    <SelectField
                      label="Employee From"
                      required
                      value={form.fromEmp}
                      options={withValue(
                        options.emps,
                        form.fromEmp,
                        form.fromName
                          ? `${form.fromEmp} - ${form.fromName}`
                          : form.fromEmp,
                      )}
                      onChange={(v) => setField("fromEmp", v)}
                      error={errors.fromEmp}
                      disabled={disabled}
                      placeholder="Select employee"
                    />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <TextField
                      label="To"
                      required
                      value={form.to}
                      onChange={(v) => setField("to", v)}
                      error={errors.to}
                      disabled={disabled}
                      max={MAX.to}
                    />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <TextField
                      label="Place"
                      required
                      value={form.place}
                      onChange={(v) => setField("place", v)}
                      error={errors.place}
                      disabled={disabled}
                      max={MAX.place}
                    />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <SelectField
                      label="Through"
                      required
                      value={form.thru}
                      options={withValue(options.thrus, form.thru)}
                      onChange={(v) => setField("thru", v)}
                      error={errors.thru}
                      disabled={disabled}
                      placeholder="Select"
                    />
                  </div>

                  <div className="col-xl-6">
                    <TextField
                      label="Subject"
                      required
                      value={form.subject}
                      onChange={(v) => setField("subject", v)}
                      error={errors.subject}
                      disabled={disabled}
                      max={MAX.subject}
                    />
                  </div>
                  <div className="col-xl-6">
                    <TextField
                      label="Remark"
                      value={form.remarks}
                      onChange={(v) => setField("remarks", v)}
                      error={errors.remarks}
                      disabled={disabled}
                      max={MAX.remarks}
                    />
                  </div>

                  {form.docs.length > 0 && (
                    <div className="col-12">
                      <label className="form-label d-block">
                        Attached Documents
                      </label>
                      <div className="epp-out-docs">
                        {form.docs.map((d) => (
                          <span key={d.id} className="epp-out-doc">
                            <button
                              type="button"
                              className="btn btn-link p-0 epp-out-doc-name"
                              onClick={() => openDoc(d)}
                              title="Open"
                            >
                              <i className="ti ti-file-text me-1" />
                              {d.name}
                            </button>
                            <button
                              type="button"
                              className="btn btn-link p-0 epp-out-doc-x"
                              onClick={() => removeDoc(d)}
                              disabled={Boolean(busyId) || saving}
                              aria-label={`Remove ${d.name}`}
                              title="Remove"
                            >
                              <i className="ti ti-x" />
                            </button>
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  <div className="col-xl-6">
                    <EppFilePicker
                      label={form.docs.length ? "Add Documents" : "Documents"}
                      files={files}
                      onChange={(f) => {
                        setFiles(f);
                        setErrors((p) => ({ ...p, documents: "" }));
                      }}
                      max={options.docMaxFiles || 10}
                      maxTotalBytes={(options.docMaxTotalMb || 7) * 1024 * 1024}
                      error={errors.documents}
                      onReject={(message) => notifyWarning(message)}
                      disabled={disabled}
                    />
                  </div>
                </div>

                <h6 className="epp-out-section">
                  <i className="ti ti-mail-check me-2" />
                  Receipt / Delivery Detail
                </h6>
                <div className="row g-3">
                  <div className="col-xl-3 col-md-6">
                    <TextField
                      label="Receipt"
                      value={form.receiptNo}
                      onChange={(v) => setField("receiptNo", v)}
                      error={errors.receiptNo}
                      disabled={disabled}
                      max={MAX.receiptNo}
                    />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <TextField
                      label="Amount"
                      value={form.amount}
                      onChange={(v) => setField("amount", v)}
                      error={errors.amount}
                      disabled={disabled}
                      max={11}
                      inputMode="decimal"
                    />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <SelectField
                      label="Delivery Status"
                      value={form.dlvStatus}
                      options={options.statuses}
                      onChange={(v) => setField("dlvStatus", v || "P")}
                      error={errors.dlvStatus}
                      disabled={disabled}
                    />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <TextField
                      label="Description"
                      value={form.dlvDescr}
                      onChange={(v) => setField("dlvDescr", v)}
                      error={errors.dlvDescr}
                      disabled={disabled}
                      max={MAX.dlvDescr}
                    />
                  </div>
                </div>

                <div className="epp-out-btns">
                  <SaveButton
                    type="submit"
                    onClick={undefined}
                    isSubmitting={saving}
                    isEditing={Boolean(form.id)}
                    disabled={options.failed}
                  />
                  <CancelButton onClick={resetForm} disabled={saving} />
                </div>
              </form>
            )}

            {tab === "receipt" && !options.failed && (
              <OutwardReceipts options={options} onSaved={receiptsSaved} />
            )}

            {tab === "list" && (
              <div ref={listRef}>
                <div className="epp-out-list-head">
                  <div className="epp-out-range">
                    <div className="epp-out-range-field">
                      <DateField
                        label="From Date"
                        required
                        value={filter.from}
                        maxDate={options.today}
                        onChange={(v) => setFilterField("from", v)}
                        error={filterErrors.from}
                        disabled={listLoading}
                      />
                    </div>
                    <div className="epp-out-range-field">
                      <DateField
                        label="To Date"
                        required
                        value={filter.to}
                        maxDate={options.today}
                        onChange={(v) => setFilterField("to", v)}
                        error={filterErrors.to}
                        disabled={listLoading}
                      />
                    </div>
                    <div className="epp-out-range-field epp-out-emp-field">
                      <SelectField
                        label="Employee From"
                        value={filter.emp}
                        options={options.emps}
                        onChange={(v) => setFilterField("emp", v)}
                        error={filterErrors.emp}
                        disabled={listLoading}
                        placeholder="All employees"
                        clearable
                      />
                    </div>
                  </div>
                  <SDLSearch
                    value={search}
                    onChange={setSearch}
                    placeholder="Search outwards..."
                    className="mb-0"
                  />
                </div>
                {list && (
                  <div className="epp-out-count">
                    {list.from === list.to
                      ? showDate(list.from)
                      : `${showDate(list.from)} to ${showDate(list.to)}`}
                    : <b>{list.rows.length}</b> outward(s)
                    {q && ` · ${rows.length} match the search`}
                  </div>
                )}
                <SDLDataTable
                  data={listLoading ? [] : rows}
                  columns={columns}
                  dataKey="id"
                  loading={listLoading}
                  rows={25}
                  removableSort
                  tableStyle={{ minWidth: "1300px", tableLayout: "fixed" }}
                  className="epp-out-dt"
                  emptyMessage={
                    listLoading
                      ? "Loading..."
                      : list?.rows.length
                        ? "No outward matches the search."
                        : "No outwards in this period."
                  }
                />
              </div>
            )}
          </SDLTabsComponent>
        </div>
      </div>
    </>
  );
};

export default EppOutward;
