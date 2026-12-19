import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { getItemSpecs, saveItemSpec, searchNewSpecItems } from "../../../services/eppItemSpecService";
import EppSearchSelect from "../../item/EppSearchSelect";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppRecordsTable, { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";

const TITLE = "Item Specs";
const EMPTY = { descr: "", standard: "", revisionDate: "", revisionNo: "", active: "" };
const NEW_FORM = { ...EMPTY, active: "Y" };
const valuesOf = (r) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, r[k] ?? ""]));
const YES_NO = [
  { value: "Y", label: "Yes" },
  { value: "N", label: "No" },
];
const FAILED = { failed: true, list: [], sizes: {}, site: "" };

const COLUMNS = [
  { field: "code", header: "Item Code", sortable: true, className: "fw-semibold", style: { width: "120px" } },
  { field: "descr", header: "Description", sortable: true },
  { field: "standard", header: "Standard", sortable: true, style: { width: "100px" }, body: (r) => r.standard || "-" },
  {
    field: "revisionNo",
    header: "Revision No",
    sortable: true,
    sortFunction: (e) => [...e.data].sort((a, b) => e.order * (Number(a.revisionNo || 0) - Number(b.revisionNo || 0))),
    className: "text-end",
    alignHeader: "right",
    style: { width: "110px" },
    body: (r) => r.revisionNo || "-",
  },
  {
    field: "revisionDate",
    header: "Revision Date",
    sortable: true,
    style: { width: "130px" },
    body: (r) => r.revisionText || "-",
  },
  { field: "activeText", header: "Active", sortable: true, style: { width: "80px" } },
];

/*
 * EPP > QA > Masters > Item Specs (old qc_specification.php, "Item Specification"): an item's specification reference
 * for the chosen company. Opens on an empty form that adds one for a company item with none yet (searched as you
 * type; the description is the item's). The picker opens an existing one to change its Standard, Revision Date / No
 * or Active. Saved straight away: there is no authorization task. The navy toggle lists them all, last changed first.
 */
const EppItemSpec = ({ entry }) => {
  const [data, setData] = useState(null); // getItemSpecs response | FAILED
  const [selected, setSelected] = useState("");
  const [form, setForm] = useState(NEW_FORM);
  const [newItem, setNewItem] = useState(null); // { value, label, descr } chosen for a new row
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState("form"); // form | table

  useEffect(() => {
    let live = true;
    getItemSpecs()
      .then((res) => live && setData(ok(res, "Unable to load the item specifications.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the item specifications." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const list = useMemo(() => data?.list || [], [data]);
  const options = useMemo(() => list.map((r) => ({ value: r.code, label: `${r.code} - ${r.descr}` })), [list]);
  const sorted = useMemo(() => lastChangedFirst(list), [list]);
  const record = selected ? list.find((r) => r.code === selected) || null : null;
  const editable = Boolean(data && data.canEdit && !data.failed);

  const open = (code) => {
    if (saving) return;
    const r = list.find((x) => x.code === code);
    setSelected(r ? code : "");
    setForm(r ? valuesOf(r) : NEW_FORM);
    setNewItem(null);
    setErrors({});
  };

  const setField = (name, value) => {
    let next = value || "";
    if (name === "revisionNo") next = next.replace(/\D/g, "").slice(0, 5);
    setForm((p) => ({ ...p, [name]: next }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = async () => {
    if (saving || !editable) return;
    const next = {};
    if (!record && !newItem) next.code = "Please select the item.";
    if (!form.revisionDate) next.revisionDate = "Please select the revision date.";
    if (!form.revisionNo) next.revisionNo = "Please enter the revision number.";
    if (!form.active) next.active = "Please select Active.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveItemSpec({ ...form, code: record ? selected : newItem.value, isNew: !record });
      const saved = ok(res, "Unable to save.");
      notifySuccess(res.message);
      setData((p) => ({ ...p, list: saved.list }));
      if (saved.row) {
        setSelected(saved.row.code);
        setForm(valuesOf(saved.row));
        setNewItem(null);
      }
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: TITLE, fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const openFromTable = (code) => {
    open(code);
    setView("form");
  };
  const toggleView = () => {
    if (saving) return;
    if (view === "table") open("");
    setView(view === "table" ? "form" : "table");
  };

  if (data === null) return <SDLPageLoader />;
  const pageTitle = entry?.screen.name || TITLE;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "QA" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table"
                ? `All Item Specifications (${list.length})`
                : record
                  ? `${record.code} - ${record.descr}`
                  : "New Item Specification"}
              {data.site && <span className="text-muted fw-normal ms-2 small">Company {data.site}</span>}
            </h5>
            <div className="epp-mst-actions epp-ct-actions">
              <EppChangeLogButton
                screen="qc_specification"
                code={selected}
                title={record ? `${record.code} - ${record.descr}` : ""}
                disabled={data.failed}
              />
              <div className="epp-ct-picker">
                <SDLReactSelect
                  value={selected}
                  options={options}
                  onChange={(next) => next && (next !== selected || view === "table") && openFromTable(next)}
                  placeholder={`Items (${list.length})`}
                  isClearable={false}
                  isDisabled={saving || data.failed}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={saving || data.failed} />
            </div>
          </div>

          {view === "table" && !data.failed && (
            <EppRecordsTable
              rows={sorted}
              columns={COLUMNS}
              changedWidth="190px"
              openCode={null}
              onOpen={openFromTable}
              disabled={saving}
              view={!data.canEdit}
            />
          )}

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
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  save();
                }}
              >
                {!record && editable && (
                  <div className="row g-3 mb-3">
                    <div className="col-lg-6 col-md-12">
                      <label className="form-label">
                        Item <span className="text-danger">*</span>
                      </label>
                      <EppSearchSelect
                        value={newItem?.value || ""}
                        current={newItem}
                        search={searchNewSpecItems}
                        onChange={(value, option) => {
                          setNewItem(value ? option : null);
                          setForm((p) => ({ ...p, descr: value ? option?.descr || "" : "" }));
                          setErrors((p) => ({ ...p, code: "" }));
                        }}
                        placeholder="Type the item code or name (items with no specification yet)"
                        isDisabled={saving}
                        hasError={Boolean(errors.code)}
                      />
                      {errors.code && <div className="text-danger small mt-1">{errors.code}</div>}
                    </div>
                  </div>
                )}
                <VendorGrid
                  fields={[
                    ["descr", "Description", "formula", null, false, "col-lg-6 col-md-12", { disabled: true }],
                    ["standard", "Standard", "formula", null, false, "col-lg-3 col-md-6"],
                    ["revisionDate", "Revision Date", "date", null, true, "col-lg-3 col-md-6"],
                    ["revisionNo", "Revision No", "number", null, true, "col-lg-3 col-md-6"],
                    ["active", "Active", "select", YES_NO, true, "col-lg-3 col-md-6"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={!editable || saving}
                  sizes={data.sizes}
                  idPrefix="epp-isp"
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
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppItemSpec;
