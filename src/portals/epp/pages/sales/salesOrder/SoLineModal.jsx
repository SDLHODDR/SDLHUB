import { useEffect, useRef, useState } from "react";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { getSoOptions, saveSoLines } from "../../../services/eppSalesOrderService";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { soQtyError } from "./soUtils";

/*
 * Add a line, or change one (old Sale Order Details form): item (the order's series, the customer's division),
 * quantity, a scheme that fits it (splits it into chargeable + free; picked when only one fits) and the tax
 * environment (picked when only one is set up).
 */
const SoLineModal = ({ so, line, onClose, onSaved }) => {
  const editing = Boolean(line);
  const [values, setValues] = useState({
    itemCode: line?.itemCode || "",
    quantity: line?.quantity || "",
    scheme: line?.scheme || "",
    taxEnv: line?.taxEnv || "",
  });
  const [split, setSplit] = useState({ chargeable: line?.chargeable ?? "", free: line?.free ?? "" });
  const [opts, setOpts] = useState({ items: [], schemes: [], taxEnvs: [], unit: line?.unit || "" });
  const [loading, setLoading] = useState({ items: !editing, item: editing, schemes: editing });
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);
  const timer = useRef(null);
  const ticket = useRef(0);

  const loadItem = async (item, keepEnv) => {
    setLoading((l) => ({ ...l, item: true }));
    try {
      const r = ok(await getSoOptions("item", { so: so.soNo, item }), "Unable to load the item.");
      setOpts((o) => ({ ...o, taxEnvs: r.taxEnvs, unit: r.unit }));
      if (!keepEnv) setValues((v) => ({ ...v, taxEnv: r.taxEnv }));
    } catch (error) {
      handleError(error, { context: "Sales Order", fallback: "Unable to load the item." });
    } finally {
      setLoading((l) => ({ ...l, item: false }));
    }
  };

  // Schemes that fit the quantity; keepScheme: an edited line keeps its scheme when it still fits.
  const loadSchemes = async (item, qty, keepScheme = "") => {
    const mine = ++ticket.current;
    if (!item || soQtyError(qty)) {
      setOpts((o) => ({ ...o, schemes: [] }));
      setSplit({ chargeable: "", free: "" });
      setLoading((l) => ({ ...l, schemes: false }));
      return;
    }
    setLoading((l) => ({ ...l, schemes: true }));
    try {
      const r = ok(await getSoOptions("schemes", { so: so.soNo, item, qty }), "Unable to load the schemes.");
      if (mine !== ticket.current) return;
      const keep = keepScheme && r.schemes.some((s) => s.value === keepScheme);
      setOpts((o) => ({ ...o, schemes: r.schemes }));
      if (keep) {
        const s = ok(
          await getSoOptions("split", { so: so.soNo, item, qty, scheme: keepScheme }),
          "Unable to work it out.",
        );
        if (mine !== ticket.current) return;
        setValues((v) => ({ ...v, scheme: keepScheme }));
        setSplit(s);
      } else {
        setValues((v) => ({ ...v, scheme: r.scheme }));
        setSplit({ chargeable: r.chargeable, free: r.free });
      }
    } catch (error) {
      if (mine === ticket.current)
        handleError(error, { context: "Sales Order", fallback: "Unable to load the schemes." });
    } finally {
      if (mine === ticket.current) setLoading((l) => ({ ...l, schemes: false }));
    }
  };

  useEffect(() => {
    if (editing) {
      loadItem(line.itemCode, true);
      loadSchemes(line.itemCode, line.quantity, line.scheme);
    } else {
      getSoOptions("items", { so: so.soNo })
        .then((res) => setOpts((o) => ({ ...o, items: ok(res, "Unable to load the items.") })))
        .catch((error) => handleError(error, { context: "Sales Order", fallback: "Unable to load the items." }))
        .finally(() => setLoading((l) => ({ ...l, items: false })));
    }
    return () => clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const setField = async (name, value) => {
    setValues((v) => ({ ...v, [name]: value }));
    setErrors((e) => ({ ...e, [name]: "" }));
    if (name === "itemCode") {
      setValues((v) => ({ ...v, taxEnv: "", scheme: "" }));
      setOpts((o) => ({ ...o, taxEnvs: [], schemes: [] }));
      if (value) {
        loadItem(value, false);
        loadSchemes(value, values.quantity);
      }
    }
    if (name === "quantity") {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => loadSchemes(values.itemCode, value), 400);
    }
    if (name === "scheme") {
      const qty = values.quantity;
      if (!value) {
        setSplit({ chargeable: qty, free: 0 });
        return;
      }
      try {
        setSplit(
          ok(
            await getSoOptions("split", { so: so.soNo, item: values.itemCode, qty, scheme: value }),
            "Unable to work it out.",
          ),
        );
      } catch (error) {
        setErrors((e) => ({ ...e, scheme: error?.data?.message || "This scheme doesn't fit the quantity." }));
      }
    }
  };

  const save = async () => {
    const next = {};
    if (!values.itemCode) next.itemCode = "Please select the item.";
    const qe = soQtyError(values.quantity);
    if (qe) next.quantity = qe;
    if (!values.taxEnv) next.taxEnv = "Please select the tax environment.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await saveSoLines({ so: so.soNo, ...(editing ? { lineId: line.id } : {}), ...values });
      const saved = ok(res, "Unable to save the item.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Sales Order", fallback: "Unable to save the item." });
    } finally {
      setBusy(false);
    }
  };

  const noEnvs = values.itemCode && !loading.item && !opts.taxEnvs.length;
  return (
    <EppModal
      title={editing ? "Edit Item" : "Add Item"}
      subtitle={editing ? `${line.itemCode} - ${line.descr}` : `${so.soNo} - ${so.billName}`}
      size="lg"
      busy={busy}
      onClose={onClose}
      onSubmit={save}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={busy}>
            {editing ? "Update" : "Save"}
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      <VendorGrid
        fields={[
          ...(editing
            ? []
            : [
                [
                  "itemCode",
                  `Item (${opts.items.length})`,
                  "select",
                  opts.items,
                  true,
                  "col-12",
                  { loading: loading.items },
                ],
              ]),
          ["quantity", `Quantity${opts.unit ? ` (${opts.unit})` : ""}`, "number", null, true, "col-md-4"],
          [
            "scheme",
            `Scheme (${opts.schemes.length})`,
            "select",
            opts.schemes,
            false,
            "col-md-8",
            { loading: loading.schemes },
          ],
          ["taxEnv", "Tax Environment", "select", opts.taxEnvs, true, "col-12", { loading: loading.item }],
        ]}
        values={values}
        setField={setField}
        errors={errors}
        disabled={busy}
        idPrefix="epp-so-line"
      />
      <div className="epp-po-calc">
        <span>
          Chargeable <b>{split.chargeable === "" ? "-" : split.chargeable}</b>
        </span>
        <span>
          Free <b>{split.free === "" ? "-" : split.free}</b>
        </span>
      </div>
      {!editing && !loading.items && !opts.items.length && (
        <div className="text-danger small mt-2">
          No items of series {so.itemSer} are set up for this customer in division {so.divsn}.
        </div>
      )}
      {noEnvs && <div className="text-danger small mt-2">No tax environment is set up for this item and customer.</div>}
    </EppModal>
  );
};

export default SoLineModal;
