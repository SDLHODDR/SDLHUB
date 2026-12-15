import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import Badge from "../../../../shared/components/Badge";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import EppTaskApproval from "../tasks/EppTaskApproval";
import EppSearchSelect from "./EppSearchSelect";
import ItemField from "./ItemField";
import SiteItemSpecs from "./SiteItemSpecs";
import { ITEM_STATUS_BADGE, maxLengthOf, requiredMessage } from "./itemConfig";
import {
  getSiteItem,
  getSiteItemSetup,
  saveSiteItem,
  searchSiteItemBoms,
  searchSiteItems,
} from "../../services/eppItemService";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./eppItem.css";

const C3 = "col-xl-3 col-md-4 col-sm-6";

// [name, label, type, optionsKey, required, section], as the server's EPP_SITM_FIELDS.
// Sections: main | purchase (series purchasable) | qc (QC required) | stores (series keeps stock) | location.
const FIELDS = [
  ["ITEM_TYPE", "Item Type", "select", "itemTypes", true, "main"],
  ["ITEM_SUBTYPE", "Item Sub Type", "select", "subTypes", false, "main"],
  ["UNIT", "Unit", "select", "units", true, "main"],
  ["PACK_CODE", "Pack Code", "select", "packs", false, "main"],
  ["HSN_NO", "HSN Number", "text", null, true, "main"],
  ["TAX_CHAP", "Tax Chapter", "select", "taxChapters", false, "main"],
  ["ACTIVE", "Status", "select", "active", true, "main"],
  ["MIN_ORDER_QTY", "Min Order Quantity", "num", null, true, "purchase"],
  ["MAX_ORDER_QTY", "Max Order Quantity", "num", null, false, "purchase"],
  ["PUR_LEAD_TIME", "Purchase Lead Days", "num", null, false, "purchase"],
  ["QTY_VAR_PERC", "Receipt Quantity Tolerance %", "num", null, true, "purchase"],
  ["QC_REQD", "QC Required", "select", "yesNo", true, "main"],
  ["QC_LEAD_TIME", "QC Lead Days", "num", null, true, "qc"],
  ["QTY_SAMPLE", "Sample Quantity", "num", null, false, "qc"],
  ["RE_TEST_DAYS", "Re-Test Days", "int", null, false, "qc"],
  ["MIN_QTY", "Min Balance Quantity", "num", null, true, "stores"],
  ["MAX_QTY", "Max Balance Quantity", "num", null, true, "stores"],
  ["BOM_CODE", "BOM", "bom", null, false, "stores"],
  ["REO_QTY", "Re-order Level Quantity", "num", null, true, "stores"],
  ["MIN_STK_DAY", "Minimum Stock Days", "int", null, false, "stores"],
  ["MAX_STK_DAY", "Maximum Stock Days", "int", null, false, "stores"],
  ["GENERATE_LOT_NO", "Generate Lot No", "select", "yesNo", true, "stores"],
  ["LOT_PREFIX", "Lot Prefix", "text", null, false, "stores"],
  ["LAST_LOT_SEQ", "Last Lot Sequence", "int", null, false, "stores"],
  ["LOC_CODE_APRV", "Approved", "loc", null, true, "location"],
  ["LOC_CODE_INSP", "Inspection", "loc", null, true, "location"],
  ["LOC_CODE_REJ", "Rejection", "loc", null, true, "location"],
  ["LOC_CODE_WIP", "WIP", "loc", null, true, "location"],
  ["LOC_CODE_LOSS", "Loss", "loc", null, true, "location"],
];
const BY_NAME = Object.fromEntries(FIELDS.map((f) => [f[0], f]));
const SECTION_HEAD = {
  purchase: ["Purchase Details", "ti ti-shopping-cart"],
  qc: ["QC Details", "ti ti-microscope"],
  stores: ["Stores Details", "ti ti-building-warehouse"],
  location: ["Location", "ti ti-map-pin"],
};

const shown = (series, section, qcReqd) =>
  section === "purchase"
    ? series?.PURCHASABLE === "Y"
    : section === "stores"
      ? series?.STK_OPT === "Y"
      : section === "qc"
        ? qcReqd === "Y"
        : true;

/*
 * The details of one item at the site. Every save sends them for authorization; read-only
 * when opened from a task or without the screen.
 */
const SiteItemForm = ({ item, setup, readOnly, onSaved }) => {
  const initial = useMemo(() => ({ ...item.values }), [item]);
  const [values, setValues] = useState(initial);
  const [bom, setBom] = useState(() => item.bom?.[0] || null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [cancelKey, setCancelKey] = useState(0);
  const formRef = useRef(null);
  const sizes = setup.sizes?.BCS_SITE_ITEMS || {};
  const series = item.series;
  const locked = readOnly || saving;

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const isRequired = ([name, , type, , required]) =>
    required && (type !== "loc" || (item.locations?.[name] || []).length > 0);

  const showErrors = (next) => {
    setErrors(next);
    focusFirstInvalid(formRef.current);
  };

  const handleSave = async () => {
    if (saving || readOnly) return;
    const next = {};
    FIELDS.forEach((f) => {
      const [name, label, type, , , section] = f;
      if (shown(series, section, values.QC_REQD) && isRequired(f) && !String(values[name] || "").trim())
        next[name] = requiredMessage(type === "loc" ? `${label} location` : label, type);
    });
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }
    setSaving(true);
    try {
      const res = await saveSiteItem(item.code, values);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data.item);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) showErrors(error.data.errors);
      else handleError(error, { context: "Save site item", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const field = (name, col = C3) => {
    const f = BY_NAME[name];
    const [, label, type, optionsKey, , section] = f;
    if (!shown(series, section, values.QC_REQD)) return null;
    if (type === "bom") {
      return (
        <div className={col} key={name}>
          <label className="form-label">{label}</label>
          <EppSearchSelect
            key={`${name}-${cancelKey}`}
            value={values.BOM_CODE}
            current={bom}
            search={searchSiteItemBoms}
            onChange={(value, option) => {
              setBom(option || null);
              setField("BOM_CODE", value || "");
            }}
            placeholder="Search BOM code or description"
            isDisabled={locked}
            isClearable
            hasError={Boolean(errors.BOM_CODE)}
          />
          {errors.BOM_CODE && <div className="invalid-feedback d-block">{errors.BOM_CODE}</div>}
        </div>
      );
    }
    return (
      <div className={col} key={name}>
        <ItemField
          key={`${name}-${cancelKey}`}
          idPrefix="epp-sitm"
          type={type === "loc" ? "select" : type}
          name={name}
          label={label}
          value={values[name]}
          onChange={setField}
          options={type === "loc" ? item.locations?.[name] || [] : optionsKey ? setup.options?.[optionsKey] || [] : undefined}
          required={isRequired(f)}
          error={errors[name]}
          disabled={locked}
          maxLength={maxLengthOf(sizes, name)}
        />
      </div>
    );
  };

  const readOnlyField = (label, value, col = C3) => (
    <div className={col} key={label}>
      <label className="form-label">{label}</label>
      <input type="text" className="form-control" value={value || ""} disabled readOnly />
    </div>
  );

  const section = (key, children) =>
    shown(series, key, values.QC_REQD) && (
      <div className="epp-ct-sec">
        <div className="epp-ct-section">
          <i className={SECTION_HEAD[key][1]} />
          {SECTION_HEAD[key][0]}
        </div>
        <div className="row g-3">{children}</div>
      </div>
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
      <div className="epp-ct-sec">
        <div className="row g-3">
          {readOnlyField("Item Series", series?.label || series?.code)}
          {["ITEM_TYPE", "ITEM_SUBTYPE", "UNIT", "PACK_CODE", "HSN_NO", "TAX_CHAP", "ACTIVE"].map((n) => field(n))}
          {readOnlyField("Product Code", item.item?.PHY_ATTRIB_1)}
          {readOnlyField("Category", item.item?.PHY_ATTRIB_2)}
          {readOnlyField("Manufacturing Company", item.item?.PHY_ATTRIB_3)}
          {readOnlyField("Division", item.item?.PHY_ATTRIB_4)}
        </div>
      </div>

      {section("purchase", ["MIN_ORDER_QTY", "MAX_ORDER_QTY", "PUR_LEAD_TIME", "QTY_VAR_PERC"].map((n) => field(n)))}

      <div className="epp-ct-sec">
        <div className="epp-ct-section">
          <i className={SECTION_HEAD.qc[1]} />
          {SECTION_HEAD.qc[0]}
        </div>
        <div className="row g-3">{["QC_REQD", "QC_LEAD_TIME", "QTY_SAMPLE", "RE_TEST_DAYS"].map((n) => field(n))}</div>
      </div>

      {section("stores", [
        readOnlyField("Stock Maintenance", series?.STK_OPT === "Y" ? "Yes" : "No"),
        ...["MIN_QTY", "MAX_QTY", "BOM_CODE", "REO_QTY", "MIN_STK_DAY", "MAX_STK_DAY", "GENERATE_LOT_NO", "LOT_PREFIX", "LAST_LOT_SEQ"].map(
          (n) => field(n),
        ),
      ])}

      {section(
        "location",
        ["LOC_CODE_APRV", "LOC_CODE_INSP", "LOC_CODE_REJ", "LOC_CODE_WIP", "LOC_CODE_LOSS"].map((n) => field(n)),
      )}
      {!readOnly && Object.values(item.locations || {}).every((l) => !l.length) && (
        <div className="epp-vnd-note">
          <i className="ti ti-alert-triangle" />
          <span>
            Item series {series?.code} has no locations for site {item.site}. Set them on the Item Series screen.
          </span>
        </div>
      )}

      {!readOnly && (
        <div className="epp-vnd-form-actions">
          <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing />
          <CancelButton
            onClick={() => {
              setValues(initial);
              setBom(item.bom?.[0] || null);
              setErrors({});
              setCancelKey((k) => k + 1);
            }}
            disabled={saving}
          />
        </div>
      )}
    </form>
  );
};

/*
 * EPP > Site Items (old site_item.php): an item's details at the EPP site (items are added to
 * sites on the Items screen). Each save sends them for authorization (the "site_items" task).
 * Opened from a task (`task` given, by EppTaskOpen): the task's item at the task's site,
 * read-only, with Authorize / Reject on top. onTaskChange(task) gets the task after a decision.
 */
const EppSiteItem = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const taskId = task?.id || "";
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState(taskMode ? { value: task.tranCode, label: task.tranCode } : null);
  const [result, setResult] = useState({ key: null, data: null });
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    getSiteItemSetup(taskId)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the Site Items page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load site items page", fallback: "Unable to load the Site Items page." });
        setSetup({ options: {}, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, [taskId]);

  const requestKey = selected?.value ? `${selected.value}#${reload}` : null;
  useEffect(() => {
    if (!requestKey || !setup || setup.failed) return undefined;
    let active = true;
    getSiteItem(selected.value, taskId)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the site item.");
        if (active) setResult({ key: requestKey, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load site item", fallback: "Unable to load the site item." });
        setResult({ key: requestKey, data: null });
      });
    return () => {
      active = false;
    };
    // selected.value is part of requestKey
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [requestKey, setup, taskId]);

  const pageTitle = entry?.screen.name || "Site Items";
  if (setup === null) return <SDLPageLoader />;

  const loading = Boolean(requestKey) && result.key !== requestKey && !setup.failed;
  const item = requestKey && !loading ? result.data : null;
  const readOnly = taskMode || !setup.canEdit;
  const status = ITEM_STATUS_BADGE[item?.status] || [item?.status || "-", "bg-secondary"];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{taskMode ? `Authorize ${pageTitle}` : pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Site Items" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Inventory" },
                  { text: entry?.menu.name || "Masters" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            setReload((v) => v + 1);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {item ? "Site Item Details" : "Site Items"}
              {setup.site && (
                <span className="text-muted fw-normal ms-2" style={{ fontSize: 14 }}>
                  Site <b>{setup.site}</b>
                </span>
              )}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <EppChangeLogButton screen="site_item" code={selected?.value} title={selected?.label} disabled={setup.failed} />
                <div className="epp-vnd-picker">
                  <EppSearchSelect
                    value={selected?.value || ""}
                    current={selected}
                    search={searchSiteItems}
                    onChange={(value, option) => value && value !== selected?.value && setSelected(option)}
                    placeholder={`Search item code or description (${setup.count || 0})`}
                    isDisabled={setup.failed}
                  />
                </div>
              </div>
            )}
          </div>

          {loading && <SDLPageLoader />}

          {!selected && !setup.failed && (
            <div className="text-center text-muted py-5">
              Search an item kept at your site to view its details. Items are added to sites on the Items screen.
            </div>
          )}

          {selected && !loading && !item && !setup.failed && (
            <div className="text-center text-muted py-5">Unable to load this site item.</div>
          )}

          {item && (
            <>
              <div className="epp-vnd-head">
                <span className="epp-vnd-code">
                  {item.code}
                  {item.descr && <> - {item.descr}</>}
                </span>
                <Badge text={status[0]} className={status[1]} />
                {item.changedOn && (
                  <span>
                    <i className="ti ti-history" /> Last changed on <b>{item.changedOn}</b>
                    {item.changedBy && (
                      <>
                        {" "}
                        by <b>{item.changedBy}</b>
                      </>
                    )}
                  </span>
                )}
              </div>

              {!taskMode && item.openTask && (
                <div className="epp-vnd-note">
                  <i className="ti ti-clock" />
                  <span>
                    This site item is awaiting authorization. You can still change it; further changes go into the same
                    request.
                  </span>
                </div>
              )}
              {!taskMode && !item.openTask && item.status === "T" && (
                <div className="epp-vnd-note">
                  <i className="ti ti-alert-triangle" />
                  <span>This site item isn't authorized yet. Complete its details and save to send it for authorization.</span>
                </div>
              )}

              <SiteItemForm
                key={`${item.code}/${item.changedOn}/${item.status}`}
                item={item}
                setup={setup}
                readOnly={readOnly}
                onSaved={(saved) => setResult({ key: requestKey, data: saved })}
              />

              <SiteItemSpecs
                item={item}
                maxLength={maxLengthOf(setup.sizes?.BCS_SITE_ITEM_SPECS, "SPECS")}
                readOnly={readOnly}
                onChanged={(specs) => setResult((prev) => ({ ...prev, data: { ...prev.data, specs } }))}
              />
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppSiteItem;
