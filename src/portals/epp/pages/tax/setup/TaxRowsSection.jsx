import { useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { deleteTaxRow } from "../../../services/eppTaxSetupService";
import TaxSectionForm from "./TaxSectionForm";

/*
 * A list of the tax set-up (base sequence, rates, environment states / sequence), as the old
 * pages: the add form, then the rows. Rows are added, not changed; `canDelete` adds Delete.
 *   section / recordKey   what the add form saves (TaxSectionForm)
 *   columns               SDLDataTable columns
 *   describe(row)         short text for the delete question
 *   onChanged(data)       the server's answer after an add / delete
 */
const TaxRowsSection = ({ title, section, recordKey, rows, columns, setup, readOnly, canDelete, describe, onChanged }) => {
  const [deleting, setDeleting] = useState("");

  const handleDelete = async (row) => {
    if (deleting) return;
    const ok = await confirmAction(`Delete this row?`, describe ? describe(row) : "", {
      confirmButtonClass: "dreampos-btn-danger",
    });
    if (!ok) return;
    setDeleting(row.id);
    try {
      const res = await deleteTaxRow(section, recordKey, row.id);
      if (!res?.status) throw new Error(res?.message || "Unable to delete.");
      notifySuccess(res.message || "Deleted.");
      onChanged(res.data);
    } catch (error) {
      handleError(error, { context: "Delete tax set-up row", fallback: "Unable to delete." });
    } finally {
      setDeleting("");
    }
  };

  const allColumns = [
    { header: "#", body: (_row, options) => options.rowIndex + 1, style: { width: "50px" } },
    ...columns,
    ...(readOnly || !canDelete
      ? []
      : [
          {
            header: "Action",
            alignHeader: "center",
            body: (row) => (
              <div className="d-flex justify-content-center">
                <DeleteButton
                  onClick={() => handleDelete(row)}
                  loading={deleting === row.id}
                  disabled={Boolean(deleting)}
                  ariaLabel="Delete row"
                />
              </div>
            ),
            style: { width: "80px", textAlign: "center" },
          },
        ]),
  ];

  return (
    <div className="epp-ct-sec">
      <div className="epp-ct-section">
        <i className="ti ti-list-numbers" />
        {title}
        <span className="epp-mst-count ms-2">{rows.length}</span>
      </div>
      {!readOnly && <TaxSectionForm section={section} recordKey={recordKey} setup={setup} addRow onSaved={onChanged} />}
      <SDLDataTable
        data={rows}
        columns={allColumns}
        dataKey="id"
        paginator={rows.length > 25}
        rows={25}
        tableStyle={{ minWidth: "700px" }}
        emptyMessage={`No ${title.toLowerCase()} yet.`}
      />
    </div>
  );
};

export default TaxRowsSection;
