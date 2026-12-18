/* The filling plan: per item (grouped by item series) the opening stock, the forecast per period and its total, then the filling plan. */
const PpPlanTable = ({ periods, rows, typed, errors, editable, disabled, onChange }) => {
  const cols = 6 + periods.length;
  let series = null;
  const body = [];
  for (const r of rows) {
    if (series !== r.series) {
      series = r.series;
      body.push(
        <tr key={`ser-${r.key}`} className="epp-mrp-group">
          <td colSpan={cols}>
            <b>
              {r.series}
              {r.seriesText ? ` - ${r.seriesText}` : ""}
            </b>
          </td>
        </tr>,
      );
    }
    body.push(
      <tr key={r.key} className={errors[r.key] ? "epp-mrp-bad" : ""}>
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
        <td className="epp-mrp-num">
          <input
            type="text"
            inputMode="numeric"
            className="form-control form-control-sm text-end"
            aria-label={`Filling plan of ${r.itemCode}`}
            value={typed[r.key] ?? ""}
            maxLength={14}
            disabled={!editable || disabled}
            onChange={(e) => onChange(r.key, e.target.value)}
          />
          {errors[r.key] && <div className="text-danger small">{errors[r.key]}</div>}
        </td>
      </tr>,
    );
  }
  return (
    <div className="epp-mrp-scroll">
      <table className="table epp-mrp-table">
        <thead>
          <tr>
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
              Filling Plan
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

export default PpPlanTable;
