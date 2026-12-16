import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactMultiSelect from "../../../../shared/components/form/SDLReactMultiSelect";
import Badge from "../../../../shared/components/Badge";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { focusFirstInvalid } from "../../../../shared/utils/focusFirstInvalid";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppAddButton from "../../components/common/EppAddButton";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import EppSearchSelect from "./EppSearchSelect";
import ItemField from "./ItemField";
import { ITEM_STATUS_BADGE, maxLengthOf, requiredMessage, withGroups } from "./itemConfig";
import { getItem, getItemSetup, saveItem, searchItems } from "../../services/eppItemService";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./eppItem.css";

const NEW = "__new__";
const C3 = "col-xl-3 col-md-4 col-sm-6";

// [name, label, type, optionsKey, required, col, unit], in the old page's order.
const FIELDS = [
  ["DESCR", "Description", "text", null, true, "col-xl-6 col-md-8"],
  ["STATUS", "Status", "select", "statuses", true, C3],
  ["PHY_ATTRIB_1", "Product Code", "text", null, false, C3],
  ["PHY_ATTRIB_2", "Category", "text", null, false, C3],
  ["PHY_ATTRIB_3", "Manufacturing Company", "text", null, false, C3],
  ["PHY_ATTRIB_4", "Original Division", "select", "divisions", false, C3],
  ["TRACK_SHELF_LIFE", "Track Shelf Life", "select", "yesNo", true, C3],
  ["MIN_SHELF_LIFE", "Minimum Shelf Life", "int", null, false, C3, "Month"],
  ["SHELF_LIFE", "Shelf Life", "int", null, false, C3, "Month"],
  ["NO_SALES_MONTH", "No Sale Before Lot Expiry", "int", null, false, C3, "Month"],
];
const SHELF = ["MIN_SHELF_LIFE", "SHELF_LIFE"];
const emptyValues = () => ({ ...Object.fromEntries(FIELDS.map(([name]) => [name, ""])), STATUS: "A" });

/** The item's sites as the form keeps them: { SITE: series } for the ticked ones. */
const sitesOf = (item) => Object.fromEntries(Object.entries(item?.sites || {}).map(([s, r]) => [s, r.series]));

/*
 * The form of one item (`item` null = new): its details, mapped divisions, and the sites that
 * keep it with each site's item series.
 */
const ItemForm = ({ item, setup, onSaved }) => {
  const initialValues = useMemo(() => ({ ...emptyValues(), ...(item?.values || {}) }), [item]);
  const initialSites = useMemo(() => sitesOf(item), [item]);
  const [values, setValues] = useState(initialValues);
  const [divisions, setDivisions] = useState(() => item?.divisions || []);
  const [sites, setSites] = useState(initialSites);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [cancelKey, setCancelKey] = useState(0);
  const formRef = useRef(null);
  const sizes = setup.sizes?.BCS_ITEM || {};
  const options = setup.options || {};
  const seriesOptions = options.series || [];
  const shelf = values.TRACK_SHELF_LIFE === "Y";
  const siteRows = useMemo(() => withGroups(setup.sites || []), [setup]);

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const setSite = (site, on, series) => {
    setSites((prev) => {
      const next = { ...prev };
      if (on) next[site] = series ?? prev[site] ?? "";
      else delete next[site];
      return next;
    });
    setErrors((prev) => ({ ...prev, [`site.${site}`]: "", sites: "" }));
  };

  const showErrors = (next) => {
    setErrors(next);
    focusFirstInvalid(formRef.current);
  };

  const handleSave = async () => {
    if (saving) return;
    const next = {};
    FIELDS.forEach(([name, label, type, , required]) => {
      if (required && !String(values[name] || "").trim()) next[name] = requiredMessage(label, type);
    });
    Object.entries(sites).forEach(([site, series]) => {
      if (!series) next[`site.${site}`] = `Please select the item series for ${site}.`;
    });
    if (!item && !Object.keys(sites).length) next.sites = "Please tick at least one site and select its item series.";
    if (Object.keys(next).length) {
      showErrors(next);
      return;
    }

    const removed = Object.keys(initialSites).filter((s) => !(s in sites));
    if (removed.length) {
      const ok = await confirmAction(
        `Remove this item from ${removed.length === 1 ? "site" : "sites"} ${removed.join(", ")}?`,
        "Its site item details there are deleted.",
        { confirmButtonClass: "dreampos-btn-danger" },
      );
      if (!ok) return;
    }

    setSaving(true);
    try {
      const res = await saveItem(item?.code || "", values, divisions, sites);
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      onSaved(res.data.item);
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) showErrors(error.data.errors);
      else handleError(error, { context: "Save item", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const field = ([name, label, type, optionsKey, required, col, unit]) => {
    if (SHELF.includes(name) && !shelf) return null;
    return (
      <div className={col} key={name}>
        <ItemField
          key={`${name}-${cancelKey}`}
          idPrefix="epp-item"
          type={type}
          name={name}
          label={label}
          value={values[name]}
          onChange={setField}
          options={optionsKey ? options[optionsKey] || [] : undefined}
          required={required}
          error={errors[name]}
          disabled={saving}
          maxLength={maxLengthOf(sizes, name)}
          unit={unit}
        />
      </div>
    );
  };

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
          {FIELDS.slice(0, 9).map(field)}
          <div className={C3}>
            <label className="form-label">Map Division</label>
            <SDLReactMultiSelect
              key={`div-${cancelKey}`}
              value={divisions}
              options={options.divisions || []}
              onChange={(next) => {
                setDivisions(next || []);
                setErrors((prev) => ({ ...prev, divisions: "" }));
              }}
              isDisabled={saving}
              hasError={Boolean(errors.divisions)}
            />
            {errors.divisions && <div className="invalid-feedback d-block">{errors.divisions}</div>}
          </div>
          {field(FIELDS[9])}
        </div>
      </div>

      <div className="epp-ct-sec">
        <div className="epp-ct-section">
          <i className="ti ti-building-warehouse" />
          Site Item
          <span className="epp-mst-count ms-2">{Object.keys(sites).length}</span>
        </div>
        <div className="epp-vnd-note mb-2">
          <i className="ti ti-info-circle" />
          <span>
            Tick the sites that keep this item and choose its item series there. A site added (or given another series)
            takes the series' site settings and waits for its Site Item details and authorization.
          </span>
        </div>
        {errors.sites && (
          <div className="is-invalid invalid-feedback d-block mb-2" tabIndex={-1}>
            {errors.sites}
          </div>
        )}
        <div className="epp-item-grid-wrap">
          <table className="table table-bordered table-sm epp-item-grid">
            <thead>
              <tr>
                <th className="text-center" style={{ width: 50 }}>
                  #
                </th>
                <th style={{ width: 120 }}>Site Code</th>
                <th>Item Series</th>
                <th style={{ width: 200 }}>Site Item</th>
              </tr>
            </thead>
            <tbody>
              {siteRows.flatMap((s) => {
                const on = s.code in sites;
                const error = errors[`site.${s.code}`];
                const saved = item?.sites?.[s.code];
                const badge = saved && ITEM_STATUS_BADGE[saved.status];
                const rows = [];
                if (s.firstOfGroup) {
                  rows.push(
                    <tr className="epp-item-group" key={`g-${s.finEntity}`}>
                      <td colSpan={4}>{s.finEntity || "-"}</td>
                    </tr>,
                  );
                }
                rows.push(
                  <tr key={s.code} className={on ? "is-on" : undefined}>
                    <td className="text-center">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        checked={on}
                        onChange={(event) => setSite(s.code, event.target.checked)}
                        disabled={saving}
                        aria-label={`Keep at ${s.code}`}
                      />
                    </td>
                    <td className="fw-semibold">
                      {s.code}
                      {s.code === setup.site && <span className="text-muted fw-normal"> (your site)</span>}
                    </td>
                    <td>
                      <select
                        className={`form-select form-select-sm${error ? " is-invalid" : ""}`}
                        value={sites[s.code] ?? ""}
                        onChange={(event) => setSite(s.code, true, event.target.value)}
                        disabled={saving}
                        aria-label={`Item series at ${s.code}`}
                      >
                        <option value="">Please Select</option>
                        {sites[s.code] && !seriesOptions.some((o) => o.value === sites[s.code]) && (
                          <option value={sites[s.code]}>{sites[s.code]}</option>
                        )}
                        {seriesOptions.map((o) => (
                          <option key={o.value} value={o.value}>
                            {o.label}
                          </option>
                        ))}
                      </select>
                      {error && <div className="epp-item-err">{error}</div>}
                    </td>
                    <td>
                      {saved ? (
                        <Badge
                          text={(badge?.[0] || saved.status || "-") + (saved.active === "N" ? " / Inactive" : "")}
                          className={badge?.[1] || "bg-secondary"}
                        />
                      ) : (
                        <span className="text-muted">{on ? "New" : "-"}</span>
                      )}
                    </td>
                  </tr>,
                );
                return rows;
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="epp-vnd-form-actions">
        <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={Boolean(item)} />
        <CancelButton
          onClick={() => {
            setValues(initialValues);
            setDivisions(item?.divisions || []);
            setSites(initialSites);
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
 * EPP > Items (old item.php). Opens on an empty new-item form (its code is generated for the
 * EPP site on save); search an item to change it.
 */
const EppItem = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState({ value: NEW, label: "" });
  const [result, setResult] = useState({ key: null, data: null });

  useEffect(() => {
    let active = true;
    getItemSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the Items page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load items page", fallback: "Unable to load the Items page." });
        setSetup({ options: {}, sites: [], sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const requestKey = selected.value !== NEW ? selected.value : null;
  useEffect(() => {
    if (!requestKey) return undefined;
    let active = true;
    getItem(requestKey)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the item.");
        if (active) setResult({ key: requestKey, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load item", fallback: "Unable to load the item." });
        setResult({ key: requestKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [requestKey]);

  const pageTitle = entry?.screen.name || "Items";
  if (setup === null) return <SDLPageLoader />;

  const isNew = selected.value === NEW;
  const loading = Boolean(requestKey) && result.key !== requestKey;
  const item = !isNew && !loading ? result.data : null;
  const status = ITEM_STATUS_BADGE[item?.status] || [item?.status || "-", "bg-secondary"];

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
            <h5 className="epp-mst-title">{isNew ? "New Item" : "Item Details"}</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <EppChangeLogButton screen="item" code={isNew ? "" : selected.value} title={isNew ? "" : selected.label} disabled={setup.failed} />
              <div className="epp-vnd-picker">
                <EppSearchSelect
                  value={isNew ? "" : selected.value}
                  current={isNew ? null : selected}
                  search={searchItems}
                  onChange={(value, option) => value && value !== selected.value && setSelected(option)}
                  placeholder={`Search item code or description (${setup.count || 0})`}
                  isDisabled={setup.failed}
                />
              </div>
              <EppAddButton onClick={() => setSelected({ value: NEW, label: "" })} disabled={setup.failed || isNew} />
            </div>
          </div>

          {loading && <SDLPageLoader />}

          {!isNew && !loading && !item && <div className="text-center text-muted py-5">Unable to load this item.</div>}

          {item && (
            <div className="epp-vnd-head">
              <span className="epp-vnd-code">
                {item.code}
                {item.values?.DESCR && <> - {item.values.DESCR}</>}
              </span>
              <Badge text={status[0]} className={status[1]} />
              {item.itemSer && (
                <span>
                  Item series <b>{item.itemSer}</b>
                </span>
              )}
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
          )}

          {isNew && (
            <div className="epp-vnd-note">
              <i className="ti ti-info-circle" />
              <span>
                The item code is generated for your EPP site ({setup.site || "not chosen"}) from the first letter of the
                description.
              </span>
            </div>
          )}

          {!setup.failed && (isNew || item) && (
            <ItemForm
              key={isNew ? NEW : `${item.code}/${item.changedOn}`}
              item={isNew ? null : item}
              setup={setup}
              onSaved={(saved) => {
                setResult({ key: saved.code, data: saved });
                setSelected({ value: saved.code, label: `${saved.code} - ${saved.values?.DESCR || ""}` });
                setSetup((prev) => (isNew ? { ...prev, count: (prev.count || 0) + 1 } : prev));
              }}
            />
          )}
        </div>
      </div>
    </>
  );
};

export default EppItem;
