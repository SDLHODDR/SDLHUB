import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import { getPoOptions, savePoSpecs } from "../../../services/eppPurchaseOrderService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import TickBox from "../../../components/common/EppTickBox";

const EXTRA_ROWS = 5;

/*
 * A line's specifications (old purchase_order_details.php?fl=specs): the site item's specifications, ticked
 * ones printed on the order (their text can be changed), and up to five typed ones.
 */
const PoSpecsModal = ({ po, line, readOnly, maxLength, onClose, onSaved }) => {
  const [specs, setSpecs] = useState(null); // { site: [{ id, specs, checked, text }], extra: [text] }
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    getPoOptions("specs", { po: po.poNo, line: line.id })
      .then((res) => {
        if (!live) return;
        const d = ok(res, "Unable to load the specifications.");
        const extra = [...d.extra];
        while (!readOnly && extra.length < EXTRA_ROWS) extra.push("");
        setSpecs({ site: d.site, extra });
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Purchase Order", fallback: "Unable to load the specifications." });
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [po.poNo, line.id, readOnly]);

  const setSite = (id, patch) => {
    setSpecs((s) => ({ ...s, site: s.site.map((x) => (x.id === id ? { ...x, ...patch } : x)) }));
    setErrors((e) => ({ ...e, [`s${id}`]: "" }));
  };

  const save = async () => {
    setBusy(true);
    try {
      const res = await savePoSpecs({
        po: po.poNo,
        lineId: line.id,
        site: specs.site.filter((s) => s.checked).map((s) => ({ id: s.id, text: s.text })),
        extra: specs.extra,
      });
      const saved = ok(res, "Unable to save the specifications.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Purchase Order", fallback: "Unable to save the specifications." });
    } finally {
      setBusy(false);
    }
  };

  const shownSite = specs ? (readOnly ? specs.site.filter((s) => s.checked) : specs.site) : [];
  const shownExtra = specs ? specs.extra.filter((t) => !readOnly || t) : [];

  return (
    <EppModal
      title="Specifications"
      subtitle={`${line.itemCode} - ${line.descr}`}
      size="lg"
      busy={busy}
      onClose={onClose}
      footer={
        readOnly ? (
          <CancelButton onClick={onClose}>Close</CancelButton>
        ) : (
          <>
            <SaveButton onClick={save} isSubmitting={busy} disabled={!specs}>
              Save
            </SaveButton>
            <CancelButton onClick={onClose} disabled={busy} />
          </>
        )
      }
    >
      {!specs ? (
        <SDLPageLoader />
      ) : (
        <>
          {shownSite.length + shownExtra.length === 0 && <div className="text-muted">No specifications.</div>}
          {shownSite.map((s) => (
            <div className="epp-po-spec" key={s.id}>
              <TickBox
                className="epp-enq-check"
                checked={s.checked}
                disabled={readOnly || busy}
                onChange={(on) => setSite(s.id, { checked: on })}
                title="Print on the order"
              />
              <div className="flex-grow-1">
                <input
                  type="text"
                  className={`form-control${errors[`s${s.id}`] ? " is-invalid" : ""}`}
                  value={s.text}
                  maxLength={maxLength}
                  disabled={readOnly || busy || !s.checked}
                  onChange={(e) => setSite(s.id, { text: e.target.value })}
                />
                {errors[`s${s.id}`] && <div className="invalid-feedback d-block">{errors[`s${s.id}`]}</div>}
              </div>
            </div>
          ))}
          {shownExtra.length > 0 && <div className="epp-po-spec-head">Other specifications</div>}
          {specs.extra.map((t, i) =>
            readOnly && !t ? null : (
              <div className="epp-po-spec" key={`x${i}`}>
                <span className="epp-po-spec-no">{i + 1}</span>
                <div className="flex-grow-1">
                  <input
                    type="text"
                    className={`form-control${errors[`x${i}`] ? " is-invalid" : ""}`}
                    value={t}
                    maxLength={maxLength}
                    disabled={readOnly || busy}
                    placeholder="Type a specification"
                    onChange={(e) => {
                      const v = e.target.value;
                      setSpecs((s) => ({ ...s, extra: s.extra.map((x, j) => (j === i ? v : x)) }));
                      setErrors((er) => ({ ...er, [`x${i}`]: "" }));
                    }}
                  />
                  {errors[`x${i}`] && <div className="invalid-feedback d-block">{errors[`x${i}`]}</div>}
                </div>
              </div>
            ),
          )}
        </>
      )}
    </EppModal>
  );
};

export default PoSpecsModal;
