import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { confirmDrCrNote, getDrCrNote, getDrCrNotes } from "../../../services/eppPaymentService";
import { ok } from "../../outward/outwardUtils";
import { useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { VoucherPicker } from "../voucher/VoucherHeader";
import { codeText, isoText, useEppContextVersion } from "../setup/setupUtils";
import { money } from "../opbal/opBalUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Debit / Credit Note Pay";

const Fact = ({ label, children }) => (
  <div>
    <span className="text-muted">{label}</span>
    <strong>{children || "-"}</strong>
  </div>
);

/** A debit note's details; an open one of the year is confirmed here with the supplier's credit note (old drcr_notepay_details.php). */
const NoteForm = ({ note, onClose, onConfirmed }) => {
  const [f, bindForm] = useCoaForm({ suppNote: note.suppNote, suppNoteDate: note.suppNoteDate }, () => ({}), TITLE);
  const canConfirm = note.canConfirm;

  const confirm = async () => {
    const sure = await confirmAction("Confirm this debit note?", `Debit note ${note.id} (${money(note.amount)}) will be confirmed and posted to the accounts.`, {
      note: "It can't be changed or taken back here afterwards.",
    });
    if (sure) f.save((values) => confirmDrCrNote(note.id, values), onConfirmed);
  };

  const columns = [
    { header: "No", style: { width: "56px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    { field: "item", header: "Item", body: (r) => codeText(r.item, r.itemName) },
    { header: "Received", alignHeader: "right", className: "text-end", body: (r) => r.rcpQty || "-" },
    { header: "Returned", alignHeader: "right", className: "text-end", body: (r) => r.retQty || "-" },
    {
      field: "taxEnv",
      header: "Tax",
      body: (r) => [r.taxEnv, r.taxClass, r.taxChap].filter(Boolean).join(" · ") || "-",
    },
    { header: "Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.amount) },
    { header: "Tax Amt", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.tax) },
    { header: "Net", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.net) },
  ];

  return (
    <EppModal
      title={`Debit Note ${note.id}`}
      subtitle={note.suppName ? `${note.suppName} - ${note.supp}` : note.supp}
      size="xl"
      busy={f.saving}
      onClose={onClose}
      onSubmit={canConfirm ? confirm : undefined}
      footer={
        <>
          {canConfirm && (
            <button type="submit" className="btn btn-success" disabled={f.saving}>
              {f.saving ? (
                <span className="spinner-border spinner-border-sm me-1" role="status" aria-hidden="true" />
              ) : (
                <i className="ti ti-check me-1" />
              )}
              Confirm
            </button>
          )}
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <div className="epp-mv-facts mb-3">
          <Fact label="Date">{isoText(note.date)}</Fact>
          <Fact label="Return No">{note.returnNo}</Fact>
          <Fact label="GRN No">{note.grnNo}</Fact>
          <Fact label="Purchase Order">{note.po}</Fact>
          <Fact label="Bill No">{note.billNo}</Fact>
          <Fact label="Credit Term">{note.crTerm}</Fact>
          <Fact label="Amount">{money(note.amount)}</Fact>
          {note.confirmed && <Fact label="Confirmed On">{note.confDate}</Fact>}
        </div>
        {note.remarks && <p className="small text-muted mb-3">{note.remarks}</p>}
        <SDLDataTable data={note.lines || []} columns={columns} dataKey="id" rows={10} tableStyle={{ minWidth: "760px" }} emptyMessage="No items." />
        <div className="mt-3">
          <VendorGrid
            idPrefix="epp-dn"
            fields={[
              ["suppNote", "Supplier Credit Note No", "text", null, false, "col-md-6"],
              ["suppNoteDate", "Credit Note Date", "date", null, false, "col-md-4"],
            ]}
            values={f.values}
            setField={f.setField}
            errors={f.errors}
            disabled={!canConfirm || f.saving}
            sizes={{ suppNote: 100 }}
          />
          {!note.confirmed && !note.inYear && (
            <div className="form-text text-warning">This note is dated in another year. Please choose that year to confirm it.</div>
          )}
          {canConfirm && <div className="form-text">Confirming posts the note to the supplier&apos;s account and makes its payable.</div>}
        </div>
      </div>
    </EppModal>
  );
};

/** Loads a note, then shows it. */
const NoteModal = ({ id, onClose, onConfirmed }) => {
  const [note, setNote] = useState(null);
  useEffect(() => {
    let active = true;
    getDrCrNote(id)
      .then((res) => active && setNote(ok(res, "Unable to load the debit note.").note))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the debit note." });
        onClose();
      });
    return () => {
      active = false;
    };
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps -- onClose is fixed per popup
  if (!note) {
    return (
      <EppModal title={`Debit Note ${id}`} size="xl" onClose={onClose}>
        <div className="text-center text-muted py-4">Loading...</div>
      </EppModal>
    );
  }
  return <NoteForm note={note} onClose={onClose} onConfirmed={onConfirmed} />;
};

/** The page for one EPP year and site (remounted when they are changed). */
const NotesBody = ({ entry }) => {
  const [page, setPage] = useState(null); // getDrCrNotes' data | { failed }
  const [loading, setLoading] = useState(false);
  const [openId, setOpenId] = useState("");
  const seq = useRef(0);

  const load = async (supp) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const data = ok(await getDrCrNotes(supp), "Unable to load the debit notes.");
      if (mine === seq.current) setPage(data);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the debit notes." });
      setPage((prev) => prev || { failed: true });
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    load(""); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={TITLE} />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the debit notes. Please reload the page.</div>
        </div>
      </>
    );
  }

  const ctx = page.context;
  const notes = page.supp ? page.notes || [] : null;
  const pending = (page.suppliers || []).reduce((n, s) => n + (s.pending || 0), 0);

  const columns = [
    {
      field: "id",
      header: "Debit Note",
      body: (r) => (
        <>
          <div>{r.id}</div>
          <div className="text-muted small">{r.date}</div>
        </>
      ),
    },
    {
      field: "returnNo",
      header: "Return No",
      body: (r) => (
        <>
          <div>{r.returnNo || "-"}</div>
          {r.invoiceNo && <div className="text-muted small">Invoice {r.invoiceNo}</div>}
        </>
      ),
    },
    {
      field: "grnNo",
      header: "GRN / DC No",
      body: (r) => (
        <>
          <div>{r.grnNo || "-"}</div>
          {r.dcNo && <div className="text-muted small">DC {r.dcNo}</div>}
        </>
      ),
    },
    { field: "po", header: "Purchase Order", body: (r) => r.po || "-" },
    { field: "effDate", header: "Effective Date", style: { width: "120px" } },
    { header: "Amount", alignHeader: "right", className: "text-end text-nowrap", body: (r) => money(r.amount) },
    {
      header: "Status",
      style: { width: "110px" },
      body: (r) => <Badge text={r.confirmed ? "Confirmed" : "Open"} className={r.confirmed ? "bg-success" : "bg-warning"} />,
    },
    {
      header: "",
      style: { width: "60px" },
      body: (r) => (
        <SDLActionButtons
          row={r}
          actions={[
            {
              key: "view",
              label: r.confirmed || page.access !== "edit" ? "See this note" : "See / confirm this note",
              icon: "ti ti-eye",
              onClick: (row) => setOpenId(row.id),
            },
          ]}
        />
      ),
    },
  ];

  return (
    <>
      <SetupHeader
        entry={entry}
        title={TITLE}
        meta={
          <span className="text-muted small">
            {ctx.year} · Site {ctx.site}
            {pending ? ` · ${pending} to confirm` : ""}
          </span>
        }
      >
        <VoucherPicker
          value={page.supp}
          options={page.suppliers}
          onPick={load}
          loading={loading}
          placeholder="Pick a supplier"
        />
      </SetupHeader>
      <div className="card">
        <div className="card-body">
          {notes === null ? (
            <p className="text-muted mb-0">
              {(page.suppliers || []).length
                ? "Pick a supplier (top right) to see their debit notes of purchase returns."
                : `There are no debit notes at ${ctx.site}.`}
            </p>
          ) : (
            <SDLDataTable
              data={notes}
              columns={columns}
              dataKey="id"
              rows={25}
              tableStyle={{ minWidth: "900px" }}
              emptyMessage="No debit notes of this supplier."
            />
          )}
        </div>
      </div>
      {openId && (
        <NoteModal
          id={openId}
          onClose={() => setOpenId("")}
          onConfirmed={(data) => {
            setOpenId("");
            setPage(data);
          }}
        />
      )}
    </>
  );
};

/*
 * EPP > Accounts > Payment > Debit / Credit Note Pay (old drcr_notepay.php): the debit notes made
 * for purchase returns, by supplier. An open note of the EPP year is confirmed here with the
 * supplier's credit note: that posts it (bcs_gentran DRNPAY) and makes its payable for the
 * Payment Voucher. The debit note print stays in the old EPP.
 */
const EppDrCrNotePay = ({ entry }) => {
  const version = useEppContextVersion();
  return <NotesBody key={version} entry={entry} />;
};

export default EppDrCrNotePay;
