import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import Badge from "../../../../shared/components/Badge";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../components/common/EppRecordsTable";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import VendorField from "../vendor/common/VendorField";
import { getItemTypes, saveItemType } from "../../services/eppItemService";
import { ITEM_STATUS_BADGE, ITEM_STATUS_OPTIONS } from "./itemConfig";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const NEW = "__new__";

/* The form of one item type (`type` null = new); the code is fixed once saved. */
const ItemTypeForm = ({ type, sizes, onSaved, onCancel }) => {
  const initial = useMemo(
    () => ({ ITEM_TYPE: type?.code || "", DESCR: type?.descr || "", STATUS: type?.status || "A" }),
    [type],
  );
  const [values, setValues] = useState(initial);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [cancelKey, setCancelKey] = useState(0);
  const formRef = useRef(null);

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const showErrors = (next) => {
    setErrors(next);
    focusFirstInvalid(formRef.current);
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {};
    if (!values.ITEM_TYPE.trim()) next.ITEM_TYPE = "Please enter the item type.";
    if (!values.DESCR.trim()) next.DESCR = "Please enter the description.";
    if (!values.STATUS) next.STATUS = "Please select the status.";
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }
    setSaving(true);
    try {
      const res = await saveItemType(type?.code || "", values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) showErrors(error.data.errors);
      else handleError(error, { context: "Save item type", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const field = (name, label, props) => (
    <VendorField
      key={`${name}-${cancelKey}`}
      idPrefix="epp-itype"
      name={name}
      label={label}
      value={values[name]}
      onChange={setField}
      required
      error={errors[name]}
      maxLength={sizes[name]}
      {...props}
      disabled={saving || props?.disabled}
    />
  );

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        handleSave();
      }}
    >
      <div className="row g-3">
        <div className="col-xl-2 col-md-4 col-sm-6">{field("ITEM_TYPE", "Item Type", { disabled: Boolean(type) })}</div>
        <div className="col-xl-6 col-md-8">{field("DESCR", "Description")}</div>
        <div className="col-xl-2 col-md-4 col-sm-6">
          {field("STATUS", "Status", { type: "select", options: ITEM_STATUS_OPTIONS })}
        </div>
      </div>
      <div className="epp-vnd-form-actions">
        <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={Boolean(type)} />
        <CancelButton
          onClick={() => {
            // A saved type: close it (empty form, nothing picked). A new type: clear the form.
            if (type && onCancel) {
              onCancel();
              return;
            }
            setValues(initial);
            setErrors({});
            setCancelKey((k) => k + 1);
          }}
          disabled={saving}
        />
      </div>
    </form>
  );
};

/*
 * EPP > Item Type (old item_type.php). Opens on an empty new-type form; pick a type to
 * change its description or status. The navy toggle beside the picker shows every type in a table.
 */
const EppItemType = ({ entry }) => {
  const [data, setData] = useState(null); // { types, sizes }
  const [selected, setSelected] = useState(NEW);
  const [view, setView] = useState("form"); // form | table

  useEffect(() => {
    let active = true;
    getItemTypes()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the item types.");
        if (active) setData(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load item types", fallback: "Unable to load the item types." });
        setData({ types: [], sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const options = useMemo(
    () =>
      (data?.types || []).map((t) => ({ value: t.code, label: t.label + (t.status === "A" ? "" : " (Inactive)") })),
    [data],
  );

  const pageTitle = entry?.screen.name || "Item Type";
  if (data === null) return <SDLPageLoader />;

  const isNew = selected === NEW;
  const type = isNew ? null : data.types.find((t) => t.code === selected) || null;
  const status = ITEM_STATUS_BADGE[type?.status] || [type?.status || "-", "bg-secondary"];

  // Table <-> form; back to the form shows the empty form.
  const toggleView = () => {
    if (view === "table") setSelected(NEW);
    setView(view === "table" ? "form" : "table");
  };
  const openFromTable = (code) => {
    setSelected(code);
    setView("form");
  };
  const recordsTable = (
    <EppRecordsTable
      rows={data.types}
      columns={[
        { field: "code", header: "Item Type", sortable: true, className: "fw-semibold", style: { width: "130px" } },
        { field: "descr", header: "Description", sortable: true },
        {
          field: "status",
          header: "Status",
          sortable: true,
          style: { width: "110px" },
          body: (t) => ITEM_STATUS_OPTIONS.find((o) => o.value === t.status)?.label || t.status,
        },
      ]}
      openCode={view === "form" ? selected : null}
      onOpen={openFromTable}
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
            { text: entry?.module.name || "Inventory" },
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
                ? `All Item Types (${data.types.length})`
                : isNew
                  ? "New Item Type"
                  : "Item Type Details"}
            </h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppChangeLogButton screen="item_type" code={isNew ? "" : selected} disabled={data.failed} />
              <div className="epp-vnd-picker">
                <SDLReactSelect
                  value={isNew ? "" : selected}
                  options={options}
                  onChange={(next) => next && openFromTable(next)}
                  placeholder={`Select item type (${options.length})`}
                  isClearable={false}
                  isDisabled={data.failed}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={data.failed} />
            </div>
          </div>

          {view === "table" && !data.failed && recordsTable}

          {view === "form" && type && (
            <div className="epp-vnd-head">
              <span className="epp-vnd-code">
                {type.code}
                {type.descr && <> - {type.descr}</>}
              </span>
              <Badge text={status[0]} className={status[1]} />
            </div>
          )}

          {view === "form" && !data.failed && (isNew || type) && (
            <ItemTypeForm
              key={isNew ? NEW : `${type.code}/${type.descr}/${type.status}`}
              type={type}
              sizes={data.sizes || {}}
              onSaved={({ code, types }) => {
                setData((prev) => ({ ...prev, types }));
                setSelected(code);
              }}
              onCancel={() => setSelected(NEW)}
            />
          )}

          {view === "form" && !data.failed && type && (
            <>
              <EppRecordsTitle>All Item Types ({data.types.length})</EppRecordsTitle>
              {recordsTable}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppItemType;
