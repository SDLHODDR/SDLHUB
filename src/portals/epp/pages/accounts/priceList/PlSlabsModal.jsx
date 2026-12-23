import { useEffect, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import EppModal from "../../../components/common/EppModal";
import { getPriceListView, savePriceListSlabs } from "../../../services/eppAccountsService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";

const EMPTY_SLAB = { listType: "", effFrom: "", effTo: "", lotFrom: "", lotTo: "", rate: "" };
const FIELDS = ["listType", "effFrom", "effTo", "lotFrom", "lotTo", "rate"];

/*
 * An item's slabs in a price list (the old Add / Edit popups in one): every slab can be changed, and a
 * new slab (number = last + 1) added. Base lists: a new slab is Unconfirmed until Confirm.
 * onSaved(summary) with the item's { slabs, pending, last }.
 */
const PlSlabsModal = ({ kind, list, item, listTypes, onClose, onSaved }) => {
  const [data, setData] = useState(null); // { item, slabs, nextSlab }
  const [rows, setRows] = useState([]);
  const [add, setAdd] = useState(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [box, setBox] = useState(null);

  useEffect(() => {
    let active = true;
    getPriceListView(kind, "slabs", { list, item: item.itemCode })
      .then((res) => {
        if (!active) return;
        const d = ok(res, "Unable to load the slabs.");
        setData(d);
        setRows(d.slabs);
        if (!d.slabs.length) setAdd({ ...EMPTY_SLAB });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Price list slabs", fallback: "Unable to load the slabs." });
        setData({ failed: true });
      });
    return () => {
      active = false;
    };
  }, [kind, list, item.itemCode]);

  const setRow = (id, name, value) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [name]: value } : r)));
    setErrors((p) => ({ ...p, [`${id}.${name}`]: "" }));
  };
  const setAddField = (name, value) => {
    setAdd((prev) => ({ ...prev, [name]: value }));
    setErrors((p) => ({ ...p, [`add.${name}`]: "" }));
  };

  // The checks the server makes too, shown at once.
  const check = (s, key) => {
    const e = {};
    if (!s.listType) e[`${key}.listType`] = "Please select the list type.";
    if (!s.effFrom) e[`${key}.effFrom`] = "Please enter the from date.";
    if (s.effTo && s.effFrom && s.effTo < s.effFrom) e[`${key}.effTo`] = "To date can't be before the from date.";
    if (s.listType === "B" && !s.lotFrom.trim()) e[`${key}.lotFrom`] = "Please enter the from lot of a batch slab.";
    if (!String(s.rate).trim()) e[`${key}.rate`] = "Please enter the rate.";
    else if (!/^\d+(\.\d+)?$/.test(String(s.rate).trim())) e[`${key}.rate`] = "Rate must be a number.";
    return e;
  };

  const save = async () => {
    const next = rows.reduce((acc, r) => ({ ...acc, ...check(r, r.id) }), add ? check(add, "add") : {});
    if (Object.keys(next).length) {
      setErrors(next);
      setTimeout(() => focusFirstInvalid(box), 0);
      return;
    }
    setSaving(true);
    try {
      const res = await savePriceListSlabs(
        kind,
        list,
        item.itemCode,
        rows.map((r) => ({ id: r.id, ...Object.fromEntries(FIELDS.map((f) => [f, r[f]])) })),
        add,
      );
      const d = ok(res, "Unable to save.");
      notifySuccess(res.message || "Saved.");
      onSaved(d.summary);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        setErrors(fe);
        setTimeout(() => focusFirstInvalid(box), 0);
      } else handleError(error, { context: "Save slabs", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const err = (key) => errors[key] && <div className="invalid-feedback d-block">{errors[key]}</div>;
  const cells = (s, key, set) => [
    <td key="t" style={{ minWidth: 120 }}>
      <SDLReactSelect
        value={s.listType}
        options={listTypes}
        onChange={(v) => set("listType", v || "")}
        isClearable={false}
        isDisabled={saving}
        hasError={Boolean(errors[`${key}.listType`])}
      />
      {err(`${key}.listType`)}
    </td>,
    ...["effFrom", "effTo"].map((f) => (
      <td key={f} className="epp-pl-date">
        <SDLCalendar
          value={isoToDate(s[f])}
          onChange={(d) => set(f, d ? toISODate(d) : "")}
          allowAllDates
          showHolidays={false}
          disabled={saving}
          inputClassName={errors[`${key}.${f}`] ? "is-invalid" : ""}
        />
        {err(`${key}.${f}`)}
      </td>
    )),
    ...["lotFrom", "lotTo"].map((f) => (
      <td key={f}>
        <input
          type="text"
          className={`form-control epp-ct-upper${errors[`${key}.${f}`] ? " is-invalid" : ""}`}
          value={s[f]}
          maxLength={15}
          onChange={(e) => set(f, e.target.value.toUpperCase())}
          disabled={saving}
          aria-label={f === "lotFrom" ? "From lot" : "To lot"}
        />
        {err(`${key}.${f}`)}
      </td>
    )),
    <td key="r">
      <input
        type="text"
        inputMode="decimal"
        className={`form-control text-end${errors[`${key}.rate`] ? " is-invalid" : ""}`}
        value={s.rate}
        maxLength={15}
        onChange={(e) => set("rate", e.target.value)}
        disabled={saving}
        aria-label="Rate"
      />
      {err(`${key}.rate`)}
    </td>,
  ];

  return (
    <EppModal
      title="Price List Slabs"
      subtitle={`${list} · ${item.itemCode} - ${item.descr}`}
      size="xl"
      busy={saving}
      onClose={onClose}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={saving} disabled={!data || data.failed} />
          <CancelButton onClick={onClose} disabled={saving} />
        </>
      }
    >
      {!data ? (
        <SDLPageLoader />
      ) : data.failed ? (
        <div className="text-danger">Unable to load the slabs. Please close and try again.</div>
      ) : (
        <div ref={setBox}>
          <div className="table-responsive">
            <table className="table table-bordered table-sm epp-pl-slab-table mb-2">
              <thead>
                <tr>
                  <th style={{ width: 60 }}>Slab</th>
                  <th>
                    List Type <span className="text-danger">*</span>
                  </th>
                  <th>
                    From Date <span className="text-danger">*</span>
                  </th>
                  <th>To Date</th>
                  <th>From Lot</th>
                  <th>To Lot</th>
                  <th className="text-end">
                    Rate <span className="text-danger">*</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td>
                      {r.slab}
                      {r.status === "N" && (
                        <div>
                          <Badge text="Unconfirmed" className="bg-warning text-dark" />
                        </div>
                      )}
                    </td>
                    {cells(r, r.id, (name, value) => setRow(r.id, name, value))}
                  </tr>
                ))}
                {add && (
                  <tr className="table-info">
                    <td>
                      <b>{data.nextSlab}</b>
                      <div className="small text-muted">new</div>
                    </td>
                    {cells(add, "add", setAddField)}
                  </tr>
                )}
              </tbody>
            </table>
          </div>
          {add ? (
            rows.length > 0 && (
              <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setAdd(null)} disabled={saving}>
                Remove new slab
              </button>
            )
          ) : (
            <button
              type="button"
              className="btn btn-sm btn-primary"
              onClick={() => {
                const last = rows[rows.length - 1];
                setAdd({ ...EMPTY_SLAB, listType: last?.listType || "" });
              }}
              disabled={saving}
            >
              <i className="ti ti-circle-plus me-1" />
              Add Slab
            </button>
          )}
          {kind === "base" && <div className="form-text mt-2">A new slab stays unconfirmed until the list is confirmed.</div>}
        </div>
      )}
    </EppModal>
  );
};

export default PlSlabsModal;
