import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { getDespOptions, saveDespDetails } from "../../../services/eppSoDespatchService";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { lineQty, num, qty3, sdQtyError } from "./sdUtils";

const PAGE = 10; // order lines per page

const zero = { schemeDisc: "0.00", taxAmt: "0.00", total: "0.00", error: "" };

/*
 * Dispatch Details tab (New despatch): each order line with the lots / bins in stock at its approved location (lots past
 * the item's no-sale months left out). Ticking a lot takes what is still to despatch (up to its balance); the quantity
 * can be changed; scheme discount and tax are worked out by the server as each lot changes. Save replaces the
 * despatch's lots (allocating the stock); Cancel reloads the tab as saved.
 */
const SdDetailsTab = ({ despId, editable, onSaved }) => {
  const [lines, setLines] = useState(null);
  const [page, setPage] = useState(0);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState({}); // "sodet|key" -> true while its preview loads
  const seq = useRef(0);
  const previewSeq = useRef({});

  const fetchLines = () => {
    const mine = ++seq.current;
    getDespOptions("details", { id: despId })
      .then((res) => mine === seq.current && setLines(ok(res, "Unable to load the despatch details.").lines))
      .catch((e) => {
        if (mine !== seq.current || e?.cancelled) return;
        handleError(e, { context: "Dispatch Details", fallback: "Unable to load the despatch details." });
        setLines([]);
      });
  };

  // Cancel: the tab again as saved.
  const reload = () => {
    setLines(null);
    setError("");
    setPage(0);
    fetchLines();
  };

  useEffect(() => {
    fetchLines();
    // The parent keys this tab by the despatch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const patchLot = (sodet, key, patch) =>
    setLines((ls) =>
      ls.map((l) =>
        l.sodetId !== sodet ? l : { ...l, lots: l.lots.map((x) => (x.key === key ? { ...x, ...patch } : x)) },
      ),
    );

  const preview = async (line, lot, qty) => {
    const id = `${line.sodetId}|${lot.key}`;
    const mine = (previewSeq.current[id] = (previewSeq.current[id] || 0) + 1);
    if (!(qty > 0)) {
      patchLot(line.sodetId, lot.key, zero);
      return;
    }
    setPending((p) => ({ ...p, [id]: true }));
    try {
      const res = ok(
        await getDespOptions("preview", {
          id: despId,
          sodet: line.sodetId,
          lot: lot.lotNo,
          qty,
          rate: lot.rate,
          clg: lot.rateClg,
        }),
        "Unable to work out the tax.",
      );
      if (mine === previewSeq.current[id]) patchLot(line.sodetId, lot.key, res);
    } catch (e) {
      if (mine === previewSeq.current[id] && !e?.cancelled)
        patchLot(line.sodetId, lot.key, { ...zero, error: e?.data?.message || "Unable to work out the tax." });
    } finally {
      if (mine === previewSeq.current[id]) setPending((p) => ({ ...p, [id]: false }));
    }
  };

  // The quantity entered is checked against the lot's balance and what is left on the line.
  const check = (line, lot, qty) => {
    const others = line.lots.reduce((s, x) => s + (x.key !== lot.key && x.checked ? num(x.qty) : 0), 0);
    if (qty > num(lot.balance) + 0.0005) return `Only ${lot.balance} in this lot / bin.`;
    if (others + qty > num(line.max) + 0.0005) return `At most ${qty3(num(line.max) - others)} more can be despatched.`;
    return "";
  };

  const toggle = (line, lot) => {
    setError("");
    if (lot.checked) {
      patchLot(line.sodetId, lot.key, { checked: false, qty: "0", ...zero });
      return;
    }
    const others = line.lots.reduce((s, x) => s + (x.checked ? num(x.qty) : 0), 0);
    const q = Math.round(Math.min(num(lot.balance), num(line.max) - others) * 1000) / 1000;
    if (!(q > 0)) {
      patchLot(line.sodetId, lot.key, { error: "Nothing more is left to despatch on this item." });
      return;
    }
    patchLot(line.sodetId, lot.key, { checked: true, qty: qty3(q), error: "" });
    preview(line, lot, q);
  };

  const changeQty = (line, lot, value) => {
    const fmt = sdQtyError(value);
    patchLot(line.sodetId, lot.key, { qty: value, error: fmt });
  };

  const commitQty = (line, lot) => {
    if (sdQtyError(lot.qty)) return;
    const q = num(lot.qty);
    const msg = check(line, lot, q);
    if (msg) {
      patchLot(line.sodetId, lot.key, { ...zero, error: msg });
      return;
    }
    patchLot(line.sodetId, lot.key, { checked: q > 0, error: "" });
    preview(line, lot, q);
  };

  const save = async () => {
    const bad = [];
    lines.forEach((l) => {
      if (lineQty(l) > num(l.max) + 0.0005) bad.push(`${l.itemCode}: at most ${l.max} can be despatched.`);
      l.lots.forEach((x) => x.checked && x.error && bad.push(`${l.itemCode} lot ${x.lotNo}: ${x.error}`));
      if (l.noArt !== "" && !/^\d{1,5}$/.test(String(l.noArt)))
        bad.push(`${l.itemCode}: no. of articles must be a whole number.`);
    });
    if (Object.values(pending).some(Boolean)) bad.push("Please wait for the tax to be worked out.");
    if (bad.length) {
      setError(bad.join(" "));
      return;
    }
    setSaving(true);
    setError("");
    try {
      const res = await saveDespDetails({
        id: despId,
        lines: lines.map((l) => ({
          sodetId: l.sodetId,
          noArt: String(l.noArt ?? "").trim(),
          lots: l.lots
            .filter((x) => x.checked && num(x.qty) > 0)
            .map((x) => ({ lotNo: x.lotNo, binNo: x.binNo, qty: x.qty })),
        })),
      });
      const next = ok(res, "Unable to save the despatch details.");
      notifySuccess(res.message);
      setLines(next.lines);
      onSaved(next);
    } catch (e) {
      const msg = e?.data?.message;
      if (e?.status === 400 && msg) setError(msg);
      else handleError(e, { context: "Dispatch Details", fallback: "Unable to save the despatch details." });
    } finally {
      setSaving(false);
    }
  };

  if (lines === null) return <SDLPageLoader />;
  if (!lines.length)
    return <div className="text-muted py-3 text-center">Nothing is left to despatch on this sale order.</div>;

  const pages = Math.ceil(lines.length / PAGE);
  const shown = lines.slice(page * PAGE, page * PAGE + PAGE);
  const disabled = !editable || saving;

  const lotColumns = (line) => [
    {
      header: "",
      style: { width: "42px" },
      className: "text-center",
      body: (x) => (
        <input
          type="checkbox"
          className="form-check-input"
          checked={x.checked}
          disabled={disabled}
          aria-label={`Lot ${x.lotNo} bin ${x.binNo}`}
          onChange={() => toggle(line, x)}
        />
      ),
    },
    { field: "lotNo", header: "Lot No", style: { width: "14%" } },
    { field: "binNo", header: "Bin No", style: { width: "11%" } },
    { header: "Exp Date", body: (x) => formatDashDate(x.expDate), style: { width: "11%" } },
    { field: "balance", header: "Lot Balance", style: { width: "10%" }, className: "text-end", alignHeader: "right" },
    { header: "Rate", body: (x) => money(x.rate), style: { width: "9%" }, className: "text-end", alignHeader: "right" },
    {
      header: "Quantity",
      style: { width: "13%" },
      body: (x) => (
        <>
          <input
            type="text"
            inputMode="decimal"
            className={`form-control form-control-sm text-end${x.error ? " is-invalid" : ""}`}
            value={x.qty}
            disabled={disabled}
            maxLength={14}
            aria-label={`Quantity of lot ${x.lotNo}`}
            onChange={(e) => changeQty(line, x, e.target.value)}
            onBlur={() => commitQty(line, x)}
          />
          {x.error && <div className="invalid-feedback d-block">{x.error}</div>}
        </>
      ),
    },
    {
      header: "Scheme Discount",
      body: (x) => money(x.schemeDisc),
      style: { width: "10%" },
      className: "text-end",
      alignHeader: "right",
    },
    {
      header: "Tax",
      body: (x) =>
        pending[`${line.sodetId}|${x.key}`] ? <i className="ti ti-loader-2 epp-sd-spin" /> : money(x.taxAmt),
      style: { width: "9%" },
      className: "text-end",
      alignHeader: "right",
    },
    {
      header: "Total",
      body: (x) => money(x.total),
      style: { width: "10%" },
      className: "text-end fw-semibold",
      alignHeader: "right",
    },
  ];

  return (
    <>
      {shown.map((l) => {
        const entered = lineQty(l);
        const totals = l.lots.reduce(
          (t, x) => (x.checked ? { tax: t.tax + num(x.taxAmt), total: t.total + num(x.total) } : t),
          { tax: 0, total: 0 },
        );
        return (
          <div className="epp-sd-line" key={l.sodetId}>
            <div className="epp-sd-line-head">
              <div className="epp-sd-line-item">
                <b>{l.itemCode}</b> {l.descr} {l.unit && <small className="text-muted">({l.unit})</small>}
              </div>
              <div className="epp-sd-line-nums">
                <span>
                  Ordered <b>{l.ordered}</b>
                </span>
                <span>
                  Confirmed <b>{l.confirmed}</b>
                </span>
                <span>
                  Unconfirmed <b>{l.unconfirmed}</b>
                </span>
                <span>
                  Free <b>{l.free}</b>
                </span>
                <span>
                  To Despatch <b>{l.max}</b>
                </span>
                <label className="epp-sd-art">
                  No. of Articles
                  <input
                    type="text"
                    inputMode="numeric"
                    className="form-control form-control-sm text-end"
                    value={l.noArt ?? ""}
                    maxLength={5}
                    disabled={disabled}
                    onChange={(e) =>
                      setLines((ls) =>
                        ls.map((x) =>
                          x.sodetId === l.sodetId ? { ...x, noArt: e.target.value.replace(/\D/g, "") } : x,
                        ),
                      )
                    }
                  />
                </label>
              </div>
            </div>
            <SDLDataTable
              data={l.lots}
              columns={lotColumns(l)}
              dataKey="key"
              tableStyle={{ width: "100%", tableLayout: "fixed" }}
              emptyMessage="No stock of this item at its approved location."
            />
            {l.lots.length > 0 && (
              <div className="epp-sd-line-total">
                <span>
                  Quantity <b className={entered > num(l.max) + 0.0005 ? "text-danger" : ""}>{qty3(entered)}</b>
                </span>
                <span>
                  Tax <b>{money(totals.tax)}</b>
                </span>
                <span>
                  Total <b>{money(totals.total)}</b>
                </span>
              </div>
            )}
          </div>
        );
      })}

      {pages > 1 && (
        <div className="epp-sd-pager">
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            disabled={page === 0}
            onClick={() => setPage((p) => p - 1)}
            aria-label="Previous items"
          >
            <i className="ti ti-chevron-left" />
          </button>
          <span>
            Items {page * PAGE + 1}-{Math.min(lines.length, page * PAGE + PAGE)} of {lines.length}
          </span>
          <button
            type="button"
            className="btn btn-sm btn-outline-secondary"
            disabled={page >= pages - 1}
            onClick={() => setPage((p) => p + 1)}
            aria-label="Next items"
          >
            <i className="ti ti-chevron-right" />
          </button>
        </div>
      )}

      {error && <div className="alert alert-danger py-2 mt-2 mb-0 epp-sd-pre">{error}</div>}

      {editable && (
        <div className="epp-vnd-form-actions">
          <SaveButton onClick={save} isSubmitting={saving}>
            Save
          </SaveButton>
          <CancelButton onClick={reload} disabled={saving} />
        </div>
      )}
    </>
  );
};

export default SdDetailsTab;
