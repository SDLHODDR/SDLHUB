import { useEffect, useRef, useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import { getSoOptions, saveSoLines } from "../../../services/eppSalesOrderService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { soQtyError } from "./soUtils";

/*
 * Update Item (old so_item_details.php?flag=multiupdate): every line's quantity, scheme and tax environment in
 * one grid. A changed quantity loads the schemes that fit it again (one is picked when only one fits).
 */
const SoUpdateModal = ({ so, lines, onClose, onSaved }) => {
  const [rows, setRows] = useState(() =>
    lines.map((l) => ({
      id: l.id,
      itemCode: l.itemCode,
      descr: l.descr,
      unit: l.unit,
      quantity: l.quantity,
      scheme: l.scheme,
      taxEnv: l.taxEnv,
      chargeable: l.chargeable,
      free: l.free,
      schemes: [],
      taxEnvs: [],
      busy: false,
    })),
  );
  const [loaded, setLoaded] = useState(false);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const timers = useRef({});

  useEffect(() => {
    getSoOptions("lineOptions", { so: so.soNo })
      .then((res) => {
        const byLine = ok(res, "Unable to load the items.");
        setRows((rs) => rs.map((r) => ({ ...r, ...(byLine[r.id] || {}) })));
      })
      .catch((error) => handleError(error, { context: "Sales Order", fallback: "Unable to load the items." }))
      .finally(() => setLoaded(true));
    const t = timers.current;
    return () => Object.values(t).forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patch = (id, p) => setRows((rs) => rs.map((r) => (r.id === id ? { ...r, ...p } : r)));

  const onQty = (row, value) => {
    patch(row.id, { quantity: value });
    setErrors((e) => ({ ...e, [row.id]: "" }));
    clearTimeout(timers.current[row.id]);
    if (soQtyError(value)) {
      patch(row.id, { schemes: [], scheme: "", chargeable: "", free: "" });
      return;
    }
    timers.current[row.id] = setTimeout(async () => {
      patch(row.id, { busy: true });
      try {
        const r = ok(await getSoOptions("schemes", { so: so.soNo, item: row.itemCode, qty: value }), "Unable to load.");
        patch(row.id, { schemes: r.schemes, scheme: r.scheme, chargeable: r.chargeable, free: r.free });
      } catch (error) {
        handleError(error, { context: "Sales Order", fallback: "Unable to load the schemes." });
      } finally {
        patch(row.id, { busy: false });
      }
    }, 400);
  };

  const onScheme = async (row, value) => {
    patch(row.id, { scheme: value || "" });
    setErrors((e) => ({ ...e, [row.id]: "" }));
    if (!value) {
      patch(row.id, { chargeable: row.quantity, free: 0 });
      return;
    }
    try {
      const s = ok(
        await getSoOptions("split", { so: so.soNo, item: row.itemCode, qty: row.quantity, scheme: value }),
        "Unable to work it out.",
      );
      patch(row.id, { chargeable: s.chargeable, free: s.free });
    } catch (error) {
      setErrors((e) => ({ ...e, [row.id]: error?.data?.message || "This scheme doesn't fit the quantity." }));
    }
  };

  const save = async () => {
    const next = {};
    rows.forEach((r) => {
      const qe = soQtyError(r.quantity);
      if (qe) next[r.id] = qe;
      else if (!r.taxEnv) next[r.id] = "Please select the tax environment.";
    });
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await saveSoLines({
        so: so.soNo,
        update: rows.map((r) => ({ lineId: r.id, quantity: r.quantity, scheme: r.scheme, taxEnv: r.taxEnv })),
      });
      const saved = ok(res, "Unable to save the items.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Sales Order", fallback: "Unable to save the items." });
    } finally {
      setBusy(false);
    }
  };

  return (
    <EppModal
      title="Update Items"
      subtitle={`${so.soNo} - ${so.billName}`}
      size="xl"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={busy} disabled={!loaded}>
            Update
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      {!loaded ? (
        <SDLPageLoader />
      ) : (
        <div className="epp-so-grid-wrap">
          <table className="table table-bordered align-middle epp-so-grid">
            <thead>
              <tr>
                <th style={{ width: "26%" }}>Item</th>
                <th style={{ width: "6%" }} className="text-center">
                  Unit
                </th>
                <th style={{ width: "10%" }} className="text-end">
                  Quantity
                </th>
                <th style={{ width: "24%" }}>Scheme</th>
                <th style={{ width: "8%" }} className="text-end">
                  Chargeable
                </th>
                <th style={{ width: "6%" }} className="text-end">
                  Free
                </th>
                <th style={{ width: "20%" }}>Tax Environment</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td>
                    <b>{r.itemCode}</b> - {r.descr}
                    {errors[r.id] && <div className="text-danger small">{errors[r.id]}</div>}
                  </td>
                  <td className="text-center">{r.unit}</td>
                  <td>
                    <input
                      className={`form-control text-end${errors[r.id] ? " is-invalid" : ""}`}
                      inputMode="numeric"
                      value={r.quantity}
                      disabled={busy}
                      onChange={(e) => onQty(r, e.target.value)}
                    />
                  </td>
                  <td>
                    <SDLReactSelect
                      value={r.scheme}
                      options={r.schemes}
                      onChange={(v) => onScheme(r, v)}
                      placeholder={r.schemes.length ? "No scheme" : "No scheme fits"}
                      isLoading={r.busy}
                      isDisabled={busy || r.busy}
                      isClearable
                    />
                  </td>
                  <td className="text-end">{r.chargeable}</td>
                  <td className="text-end">{r.free}</td>
                  <td>
                    <SDLReactSelect
                      value={r.taxEnv}
                      options={r.taxEnvs}
                      onChange={(v) => {
                        patch(r.id, { taxEnv: v || "" });
                        setErrors((e) => ({ ...e, [r.id]: "" }));
                      }}
                      isDisabled={busy}
                      isClearable={false}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </EppModal>
  );
};

export default SoUpdateModal;
