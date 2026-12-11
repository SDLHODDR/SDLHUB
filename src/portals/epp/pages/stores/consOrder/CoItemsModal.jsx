import { useEffect, useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { getConsOrderItems, saveConsOrderLines } from "../../../services/eppConsOrderService";
import EppModal from "../../../components/common/EppModal";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qtyError } from "../indent/indentUtils";
import "../../purchase/eppPurchase.css";

const START_ROWS = 5;
const MAX_ROWS = 25;
let rowKey = 0;
const newRow = () => ({ key: ++rowKey, itemCode: "", quantity: "", error: "" });

/*
 * Add Item (old cons_order_details.php): rows of item and quantity, each item once (the site's active items of the
 * order's series not in it yet). With `line`: changes that line's quantity. onSaved(data) gets { order, lines }.
 */
const CoItemsModal = ({ order, line, onClose, onSaved }) => {
  const changing = Boolean(line);
  const [options, setOptions] = useState(changing ? [] : null); // [{ value, label, unit }] | null while loading
  const [rows, setRows] = useState(() =>
    changing
      ? [{ key: ++rowKey, itemCode: line.itemCode, quantity: line.quantity, error: "" }]
      : Array.from({ length: START_ROWS }, newRow),
  );
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (changing) return undefined;
    let live = true;
    getConsOrderItems(order.consOrder)
      .then((res) => live && setOptions(ok(res, "Unable to load the items.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Consumption Order", fallback: "Unable to load the items." });
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [order.consOrder, changing]);

  const patch = (key, values) => setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...values, error: "" } : r)));

  const save = async () => {
    if (busy) return;
    const used = rows.filter((r) => r.itemCode || String(r.quantity).trim());
    if (!used.length) {
      setRows((rs) => rs.map((r, i) => (i === 0 ? { ...r, error: "Please select the item." } : r)));
      return;
    }
    const errs = Object.fromEntries(
      used.map((r) => [r.key, r.itemCode ? qtyError(r.quantity) : "Please select the item."]),
    );
    if (Object.values(errs).some(Boolean)) {
      setRows((rs) => rs.map((r) => (errs[r.key] ? { ...r, error: errs[r.key] } : r)));
      return;
    }
    setBusy(true);
    try {
      const payload = changing
        ? { no: order.consOrder, id: line.id, quantity: String(rows[0].quantity).trim() }
        : {
            no: order.consOrder,
            lines: used.map((r) => ({ itemCode: r.itemCode, quantity: String(r.quantity).trim() })),
          };
      const res = await saveConsOrderLines(payload);
      const saved = ok(res, "Unable to save the items.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        // Errors come back per sent row ("row<i>"), or as "quantity" when changing a line.
        const sentKeys = used.map((r) => r.key);
        setRows((rs) =>
          rs.map((r) => {
            const i = sentKeys.indexOf(r.key);
            const msg = changing ? fe.quantity : i >= 0 ? fe[`row${i}`] : "";
            return msg ? { ...r, error: msg } : r;
          }),
        );
      } else handleError(error, { context: "Consumption Order", fallback: "Unable to save the items." });
    } finally {
      setBusy(false);
    }
  };

  const chosen = rows.map((r) => r.itemCode).filter(Boolean);
  const unitOf = (code) => (changing ? line.unit : (options || []).find((o) => o.value === code)?.unit) || "-";

  return (
    <EppModal
      title={changing ? "Change Quantity" : "Add Item"}
      subtitle={`Consumption Order ${order.consOrder} - ${order.itemSerName || order.itemSer}`}
      size="lg"
      busy={busy}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={busy} disabled={options === null}>
            {changing ? "Update" : "Save"}
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      {options === null ? (
        <SDLPageLoader />
      ) : (
        <div className="table-responsive epp-po-rows">
          <table className="table table-bordered align-middle mb-2">
            <thead>
              <tr>
                <th style={{ width: 40 }}>#</th>
                <th style={{ minWidth: 280 }}>Item Description</th>
                <th style={{ width: 80 }}>Unit</th>
                <th style={{ width: 140 }}>Quantity</th>
                {!changing && <th style={{ width: 44 }} />}
              </tr>
            </thead>
            <tbody>
              {rows.map((r, i) => (
                <tr key={r.key}>
                  <td className="text-center fw-semibold">{i + 1}</td>
                  <td>
                    {changing ? (
                      <span className="fw-semibold">
                        {line.itemCode} - {line.descr}
                      </span>
                    ) : (
                      <SDLReactSelect
                        value={r.itemCode}
                        options={options.filter((o) => o.value === r.itemCode || !chosen.includes(o.value))}
                        onChange={(next) => patch(r.key, { itemCode: next || "" })}
                        placeholder={`Select item (${options.length})`}
                        isDisabled={busy}
                        hasError={Boolean(r.error)}
                      />
                    )}
                    {r.error && <div className="invalid-feedback d-block">{r.error}</div>}
                  </td>
                  <td className="text-center">{unitOf(r.itemCode)}</td>
                  <td>
                    <input
                      type="text"
                      inputMode="decimal"
                      className="form-control text-end"
                      value={r.quantity}
                      disabled={busy || !r.itemCode}
                      onChange={(e) => patch(r.key, { quantity: e.target.value })}
                    />
                  </td>
                  {!changing && (
                    <td className="text-center">
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-danger"
                        title="Remove row"
                        disabled={busy || rows.length === 1}
                        onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                      >
                        <i className="ti ti-x" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
            {!changing && (
              <tfoot>
                <tr>
                  <td colSpan={5}>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-primary"
                      disabled={busy || rows.length >= MAX_ROWS}
                      onClick={() => setRows((rs) => [...rs, newRow()])}
                    >
                      <i className="ti ti-plus me-1" />
                      Add Row
                    </button>
                    {options.length === 0 && (
                      <span className="ms-3 text-muted small">
                        No more items of this series to add (all are in the order, or none are active).
                      </span>
                    )}
                  </td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      )}
    </EppModal>
  );
};

export default CoItemsModal;
