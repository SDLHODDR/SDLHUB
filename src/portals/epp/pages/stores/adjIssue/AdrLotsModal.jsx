import { useEffect, useState } from "react";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLCalendar from "../../../../../shared/components/calendar/SDLCalendar";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate, isoToDate, toISODate } from "../../../../../shared/utils/formatUtils";
import { getAdjIssueOptions, saveAdjReceiptLots } from "../../../services/eppAdjIssueService";
import EppModal from "../../../components/common/EppModal";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qtyError } from "../indent/indentUtils";
import { amt2, qty3 } from "./adjIssueUtils";

const START_NEW_ROWS = 3;
const MAX_NEW_ROWS = 10;
const RATE_RE = /^\d{1,12}(\.\d{1,4})?$/;

const keyOf = (r) => `${r.lot}|${r.bin}`;
let rowKey = 0;
const newRow = (v = {}) => ({
  key: ++rowKey,
  lot: v.lot || "",
  bin: v.bin || "",
  rate: v.rate || "",
  mfgDate: v.mfgDate || "",
  expDate: v.expDate || "",
  quantity: v.quantity ? qty3(v.quantity) : "",
});
const isEmptyRow = (r) => !r.lot.trim() && !r.bin && !String(r.quantity).trim() && !String(r.rate).trim();

/*
 * Receipt Item Details (old adj_issue_receipt_details.php, receipt): pick the item (or `itemCode` to change one); enter
 * the quantity to receive against its existing lots / bins, and / or new lots (lot, bin, rate, dates, quantity).
 * Saving replaces the item's lines. onSaved(data) gets { adj, lines }.
 */
const AdrLotsModal = ({ adj, itemCode: fixedItem = "", itemLabel: fixedLabel = "", onClose, onSaved }) => {
  const [items, setItems] = useState(fixedItem ? [] : null); // [{ value, label }] | null while loading
  const [item, setItem] = useState(fixedItem);
  const [stock, setStock] = useState(null); // { unit, lots, newLots, bins } | null
  const [qtys, setQtys] = useState({}); // existing lot key -> quantity text
  const [rows, setRows] = useState([]); // new lots
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(false);

  // The item list (when adding).
  useEffect(() => {
    if (fixedItem) return undefined;
    let live = true;
    getAdjIssueOptions(adj.tranId, "", "R")
      .then((res) => live && setItems(ok(res, "Unable to load the items.").items))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Adjustment Receipt", fallback: "Unable to load the items." });
        onClose();
      });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [adj.tranId, fixedItem]);

  // The chosen item's lots (with what the receipt already has).
  useEffect(() => {
    if (!item) return undefined;
    let live = true;
    getAdjIssueOptions(adj.tranId, item, "R")
      .then((res) => {
        if (!live) return;
        const s = ok(res, "Unable to load the item's lots.");
        setStock(s);
        setQtys(Object.fromEntries(s.lots.filter((l) => l.quantity).map((l) => [keyOf(l), qty3(l.quantity)])));
        const saved = (s.newLots || []).map((l) => newRow(l));
        setRows([...saved, ...Array.from({ length: Math.max(START_NEW_ROWS - saved.length, 1) }, () => newRow())]);
        setErrors({});
      })
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Adjustment Receipt", fallback: "Unable to load the item's lots." });
        setStock({ unit: "", lots: [], newLots: [], bins: [] });
        setRows([newRow()]);
      });
    return () => {
      live = false;
    };
  }, [adj.tranId, item]);

  // Loading while an item is chosen and its lots haven't come yet (chooseItem clears them).
  const loadingLots = Boolean(item) && !stock;

  const chooseItem = (next) => {
    setItem(next || "");
    setStock(null);
    setQtys({});
    setRows([]);
    setErrors({});
  };

  const setQty = (row, value) => {
    const k = keyOf(row);
    setQtys((q) => ({ ...q, [k]: value }));
    setErrors((e) => ({ ...e, [k]: "", _: "" }));
  };

  const patchRow = (key, values) => {
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...values } : r)));
    setErrors((e) => ({ ...e, [`newk${key}`]: "", _: "" }));
  };

  const save = async () => {
    if (busy || !stock) return;
    if (!item) {
      setErrors({ _: "Please select the item." });
      return;
    }
    const next = {};
    const lots = stock.lots
      .filter((l) => String(qtys[keyOf(l)] ?? "").trim() !== "" && Number(qtys[keyOf(l)]) !== 0)
      .map((l) => {
        const e = qtyError(qtys[keyOf(l)]);
        if (e) next[keyOf(l)] = e;
        return { lot: l.lot, bin: l.bin, quantity: String(qtys[keyOf(l)]).trim() };
      });
    rows.forEach((r) => {
      if (isEmptyRow(r)) return;
      let e = "";
      if (!r.lot.trim()) e = "Please enter the lot number.";
      else if (!r.bin) e = "Please select the bin.";
      else if (!RATE_RE.test(String(r.rate).trim()) || Number(r.rate) <= 0)
        e = "Please enter a rate above 0 (up to 4 decimals).";
      else if (qtyError(r.quantity)) e = qtyError(r.quantity);
      else if (r.mfgDate && r.expDate && r.expDate < r.mfgDate)
        e = "The expiry date can't be before the manufacturing date.";
      if (e) next[`newk${r.key}`] = e;
    });
    const newCount = rows.filter((r) => !isEmptyRow(r)).length;
    if (!fixedItem && !lots.length && !newCount)
      next._ = "Please enter the quantity to receive (an existing or a new lot).";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy(true);
    try {
      const res = await saveAdjReceiptLots({
        id: adj.tranId,
        itemCode: item,
        lots,
        newLots: rows.map((r) => ({
          lot: r.lot.trim(),
          bin: r.bin,
          rate: String(r.rate).trim(),
          mfgDate: r.mfgDate,
          expDate: r.expDate,
          quantity: String(r.quantity).trim(),
        })),
      });
      const saved = ok(res, "Unable to save the item's lots.");
      notifySuccess(res.message);
      onSaved(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) {
        // Existing lots come back as "lot|bin", new rows as "new<index>" (their place in the rows sent).
        const mapped = {};
        Object.entries(fe).forEach(([k, msg]) => {
          const m = /^new(\d+)$/.exec(k);
          if (m && rows[Number(m[1])]) mapped[`newk${rows[Number(m[1])].key}`] = msg;
          else mapped[k] = msg;
        });
        setErrors(mapped);
      } else handleError(error, { context: "Adjustment Receipt", fallback: "Unable to save the item's lots." });
    } finally {
      setBusy(false);
    }
  };

  const total =
    Object.values(qtys).reduce((s, v) => s + (Number(v) || 0), 0) +
    rows.reduce((s, r) => s + (Number(r.quantity) || 0), 0);
  const lotRows = (stock?.lots || []).map((l) => ({
    ...l,
    key: keyOf(l),
    qty: qtys[keyOf(l)] ?? "",
    err: errors[keyOf(l)] || "",
    busy,
  }));

  const lotColumns = [
    { field: "lot", header: "Lot No", style: { width: "140px" }, className: "fw-semibold" },
    { field: "bin", header: "Bin No", style: { width: "100px" } },
    {
      header: "Balance",
      body: (r) => qty3(r.balance),
      style: { width: "110px" },
      className: "text-end",
      alignHeader: "right",
    },
    {
      header: "Rate",
      body: (r) => amt2(r.rate),
      style: { width: "110px" },
      className: "text-end",
      alignHeader: "right",
    },
    { header: "Mfg Date", body: (r) => formatDashDate(r.mfgDate), style: { width: "115px" } },
    { header: "Exp Date", body: (r) => formatDashDate(r.expDate), style: { width: "115px" } },
    {
      header: "Receipt Qty",
      style: { width: "150px" },
      body: (r) => (
        <div>
          <input
            type="text"
            inputMode="decimal"
            className={`form-control text-end${r.err ? " is-invalid" : ""}`}
            value={r.qty}
            disabled={r.busy}
            onChange={(e) => setQty(r, e.target.value)}
          />
          {r.err && <div className="invalid-feedback d-block">{r.err}</div>}
        </div>
      ),
    },
  ];

  const itemLabel = fixedLabel || fixedItem || (items || []).find((o) => o.value === item)?.label || item;

  return (
    <EppModal
      title="Receipt Item Details"
      subtitle={`Adjustment Receipt ${adj.tranId} - ${formatDashDate(adj.tranDate)}`}
      size="xl"
      busy={busy}
      onClose={onClose}
      footer={
        <>
          <SaveButton onClick={save} isSubmitting={busy} disabled={!stock || loadingLots}>
            Save
          </SaveButton>
          <CancelButton onClick={onClose} disabled={busy} />
        </>
      }
    >
      {items === null ? (
        <SDLPageLoader />
      ) : (
        <>
          <div className="row g-3 mb-3 align-items-end">
            <div className="col-md-8">
              <label className="form-label">
                Item Description <span className="text-danger">*</span>
              </label>
              {fixedItem ? (
                <div className="form-control bg-light">{itemLabel}</div>
              ) : (
                <SDLReactSelect
                  value={item}
                  options={items}
                  onChange={chooseItem}
                  placeholder={`Select item (${items.length})`}
                  isDisabled={busy}
                  hasError={Boolean(errors._ && !item)}
                />
              )}
            </div>
            {stock && (
              <div className="col-md-4 text-md-end small text-muted">
                Unit <b>{stock.unit || "-"}</b> · To receive <b>{qty3(total)}</b>
              </div>
            )}
          </div>
          {errors._ && <div className="text-danger small mb-2">{errors._}</div>}
          {!item ? (
            <div className="text-muted small">Select the item to see its lots.</div>
          ) : loadingLots ? (
            <SDLPageLoader />
          ) : (
            <>
              <h6 className="mb-2">Existing Lots</h6>
              <SDLDataTable
                data={lotRows}
                columns={lotColumns}
                dataKey="key"
                paginator={false}
                scrollable
                scrollHeight="280px"
                tableStyle={{ minWidth: "860px" }}
                emptyMessage="The item has no lots yet: enter new lots below."
              />

              <h6 className="mt-3 mb-2">New Lots</h6>
              <div className="table-responsive epp-po-rows">
                <table className="table table-bordered align-middle mb-2">
                  <thead>
                    <tr>
                      <th style={{ width: 40 }}>#</th>
                      <th style={{ minWidth: 140 }}>Lot No</th>
                      <th style={{ minWidth: 150 }}>Bin No</th>
                      <th style={{ width: 120 }} className="text-end">
                        Rate
                      </th>
                      <th style={{ width: 160 }}>Mfg Date</th>
                      <th style={{ width: 160 }}>Exp Date</th>
                      <th style={{ width: 130 }} className="text-end">
                        Quantity
                      </th>
                      <th style={{ width: 44 }} />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r, i) => {
                      const err = errors[`newk${r.key}`];
                      return (
                        <tr key={r.key}>
                          <td className="text-center fw-semibold">{i + 1}</td>
                          <td>
                            <input
                              type="text"
                              className={`form-control${err ? " is-invalid" : ""}`}
                              value={r.lot}
                              maxLength={20}
                              disabled={busy}
                              onChange={(e) => patchRow(r.key, { lot: e.target.value.toUpperCase() })}
                            />
                            {err && <div className="invalid-feedback d-block">{err}</div>}
                          </td>
                          <td>
                            <SDLReactSelect
                              value={r.bin}
                              options={stock.bins || []}
                              onChange={(next) => patchRow(r.key, { bin: next || "" })}
                              placeholder="Select"
                              isDisabled={busy}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              inputMode="decimal"
                              className="form-control text-end"
                              value={r.rate}
                              disabled={busy}
                              onChange={(e) => patchRow(r.key, { rate: e.target.value })}
                            />
                          </td>
                          <td>
                            <SDLCalendar
                              value={isoToDate(r.mfgDate)}
                              onChange={(date) => patchRow(r.key, { mfgDate: date ? toISODate(date) : "" })}
                              allowAllDates
                              showHolidays={false}
                              disabled={busy}
                            />
                          </td>
                          <td>
                            <SDLCalendar
                              value={isoToDate(r.expDate)}
                              onChange={(date) => patchRow(r.key, { expDate: date ? toISODate(date) : "" })}
                              allowAllDates
                              showHolidays={false}
                              disabled={busy}
                            />
                          </td>
                          <td>
                            <input
                              type="text"
                              inputMode="decimal"
                              className="form-control text-end"
                              value={r.quantity}
                              disabled={busy}
                              onChange={(e) => patchRow(r.key, { quantity: e.target.value })}
                            />
                          </td>
                          <td className="text-center">
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger sdl-icon-btn"
                              title="Remove row"
                              disabled={busy || rows.length === 1}
                              onClick={() => setRows((rs) => rs.filter((x) => x.key !== r.key))}
                            >
                              <i className="ti ti-x" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={8}>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          disabled={busy || rows.length >= MAX_NEW_ROWS}
                          onClick={() => setRows((rs) => [...rs, newRow()])}
                        >
                          <i className="ti ti-plus me-1" />
                          Add Row
                        </button>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </>
          )}
          {fixedItem && (
            <div className="form-text">Clear every quantity and save to take the item out of the receipt.</div>
          )}
        </>
      )}
    </EppModal>
  );
};

export default AdrLotsModal;
