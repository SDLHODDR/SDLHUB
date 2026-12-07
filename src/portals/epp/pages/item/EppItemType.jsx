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
import EppAddButton from "../../components/common/EppAddButton";
import CustField from "../vendor/customer/CustField";
import { getItemTypes, saveItemType } from "../../services/eppItemService";
import { ITEM_STATUS_BADGE, ITEM_STATUS_OPTIONS } from "./itemConfig";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/customer/eppCustomer.css";

const NEW = "__new__";

/* The form of one item type (`type` null = new); the code is fixed once saved. */
const ItemTypeForm = ({ type, sizes, onSaved }) => {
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
    <CustField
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
      <div className="epp-cust-form-actions">
        <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={Boolean(type)} />
        <CancelButton
          onClick={() => {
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
 * change its description or status.
 */
const EppItemType = ({ entry }) => {
  const [data, setData] = useState(null); // { types, sizes }
  const [selected, setSelected] = useState(NEW);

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
            <h5 className="epp-mst-title">{isNew ? "New Item Type" : "Item Type Details"}</h5>
            <div className="epp-mst-actions epp-cust-actions">
              <div className="epp-cust-picker">
                <SDLReactSelect
                  value={isNew ? "" : selected}
                  options={options}
                  onChange={(next) => next && setSelected(next)}
                  placeholder={`Select item type (${options.length})`}
                  isClearable={false}
                  isDisabled={data.failed}
                />
              </div>
              <EppAddButton onClick={() => setSelected(NEW)} disabled={data.failed || isNew} />
            </div>
          </div>

          {type && (
            <div className="epp-cust-head">
              <span className="epp-cust-code">
                {type.code}
                {type.descr && <> - {type.descr}</>}
              </span>
              <Badge text={status[0]} className={status[1]} />
            </div>
          )}

          {!data.failed && (isNew || type) && (
            <ItemTypeForm
              key={isNew ? NEW : `${type.code}/${type.descr}/${type.status}`}
              type={type}
              sizes={data.sizes || {}}
              onSaved={({ code, types }) => {
                setData((prev) => ({ ...prev, types }));
                setSelected(code);
              }}
            />
          )}
        </div>
      </div>
    </>
  );
};

export default EppItemType;
