import { Fragment, useState } from "react";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate, isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import { savePoReceiptLines } from "../../../services/eppPoReceiptService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { money, QTY_RE, qtyText } from "../po/poUtils";

let seq = 0;
const blankLot = (lineId) => ({
  key: `n${++seq}`,
  lineId,
  quantity: "",
  batchNo: "",
  mfgDate: "",
  expDate: "",
  noArt: "",
  freight: "",
  remarks: "",
  taxAmt: "",
});

/* The receipt's lots as one flat list (an order line with none gets an empty row while editable). */
const lotsOf = (items, editable) =>
  items.flatMap((it) =>
    it.lots.length
      ? it.lots.map((l) => ({ ...blankLot(it.lineId), ...l, key: `l${l.id}` }))
      : editable
        ? [blankLot(it.lineId)]
        : [],
  );

/* Same checks as the server: { "<row index>.<field>": msg, "line.<lineId>": msg }. */
const validate = (items, lots) => {
  const errors = {};
  const totals = {};
  lots.forEach((l, i) => {
    const q = String(l.quantity).trim();
    if (!q) return;
    const it = items.find((x) => x.lineId === l.lineId);
    if (!QTY_RE.test(q) || Number(q) <= 0) errors[`${i}.quantity`] = "Quantity above 0 (up to 3 decimals).";
    else totals[l.lineId] = (totals[l.lineId] || 0) + Number(q);
    if (!l.batchNo.trim()) errors[`${i}.batchNo`] = "Batch no. needed.";
    if (!String(l.noArt).trim()) errors[`${i}.noArt`] = "No. of articles needed.";
    else if (!/^\d{1,9}$/.test(String(l.noArt).trim())) errors[`${i}.noArt`] = "Whole number.";
    if (String(l.freight).trim() && !/^\d{1,12}(\.\d{1,2})?$/.test(String(l.freight).trim()))
      errors[`${i}.freight`] = "Up to 2 decimals.";
    if (it?.shelfLife) {
      if (!l.mfgDate) errors[`${i}.mfgDate`] = "Mfg date needed (shelf life).";
      if (!l.expDate) errors[`${i}.expDate`] = "Expiry date needed (shelf life).";
    }
    if (l.mfgDate && l.expDate && l.expDate < l.mfgDate) errors[`${i}.expDate`] = "Can't be before the mfg date.";
  });
  Object.entries(totals).forEach(([lineId, sum]) => {
    const it = items.find((x) => x.lineId === lineId);
    const max = Number(it?.maxQty || 0);
    if (it && Math.round(sum * 1000) > Math.round(max * 1000)) {
      const tol = Number(it.tolQty || 0);
      errors[`line.${lineId}`] =
        `${it.itemCode}: at most ${qtyText(Math.max(0, max))} can be received` +
        (tol > 0 ? ` (${qtyText(max - tol)} + ${qtyText(tol)} tolerance at ${it.tolPerc}%)` : "") +
        `; the lots add up to ${qtyText(sum)}.`;
    }
  });
  return errors;
};

/*
 * Receipt Details (GRN): per order line its order / rate / received / returned / balance, and the lots received
 * (quantity, batch no., mfg / expiry date, no. of articles, freight, manufacturer name; tax worked out on save).
 * "+" adds another lot of the line. Saving replaces the receipt's lots. onDirty(true) while changes are unsaved.
 */
const RcpLotsGrid = ({ receipt, items, editable, sizes, onSaved, onDirty, busy: outerBusy, footer }) => {
  const [lots, setLots] = useState(() => lotsOf(items, editable));
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const disabled = !editable || busy || outerBusy;

  const change = (next) => {
    setLots(next);
    onDirty?.(true);
  };
  const setCell = (key, field, value) => {
    const idx = lots.findIndex((l) => l.key === key);
    change(lots.map((l) => (l.key === key ? { ...l, [field]: value } : l)));
    setErrors((e) => {
      const n = { ...e };
      delete n[`${idx}.${field}`];
      delete n[`line.${lots[idx]?.lineId}`];
      return n;
    });
  };
  const addLot = (lineId) => {
    const last = lots.map((l) => l.lineId).lastIndexOf(lineId);
    const next = [...lots];
    next.splice(last + 1, 0, blankLot(lineId));
    change(next);
    setErrors({});
  };
  const removeLot = (key) => {
    const lot = lots.find((l) => l.key === key);
    const same = lots.filter((l) => l.lineId === lot.lineId);
    change(
      same.length > 1 ? lots.filter((l) => l.key !== key) : lots.map((l) => (l.key === key ? blankLot(l.lineId) : l)),
    );
    setErrors({});
  };

  const save = async () => {
    const found = validate(items, lots);
    setErrors(found);
    if (Object.keys(found).length) return;
    if (!lots.some((l) => String(l.quantity).trim())) {
      setErrors({ form: "Please enter the quantity received for at least one item." });
      return;
    }
    setBusy(true);
    try {
      const payload = lots.map(({ lineId, quantity, batchNo, mfgDate, expDate, noArt, freight, remarks }) => ({
        lineId,
        quantity: String(quantity).trim(),
        batchNo: batchNo.trim(),
        mfgDate,
        expDate,
        noArt: String(noArt).trim(),
        freight: String(freight).trim(),
        remarks: remarks.trim(),
      }));
      const res = await savePoReceiptLines(receipt.tranId, payload);
      const saved = ok(res, "Unable to save the receipt details.");
      notifySuccess(res.message);
      onDirty?.(false);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Purchase Receipt", fallback: "Unable to save the receipt details." });
    } finally {
      setBusy(false);
    }
  };

  const cell = (lot, idx, field, props = {}) => {
    const err = errors[`${idx}.${field}`];
    return (
      <>
        <input
          className={`form-control form-control-sm${err ? " is-invalid" : ""}${props.className ? ` ${props.className}` : ""}`}
          value={lot[field] ?? ""}
          disabled={disabled}
          onChange={(e) => setCell(lot.key, field, props.upper ? e.target.value.toUpperCase() : e.target.value)}
          inputMode={props.inputMode}
          maxLength={props.maxLength}
        />
        {err && <div className="invalid-feedback d-block">{err}</div>}
      </>
    );
  };
  const dateCell = (lot, idx, field) => {
    const err = errors[`${idx}.${field}`];
    return editable ? (
      <>
        <SDLCalendar
          value={isoToDate(lot[field])}
          onChange={(d) => setCell(lot.key, field, d ? toISODate(d) : "")}
          allowAllDates
          showHolidays={false}
          disabled={disabled}
          inputClassName={err ? "is-invalid" : ""}
        />
        {err && <div className="invalid-feedback d-block">{err}</div>}
      </>
    ) : (
      formatDashDate(lot[field]) || "-"
    );
  };

  const lineErrors = Object.entries(errors).filter(([k]) => k.startsWith("line.") || k === "form");

  return (
    <>
      <div className="table-responsive">
        <table className="table table-bordered align-middle epp-rcp-grid">
          <thead>
            <tr>
              <th style={{ width: "44px" }} className="text-center">
                No
              </th>
              <th style={{ width: "130px" }}>Received Qty</th>
              <th style={{ width: "140px" }}>Batch No</th>
              <th style={{ width: "150px" }}>Mfg Date</th>
              <th style={{ width: "150px" }}>Expiry Date</th>
              <th style={{ width: "100px" }}>No of Art</th>
              <th style={{ width: "110px" }}>Freight</th>
              <th>Manufacturer Name</th>
              <th style={{ width: "110px" }} className="text-end">
                Tax Amount
              </th>
              {editable && <th style={{ width: "80px" }} />}
            </tr>
          </thead>
          <tbody>
            {items.map((it, n) => {
              const mine = lots.map((l, idx) => ({ l, idx })).filter(({ l }) => l.lineId === it.lineId);
              const lineErr = errors[`line.${it.lineId}`];
              return (
                <Fragment key={it.lineId}>
                  <tr className={`epp-rcp-item${lineErr ? " epp-rcp-item-err" : ""}`}>
                    <td className="text-center fw-semibold">{n + 1}</td>
                    <td colSpan={editable ? 9 : 8}>
                      <div className="epp-rcp-item-info">
                        <span className="fw-semibold">
                          {it.itemCode} - {it.descr}
                          {it.shelfLife && <span className="badge bg-light text-dark ms-2">Shelf life</span>}
                        </span>
                        <span>
                          Order <b>{qtyText(it.orderQty)}</b> {it.unit}
                        </span>
                        <span>
                          Rate <b>{it.rate}</b>
                        </span>
                        <span>
                          Received <b>{qtyText(it.received) || 0}</b>
                        </span>
                        <span>
                          Returned <b>{qtyText(it.returned) || 0}</b>
                        </span>
                        <span>
                          Balance <b>{qtyText(it.balance) || 0}</b>
                        </span>
                        {editable && Number(it.tolQty) > 0 && (
                          <span title={`Tolerance ${it.tolPerc}%`}>
                            Max <b>{qtyText(Math.max(0, Number(it.maxQty)))}</b>
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                  {mine.map(({ l, idx }, k) => (
                    <tr key={l.key}>
                      <td />
                      <td>
                        {editable ? (
                          cell(l, idx, "quantity", { inputMode: "decimal", className: "text-end", maxLength: 16 })
                        ) : (
                          <span className="d-block text-end">{qtyText(l.quantity)}</span>
                        )}
                      </td>
                      <td>
                        {editable
                          ? cell(l, idx, "batchNo", { upper: true, maxLength: sizes?.batchNo || 15 })
                          : l.batchNo || "-"}
                      </td>
                      <td>{dateCell(l, idx, "mfgDate")}</td>
                      <td>{dateCell(l, idx, "expDate")}</td>
                      <td>
                        {editable ? (
                          cell(l, idx, "noArt", { inputMode: "numeric", className: "text-end", maxLength: 9 })
                        ) : (
                          <span className="d-block text-end">{l.noArt}</span>
                        )}
                      </td>
                      <td>
                        {editable ? (
                          cell(l, idx, "freight", { inputMode: "decimal", className: "text-end", maxLength: 15 })
                        ) : (
                          <span className="d-block text-end">{money(l.freight)}</span>
                        )}
                      </td>
                      <td>
                        {editable ? cell(l, idx, "remarks", { maxLength: sizes?.lotRemarks || 120 }) : l.remarks || "-"}
                      </td>
                      <td className="text-end">{money(l.taxAmt) || "-"}</td>
                      {editable && (
                        <td className="text-center text-nowrap">
                          {k === mine.length - 1 && (
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-primary me-1"
                              title="Add another lot"
                              disabled={disabled}
                              onClick={() => addLot(it.lineId)}
                            >
                              <i className="ti ti-plus" />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger"
                            title={mine.length > 1 ? "Remove this lot" : "Clear this lot"}
                            disabled={disabled}
                            onClick={() => removeLot(l.key)}
                          >
                            <i className={`ti ${mine.length > 1 ? "ti-trash" : "ti-eraser"}`} />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                </Fragment>
              );
            })}
            {!items.length && (
              <tr>
                <td colSpan={editable ? 10 : 9} className="text-center text-muted py-3">
                  No items.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {lineErrors.length > 0 && (
        <div className="alert alert-danger py-2 small">
          {lineErrors.map(([k, m]) => (
            <div key={k}>{m}</div>
          ))}
        </div>
      )}
      <div className="epp-vnd-form-actions">
        {editable && (
          <SaveButton onClick={save} isSubmitting={busy} disabled={outerBusy}>
            Save Details
          </SaveButton>
        )}
        {footer}
      </div>
    </>
  );
};

export default RcpLotsGrid;
