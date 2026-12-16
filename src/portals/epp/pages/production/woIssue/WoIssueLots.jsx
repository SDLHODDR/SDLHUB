import { Fragment } from "react";
import { showDate } from "../../attendance/attendanceUtils";
import { totalOf } from "./woIssueUtils";

/*
 * The materials of the operation, each with its lots and bins: a material's row is green when it is fully issued (with this
 * issue), else pink. Editing: tick a lot to issue from it, and change the quantity.
 */
const WoIssueLots = ({ items, picked, errors, editable, disabled, onToggle, onQty }) => (
  <div className="table-responsive">
    <table className="table table-bordered epp-rcp-grid epp-wi-grid mb-0">
      <thead>
        <tr>
          {editable && <th style={{ width: 44 }} aria-label="Issue" />}
          <th>Lot No</th>
          <th>Bin No</th>
          <th className="text-center">Mfg Date</th>
          <th className="text-center">Expiry Date</th>
          <th className="text-end">Rate</th>
          {editable && <th className="text-end">Lot Qty</th>}
          <th className="text-end" style={{ width: 170 }}>
            Issue Qty
          </th>
        </tr>
      </thead>
      <tbody>
        {items.map((m) => {
          const done = totalOf(m, picked) === Number(m.maxQty);
          const itemError = errors[`item_${m.itemCode}`];
          return (
            <Fragment key={m.itemCode}>
              <tr className={done ? "epp-wi-done" : "epp-wi-open"}>
                <td colSpan={editable ? 8 : 6}>
                  <div className="epp-rcp-item-info">
                    <b>
                      {m.itemCode} - {m.descr}
                    </b>
                    <span>
                      Unit: <b>{m.unit || "-"}</b>
                    </span>
                    <span>
                      Wo Qty: <b>{m.woQty}</b>
                    </span>
                    <span>
                      Issued Qty: <b>{m.issuedQty}</b>
                    </span>
                    <span>
                      Max Qty: <b>{m.maxQty}</b>
                    </span>
                    <span>
                      This Issue: <b>{totalOf(m, picked).toFixed(3)}</b>
                    </span>
                  </div>
                  {itemError && <div className="invalid-feedback d-block">{itemError}</div>}
                </td>
              </tr>
              {m.lots.map((l) => {
                const on = l.key in picked;
                const error = errors[`lot_${l.key}`];
                return (
                  <tr key={l.key}>
                    {editable && (
                      <td className="text-center">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          aria-label={`Issue lot ${l.lot}, bin ${l.bin}`}
                          checked={on}
                          disabled={disabled}
                          onChange={(e) => onToggle(m, l, e.target.checked)}
                        />
                      </td>
                    )}
                    <td className="fw-semibold">{l.lot}</td>
                    <td>{l.bin}</td>
                    <td className="text-center text-nowrap">{showDate(l.mfgDate) || "-"}</td>
                    <td className="text-center text-nowrap">{showDate(l.expDate) || "-"}</td>
                    <td className="text-end">{Number(l.rate)}</td>
                    {editable && <td className="text-end">{l.stock}</td>}
                    <td className="text-end">
                      {editable ? (
                        <>
                          <input
                            type="text"
                            inputMode="decimal"
                            className={`form-control text-end${error ? " is-invalid" : ""}`}
                            aria-label={`Quantity of lot ${l.lot}, bin ${l.bin}`}
                            value={picked[l.key] ?? ""}
                            disabled={disabled || !on}
                            onChange={(e) => onQty(l, e.target.value)}
                          />
                          {error && <div className="invalid-feedback d-block text-start">{error}</div>}
                        </>
                      ) : (
                        <b>{l.quantity}</b>
                      )}
                    </td>
                  </tr>
                );
              })}
              {m.lots.length === 0 && (
                <tr>
                  <td colSpan={editable ? 8 : 6} className="text-muted">
                    {Number(m.maxQty) === 0 ? "Material Issued" : editable ? "Lot not found" : "Not in this issue"}
                  </td>
                </tr>
              )}
            </Fragment>
          );
        })}
        {items.length === 0 && (
          <tr>
            <td colSpan={editable ? 8 : 6} className="text-center text-muted">
              No materials in this operation.
            </td>
          </tr>
        )}
      </tbody>
    </table>
  </div>
);

export default WoIssueLots;
