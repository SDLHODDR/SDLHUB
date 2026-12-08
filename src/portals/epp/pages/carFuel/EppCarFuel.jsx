import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../shared/components/buttons/DeleteButton";
import EditButton from "../../../../shared/components/buttons/EditButton";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import SDLDataTable from "../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { handleError } from "../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import { deleteCarFuel, getCarFuel, saveCarFuel } from "../../services/eppCarFuelService";
import { DateField, FieldError, FieldLabel, SelectField } from "../attendance/AttendanceFields";
import { fieldErrors, showDate } from "../attendance/attendanceUtils";
import CarFuelReportModal from "./CarFuelReportModal";
import "../../components/common/eppPickerLayout.css";
import "./eppCarFuel.css";

const blankForm = (car, today) => ({ id: "", car, date: today, quantity: "", rate: "", kmReading: "" });

const ok = (res, fallback) => {
  if (!res?.status) throw Object.assign(new Error(res?.message || fallback), { data: res });
  return res.data;
};

const money = (v) => (v === "" ? "" : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));

// Number input: digits and up to `decimals` decimals (none when 0).
const NumberField = ({ label, required, value, onChange, error, disabled, decimals, maxInt, placeholder }) => (
  <>
    <FieldLabel label={label} required={required} />
    <input
      type="text"
      inputMode={decimals ? "decimal" : "numeric"}
      className={`form-control text-end${error ? " is-invalid" : ""}`}
      value={value}
      placeholder={placeholder}
      onChange={(e) => {
        const v = e.target.value.replace(/[^\d.]/g, "");
        const re = decimals ? new RegExp(`^\\d{0,${maxInt}}(\\.\\d{0,${decimals}})?$`) : new RegExp(`^\\d{0,${maxInt}}$`);
        if (re.test(v)) onChange(v);
      }}
      disabled={disabled}
      autoComplete="off"
    />
    <FieldError error={error} />
  </>
);

/*
 * EPP > Admin > Transaction > Fuel Log (old car_fuel.php, "Car Fuel Log"). Pick the car,
 * enter a fuel fill (date, quantity, rate, km reading); the car's entries are listed below,
 * latest first, with Edit / Delete. "Monthly Report" shows the car's fuel and km by month.
 * Required fields have a red *, errors show under the field.
 */
const EppCarFuel = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { today, cars } | { failed }
  const [form, setForm] = useState(null);
  const [errors, setErrors] = useState({});
  const [list, setList] = useState(null); // { car, rows }
  const [listLoading, setListLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState("");
  const [search, setSearch] = useState("");
  const [report, setReport] = useState(false);
  const formRef = useRef(null);

  useEffect(() => {
    let active = true;
    getCarFuel({ setup: true })
      .then((res) => {
        const data = ok(res, "Unable to load the fuel log.");
        if (!active) return;
        setSetup({ today: data.today, cars: data.cars || [] });
        setForm(blankForm("", data.today));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load fuel log", fallback: "Unable to load the fuel log." });
        setSetup({ failed: true, cars: [], today: "" });
      });
    return () => {
      active = false;
    };
  }, []);

  const loadCar = async (car) => {
    if (!car) {
      setList(null);
      return;
    }
    setListLoading(true);
    try {
      const data = ok(await getCarFuel({ car }), "Unable to load the fuel entries.");
      setList({ car: data.car, rows: data.rows });
    } catch (error) {
      handleError(error, { context: "Load fuel entries", fallback: "Unable to load the fuel entries." });
    } finally {
      setListLoading(false);
    }
  };

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
    // The car drives the list (as the old page); a new entry keeps the picked car.
    if (name === "car" && value !== list?.car?.value) {
      setSearch("");
      loadCar(value);
    }
  };

  const resetForm = () => {
    setForm(blankForm(form.car, setup.today));
    setErrors({});
  };

  const editEntry = (r) => {
    setForm({ id: r.id, car: list.car.value, date: r.date, quantity: r.quantity, rate: r.rate, kmReading: r.kmReading });
    setErrors({});
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  const handleSave = async () => {
    const next = {};
    if (!form.car) next.car = "Please select the car.";
    if (!form.date) next.date = "Please select the date.";
    else if (form.date > setup.today) next.date = "The date can't be in the future.";
    if (!form.quantity) next.quantity = "Please enter the quantity.";
    else if (!(Number(form.quantity) > 0)) next.quantity = "Quantity must be more than 0.";
    if (!form.rate) next.rate = "Please enter the rate.";
    else if (!(Number(form.rate) > 0)) next.rate = "Rate must be more than 0.";
    if (form.kmReading === "") next.kmReading = "Please enter the km reading.";
    setErrors(next);
    if (Object.keys(next).length) {
      focusFirstInvalid(formRef.current);
      return;
    }
    setSaving(true);
    try {
      const res = await saveCarFuel(form);
      const data = ok(res, "Unable to save the fuel entry.");
      setList({ car: data.car, rows: data.rows });
      notifySuccess(res.message);
      setForm(blankForm(data.car.value, setup.today));
      setErrors({});
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        focusFirstInvalid(formRef.current);
      } else handleError(error, { context: "Save fuel entry", fallback: "Unable to save the fuel entry." });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (r) => {
    const yes = await confirmAction(
      `Delete the fuel entry of ${showDate(r.date)}?`,
      `${r.quantity} at ${r.rate} (amount ${money(r.amount)}). This can't be undone.`,
    );
    if (!yes) return;
    setDeleting(r.id);
    try {
      const res = await deleteCarFuel(r.id);
      const data = ok(res, "Unable to delete the fuel entry.");
      setList({ car: data.car, rows: data.rows });
      if (form.id === r.id) resetForm();
      notifySuccess(res.message);
    } catch (error) {
      handleError(error, { context: "Delete fuel entry", fallback: "Unable to delete the fuel entry." });
    } finally {
      setDeleting("");
    }
  };

  const pageTitle = entry?.screen.name || "Fuel Log";
  if (setup === null) return <SDLPageLoader />;

  const disabled = saving || setup.failed;
  const fuel = list?.car?.fuel || "";
  const q = search.trim().toLowerCase();
  const rows = (list?.rows || []).filter(
    (r) => !q || [showDate(r.date), r.quantity, r.rate, r.amount, r.kmReading].some((v) => String(v).toLowerCase().includes(q)),
  );
  const totals = (list?.rows || []).reduce((a, r) => ({ qty: a.qty + Number(r.quantity || 0), amt: a.amt + Number(r.amount || 0) }), { qty: 0, amt: 0 });

  const num = { className: "text-end", headerClassName: "epp-cf-num-head" };
  const columns = [
    { key: "no", header: "No", style: { width: "7%" }, className: "text-center", headerClassName: "epp-cf-ctr-head", body: (_r, opt) => opt.rowIndex + 1 },
    { field: "date", header: "Date", sortable: true, style: { width: "17%" }, className: "text-nowrap fw-semibold", body: (r) => showDate(r.date) },
    { field: "quantity", header: fuel ? `Quantity (${fuel})` : "Quantity", ...num, style: { width: "17%" } },
    { field: "rate", header: "Rate", ...num, style: { width: "14%" } },
    { field: "amount", header: "Amount", ...num, style: { width: "17%" }, body: (r) => money(r.amount) },
    { field: "kmReading", header: "Km Reading", ...num, style: { width: "15%" } },
    {
      key: "act",
      header: "",
      style: { width: "13%" },
      className: "text-nowrap epp-cf-act",
      body: (r) => (
        <div className="d-flex gap-2 justify-content-center">
          <EditButton onClick={() => editEntry(r)} ariaLabel={`Edit the entry of ${showDate(r.date)}`} />
          <DeleteButton onClick={() => handleDelete(r)} loading={deleting === r.id} disabled={Boolean(deleting)} ariaLabel={`Delete the entry of ${showDate(r.date)}`} />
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
          {form && (
            <form
              ref={formRef}
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                handleSave();
              }}
            >
              {form.id && <div className="epp-cf-note mb-3">Editing the entry of {showDate(form.date)}. Cancel to add a new entry.</div>}
              <div className="row g-3">
                <div className="col-xl-4 col-md-6">
                  <SelectField
                    label="Car No"
                    required
                    value={form.car}
                    options={setup.cars}
                    onChange={(v) => setField("car", v)}
                    error={errors.car}
                    disabled={disabled}
                    placeholder="Select car"
                  />
                </div>
                <div className="col-xl-2 col-md-6">
                  <DateField label="Date" required value={form.date} maxDate={setup.today} onChange={(v) => setField("date", v)} error={errors.date} disabled={disabled} />
                </div>
                <div className="col-xl-2 col-md-4">
                  <NumberField label="Quantity" required value={form.quantity} onChange={(v) => setField("quantity", v)} error={errors.quantity} disabled={disabled} decimals={3} maxInt={12} placeholder="0.000" />
                </div>
                <div className="col-xl-2 col-md-4">
                  <NumberField label="Rate" required value={form.rate} onChange={(v) => setField("rate", v)} error={errors.rate} disabled={disabled} decimals={2} maxInt={12} placeholder="0.00" />
                </div>
                <div className="col-xl-2 col-md-4">
                  <NumberField label="Km Reading" required value={form.kmReading} onChange={(v) => setField("kmReading", v)} error={errors.kmReading} disabled={disabled} decimals={0} maxInt={10} placeholder="0" />
                </div>
              </div>
              {Number(form.quantity) > 0 && Number(form.rate) > 0 && (
                <div className="epp-cf-amount">Amount: {money(String(Math.round(Number(form.quantity) * Number(form.rate) * 100) / 100))}</div>
              )}
              <div className="epp-cf-btns">
                <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={Boolean(form.id)} disabled={setup.failed} />
                <CancelButton onClick={resetForm} disabled={saving} />
              </div>
            </form>
          )}

          <div className="epp-cf-list">
            {!list && !listLoading ? (
              <div className="epp-cf-empty">Select a car to see its fuel entries.</div>
            ) : (
              <>
                <div className="epp-cf-list-head">
                  <div className="epp-cf-list-title">
                    Fuel entries of <b>{list?.car?.label || "..."}</b>
                    {list && <span className="epp-mst-count ms-2">{list.rows.length}</span>}
                    {list?.rows.length > 0 && (
                      <span className="text-muted ms-2">
                        · {totals.qty.toFixed(3)} {fuel || "units"} · {money(String(totals.amt))}
                      </span>
                    )}
                  </div>
                  <div className="epp-cf-tools">
                    <SDLSearch value={search} onChange={setSearch} placeholder="Search entries..." className="mb-0" />
                    <button type="button" className="btn btn-outline-secondary epp-cf-report-btn" onClick={() => setReport(true)} disabled={!list?.rows.length}>
                      Monthly Report
                    </button>
                  </div>
                </div>
                <SDLDataTable
                  data={listLoading ? [] : rows}
                  columns={columns}
                  dataKey="id"
                  loading={listLoading}
                  rows={25}
                  removableSort
                  tableStyle={{ minWidth: "760px", tableLayout: "fixed" }}
                  emptyMessage={listLoading ? "Loading..." : list?.rows.length ? "No entry matches the search." : "No fuel entries for this car yet."}
                />
              </>
            )}
          </div>
        </div>
      </div>

      {report && list?.car && <CarFuelReportModal car={list.car} onClose={() => setReport(false)} />}
    </>
  );
};

export default EppCarFuel;
