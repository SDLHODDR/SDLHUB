import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import { batchesOpen } from "./mrpCalcUtils";

/*
 * The filling plan: per item (grouped by item series) the opening stock, the forecast per period and its total, the required
 * stock (total - stock), then the filling plan quantity, the BOM (its max batch qty) and WO planned, typed in `typed`.
 */
const MrpPlanTable = ({ periods, rows, typed, errors, editable, disabled, onChange }) => {
  const cols = 11 + periods.length;
  let series = null;
  let no = 0;
  const body = [];
  for (const r of rows) {
    if (series !== r.series) {
      series = r.series;
      body.push(
        <tr key={`ser-${r.series}-${r.itemCode}`} className="epp-mrp-group">
          <td colSpan={cols}>
            <b>
              {r.series}
              {r.seriesText ? ` - ${r.seriesText}` : ""}
            </b>
          </td>
        </tr>,
      );
    }
    no += 1;
    const t = typed[r.itemCode] || {};
    const bom = r.boms.find((b) => b.value === t.bomCode);
    const err = errors[r.itemCode];
    body.push(
      <tr key={r.itemCode} className={err ? "epp-mrp-bad" : ""}>
        <td className="text-center">{no}</td>
        <td className="text-nowrap">{r.itemCode}</td>
        <td className="epp-mrp-descr">{r.descr}</td>
        <td className="text-center">{r.unit}</td>
        <td className="text-end">{r.stock}</td>
        {periods.map((p) => (
          <td key={p} className="text-end">
            {r.qty[p]}
          </td>
        ))}
        <td className="text-end">{r.total}</td>
        <td className="text-end">{r.required}</td>
        <td className="epp-mrp-num">
          <input
            type="text"
            inputMode="numeric"
            className="form-control form-control-sm text-end"
            aria-label={`Filling plan of ${r.itemCode}`}
            value={t.fpQty ?? ""}
            maxLength={14}
            disabled={!editable || disabled}
            onChange={(e) => onChange(r.itemCode, "fpQty", e.target.value)}
          />
        </td>
        <td className="epp-mrp-bom">
          <SDLReactSelect
            value={t.bomCode || ""}
            options={r.boms}
            onChange={(v) => onChange(r.itemCode, "bomCode", v || "")}
            isClearable={false}
            placeholder={r.boms.length ? "Please Select" : "No active BOM"}
            hasError={err === "Select a BOM"}
            isDisabled={!editable || disabled || !r.boms.length}
          />
        </td>
        <td className="text-end">{bom?.maxBatch || "1"}</td>
        <td className="epp-mrp-num">
          <input
            type="text"
            inputMode="numeric"
            className="form-control form-control-sm text-end"
            aria-label={`WO planned of ${r.itemCode}`}
            value={t.batches ?? ""}
            maxLength={14}
            disabled={!editable || disabled || !batchesOpen(r, t)}
            onChange={(e) => onChange(r.itemCode, "batches", e.target.value)}
          />
          {err && <div className="text-danger small">{err}</div>}
        </td>
      </tr>,
    );
  }
  return (
    <div className="epp-mrp-scroll">
      <table className="table epp-mrp-table">
        <thead>
          <tr>
            <th rowSpan={2} className="text-center">
              No
            </th>
            <th rowSpan={2}>Item Code</th>
            <th rowSpan={2}>Description</th>
            <th rowSpan={2} className="text-center">
              Unit
            </th>
            <th rowSpan={2} className="text-end">
              Open Stock
            </th>
            <th colSpan={periods.length + 1} className="text-center">
              RSP
            </th>
            <th rowSpan={2} className="text-end">
              Required Stock
            </th>
            <th rowSpan={2} className="text-end">
              Filling Plan
            </th>
            <th rowSpan={2}>BOM</th>
            <th rowSpan={2} className="text-end">
              Max Batch Qty
            </th>
            <th rowSpan={2} className="text-end">
              WO Planned
            </th>
          </tr>
          <tr>
            {periods.map((p) => (
              <th key={p} className="text-end">
                {p}
              </th>
            ))}
            <th className="text-end">Total</th>
          </tr>
        </thead>
        <tbody>
          {body.length ? (
            body
          ) : (
            <tr>
              <td colSpan={cols} className="text-center text-muted py-3">
                No confirmed sales forecast items for this month.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};

export default MrpPlanTable;
