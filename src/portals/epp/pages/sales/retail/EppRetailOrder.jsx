import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { EPP_HOME } from "../../../menu/eppMenuData";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { getRetailOrder, getRetailOrderLots, retailOrderAction } from "../../../services/eppRetailService";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "./retail.css";

const EMPTY_ORDER = { tranNo: "", custName: "", state: "" };
const EMPTY_ITEM = { itemCode: "", lotNo: "", qty: "", ovd: "", tax: "", kind: "" };
const TAXES = [
  { value: "5", label: "5%" },
  { value: "12", label: "12%" },
];
const ro = { disabled: true };
const gstOf = (state) => (state.toUpperCase() === "MAHARASHTRA" ? "CGST-SGST" : "IGST");
const n = (v) => (v === "" || !Number.isFinite(Number(v)) ? null : Number(v));
const r2 = (v) => Math.round(v * 100) / 100;

/*
 * Sales > Transaction > Retail Sales Order (old retail_order.php, "Bulk Retail Sales Order"): web orders keyed in by
 * hand, one item and batch per entry. The order, name and state stay after a save so its next item can follow. The
 * lines then go through Retail Sales (lots, sale order, invoice). No task.
 */
const EppRetailOrder = ({ entry }) => {
  const [data, setData] = useState(null);
  const [form, setForm] = useState({ ...EMPTY_ORDER, ...EMPTY_ITEM });
  const [errors, setErrors] = useState({});
  const [lots, setLots] = useState([]);
  const [lotsBusy, setLotsBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let live = true;
    getRetailOrder()
      .then((r) => live && setData(ok(r, "Unable to load the retail sales order.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Retail Sales Order", fallback: "Unable to load the retail sales order." });
        setData({ failed: true, items: [], states: [], kinds: [], taxEnv: {}, pending: [] });
      });
    return () => {
      live = false;
    };
  }, []);

  const pickItem = (item) => {
    setLots([]);
    if (!item) return;
    setLotsBusy(true);
    getRetailOrderLots(item)
      .then((r) => setLots(ok(r, "Unable to load the batches.") || []))
      .catch((error) => {
        if (error?.cancelled) return;
        handleError(error, { context: "Retail Sales Order", fallback: "Unable to load the batches." });
      })
      .finally(() => setLotsBusy(false));
  };

  const setField = (name, value) => {
    setForm((f) => ({ ...f, [name]: value, ...(name === "itemCode" ? { lotNo: "" } : {}) }));
    setErrors((e) => ({ ...e, [name]: undefined }));
    if (name === "itemCode") pickItem(value);
  };

  const clear = (keepOrder) => {
    setForm((f) => ({
      ...(keepOrder ? { tranNo: f.tranNo, custName: f.custName, state: f.state } : EMPTY_ORDER),
      ...EMPTY_ITEM,
    }));
    setErrors({});
    setLots([]);
  };

  const save = async () => {
    setSaving(true);
    try {
      const r = await retailOrderAction("save", form);
      const d = ok(r, "Unable to save.");
      setData((x) => ({ ...x, pending: d.pending }));
      notifySuccess(`Saved. You can add the next item of order ${form.tranNo.toUpperCase()}.`);
      clear(true);
    } catch (error) {
      setErrors(fieldErrors(error));
      handleError(error, { context: "Retail Sales Order", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const remove = async (row) => {
    const yes = await confirmAction(
      "Delete this line?",
      `${row.tranNo} - ${row.itemCode} (${row.qty}) will be deleted.`,
    );
    if (!yes) return;
    try {
      const r = await retailOrderAction("delete", { id: row.id });
      const d = ok(r, "Unable to delete.");
      setData((x) => ({ ...x, pending: d.pending }));
      notifySuccess("Deleted.");
    } catch (error) {
      handleError(error, { context: "Retail Sales Order", fallback: "Unable to delete." });
    }
  };

  const pageTitle = entry?.screen.name || "Retail Sales Order";
  if (data === null) return <SDLPageLoader />;

  const canEdit = !!data.canEdit && !data.failed;
  const gst = form.state ? gstOf(form.state) : "";
  const taxEnv = gst && form.tax ? data.taxEnv?.[gst]?.[form.tax] || "" : "";
  const kind = (data.kinds || []).find((k) => k.value === form.kind);
  const lot = lots.find((l) => l.lotNo === form.lotNo);

  // The amounts as the save works them out: the kind's fixed web price, else the batch's trade price × 0.8.
  const price = kind ? (kind.price ?? (n(lot?.tp) ? r2(n(lot.tp) * 0.8) : null)) : null;
  const qty = n(form.qty);
  const ovd = n(form.ovd);
  const tax = n(form.tax);
  const after = price !== null && ovd !== null ? price * (1 - ovd / 100) : null;
  const rate = after !== null && tax !== null ? r2(after / (1 + tax / 100)) : null;
  const net = after !== null && qty ? r2(qty * after) : null;

  const values = { ...form, date: formatDashDate(data.date), gst, taxEnv };
  const lotOptions = lots.map((l) => ({ value: l.lotNo, label: l.tp ? `${l.lotNo} (TP ${l.tp})` : l.lotNo }));
  const disabled = !canEdit || saving;

  const columns = [
    { field: "tranNo", header: "Order ID", style: { width: "140px" }, className: "epp-rtl-break" },
    { field: "custName", header: "Name", style: { width: "160px" }, className: "epp-rtl-break" },
    { field: "state", header: "State", style: { width: "130px" } },
    { header: "Product", body: (r) => `${r.itemCode} - ${r.descr || ""}`, className: "epp-rtl-break" },
    { field: "lotNo", header: "Batch No", style: { width: "110px" } },
    { field: "qty", header: "Qty", style: { width: "70px" }, className: "text-end", alignHeader: "right" },
    { field: "ovd", header: "OVD %", style: { width: "70px" }, className: "text-end", alignHeader: "right" },
    {
      header: "Net",
      style: { width: "100px" },
      className: "text-end",
      alignHeader: "right",
      body: (r) => money(r.netAmt),
    },
    ...(canEdit
      ? [
          {
            header: "Delete",
            style: { width: "70px" },
            className: "text-center",
            alignHeader: "center",
            body: (r) => (
              <button
                type="button"
                className="btn btn-link text-danger p-0"
                onClick={() => remove(r)}
                title="Delete"
                aria-label={`Delete ${r.tranNo} ${r.itemCode}`}
              >
                <i className="ti ti-trash" />
              </button>
            ),
          },
        ]
      : []),
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Sales" },
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">Bulk Retail Sales Order</h5>
          </div>

          <form
            className="epp-vnd-inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              if (canEdit) save();
            }}
          >
            <VendorGrid
              fields={[
                ["date", "Date", "text", null, true, "col-lg-2 col-md-4", ro],
                ["tranNo", "Order ID", "text", null, true, "col-lg-3 col-md-4"],
                ["custName", "Name", "text", null, true, "col-lg-3 col-md-4"],
                [
                  "state",
                  "State",
                  "select",
                  (data.states || []).map((s) => ({ value: s, label: s })),
                  true,
                  "col-lg-2 col-md-6",
                ],
                ["gst", "GST", "text", null, true, "col-lg-2 col-md-6", ro],
                ["itemCode", "Item", "select", data.items || [], true, "col-lg-4 col-md-12"],
                ["lotNo", "Batch No", "select", lotOptions, true, "col-lg-2 col-md-4", { loading: lotsBusy }],
                ["qty", "Qty", "text", null, true, "col-lg-1 col-md-4"],
                ["ovd", "OVD %", "text", null, true, "col-lg-1 col-md-4"],
                ["tax", "Tax %", "select", TAXES, true, "col-lg-2 col-md-4"],
                ["taxEnv", "Tax Env", "text", null, true, "col-lg-2 col-md-4", ro],
              ]}
              values={values}
              setField={setField}
              errors={errors}
              disabled={disabled}
              sizes={{ tranNo: 50, custName: 200, qty: 12, ovd: 6 }}
              idPrefix="epp-rto"
            />
            <div className="mt-3">
              <div className="form-label">
                Product Kind<span className="text-danger ms-1">*</span>
              </div>
              <div className="epp-rto-kinds">
                {(data.kinds || []).map((k) => (
                  <label key={k.value} className="form-check form-check-inline mb-0">
                    <input
                      type="radio"
                      className="form-check-input"
                      name="epp-rto-kind"
                      value={k.value}
                      checked={form.kind === k.value}
                      onChange={() => setField("kind", k.value)}
                      disabled={disabled}
                    />
                    <span className="form-check-label">
                      {k.label}
                      {k.price ? <span className="text-muted"> (Rs. {k.price})</span> : null}
                    </span>
                  </label>
                ))}
              </div>
              {errors.kind && <div className="invalid-feedback d-block">{errors.kind}</div>}
            </div>
            <div className="epp-rtl-counts mt-3">
              <span>
                Web Price <b>{price !== null ? money(price) : "-"}</b>
              </span>
              <span>
                Rate (before tax) <b>{rate !== null ? money(rate) : "-"}</b>
              </span>
              <span>
                Net Amount <b>{net !== null ? money(net) : "-"}</b>
              </span>
            </div>
            {canEdit && (
              <div className="epp-vnd-form-actions">
                <SaveButton type="submit" isSubmitting={saving}>
                  Save
                </SaveButton>
                <CancelButton onClick={() => clear(false)} disabled={saving} />
              </div>
            )}
          </form>

          <h6 className="mt-4 mb-2">Open Lines ({(data.pending || []).length})</h6>
          <SDLDataTable
            data={data.pending || []}
            columns={columns}
            dataKey="id"
            tableStyle={{ width: "100%", tableLayout: "fixed" }}
            emptyMessage="No open retail lines of this company."
          />
        </div>
      </div>
    </>
  );
};

export default EppRetailOrder;
