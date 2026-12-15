import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import { notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { getAddBook, getAddBookEmployees, openAddBookPhoto, saveAddBook } from "../../services/eppAddBookService";
import VendorGrid from "../vendor/common/VendorGrid";
import { fieldErrors } from "../attendance/attendanceUtils";
import { ok } from "../outward/outwardUtils";
import "../vendor/common/vendorMaster.css";
import "../system/codeTable/eppCodeTable.css";

const TABS = [
  { key: "form", label: "Add Book" },
  { key: "list", label: "List" },
];
const LIST_TYPES = [
  { value: "1", label: "Others List" },
  { value: "2", label: "Employee List" },
];
const EMPTY = {
  LIST_OWNER: "",
  COMPANY: "",
  TITLE: "",
  NAME: "",
  MOBILE_1: "",
  MOBILE_2: "",
  PHONE_1: "",
  PHONE_2: "",
  EMAIL: "",
  ADDRESS: "",
  AREA: "",
  STATE: "",
  CITY: "",
  PIN: "",
  SPEED_DIAL: "",
  REMARK: "",
};
const DIGITS = { MOBILE_1: 10, MOBILE_2: 10, PHONE_1: 15, PHONE_2: 15, PIN: 6 };
const COL = "col-xl-3 col-md-4 col-sm-6";

const validate = (v) => {
  const e = {};
  if (!v.LIST_OWNER) e.LIST_OWNER = "Please select the list owner.";
  if (!v.TITLE) e.TITLE = "Please select the title.";
  if (!v.NAME.trim()) e.NAME = "Please enter the name.";
  if (!v.STATE) e.STATE = "Please select the state.";
  if (!v.CITY.trim()) e.CITY = "Please enter the city.";
  Object.entries(DIGITS).forEach(([k, n]) => {
    const s = String(v[k] || "").trim();
    if (s && !new RegExp(`^\\d{1,${n}}$`).test(s)) e[k] = `Digits only, at most ${n}.`;
  });
  if (v.EMAIL.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.EMAIL.trim())) e.EMAIL = "Please enter a valid e-mail.";
  return e;
};

const has = (row, q) => Object.values(row).some((x) => typeof x === "string" && x.toLowerCase().includes(q));

/*
 * EPP > Admin > Transaction > Address Book (old add_book.php): the company's contacts.
 * "Add Book" adds a contact, or changes the one opened from the list (Cancel goes back to a
 * new one). "List" shows the contacts (Others List) or the active employees (Employee List).
 * Required fields have a red *, errors show under the field.
 */
const EppAddBook = ({ entry }) => {
  const [data, setData] = useState(null); // { options, sizes, rows } | { failed }
  const [tab, setTab] = useState("form");
  const [editId, setEditId] = useState("");
  const [values, setValues] = useState(EMPTY);
  const [photo, setPhoto] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [listType, setListType] = useState("1");
  const [employees, setEmployees] = useState(null);
  const [empLoading, setEmpLoading] = useState(false);
  const [search, setSearch] = useState("");
  const formRef = useRef(null);
  const fileRef = useRef(null);

  useEffect(() => {
    let active = true;
    getAddBook()
      .then((res) => active && setData(ok(res, "Unable to load the address book.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Address Book", fallback: "Unable to load the address book." });
        setData({ failed: true, options: {}, sizes: {}, rows: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const clearPhoto = () => {
    setPhoto(null);
    if (fileRef.current) fileRef.current.value = "";
  };

  const startNew = () => {
    setEditId("");
    setValues(EMPTY);
    setErrors({});
    clearPhoto();
  };

  const openContact = (row) => {
    setEditId(row.code);
    setValues({ ...EMPTY, ...row.values });
    setErrors({});
    clearPhoto();
    setTab("form");
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const setField = (name, value) => {
    setValues((p) => ({ ...p, [name]: value }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const handleSave = async () => {
    if (saving) return;
    const next = validate(values);
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setSaving(true);
    try {
      const res = await saveAddBook(editId, values, photo);
      const saved = ok(res, "Unable to save the contact.");
      notifySuccess(res.message || "Saved.");
      setData((p) => ({ ...p, rows: saved.rows }));
      const row = saved.rows.find((r) => r.code === String(saved.id));
      if (row) openContact(row);
      else startNew();
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        setTimeout(() => focusFirstInvalid(formRef.current));
      } else handleError(error, { context: "Save contact", fallback: "Unable to save the contact." });
    } finally {
      setSaving(false);
    }
  };

  const chooseListType = async (value) => {
    setListType(value || "1");
    setSearch("");
    if (value !== "2" || employees || empLoading) return;
    setEmpLoading(true);
    try {
      setEmployees(ok(await getAddBookEmployees(), "Unable to load the employees."));
    } catch (error) {
      handleError(error, { context: "Employee list", fallback: "Unable to load the employees." });
    } finally {
      setEmpLoading(false);
    }
  };

  const openPhoto = () =>
    openAddBookPhoto(editId).catch((error) =>
      handleError(error, { context: "Contact photo", fallback: "Unable to open the photo." }),
    );

  const q = search.trim().toLowerCase();
  const rows = useMemo(() => {
    const list = listType === "2" ? employees || [] : data?.rows || [];
    return q ? list.filter((r) => has(r, q)) : list;
  }, [listType, employees, data, q]);

  const pageTitle = entry?.screen.name || "Address Book";
  if (data === null) return <SDLPageLoader />;

  const options = data.options || {};
  const sizes = data.sizes || {};
  const editing = data.rows.find((r) => r.code === editId);

  const othersColumns = [
    { field: "name", header: "Name", sortable: true, className: "fw-semibold" },
    { field: "company", header: "Company", sortable: true },
    { field: "mobile", header: "Mobile 1 & 2", style: { width: "13%" } },
    { field: "phone", header: "Phone 1 & 2", style: { width: "13%" } },
    { field: "city", header: "City", sortable: true, style: { width: "9%" } },
    { field: "owner", header: "List Owner", sortable: true, style: { width: "11%" } },
    { field: "speedDial", header: "Speed Dial", style: { width: "8%" } },
    { field: "remark", header: "Remark", style: { width: "12%" } },
    {
      header: "Edit",
      style: { width: "60px" },
      className: "text-center",
      body: (r) => <EditButton ariaLabel="Edit" onClick={() => openContact(r)} disabled={saving || data.failed} />,
    },
  ];
  const empColumns = [
    { field: "name", header: "Name", sortable: true, className: "fw-semibold" },
    { field: "company", header: "Company", sortable: true, style: { width: "9%" } },
    { field: "group", header: "Proc Group", sortable: true, style: { width: "14%" } },
    { field: "mobile", header: "Mobile", style: { width: "11%" } },
    { field: "email", header: "Email", style: { width: "20%" } },
    { field: "city", header: "City", sortable: true, style: { width: "10%" } },
    { field: "speedDial", header: "Speed Dial", style: { width: "9%" } },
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
            {tab === "form" && (
              <form
                ref={formRef}
                noValidate
                className="epp-vnd-inline-form"
                onSubmit={(event) => {
                  event.preventDefault();
                  handleSave();
                }}
              >
                {editing && (
                  <div className="epp-vnd-note">
                    <i className="ti ti-edit" />
                    <span>
                      Changing <b>{editing.name}</b>
                      {editing.changedOn && ` (last changed on ${editing.changedOn}${editing.changedBy ? ` by ${editing.changedBy}` : ""})`}
                      . Cancel to add a new contact.
                    </span>
                  </div>
                )}
                <VendorGrid
                  fields={[
                    ["LIST_OWNER", "List Owner", "select", options.owners, true, COL],
                    ["COMPANY", "Company", "text", null, false, COL],
                    ["TITLE", "Title", "select", options.titles, true, COL],
                    ["NAME", "Name", "text", null, true, COL],
                    ["MOBILE_1", "Mobile 1", "number", null, false, COL],
                    ["MOBILE_2", "Mobile 2", "number", null, false, COL],
                    ["PHONE_1", "Phone 1", "number", null, false, COL],
                    ["PHONE_2", "Phone 2", "number", null, false, COL],
                    ["EMAIL", "Email", "email", null, false, COL],
                    ["ADDRESS", "Address", "text", null, false, "col-xl-6 col-md-8"],
                    ["AREA", "Area", "text", null, false, COL],
                    ["STATE", "State", "select", options.states, true, COL],
                    ["CITY", "City", "text", null, true, COL],
                    ["PIN", "Pincode", "number", null, false, COL],
                    ["SPEED_DIAL", "Speed Dial", "text", null, false, COL],
                    ["REMARK", "Remark", "text", null, false, COL],
                  ]}
                  values={values}
                  setField={setField}
                  errors={errors}
                  disabled={saving || data.failed}
                  sizes={sizes}
                  idPrefix="epp-adb"
                />
                <div className="row g-3 mt-0">
                  <div className={COL}>
                    <label className="form-label" htmlFor="epp-adb-photo">
                      Photo
                    </label>
                    <input
                      id="epp-adb-photo"
                      ref={fileRef}
                      type="file"
                      accept=".jpg,.jpeg,.png"
                      className={`form-control${errors.PHOTO ? " is-invalid" : ""}`}
                      onChange={(event) => {
                        setPhoto(event.target.files?.[0] || null);
                        setErrors((p) => ({ ...p, PHOTO: "" }));
                      }}
                      disabled={saving || data.failed}
                    />
                    {errors.PHOTO ? (
                      <div className="invalid-feedback d-block">{errors.PHOTO}</div>
                    ) : (
                      <div className="form-text">JPG or PNG, up to 2 MB.</div>
                    )}
                    {editing?.hasPhoto && (
                      <button type="button" className="btn btn-link btn-sm p-0 mt-1" onClick={openPhoto}>
                        <i className="ti ti-photo me-1" />
                        View current photo
                      </button>
                    )}
                  </div>
                </div>
                <div className="epp-vnd-form-actions">
                  <SaveButton
                    type="submit"
                    onClick={undefined}
                    isSubmitting={saving}
                    isEditing={Boolean(editId)}
                    disabled={data.failed}
                  />
                  <CancelButton onClick={startNew} disabled={saving} />
                </div>
              </form>
            )}

            {tab === "list" && (
              <>
                <div className="row g-3 align-items-end mb-3">
                  <div className="col-xl-3 col-md-4">
                    <SDLReactSelect
                      value={listType}
                      options={LIST_TYPES}
                      onChange={chooseListType}
                      isClearable={false}
                    />
                  </div>
                  <div className="col-xl-4 col-md-5">
                    <SDLSearch value={search} onChange={setSearch} placeholder="Search..." className="mb-0" />
                  </div>
                  <div className="col text-end text-muted small">{rows.length} record(s)</div>
                </div>
                <SDLDataTable
                  key={listType}
                  data={rows}
                  columns={listType === "2" ? empColumns : othersColumns}
                  dataKey="code"
                  loading={listType === "2" && empLoading}
                  rows={25}
                  removableSort
                  tableStyle={{ minWidth: "1000px" }}
                  emptyMessage={q ? "No record matches the search." : "Data not found."}
                />
              </>
            )}
          </SDLTabsComponent>
        </div>
      </div>
    </>
  );
};

export default EppAddBook;
