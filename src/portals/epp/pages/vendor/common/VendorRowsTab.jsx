import { useRef, useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import EppAddButton from "../../../components/common/EppAddButton";

/*
 * A list tab of a Vendor Master page (Customer's Address / Site Customer / Email / SO-PO-SO,
 * Supplier's Site Supplier, ...): the rows, Add / Edit (inline above the rows, or in a popup)
 * and (when `canDelete`) Delete. Every change leaves the record to be sent for authorization;
 * onChanged(record) gets it reloaded.
 *
 *   save         row => service promise (row has `id`: '' to add)
 *   remove       id => service promise (when canDelete)
 *   recordOf     response data => the reloaded record
 *   noun         "Address", "Site", ... (popup titles, messages)
 *   columns      SDLDataTable columns (the Action column is added here)
 *   emptyRow     values of a new row
 *   Form         ({ values, setField, errors, disabled, isNew, row, ...formProps }) => fields
 *   validate     (values, isNew) => { field: message }
 *   describe     row => short text for the delete question / popup subtitle
 *   inline       the form sits above the rows (as the old pages), not in a popup
 *   headerGroup  (withAction) => PrimeReact ColumnGroup, for two-level headers
 *   canEditRow   row => false hides the row's Edit / Delete (e.g. expired AD slabs)
 *   canDeleteRow row => false hides just the row's Delete (e.g. confirmed cadre AD codes)
 *   deleteNote   note of the delete question (default: to be sent for authorization)
 *   onCancelNew  inline: Cancel on the empty add form calls it (e.g. to close the parent record)
 */
const VendorRowsTab = ({
  rows,
  save,
  remove,
  recordOf,
  noun,
  title,
  columns,
  emptyRow,
  Form,
  validate,
  describe,
  canDelete = true,
  readOnly,
  onChanged,
  modalSize = "lg",
  formProps,
  inline = false,
  headerGroup,
  canEditRow,
  canDeleteRow,
  deleteNote = "The record must then be sent for authorization.",
  onCancelNew,
}) => {
  // The row being added / edited: { row } (row null = add). Inline, the form is always there.
  const [modal, setModal] = useState(inline ? { row: null } : null);
  const [values, setValues] = useState(() => ({ ...emptyRow }));
  const formRef = useRef(null);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState("");

  const open = (row) => {
    setValues(row ? { ...emptyRow, ...row } : { ...emptyRow });
    setErrors({});
    setModal({ row });
    if (inline && row) formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  };
  // Popup: closes. Inline: back to an empty "add" form.
  const close = () => {
    if (saving) return;
    if (inline && !modal?.row && onCancelNew) onCancelNew();
    else if (inline) open(null);
    else setModal(null);
  };

  const setField = (name, value, extra = {}) => {
    setValues((prev) => ({ ...prev, [name]: value, ...extra }));
    setErrors((prev) => ({ ...prev, [name]: "", ...Object.fromEntries(Object.keys(extra).map((k) => [k, ""])) }));
  };

  const handleSave = async () => {
    if (saving) return;
    const isNew = !modal?.row;
    const next = validate ? validate(values, isNew) : {};
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await save({ ...values, id: modal?.row?.id || "" });
      if (!res?.status) throw Object.assign(new Error(res?.message || "Unable to save."), { data: res });
      notifySuccess(res.message || "Saved.");
      if (inline) {
        setValues({ ...emptyRow });
        setModal({ row: null });
      } else setModal(null);
      onChanged(recordOf(res.data));
    } catch (error) {
      if (error?.data?.errors && Object.keys(error.data.errors).length) setErrors(error.data.errors);
      else handleError(error, { context: `Save ${noun.toLowerCase()}`, fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (row) => {
    if (deleting) return;
    const ok = await confirmAction(`Delete this ${noun.toLowerCase()}?`, describe ? describe(row) : "", {
      note: deleteNote,
      confirmButtonClass: "dreampos-btn-danger",
    });
    if (!ok) return;
    setDeleting(row.id);
    try {
      const res = await remove(row.id);
      if (!res?.status) throw new Error(res?.message || "Unable to delete.");
      notifySuccess(res.message || "Deleted.");
      if (inline && modal?.row?.id === row.id) open(null);
      onChanged(recordOf(res.data));
    } catch (error) {
      handleError(error, { context: `Delete ${noun.toLowerCase()}`, fallback: "Unable to delete." });
    } finally {
      setDeleting("");
    }
  };

  const allColumns = [
    { header: "#", body: (_row, options) => options.rowIndex + 1, style: { width: "50px" } },
    ...columns,
    ...(readOnly
      ? []
      : [
          {
            header: "Action",
            alignHeader: "center",
            body: (row) =>
              canEditRow && !canEditRow(row) ? null : (
                <div className="d-flex justify-content-center gap-1">
                  <EditButton onClick={() => open(row)} ariaLabel={`Edit ${noun.toLowerCase()}`} />
                  {canDelete && (!canDeleteRow || canDeleteRow(row)) && (
                    <DeleteButton
                      onClick={() => handleDelete(row)}
                      loading={deleting === row.id}
                      disabled={Boolean(deleting)}
                      ariaLabel={`Delete ${noun.toLowerCase()}`}
                    />
                  )}
                </div>
              ),
            style: { width: canDelete ? "100px" : "70px", textAlign: "center" },
          },
        ]),
  ];

  const table = (
    <SDLDataTable
      data={rows}
      columns={allColumns}
      dataKey="id"
      paginator={rows.length > 25}
      rows={25}
      rowClassName={(row) => (inline && modal?.row?.id === row.id ? "epp-vnd-editing" : "")}
      headerColumnGroup={headerGroup ? headerGroup(!readOnly) : undefined}
      tableStyle={{ minWidth: "900px" }}
      emptyMessage={`No ${title.toLowerCase()}${readOnly ? "" : " yet"}.`}
    />
  );

  // Inline (as the old page): the form, Save / Cancel centred, then the rows.
  if (inline) {
    return (
      <>
        {!readOnly && (
          <form
            ref={formRef}
            noValidate
            className="epp-vnd-inline-form"
            onSubmit={(event) => {
              event.preventDefault();
              handleSave();
            }}
          >
            {modal?.row && (
              <div className="epp-vnd-editing-note">
                <i className="ti ti-pencil" /> Editing {noun.toLowerCase()}
                {describe ? <b> {describe(modal.row)}</b> : null}. Cancel to add a new one instead.
              </div>
            )}
            <Form
              values={values}
              setField={setField}
              errors={errors}
              disabled={saving}
              isNew={!modal?.row}
              row={modal?.row}
              {...formProps}
            />
            <div className="epp-vnd-form-actions">
              <SaveButton type="submit" onClick={undefined} isSubmitting={saving} isEditing={Boolean(modal?.row)} />
              <CancelButton onClick={close} disabled={saving} />
            </div>
          </form>
        )}
        {table}
      </>
    );
  }

  return (
    <>
      <div className="epp-vnd-sub-toolbar">
        <h6>
          {title}
          <span className="epp-mst-count ms-2">{rows.length}</span>
        </h6>
        {!readOnly && <EppAddButton onClick={() => open(null)} />}
      </div>

      <SDLDataTable
        data={rows}
        columns={allColumns}
        dataKey="id"
        paginator={rows.length > 25}
        rows={25}
        tableStyle={{ minWidth: "900px" }}
        emptyMessage={
          readOnly ? `No ${title.toLowerCase()}.` : `No ${title.toLowerCase()} yet. Click "Add New" to add.`
        }
      />

      {modal && (
        <EppModal
          title={modal.row ? `Edit ${noun}` : `Add ${noun}`}
          subtitle={modal.row && describe ? describe(modal.row) : undefined}
          size={modalSize}
          busy={saving}
          onClose={close}
          onSubmit={handleSave}
          footer={
            <>
              <SaveButton type="submit" onClick={undefined} isSubmitting={saving} />
              <CancelButton onClick={close} disabled={saving} />
            </>
          }
        >
          <Form
            values={values}
            setField={setField}
            errors={errors}
            disabled={saving}
            isNew={!modal.row}
            row={modal.row}
            {...formProps}
          />
        </EppModal>
      )}
    </>
  );
};

export default VendorRowsTab;
