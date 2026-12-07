import { Fragment, useEffect, useMemo, useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { getSupplierOptions, saveSupplier } from "../../../services/eppSupplierService";
import EppModal from "../../../components/common/EppModal";
import EppAddButton from "../../../components/common/EppAddButton";
import VendorRowsTab from "../common/VendorRowsTab";
import VendorGrid from "../common/VendorGrid";
import { labelOf, required, show } from "../common/vendorHelpers";

/* The list tabs of the Supplier page: Site Supplier and Supplier Items. */

/* ---------- Site Supplier (BCS_SITE_SUPPLIER), one row per site, never deleted ---------- */

const SITE_EMPTY = { SITE_CODE: "", TAX_CLASS: "", QC_REQD: "", SITE_CODE_PAY: "", CR_TERM: "" };

const SiteForm = ({ values, setField, errors, disabled, isNew, setup, supplier }) => {
  const o = setup.options;
  const used = new Set(supplier.sites.map((s) => s.SITE_CODE));
  return (
    <VendorGrid
      idPrefix="epp-supp-site"
      values={values}
      setField={setField}
      errors={errors}
      disabled={disabled}
      fields={[
        [
          "SITE_CODE",
          "Site",
          "select",
          isNew ? o.sites.filter((s) => !used.has(s.value)) : o.sites,
          isNew,
          "col-lg-2 col-md-4",
          { disabled: !isNew },
        ],
        ["TAX_CLASS", "Tax Class", "select", o.taxClasses, false, "col-lg-3 col-md-4"],
        ["QC_REQD", "QC Required", "select", o.yesNo, true, "col-lg-2 col-md-4"],
        ["SITE_CODE_PAY", "Site Code Pay", "select", o.sites, true, "col-lg-2 col-md-4"],
        ["CR_TERM", "Credit Term", "select", o.creditTerms, true, "col-lg-3 col-md-4"],
      ]}
    />
  );
};

export const SitesTab = ({ supplier, setup, readOnly, onChanged }) => {
  const o = setup.options;
  return (
    <VendorRowsTab
      rows={supplier.sites}
      save={(row) => saveSupplier("site", supplier.code, row)}
      recordOf={(data) => data.supplier}
      noun="Site"
      title="Sites"
      canDelete={false}
      readOnly={readOnly}
      onChanged={onChanged}
      emptyRow={SITE_EMPTY}
      Form={SiteForm}
      formProps={{ setup, supplier }}
      inline
      describe={(r) => labelOf(o.sites, r.SITE_CODE)}
      validate={(v, isNew) =>
        required(v, [
          ...(isNew ? [["SITE_CODE", "Please select the site."]] : []),
          ["QC_REQD", "Please select whether QC is required."],
          ["SITE_CODE_PAY", "Please select the site code pay."],
          ["CR_TERM", "Please select the credit term."],
        ])
      }
      columns={[
        {
          header: "Site",
          body: (r) => <span className="epp-vnd-strong">{labelOf(o.sites, r.SITE_CODE)}</span>,
          style: { minWidth: "180px" },
        },
        { header: "Tax Class", body: (r) => show(labelOf(o.taxClasses, r.TAX_CLASS)), style: { minWidth: "180px" } },
        {
          header: "QC Required",
          body: (r) => (r.QC_REQD === "Y" ? "Yes" : r.QC_REQD === "N" ? "No" : show("")),
          style: { width: "110px" },
        },
        { header: "Site Code Pay", body: (r) => show(r.SITE_CODE_PAY), style: { width: "120px" } },
        { header: "Credit Term", body: (r) => show(labelOf(o.creditTerms, r.CR_TERM)), style: { minWidth: "200px" } },
      ]}
    />
  );
};

/* ---------- Supplier Items (BCS_SUPP_SITE_ITEM) ---------- */

/** Add Item popup: every item of the site + series; tick the supplier's items and the approved ones. */
const ItemPicker = ({ supplier, site, itemSer, onClose, onSaved }) => {
  const [items, setItems] = useState(null); // [{ ITEM_CODE, DESCR, mapped, APPROVED }]
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    getSupplierOptions("pick", { code: supplier.code, site, itemSer })
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the items.");
        if (active) setItems(res.data || []);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load supplier items", fallback: "Unable to load the items." });
        setItems([]);
      });
    return () => {
      active = false;
    };
  }, [supplier.code, site, itemSer]);

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (items || []).filter((i) => !q || `${i.ITEM_CODE} ${i.DESCR}`.toLowerCase().includes(q));
  }, [items, search]);
  const picked = (items || []).filter((i) => i.mapped).length;

  const update = (code, change) =>
    setItems((prev) => prev.map((i) => (i.ITEM_CODE === code ? { ...i, ...change } : i)));
  const allVisible = visible.length > 0 && visible.every((i) => i.mapped);
  const toggleAll = (checked) => {
    const codes = new Set(visible.map((i) => i.ITEM_CODE));
    setItems((prev) =>
      prev.map((i) => (codes.has(i.ITEM_CODE) ? { ...i, mapped: checked, APPROVED: checked ? i.APPROVED : "N" } : i)),
    );
  };

  const handleSave = async () => {
    if (saving || items === null) return;
    setSaving(true);
    try {
      const res = await saveSupplier("items", supplier.code, {
        SITE_CODE: site,
        ITEM_SER: itemSer,
        items: items.filter((i) => i.mapped).map((i) => ({ ITEM_CODE: i.ITEM_CODE, APPROVED: i.APPROVED })),
      });
      if (!res?.status) throw new Error(res?.message || "Unable to save.");
      notifySuccess(res.message || "Saved.");
      onSaved(res.data.supplier);
    } catch (error) {
      handleError(error, { context: "Save supplier items", fallback: "Unable to save." });
      setSaving(false);
    }
  };

  return (
    <EppModal
      title="Supplier Item Mapping"
      subtitle={`Site ${site} · Item Series ${itemSer} · ${picked} selected`}
      size="xl"
      busy={saving}
      onClose={onClose}
      onSubmit={handleSave}
      footer={
        <>
          <SaveButton
            type="submit"
            onClick={undefined}
            isSubmitting={saving}
            disabled={items === null || !items.length}
          />
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      {items === null ? (
        <SDLPageLoader />
      ) : (
        <>
          <div className="mb-2">
            <SDLSearch value={search} onChange={setSearch} placeholder="Search item..." className="mb-0" />
          </div>
          <div className="table-responsive epp-vnd-items-table">
            <table className="table table-bordered table-sm mb-0">
              <thead>
                <tr>
                  <th style={{ width: 50 }} className="text-center">
                    <input
                      type="checkbox"
                      className="form-check-input"
                      aria-label="Select all"
                      checked={allVisible}
                      onChange={(event) => toggleAll(event.target.checked)}
                      disabled={saving || !visible.length}
                    />
                  </th>
                  <th style={{ width: 160 }}>Item Code</th>
                  <th>Description</th>
                  <th style={{ width: 100 }} className="text-center">
                    Approved
                  </th>
                </tr>
              </thead>
              <tbody>
                {!visible.length && (
                  <tr>
                    <td colSpan={4} className="text-center text-muted py-3">
                      {items.length ? "No item matches the search." : "No items for this site and item series."}
                    </td>
                  </tr>
                )}
                {visible.map((i) => (
                  <tr key={i.ITEM_CODE}>
                    <td className="text-center">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        aria-label={`Select ${i.ITEM_CODE}`}
                        checked={i.mapped}
                        onChange={(event) =>
                          update(i.ITEM_CODE, {
                            mapped: event.target.checked,
                            APPROVED: event.target.checked ? i.APPROVED : "N",
                          })
                        }
                        disabled={saving}
                      />
                    </td>
                    <td>{i.ITEM_CODE}</td>
                    <td>{i.DESCR}</td>
                    <td className="text-center">
                      <input
                        type="checkbox"
                        className="form-check-input"
                        aria-label={`Approve ${i.ITEM_CODE}`}
                        checked={i.APPROVED === "Y"}
                        onChange={(event) =>
                          update(i.ITEM_CODE, {
                            APPROVED: event.target.checked ? "Y" : "N",
                            mapped: i.mapped || event.target.checked,
                          })
                        }
                        disabled={saving}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </EppModal>
  );
};

/**
 * Supplier Items, as the old page: pick a site of the supplier and an item series; the list
 * shows the supplier's items of that site (grouped by series). Add Item (site + series)
 * ticks the items it supplies and the approved ones.
 */
export const ItemsTab = ({ supplier, setup, readOnly, onChanged }) => {
  const [site, setSite] = useState("");
  const [itemSer, setItemSer] = useState("");
  const [result, setResult] = useState({ key: null, rows: [] });
  const [version, setVersion] = useState(0);
  const [picker, setPicker] = useState(false);

  const siteOptions = supplier.sites.map((s) => ({
    value: s.SITE_CODE,
    label: s.siteName ? `${s.SITE_CODE} - ${s.siteName}` : s.SITE_CODE,
  }));
  const key = site ? `${site}|${itemSer}|${version}` : null;

  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    getSupplierOptions("items", { code: supplier.code, site, itemSer })
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the items.");
        if (active) setResult({ key, rows: res.data || [] });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load supplier items", fallback: "Unable to load the items." });
        setResult({ key, rows: [] });
      });
    return () => {
      active = false;
    };
  }, [key, supplier.code, site, itemSer]);

  const loading = Boolean(key) && result.key !== key;
  const rows = key && !loading ? result.rows : [];

  return (
    <>
      <div className="epp-vnd-sub-toolbar">
        <h6>
          Supplier Items
          {site && !loading && <span className="epp-mst-count ms-2">{rows.length}</span>}
        </h6>
        <div className="epp-mst-actions epp-vnd-actions">
          <div className="epp-vnd-filter">
            <SDLReactSelect
              value={site}
              options={siteOptions}
              onChange={(next) => setSite(next || "")}
              placeholder={supplier.sites.length ? "Site" : "No sites yet"}
              isDisabled={!supplier.sites.length}
            />
          </div>
          <div className="epp-vnd-filter">
            <SDLReactSelect
              value={itemSer}
              options={setup.options.itemSers}
              onChange={(next) => setItemSer(next || "")}
              placeholder="Item series"
            />
          </div>
          {!readOnly && (
            <EppAddButton onClick={() => setPicker(true)} disabled={!site || !itemSer}>
              Add Item
            </EppAddButton>
          )}
        </div>
      </div>

      {!supplier.sites.length && (
        <div className="text-center text-muted py-4">Add the supplier to a site first (Site Supplier tab).</div>
      )}
      {supplier.sites.length > 0 && !site && (
        <div className="text-center text-muted py-4">
          Select a site to see the supplier&apos;s items{readOnly ? "" : "; select an item series too to add items"}.
        </div>
      )}
      {loading && <SDLPageLoader />}
      {site && !loading && (
        <div className="table-responsive">
          <table className="table table-bordered table-sm epp-task-table mb-0">
            <thead>
              <tr>
                <th style={{ width: 160 }}>Item</th>
                <th>Description</th>
                <th style={{ width: 100 }} className="text-center">
                  Approved
                </th>
              </tr>
            </thead>
            <tbody>
              {!rows.length && (
                <tr>
                  <td colSpan={3} className="text-center text-muted py-3">
                    No items{itemSer ? " in this series" : ""} for this site.
                  </td>
                </tr>
              )}
              {rows.map((r, index) => (
                <Fragment key={r.id}>
                  {r.ITEM_SER !== rows[index - 1]?.ITEM_SER && (
                    <tr className="epp-task-group-row">
                      <td colSpan={3}>{labelOf(setup.options.itemSers, r.ITEM_SER)}</td>
                    </tr>
                  )}
                  <tr>
                    <td>{r.ITEM_CODE}</td>
                    <td>{r.DESCR}</td>
                    <td className="text-center">
                      {r.APPROVED === "Y" ? <i className="ti ti-check text-success fs-5" /> : null}
                    </td>
                  </tr>
                </Fragment>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {picker && (
        <ItemPicker
          supplier={supplier}
          site={site}
          itemSer={itemSer}
          onClose={() => setPicker(false)}
          onSaved={(record) => {
            setPicker(false);
            setVersion((v) => v + 1);
            onChanged(record);
          }}
        />
      )}
    </>
  );
};
