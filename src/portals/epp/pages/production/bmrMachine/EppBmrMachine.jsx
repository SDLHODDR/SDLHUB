import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { getBmrMachines, saveBmrMachine } from "../../../services/eppBmrMachineService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok, withValue } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";

const EMPTY = { typeId: "", descr: "", capacity: "", minQty: "", unit: "", assetCode: "" };
const valuesOf = (r) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, r[k]]));
const WHOLE = ["capacity", "minQty"];
const FAILED = { failed: true, list: [], types: [], units: [], sizes: {}, site: "" };

const number = (field, header) => ({
  field,
  header,
  sortable: true,
  sortFunction: (e) => [...e.data].sort((a, b) => e.order * (Number(a[field]) - Number(b[field]))),
  className: "text-end",
  alignHeader: "right",
  style: { width: "120px" },
});
const COLUMNS = [
  { field: "typeName", header: "Machine Type", sortable: true, body: (r) => r.typeName || "-" },
  { field: "descr", header: "Machine Description", sortable: true, className: "fw-semibold" },
  { field: "site", header: "Company", sortable: true, body: (r) => r.site || "-", style: { width: "100px" } },
  number("capacity", "Machine Capacity"),
  number("minQty", "Process Minimum Qty"),
  { field: "unit", header: "Unit", sortable: true, style: { width: "75px" } },
  { field: "assetCode", header: "Asset Code", sortable: true, body: (r) => r.assetCode || "-" },
];

/*
 * EPP > Production > Masters > BMR Machine (old bmr_machine_edit.php): the machines a work order's process can be given.
 * Opens on an empty form that adds a machine to the chosen company; the picker opens one to change it. With a machine
 * type chosen, that type's machines are listed below the form (as before). The navy toggle beside the picker lists
 * every machine with an Update button. Cancel goes back to the empty form.
 */
const EppBmrMachine = ({ entry }) => {
  const [data, setData] = useState(null); // getBmrMachines response | FAILED
  const [selected, setSelected] = useState(""); // id of the open machine, "" = new
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState("form"); // form | table

  useEffect(() => {
    let live = true;
    getBmrMachines()
      .then((res) => live && setData(ok(res, "Unable to load the machines.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "BMR Machine", fallback: "Unable to load the machines." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const list = data?.list || [];
  const record = selected ? list.find((r) => r.id === selected) || null : null;
  const editable = Boolean(data && data.canEdit && !data.failed);

  const open = (id) => {
    if (saving) return;
    const r = list.find((x) => x.id === id);
    setSelected(r ? id : "");
    setForm(r ? valuesOf(r) : EMPTY);
    setErrors({});
  };

  const setField = (name, value) => {
    const next = WHOLE.includes(name) ? value.replace(/\D/g, "") : value || "";
    setForm((p) => ({ ...p, [name]: next }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = async () => {
    if (saving || !editable) return;
    const next = {};
    if (!form.typeId) next.typeId = "Please select the machine type.";
    if (!form.descr.trim()) next.descr = "Please enter the machine description.";
    if (!form.capacity) next.capacity = "Please enter the machine capacity.";
    if (!form.minQty) next.minQty = "Please enter the process minimum quantity.";
    else if (form.capacity && Number(form.minQty) > Number(form.capacity))
      next.minQty = "Can't be more than the machine capacity.";
    if (!form.unit) next.unit = "Please select the unit.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveBmrMachine({ ...form, id: selected });
      const saved = ok(res, "Unable to save.");
      notifySuccess(res.message);
      setData((p) => ({ ...p, list: saved.list }));
      const r = saved.list.find((x) => x.id === saved.id);
      setSelected(r ? r.id : "");
      setForm(r ? valuesOf(r) : EMPTY);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Save BMR Machine", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const openFromTable = (id) => {
    open(id);
    setView("form");
  };
  // Table <-> form; back to the form shows the empty form.
  const toggleView = () => {
    if (saving) return;
    if (view === "table") open("");
    setView(view === "table" ? "form" : "table");
  };

  const pageTitle = entry?.screen.name || "BMR Machine";
  if (data === null) return <SDLPageLoader />;

  const typeName = data.types.find((t) => t.value === form.typeId)?.label || record?.typeName || "";
  const ofType = form.typeId ? list.filter((r) => r.typeId === form.typeId) : [];
  const company = record ? record.site : data.site;
  const table = (rows) => (
    <EppRecordsTable
      rows={rows}
      columns={COLUMNS}
      openCode={view === "form" ? selected || null : null}
      onOpen={openFromTable}
      disabled={saving}
      view={!editable}
    />
  );

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Production" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table" ? `All Machines (${list.length})` : record ? record.descr : "New Machine"}
              {view === "form" && company && <span className="text-muted fw-normal ms-2 small">Company {company}</span>}
            </h5>
            <div className="epp-mst-actions epp-ct-actions">
              <EppChangeLogButton
                screen="bmr_machine"
                code={selected}
                title={record?.descr || ""}
                disabled={data.failed}
              />
              <div className="epp-ct-picker">
                <SDLReactSelect
                  value={selected}
                  options={list.map((r) => ({ value: r.id, label: r.label }))}
                  onChange={(next) => next && (next !== selected || view === "table") && openFromTable(next)}
                  placeholder={`Machines (${list.length})`}
                  isClearable={false}
                  isDisabled={saving || data.failed}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={saving || data.failed} />
            </div>
          </div>

          {view === "table" && !data.failed && table(lastChangedFirst(list))}

          {view === "form" && (
            <>
              {record?.changedOn && (
                <div className="epp-ct-changed">
                  <i className="ti ti-history" /> Last changed on <b>{record.changedOn}</b>
                  {record.changedBy && (
                    <>
                      {" "}
                      by <b>{record.changedBy}</b>
                    </>
                  )}
                </div>
              )}
              {record && !record.site && editable && data.site && (
                <div className="alert alert-warning py-2">
                  This machine has no company, so work orders don&apos;t offer it. Updating it here sets the company to{" "}
                  <b>{data.site}</b>.
                </div>
              )}
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  save();
                }}
              >
                <VendorGrid
                  fields={[
                    ["typeId", "Machine Type", "select", withValue(data.types, form.typeId), true, "col-lg-3 col-md-6"],
                    // "formula": text kept as typed (plain text fields are shown in capitals).
                    ["descr", "Machine Description", "formula", null, true, "col-lg-6 col-md-6"],
                    ["assetCode", "Asset Code", "formula", null, false, "col-lg-3 col-md-6"],
                    ["capacity", "Machine Capacity", "number", null, true, "col-lg-3 col-md-6"],
                    ["minQty", "Process Minimum Quantity", "number", null, true, "col-lg-3 col-md-6"],
                    ["unit", "Unit", "select", withValue(data.units, form.unit), true, "col-lg-3 col-md-6"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={!editable || saving}
                  sizes={data.sizes}
                  idPrefix="epp-bmc"
                />
                <div className="d-flex justify-content-center gap-2 mt-4">
                  {editable && (
                    <SaveButton type="submit" onClick={undefined} isSubmitting={saving}>
                      {record ? "Update" : "Save"}
                    </SaveButton>
                  )}
                  <CancelButton onClick={() => open("")} disabled={saving} />
                </div>
              </form>

              {form.typeId && (
                <>
                  <EppRecordsTitle>
                    {typeName} Machines ({ofType.length})
                  </EppRecordsTitle>
                  {table(ofType)}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppBmrMachine;
