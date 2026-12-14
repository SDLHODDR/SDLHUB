import { useEffect, useMemo, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { confirmBinTrf, getBinTrf, saveBinTrf } from "../../../services/eppBinTrfService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { qty3 } from "../adjIssue/adjIssueUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";

const TITLE = "Stock Bin Transfer";
const QTY_RE = /^\d{1,11}(\.\d{1,3})?$/;
const keyOf = (r) => `${r.itemCode}|${r.lot}|${r.bin}`;
const EMPTY_MOVE = { newBin: "", qty: "" };

/*
 * EPP > Stores > Transaction > Stock Bin Transfer (old stock_bin_transfer.php). Pick the first letter of the item
 * description (top right): every active item of the site's sellable item series starting with it is listed with its
 * lots / bins with stock today. Enter the new bin and the quantity to move, and Save (each listed item's saved moves
 * are replaced). Confirm posts every saved move of the company (all letters): the stock leaves the old bin and is
 * received into the new one. Cancel goes back to an empty page.
 */
const EppBinTrf = ({ entry }) => {
  const [data, setData] = useState(null); // getBinTrf response | { failed }
  const [letter, setLetter] = useState("");
  const [moves, setMoves] = useState({}); // key -> { newBin, qty }
  const [rowErrors, setRowErrors] = useState({});
  const [dirty, setDirty] = useState(false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const seq = useRef(0);

  const apply = (res, forLetter) => {
    setData(res);
    setLetter(forLetter);
    setMoves(
      Object.fromEntries(
        (res.rows || []).filter((r) => r.newBin || r.qty).map((r) => [keyOf(r), { newBin: r.newBin, qty: r.qty }]),
      ),
    );
    setRowErrors({});
    setDirty(false);
  };

  const load = async (next = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getBinTrf(next), "Unable to load the stock.");
      if (mine !== seq.current) return;
      apply(res, next);
      setSearch("");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the stock." });
      setData((p) => p || { failed: true, letters: [], bins: [], pending: 0, rows: [] });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    load(""); // eslint-disable-line react-hooks/set-state-in-effect
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pick = async (next) => {
    if (!next || next === letter) return;
    if (dirty && !(await confirmAction("Discard the changes?", "The moves entered for this letter aren't saved yet.")))
      return;
    load(next);
  };

  const setMove = (row, field, value) => {
    const k = keyOf(row);
    setMoves((p) => ({ ...p, [k]: { ...(p[k] || EMPTY_MOVE), [field]: value } }));
    setRowErrors((e) => ({ ...e, [k]: "" }));
    setDirty(true);
  };

  const save = async () => {
    const errs = {};
    const list = [];
    data.rows.forEach((r) => {
      const k = keyOf(r);
      const m = moves[k] || EMPTY_MOVE;
      const qty = String(m.qty ?? "").trim();
      if (!m.newBin && !qty) return;
      if (!m.newBin) errs[k] = "Please select the new bin.";
      else if (m.newBin === r.bin) errs[k] = "The new bin must be another bin.";
      else if (!QTY_RE.test(qty) || Number(qty) <= 0) errs[k] = "Above 0, up to 3 decimals.";
      else if (Number(qty) > Number(r.balance)) errs[k] = `Only ${qty3(r.balance)} is in this bin.`;
      else list.push({ itemCode: r.itemCode, lot: r.lot, bin: r.bin, newBin: m.newBin, qty });
    });
    setRowErrors(errs);
    if (Object.keys(errs).length) return;
    setSaving(true);
    try {
      const res = await saveBinTrf({ letter, moves: list });
      apply(ok(res, "Unable to save the bin transfer."), letter);
      notifySuccess(res.message);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setRowErrors(fe);
      handleError(error, { context: `Save ${TITLE}`, fallback: "Unable to save the bin transfer." });
    } finally {
      setSaving(false);
    }
  };

  const confirm = async () => {
    const yes = await confirmAction(
      "Confirm the bin transfer?",
      `All ${data.pending} saved move(s) of the company (every letter) will be posted: the stock leaves the old bins and is received into the new ones. This can't be undone.`,
    );
    if (!yes) return;
    setSaving(true);
    try {
      const res = await confirmBinTrf(letter);
      apply(ok(res, "Unable to confirm the bin transfer."), letter);
      notifySuccess(res.message);
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to confirm the bin transfer." });
    } finally {
      setSaving(false);
    }
  };

  const cancel = async () => {
    if (dirty && !(await confirmAction("Discard the changes?", "The moves entered aren't saved yet."))) return;
    seq.current++;
    setLoading(false);
    setData((p) => ({ ...p, rows: [] }));
    setLetter("");
    setMoves({});
    setRowErrors({});
    setDirty(false);
    setSearch("");
  };

  const canEdit = Boolean(data?.canEdit && !data?.failed);

  // Each row carries its move, error and state: the table redraws a row only when its data changes.
  const rows = useMemo(() => {
    if (!data) return [];
    const q = search.trim().toLowerCase();
    return data.rows
      .filter((r) => !q || `${r.itemCode} ${r.descr} ${r.lot} ${r.bin}`.toLowerCase().includes(q))
      .map((r) => {
        const k = keyOf(r);
        const m = moves[k] || EMPTY_MOVE;
        return { ...r, key: k, newBinV: m.newBin, qtyV: m.qty, err: rowErrors[k] || "", busy: saving || !canEdit };
      });
  }, [data, moves, search, rowErrors, saving, canEdit]);

  const pageTitle = entry?.screen.name || TITLE;
  if (data === null) return <SDLPageLoader />;

  const num = (header, body, width = "110px") => ({
    header,
    body,
    style: { width },
    className: "text-end",
    alignHeader: "right",
  });
  const bins = data.bins || [];

  const columns = [
    { field: "itemCode", header: "Item Code", style: { width: "115px" }, className: "fw-semibold" },
    { field: "descr", header: "Description" },
    { field: "lot", header: "Lot No", style: { width: "120px" } },
    { field: "bin", header: "Bin No", style: { width: "80px" } },
    num("Balance", (r) => qty3(r.balance)),
    { field: "unit", header: "Unit", style: { width: "70px" } },
    {
      header: "New Bin",
      style: { width: "170px" },
      body: (r) => (
        <select
          className={`form-select form-select-sm${r.err ? " is-invalid" : ""}`}
          value={r.newBinV}
          disabled={r.busy}
          onChange={(e) => setMove(r, "newBin", e.target.value)}
          aria-label={`New bin for ${r.itemCode} lot ${r.lot} bin ${r.bin}`}
        >
          <option value="">Select</option>
          {bins
            .filter((b) => b.value !== r.bin)
            .map((b) => (
              <option key={b.value} value={b.value}>
                {b.label}
              </option>
            ))}
        </select>
      ),
    },
    {
      header: "Quantity",
      alignHeader: "right",
      style: { width: "150px" },
      body: (r) => (
        <div>
          <input
            type="text"
            inputMode="decimal"
            className={`form-control form-control-sm text-end${r.err ? " is-invalid" : ""}`}
            value={r.qtyV}
            disabled={r.busy}
            placeholder="Qty to move"
            onChange={(e) => setMove(r, "qty", e.target.value)}
          />
          {r.err && <div className="invalid-feedback d-block">{r.err}</div>}
        </div>
      ),
    },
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
            { text: entry?.module.name || "Stores" },
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{TITLE}</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <div className="epp-enq-picker">
                <SDLReactSelect
                  value={letter}
                  options={data.letters || []}
                  onChange={pick}
                  placeholder={`Items starting with (${(data.letters || []).length})`}
                  isClearable={false}
                  isDisabled={data.failed || loading || saving}
                />
              </div>
            </div>
          </div>

          {data.pending > 0 && (
            <div className="alert alert-info py-2 small d-flex align-items-center justify-content-between gap-2">
              <span>
                <b>{data.pending}</b> saved move(s) waiting to be confirmed (all letters).
              </span>
              {canEdit && (
                <button
                  type="button"
                  className="btn btn-sm btn-success"
                  disabled={saving || loading || dirty}
                  title={dirty ? "Save the changes first" : undefined}
                  onClick={confirm}
                >
                  <i className="ti ti-circle-check me-1" />
                  Confirm
                </button>
              )}
            </div>
          )}

          {loading ? (
            <SDLPageLoader />
          ) : !letter ? (
            <p className="text-muted text-center my-4">
              Pick the first letter of the item description to list its lots and bins.
            </p>
          ) : (
            <>
              <div className="epp-enq-section">
                <h6>
                  <i className="ti ti-list-details" /> Items starting with &ldquo;{letter}&rdquo;
                  <span className="epp-mst-count">{data.rows.length}</span>
                </h6>
                <SDLSearch value={search} onChange={setSearch} placeholder="Search item / lot / bin" />
              </div>
              <SDLDataTable
                data={rows}
                columns={columns}
                dataKey="key"
                paginator={false}
                scrollable
                scrollHeight="560px"
                tableStyle={{ minWidth: "1050px" }}
                emptyMessage="No stock of these items today."
              />
              <div className="form-text">
                Select the new bin and the quantity to move; leave both blank to keep the stock where it is. Saving
                replaces the saved moves of the items listed.
              </div>
              <div className="epp-vnd-form-actions">
                {canEdit && data.rows.length > 0 && (
                  <SaveButton onClick={save} isSubmitting={saving}>
                    Save
                  </SaveButton>
                )}
                <CancelButton onClick={cancel} disabled={saving} />
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppBinTrf;
