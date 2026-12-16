import { Fragment } from "react";
import { showDate } from "../../attendance/attendanceUtils";

/* The lots issued to the work order, by material. Editing: tick a lot that came back and enter its quantity. */
const WoReturnLots = ({ items, picked, errors, editable, disabled, onToggle, onQty }) => {
  const span = editable ? 9 : 8;
  return (
    <div className="table-responsive">
      <table className="table table-bordered epp-rcp-grid epp-wi-grid mb-0">
        <thead>
          <tr>
            {editable && <th style={{ width: 44 }} aria-label="Return" />}
            <th>Lot No</th>
            <th>Bin No</th>
            <th className="text-center">Mfg Date</th>
            <th className="text-center">Expiry Date</th>
            <th className="text-end">Rate</th>
            <th className="text-end">Issued Qty</th>
            <th className="text-end">Old Return</th>
            <th className="text-end" style={{ width: 170 }}>
              Return Qty
            </th>
          </tr>
        </thead>
        <tbody>
          {items.map((m) => (
            <Fragment key={m.itemCode}>
              <tr className="epp-wi-item">
                <td colSpan={span}>
                  <div className="epp-rcp-item-info">
                    <b>
                      {m.itemCode} - {m.descr}
                    </b>
                    <span>
                      Unit: <b>{m.unit || "-"}</b>
                    </span>
                  </div>
                </td>
              </tr>
              {m.lots.map((l) => {
                const on = l.key in picked;
                const none = !on && Number(l.max) <= 0; // all of it is already returned
                const error = errors[`lot_${l.key}`];
                return (
                  <tr key={l.key} className={none ? "text-muted" : undefined}>
                    {editable && (
                      <td className="text-center">
                        <input
                          type="checkbox"
                          className="form-check-input"
                          aria-label={`Return lot ${l.lot}, bin ${l.bin}`}
                          checked={on}
                          disabled={disabled || none}
                          onChange={(e) => onToggle(l, e.target.checked)}
                        />
                      </td>
                    )}
                    <td className="fw-semibold">{l.lot}</td>
                    <td>{l.bin}</td>
                    <td className="text-center text-nowrap">{showDate(l.mfgDate) || "-"}</td>
                    <td className="text-center text-nowrap">{showDate(l.expDate) || "-"}</td>
                    <td className="text-end">{Number(l.rate)}</td>
                    <td className="text-end">{l.issued}</td>
                    <td className="text-end">{l.returned}</td>
                    <td className="text-end">
                      {editable ? (
                        <>
                          <input
                            type="text"
                            inputMode="decimal"
                            className={`form-control text-end${error ? " is-invalid" : ""}`}
                            aria-label={`Quantity returned of lot ${l.lot}, bin ${l.bin}`}
                            placeholder={none ? "Returned" : `Max ${l.max}`}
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
            </Fragment>
          ))}
          {items.length === 0 && (
            <tr>
              <td colSpan={span} className="text-center text-muted">
                Lot not found
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default WoReturnLots;
