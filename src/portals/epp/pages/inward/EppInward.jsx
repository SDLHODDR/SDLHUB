import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../shared/components/buttons/DeleteButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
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
  deleteInward,
  deleteInwardDoc,
  getInwardList,
  getInwardOptions,
  openInwardDocument,
  saveInward,
} from "../../services/eppInwardService";
import {
  DateField,
  FieldError,
  FieldLabel,
  SelectField,
} from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import "../../components/common/eppPickerLayout.css";
import "./eppInward.css";

const TABS = [
  { key: "form", label: "Inward" },
  { key: "list", label: "List" },
];
const MAX = { refNo: 50, from: 100, place: 100, subject: 300, remarks: 500 };
const blankForm = (today) => ({
  id: "",
  date: today,
  refNo: "",
  mode: "",
  thru: "",
  from: "",
  to: "",
  place: "",
  subject: "",
  remarks: "",
  docs: [],
});

const ok = (res, fallback) => {
  if (!res?.status)
    throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

const TextField = ({
  label,
  required,
  value,
  onChange,
  error,
  disabled,
  max,
}) => (
  <>
    <FieldLabel label={label} required={required} />
    <input
      type="text"
      className={`form-control${error ? " is-invalid" : ""}`}
      value={value}
      maxLength={max}
      onChange={(e) => onChange(e.target.value)}
      disabled={disabled}
      autoComplete="off"
    />
    <FieldError error={error} />
  </>
);

// Keep an old inward's value in a list even if it is no longer listed.
const withValue = (options, value, label = value) =>
  value && !options.some((o) => o.value === value)
    ? [{ value, label }, ...options]
    : options;

/*
 * EPP > Admin > Transaction > Inward (old inward.php). Inward tab: record a letter / courier
 * received (date, reference, mode, through, from, to whom, place, subject, remark) with
 * documents; editing shows the documents already attached (open or remove). List tab: the
 * inwards of a date range (all sites, as the old list), searchable, with Edit / Delete.
 * Required fields have a red *, errors show under the field.
 */
const EppInward = ({ entry }) => {
  const [options, setOptions] = useState(null);
  const [tab, setTab] = useState("form");
  const [form, setForm] = useState(null);
  const [files, setFiles] = useState([]);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [range, setRange] = useState({ from: "", to: "" });
  const [rangeErrors, setRangeErrors] = useState({});
  const [list, setList] = useState(null); // { from, to, rows }
  const [listLoading, setListLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [busyId, setBusyId] = useState("");
  const formRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    let active = true;
    getInwardOptions()
      .then((res) => {
        const data = ok(res, "Unable to load the inward form.");
        if (!active) return;
        setOptions(data);
        setForm(blankForm(data.today));
        setRange({ from: data.today, to: data.today });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, {
          context: "Load inward",
          fallback: "Unable to load the inward form.",
        });
        setOptions({
          failed: true,
          modes: [],
          thrus: [],
          toOptions: [],
          today: "",
        });
      });
    return () => {
      active = false;
    };
  }, []);

  const loadList = async (from, to) => {
    setListLoading(true);
    try {
      setList(
        ok(await getInwardList(from, to), "Unable to load the inward list."),
      );
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setRangeErrors(fe);
        focusFirstInvalid(listRef.current);
      } else
        handleError(error, {
          context: "Inward list",
          fallback: "Unable to load the inward list.",
        });
    } finally {
      setListLoading(false);
    }
  };

  const showTab = (key) => {
    setTab(key);
    if (key === "list" && !list && !listLoading && range.from)
      loadList(range.from, range.to);
  };

  const setRangeField = (name, value) => {
    const next = { ...range, [name]: value };
    setRange(next);
    const e = {};
    if (!next.from) e.from = "Please select the from date.";
    if (!next.to) e.to = "Please select the to date.";
    if (next.from && next.to && next.to < next.from)
      e.to = "The to date can't be before the from date.";
    setRangeErrors(e);
    if (Object.keys(e).length) return;
    loadList(next.from, next.to);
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
    setForm({ ...r });
    setFiles([]);
    setErrors({});
    setTab("form");
  };

  // The list shows the saved / changed inward without reloading.
  const putInList = (record) =>
    setList((prev) => {
      if (!prev) return prev;
      const inRange = record.date >= prev.from && record.date <= prev.to;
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
    if (!form.from.trim()) next.from = "Please enter whom it is from.";
    if (!form.to) next.to = "Please select whom it is for.";
    if (!form.subject.trim()) next.subject = "Please enter the subject.";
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
        refNo: form.refNo,
        mode: form.mode,
        thru: form.thru,
        from: form.from,
        to: form.to,
        place: form.place,
        subject: form.subject,
        remarks: form.remarks,
      };
      const res = await saveInward(fields, files);
      const data = ok(res, "Unable to save the inward.");
      notifySuccess(res.message);
      putInList(data.record);
      resetForm();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
      } else
        handleError(error, {
          context: "Save inward",
          fallback: "Unable to save the inward.",
        });
    } finally {
      setSaving(false);
    }
  };

  const openDoc = (doc) =>
    openInwardDocument(doc.id).catch((error) =>
      handleError(error, {
        context: "Open document",
        fallback: "Unable to open the document.",
      }),
    );

  const removeDoc = async (doc) => {
    const yes = await confirmAction(
      `Remove the document ${doc.name}?`,
      "It is no longer listed with this inward.",
    );
    if (!yes) return;
    setBusyId(`doc-${doc.id}`);
    try {
      const res = await deleteInwardDoc(doc.id);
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
      `Delete the inward from ${r.from}?`,
      `${showDate(r.date)} · ${r.subject}`,
    );
    if (!yes) return;
    setBusyId(r.id);
    try {
      const res = await deleteInward(r.id);
      ok(res, "Unable to delete the inward.");
      setList((prev) =>
        prev ? { ...prev, rows: prev.rows.filter((x) => x.id !== r.id) } : prev,
      );
      if (form.id === r.id) resetForm();
      notifySuccess(res.message);
    } catch (error) {
      handleError(error, {
        context: "Delete inward",
        fallback: "Unable to delete the inward.",
      });
    } finally {
      setBusyId("");
    }
  };

  const pageTitle = entry?.screen.name || "Inward";
  if (options === null) return <SDLPageLoader />;

  const disabled = saving || options.failed;
  const q = search.trim().toLowerCase();
  const rows = (list?.rows || []).filter(
    (r) =>
      !q ||
      [
        showDate(r.date),
        r.refNo,
        r.mode,
        r.thru,
        r.from,
        r.to,
        r.toName,
        r.place,
        r.subject,
        r.remarks,
        r.site,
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
      style: { width: "8%" },
      className: "text-nowrap",
      body: (r) => showDate(r.date),
    },
    { field: "refNo", header: "Reference No", style: { width: "8%" } },
    { field: "mode", header: "Mode", sortable: true, style: { width: "8%" } },
    {
      field: "thru",
      header: "Through",
      sortable: true,
      style: { width: "8%" },
    },
    {
      field: "from",
      header: "From",
      sortable: true,
      style: { width: "11%" },
      className: "fw-semibold",
    },
    {
      field: "toName",
      header: "To",
      sortable: true,
      style: { width: "11%" },
      body: (r) => (
        <span>
          {r.toName || r.to}
          {r.toName && <span className="text-muted ms-1">({r.to})</span>}
        </span>
      ),
    },
    { field: "place", header: "Place", sortable: true, style: { width: "8%" } },
    { field: "subject", header: "Subject", style: { width: "14%" } },
    { field: "remarks", header: "Remark", style: { width: "9%" } },
    { field: "site", header: "Site", sortable: true, style: { width: "5%" } },
    {
      key: "docs",
      header: "Docs",
      style: { width: "4%" },
      className: "text-center",
      body: (r) =>
        r.docs.length ? (
          <div className="epp-inw-doc-icons">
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
      style: { width: "6%" },
      className: "text-nowrap",
      body: (r) => (
        <div className="d-flex gap-2 justify-content-center">
          <EditButton
            onClick={() => editRecord(r)}
            ariaLabel={`Edit the inward from ${r.from}`}
          />
          <DeleteButton
            onClick={() => handleDelete(r)}
            loading={busyId === r.id}
            disabled={Boolean(busyId)}
            ariaLabel={`Delete the inward from ${r.from}`}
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
                className="epp-inw-form"
                noValidate
                onSubmit={(e) => {
                  e.preventDefault();
                  handleSave();
                }}
              >
                {form.id && (
                  <div className="epp-inw-note mb-3">
                    Editing the inward from {form.from || "..."} of{" "}
                    {showDate(form.date)}. Cancel to add a new inward.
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
                    <TextField
                      label="Reference No"
                      value={form.refNo}
                      onChange={(v) => setField("refNo", v)}
                      error={errors.refNo}
                      disabled={disabled}
                      max={MAX.refNo}
                    />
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
                      label="Through"
                      value={form.thru}
                      options={withValue(options.thrus, form.thru)}
                      onChange={(v) => setField("thru", v)}
                      error={errors.thru}
                      disabled={disabled}
                      placeholder="Select"
                      clearable
                    />
                  </div>

                  <div className="col-xl-3 col-md-6">
                    <TextField
                      label="From"
                      required
                      value={form.from}
                      onChange={(v) => setField("from", v)}
                      error={errors.from}
                      disabled={disabled}
                      max={MAX.from}
                    />
                  </div>
                  <div className="col-xl-3 col-md-6">
                    <SelectField
                      label="To"
                      required
                      value={form.to}
                      options={withValue(
                        options.toOptions,
                        form.to,
                        form.toName ? `${form.to} - ${form.toName}` : form.to,
                      )}
                      onChange={(v) => setField("to", v)}
                      error={errors.to}
                      disabled={disabled}
                      placeholder="Select employee"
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

                  <div className="col-xl-3 col-md-6">
                    <TextField
                      label="Place"
                      value={form.place}
                      onChange={(v) => setField("place", v)}
                      error={errors.place}
                      disabled={disabled}
                      max={MAX.place}
                    />
                  </div>
                  <div className="col-xl-9 col-md-6">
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
                      <div className="epp-inw-docs">
                        {form.docs.map((d) => (
                          <span key={d.id} className="epp-inw-doc">
                            <button
                              type="button"
                              className="btn btn-link p-0 epp-inw-doc-name"
                              onClick={() => openDoc(d)}
                              title="Open"
                            >
                              <i className="ti ti-file-text me-1" />
                              {d.name}
                            </button>
                            <button
                              type="button"
                              className="btn btn-link p-0 epp-inw-doc-x"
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
                <div className="epp-inw-btns">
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

            {tab === "list" && (
              <div ref={listRef}>
                <div className="epp-inw-list-head">
                  <div className="epp-inw-range">
                    <div className="epp-inw-range-field">
                      <DateField
                        label="From Date"
                        required
                        value={range.from}
                        maxDate={options.today}
                        onChange={(v) => setRangeField("from", v)}
                        error={rangeErrors.from}
                        disabled={listLoading}
                      />
                    </div>
                    <div className="epp-inw-range-field">
                      <DateField
                        label="To Date"
                        required
                        value={range.to}
                        maxDate={options.today}
                        onChange={(v) => setRangeField("to", v)}
                        error={rangeErrors.to}
                        disabled={listLoading}
                      />
                    </div>
                  </div>
                  <SDLSearch
                    value={search}
                    onChange={setSearch}
                    placeholder="Search inwards..."
                    className="mb-0"
                  />
                </div>
                {list && (
                  <div className="epp-inw-count">
                    {list.from === list.to
                      ? showDate(list.from)
                      : `${showDate(list.from)} to ${showDate(list.to)}`}
                    : <b>{list.rows.length}</b> inward(s)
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
                  className="epp-inw-dt"
                  emptyMessage={
                    listLoading
                      ? "Loading..."
                      : list?.rows.length
                        ? "No inward matches the search."
                        : "No inwards in this period."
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

export default EppInward;
