import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";

/*
 * The test's specifications with the expected and the actual result. editable: QC types the actual results
 * (results[detId], put on the rows so the table redraws them) and may remove a specification (onDelete).
 */
const ItSpecs = ({ specs, results, onResult, onDelete, editable = false, disabled = false, maxLength }) => {
  const columns = [
    { field: "specCode", header: "Specification", body: (r) => `${r.specCode}${r.descr ? ` - ${r.descr}` : ""}` },
    { field: "expected", header: "Expected Result", body: (r) => r.expected || "-" },
    {
      field: "actual",
      header: "Actual Result",
      style: { width: "32%" },
      body: (r) =>
        editable ? (
          <input
            type="text"
            className="form-control"
            aria-label={`Actual result of ${r.specCode}`}
            value={r.typed}
            maxLength={maxLength || undefined}
            disabled={disabled}
            onChange={(e) => onResult(r.id, e.target.value)}
          />
        ) : (
          r.actual || "-"
        ),
    },
  ];
  if (editable && onDelete) {
    columns.push({
      field: "id",
      header: "",
      className: "text-center",
      style: { width: "70px" },
      body: (r) => <DeleteButton ariaLabel={`Remove ${r.specCode}`} onClick={() => onDelete(r)} disabled={disabled} />,
    });
  }
  return (
    <SDLDataTable
      data={editable ? specs.map((s) => ({ ...s, typed: results[s.id] ?? "" })) : specs}
      columns={columns}
      dataKey="id"
      paginator={false}
      tableStyle={{ width: "100%" }}
      emptyMessage="No specifications added."
    />
  );
};

export default ItSpecs;
