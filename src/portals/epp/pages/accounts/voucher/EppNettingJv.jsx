import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import Badge from "../../../../../shared/components/Badge";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import {
  deleteNettingLine,
  getNetting,
  getNettingItems,
  getNettingParties,
  openNettingDoc,
  saveNetting,
  saveNettingDet,
  saveNettingGl,
  saveNettingRnd,
  sendNetting,
} from "../../../services/eppVoucherService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { VoucherPicker, VoucherMeta } from "./VoucherHeader";
import VoucherTable from "./VoucherTable";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { codeText, isoText, pickable, useEppContextVersion } from "../setup/setupUtils";
import { useRemote, withKept } from "./voucherUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Netting of Journal Voucher";
const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", C: "bg-success", O: "bg-dark" };
const DRCR = [
  { value: "D", label: "Debit" },
  { value: "C", label: "Credit" },
];
const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;
/** "1234.5" -> "1,234.500" (3 decimals, as the old page). */
const amt3 = (v) => num(v).toLocaleString("en-IN", { minimumFractionDigits: 3, maximumFractionDigits: 3 });
/** "1234.000" as typed ("" for 0). */
const typed3 = (v) => (num(v) ? String(v) : "");

/** An amount error for a typed value (up to 3 decimals), or "". */
const amountError = (value, { negative = false } = {}) => {
  const v = String(value ?? "").replace(/,/g, "").trim();
  if (v === "") return "";
  if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(v)) return "Please enter the amount as a number.";
  if (v.startsWith("-") && !negative) return "The amount can't be negative.";
  if ((v.split(".")[1] || "").length > 3) return "The amount can have at most 3 decimals.";
  return "";
};

/** The voucher's head: date, remarks, document and the two parties. `voucher` null = a new one. */
const HeaderForm = ({ page, voucher, readOnly, onSaved, onNew }) => {
  const ctx = page.context;
  const v0 = voucher;
  const [file, setFile] = useState(null);
  const fileRef = useRef(null);
  const [f, bindForm] = useCoaForm(
    v0
      ? { date: v0.date, remarks: v0.remarks, typeFrom: v0.typeFrom, codeFrom: v0.codeFrom, typeTo: v0.typeTo, codeTo: v0.codeTo }
      : { date: ctx.today, remarks: "", typeFrom: "", codeFrom: "", typeTo: "", codeTo: "" },
    (v) => {
      const e = requireFields(v, {
        date: "Please enter the voucher date.",
        remarks: "Please enter the remark.",
        typeFrom: "Please select the sundry type from.",
        codeFrom: "Please select the sundry from.",
        typeTo: "Please select the sundry type to.",
      });
      if (v.typeTo && v.typeTo !== "G" && !v.codeTo) e.codeTo = "Please select the sundry to.";
      if (v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)) {
        e.date = `The voucher date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.`;
      }
      return e;
    },
    TITLE,
  );
  const v = f.values;
  const disabled = readOnly || f.saving;
  const pick = (d) => d.parties || [];
  const fromParties = useRemote(v.typeFrom, getNettingParties, pick, "parties", TITLE);
  const toParties = useRemote(v.typeTo === "G" ? "" : v.typeTo, getNettingParties, pick, "parties", TITLE);
  const keep = (opts, type, code, savedType, savedCode, savedName) =>
    v0 && type === savedType && code === savedCode ? withKept(opts, savedCode, savedName) : opts;

  const setField = (name, value) => {
    if (value === v[name]) return;
    f.setField(name, value);
    if (name === "typeFrom") f.setField("codeFrom", v0 && value === v0.typeFrom ? v0.codeFrom : "");
    if (name === "typeTo") f.setField("codeTo", v0 && value === v0.typeTo ? v0.codeTo : "");
  };
  const changesSide = v0?.lines?.length && (v.typeFrom !== v0.typeFrom || v.codeFrom !== v0.codeFrom || v.typeTo !== v0.typeTo || v.codeTo !== v0.codeTo);
  const openDoc = () => openNettingDoc(v0.id).catch((error) => handleError(error, { context: TITLE, fallback: "Unable to open the document." }));
  const col = "col-lg-3 col-md-6";

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save(
          (values) => saveNetting({ ...values, codeTo: values.typeTo === "G" ? "" : values.codeTo, id: v0?.id || "" }, file),
          (data) => {
            setFile(null);
            if (fileRef.current) fileRef.current.value = "";
            onSaved(data);
          },
        );
      }}
    >
      <VendorGrid
        idPrefix="epp-nj"
        fields={[
          ["date", "Date", "date", null, true, col],
          ["remarks", "Remark", "text", null, true, "col-lg-9 col-md-6"],
          ["typeFrom", "Sundry Type From", "select", page.typesFrom, true, col],
          [
            "codeFrom",
            "Sundry From",
            "select",
            keep(fromParties.data, v.typeFrom, v.codeFrom, v0?.typeFrom, v0?.codeFrom, v0?.nameFrom),
            true,
            "col-lg-9 col-md-6",
            { loading: fromParties.loading, disabled: !v.typeFrom },
          ],
          ["typeTo", "Sundry Type To", "select", page.typesTo, true, col],
          [
            "codeTo",
            "Sundry To",
            "select",
            keep(toParties.data, v.typeTo, v.codeTo, v0?.typeTo, v0?.codeTo, v0?.nameTo),
            v.typeTo !== "G",
            "col-lg-9 col-md-6",
            { loading: toParties.loading, disabled: !v.typeTo || v.typeTo === "G" },
          ],
        ]}
        values={v}
        setField={setField}
        errors={f.errors}
        disabled={disabled}
        sizes={{ remarks: 60 }}
      />
      {v.typeTo === "G" && <div className="form-text">To the General Ledger: add its account lines on the credit side.</div>}
      {changesSide && !readOnly && <div className="text-warning small mt-1">Saving with another party takes that side&apos;s details off the voucher.</div>}
      <div className="row g-3 mt-0">
        <div className="col-lg-6">
          <label className="form-label d-block" htmlFor={readOnly ? undefined : "epp-nj-document"}>
            Document
          </label>
          {!readOnly && (
            <input
              id="epp-nj-document"
              ref={fileRef}
              type="file"
              accept={DOC_ACCEPT}
              className={`form-control${f.errors.document ? " is-invalid" : ""}`}
              onChange={(event) => {
                setFile(event.target.files?.[0] || null);
                f.setErrors((prev) => ({ ...prev, document: "" }));
              }}
              disabled={disabled}
            />
          )}
          {f.errors.document && <div className="invalid-feedback d-block">{f.errors.document}</div>}
          {v0?.hasDoc && (
            <button type="button" className="btn btn-link btn-sm p-0 mt-1" onClick={openDoc}>
              <i className="ti ti-file-download me-1" />
              View the document
            </button>
          )}
          {v0?.docSaved && !v0.hasDoc && <div className="form-text">The document was attached in the old EPP; it opens there.</div>}
          {!readOnly && !v0?.docSaved && <div className="form-text">PDF, Word, Excel, JPG or PNG, up to 2 MB.</div>}
        </div>
      </div>
      {(!readOnly || (v0 && onNew)) && (
        <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
          {!readOnly && <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(v0)} />}
          {v0 && onNew && <CancelButton onClick={onNew} disabled={f.saving} />}
        </div>
      )}
    </form>
  );
};

/** A side's open items with what is on the voucher (loaded already). */
const ItemsForm = ({ voucher, side, items, onClose, onSaved }) => {
  const name = (it) => `amt_${it.id}`;
  const [f, bindForm] = useCoaForm(
    Object.fromEntries(items.map((it) => [name(it), typed3(it.amount)])),
    (vals) => {
      const e = {};
      items.forEach((it) => {
        const field = name(it);
        const a = num(vals[field]);
        const bad = amountError(vals[field], { negative: true });
        if (bad) e[field] = bad;
        else if (a && a < 0 !== num(it.left) < 0) {
          e[field] = num(it.left) < 0 ? "This item's balance is negative: please enter a negative amount." : "The amount can't be negative.";
        } else if (Math.abs(a) > Math.abs(num(it.left)) + 0.00001) e[field] = `At most ${amt3(it.left)} is left on this item.`;
      });
      return e;
    },
    TITLE,
  );
  const full = (it) => num(it.left) !== 0 && num(it.typed) === num(it.left);
  const rows = items.map((it) => ({ ...it, typed: f.values[name(it)] ?? "", error: f.errors[name(it)] || "" }));
  const dr = rows.filter((it) => it.drcr === "D").reduce((s, it) => s + num(it.typed), 0);
  const cr = rows.filter((it) => it.drcr === "C").reduce((s, it) => s + num(it.typed), 0);

  const columns = [
    {
      header: "",
      style: { width: "40px" },
      body: (it) => (
        <input
          type="checkbox"
          className="form-check-input"
          aria-label={`Take ${it.id} in full`}
          checked={full(it)}
          disabled={f.saving}
          onChange={(event) => f.setField(name(it), event.target.checked ? typed3(it.left) : "")}
        />
      ),
    },
    {
      field: "id",
      header: "Item",
      body: (it) => (
        <>
          <div>{it.refNo || it.id}</div>
          <div className="text-muted small">
            {it.ser} · {it.id} · {it.date}
          </div>
          {it.held?.length > 0 && <div className="text-warning small">Also on voucher {it.held.join(", ")} (not authorized)</div>}
        </>
      ),
    },
    {
      header: "Posted as",
      body: (it) => <Badge text={it.drcr === "D" ? "Debit" : "Credit"} className={it.drcr === "D" ? "bg-primary" : "bg-info"} />,
    },
    { header: "Total", alignHeader: "right", className: "text-end text-nowrap", body: (it) => amt3(it.tot) },
    { header: "Adjusted", alignHeader: "right", className: "text-end text-nowrap", body: (it) => amt3(it.adjusted) },
    { header: "Left", alignHeader: "right", className: "text-end text-nowrap", body: (it) => amt3(it.left) },
    {
      header: "Amount",
      alignHeader: "right",
      style: { width: "170px" },
      body: (it) => (
        <>
          <input
            id={`epp-nji-${it.id}`}
            aria-label={`Amount of ${it.id}`}
            inputMode="decimal"
            maxLength={20}
            className={`form-control form-control-sm text-end${it.error ? " is-invalid" : ""}`}
            value={it.typed}
            onChange={(event) => f.setField(name(it), event.target.value)}
            disabled={f.saving}
          />
          {it.error && <div className="invalid-feedback d-block">{it.error}</div>}
        </>
      ),
    },
  ];

  return (
    <EppModal
      title="Netting Details"
      subtitle={`Voucher ${voucher.id} · ${side.name}`}
      size="xl"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() =>
        f.save(
          (vals) =>
            saveNettingDet(
              voucher.id,
              side.tab,
              items.map((it) => ({ id: it.id, amount: vals[name(it)] || "" })),
            ),
          onSaved,
        )
      }
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} disabled={!items.length} />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <SDLDataTable
          data={rows}
          columns={columns}
          dataKey="id"
          rows={10}
          tableStyle={{ minWidth: "860px" }}
          emptyMessage="No open items of this party at this site."
        />
        <div className="d-flex flex-wrap gap-3 justify-content-between mt-3">
          <div className="form-text mt-0">Tick an item to take all that is left on it, or type a part. An empty amount leaves it off.</div>
          <div>
            <span className="text-muted me-2">Debit</span>
            <strong className="me-3">{amt3(dr)}</strong>
            <span className="text-muted me-2">Credit</span>
            <strong>{amt3(cr)}</strong>
          </div>
        </div>
      </div>
    </EppModal>
  );
};

/** The details popup of a side: loads its items, then shows them. */
const ItemsModal = ({ voucher, side, onClose, onSaved }) => {
  const [items, setItems] = useState(null);
  useEffect(() => {
    let active = true;
    getNettingItems(voucher.id, side.tab)
      .then((res) => active && setItems(ok(res, "Unable to load the party's items.").items || []))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the party's items." });
        onClose();
      });
    return () => {
      active = false;
    };
  }, [voucher.id, side.tab]); // eslint-disable-line react-hooks/exhaustive-deps -- onClose is fixed per popup
  if (!items) {
    return (
      <EppModal title="Netting Details" subtitle={`Voucher ${voucher.id} · ${side.name}`} size="xl" onClose={onClose}>
        <div className="text-center text-muted py-4">Loading the party&apos;s items...</div>
      </EppModal>
    );
  }
  return <ItemsForm voucher={voucher} side={side} items={items} onClose={onClose} onSaved={onSaved} />;
};

/** A General Ledger line (Sundry To = General Ledger). */
const GlModal = ({ page, voucher, onClose, onSaved }) => {
  const [f, bindForm] = useCoaForm(
    { acct: "", cctr: "", amount: "", drcr: "" },
    (v) => {
      const e = requireFields(v, {
        acct: "Please select the account.",
        cctr: "Please select the cost centre.",
        amount: "Please enter the amount.",
        drcr: "Please select Debit or Credit.",
      });
      if (!e.amount) {
        const bad = amountError(v.amount);
        if (bad) e.amount = bad;
        else if (!num(v.amount)) e.amount = "The amount must be more than zero.";
      }
      return e;
    },
    TITLE,
  );
  return (
    <EppModal
      title="Add General Ledger Line"
      subtitle={`Voucher ${voucher.id}`}
      size="lg"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() => f.save((v) => saveNettingGl(voucher.id, v), onSaved)}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <VendorGrid
          idPrefix="epp-njg"
          fields={[
            ["acct", "A/C", "select", pickable(page.accounts), true, "col-md-7"],
            ["cctr", "Cost Center", "select", pickable(page.cctrs), true, "col-md-5"],
            ["amount", "Amount", "text", null, true, "col-md-4 col-6"],
            ["drcr", "Action", "select", DRCR, true, "col-md-4 col-6"],
          ]}
          values={f.values}
          setField={f.setField}
          errors={f.errors}
          disabled={f.saving}
          sizes={{ amount: 20 }}
        />
      </div>
    </EppModal>
  );
};

/** The voucher's lines of a side, with Add Details / Add Line. */
const SideCard = ({ voucher, side, title, readOnly, busy, onAdd, onDelete }) => {
  const lines = voucher.lines.filter((l) => l.tab === side.tab);
  const dr = lines.filter((l) => l.drcr === "D").reduce((s, l) => s + num(l.amount), 0);
  const cr = lines.filter((l) => l.drcr === "C").reduce((s, l) => s + num(l.amount), 0);
  const gl = side.type === "G";
  const columns = [
    { field: "acct", header: "A/C Description", body: (l) => codeText(l.acct, l.acctName) },
    gl
      ? { field: "cctr", header: "Cost Center", body: (l) => codeText(l.cctr, l.cctrName) }
      : {
          field: "vouchNo",
          header: "Reference",
          body: (l) => (
            <>
              <div>{l.refNo || l.vouchNo}</div>
              <div className="text-muted small">
                {l.ser} · {l.vouchNo}
              </div>
            </>
          ),
        },
    ...(gl ? [] : [{ field: "billNo", header: "Bill No" }]),
    { header: "Debit", alignHeader: "right", className: "text-end text-nowrap", body: (l) => (l.drcr === "D" ? amt3(l.amount) : "") },
    { header: "Credit", alignHeader: "right", className: "text-end text-nowrap", body: (l) => (l.drcr === "C" ? amt3(l.amount) : "") },
  ];
  if (!readOnly) {
    columns.push({
      header: "",
      style: { width: "50px" },
      body: (l) => (
        <button
          type="button"
          className="btn btn-sm btn-outline-danger"
          title="Remove this line"
          aria-label={`Remove ${l.refNo || l.vouchNo || l.acct}`}
          disabled={busy}
          onClick={() => onDelete(l)}
        >
          <i className="ti ti-trash" />
        </button>
      ),
    });
  }
  return (
    <div className="card">
      <div className="card-body">
        <div className="d-flex flex-wrap gap-2 align-items-start justify-content-between mb-3">
          <div>
            <h5 className="mb-1">
              {title} ({lines.length})
            </h5>
            <div className="text-muted small">Sundry Name: {side.name}</div>
          </div>
          {!readOnly && (
            <button type="button" className="btn btn-primary" onClick={() => onAdd(side)} disabled={busy}>
              <i className={`ti ${gl ? "ti-plus" : "ti-list-check"} me-1`} />
              {gl ? "Add Line" : "Add Details"}
            </button>
          )}
        </div>
        <SDLDataTable data={lines} columns={columns} dataKey="id" rows={10} tableStyle={{ minWidth: "720px" }} emptyMessage="No details yet." />
        <div className="epp-mv-facts mt-3">
          <div>
            <span className="text-muted">Debit</span>
            <strong>{amt3(dr)}</strong>
          </div>
          <div>
            <span className="text-muted">Credit</span>
            <strong>{amt3(cr)}</strong>
          </div>
          <div>
            <span className="text-muted">{side.tab === "1" ? "Debit Amount" : "Credit Amount"}</span>
            <strong>{amt3(dr - cr)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
};

/** Summary: totals, the rounding and the difference; Send for Authorization. */
const SummaryCard = ({ page, voucher, readOnly, busy, onSaved, onSend }) => {
  const [f, bindForm] = useCoaForm(
    { rndAcct: voucher.rndAcct, rndAmt: typed3(voucher.rndAmt) },
    (v) => {
      const e = {};
      const bad = amountError(v.rndAmt, { negative: true });
      if (bad) e.rndAmt = bad;
      else if (num(v.rndAmt) && !v.rndAcct) e.rndAcct = "Please select the rounding account.";
      return e;
    },
    TITLE,
  );
  const oldRnd = num(voucher.rndAmt);
  const rnd = amountError(f.values.rndAmt, { negative: true }) ? oldRnd : num(f.values.rndAmt);
  // The totals with the rounding typed (saved: what the voucher has).
  const dr = num(voucher.dr) - Math.max(oldRnd, 0) + Math.max(rnd, 0);
  const cr = num(voucher.cr) - Math.abs(Math.min(oldRnd, 0)) + Math.abs(Math.min(rnd, 0));
  const diff = Math.round((dr - cr) * 1000) / 1000;
  const unsaved = rnd !== oldRnd || f.values.rndAcct !== voucher.rndAcct;

  return (
    <div className="card">
      <div className="card-body">
        <h5 className="mb-3">Summary</h5>
        <div className="epp-mv-facts">
          <div>
            <span className="text-muted">Total Debit</span>
            <strong>{amt3(dr)}</strong>
          </div>
          <div>
            <span className="text-muted">Total Credit</span>
            <strong>{amt3(cr)}</strong>
          </div>
          <div>
            <span className="text-muted">Difference</span>
            <strong className={diff ? "text-danger" : "text-success"}>{amt3(diff)}</strong>
          </div>
        </div>
        <div ref={bindForm} className="row g-2 align-items-end mt-2">
          <div className="col-md-9">
            <VendorGrid
              idPrefix="epp-njr"
              fields={[
                ["rndAcct", "Rounding A/c", "select", pickable(page.accounts, voucher.rndAcct), num(f.values.rndAmt) !== 0, "col-md-8"],
                ["rndAmt", "Rounding Amount", "text", null, false, "col-md-4"],
              ]}
              values={f.values}
              setField={f.setField}
              errors={f.errors}
              disabled={readOnly || f.saving || busy}
              sizes={{ rndAmt: 20 }}
            />
          </div>
          {!readOnly && (
            <div className="col-md-3 d-flex">
              <SaveButton type="button" isSubmitting={f.saving} disabled={busy} onClick={() => f.save((v) => saveNettingRnd(voucher.id, v), onSaved)}>
                Save Rounding
              </SaveButton>
            </div>
          )}
        </div>
        <div className="form-text">A positive rounding is debited, a negative one credited.</div>
        {!readOnly && voucher.status === "N" && (
          <div className="d-flex flex-column align-items-center gap-1 mt-3">
            <button type="button" className="btn btn-warning" onClick={onSend} disabled={busy || f.saving || unsaved || !voucher.canSend}>
              {busy ? "Processing..." : "Send for Authorization"}
            </button>
            {unsaved && <span className="text-muted small">Save the rounding first.</span>}
            {!unsaved && !voucher.canSend && <span className="text-muted small">The debit and credit must be equal (and the details there).</span>}
          </div>
        )}
      </div>
    </div>
  );
};

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const NettingBody = ({ entry, task }) => {
  const [page, setPage] = useState(null); // getNetting's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [popup, setPopup] = useState(null); // the side whose details / GL line popup is open
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const [view, setView] = useState("form"); // form | table (the year's records)

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getNetting(id), "Unable to load the netting vouchers.");
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((n) => n + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: TITLE, fallback: "Unable to load the netting vouchers." });
      setPage((p) => p || { failed: true });
    } finally {
      if (mine === seq.current) setLoadingId("");
    }
  };

  // Picking a record (picker or table) shows it in the form.
  const pickVoucher = (id) => {
    setView("form");
    load(id);
  };

  useEffect(() => {
    load(task?.tranCode || ""); // eslint-disable-line react-hooks/set-state-in-effect
  }, [task?.tranCode]);

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={TITLE} />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the netting vouchers. Please reload the page.</div>
        </div>
      </>
    );
  }

  const jv = page.voucher || null;
  const readOnly = Boolean(task) || (jv ? !jv.editable : page.access !== "edit");
  const onSaved = (data) => {
    setPage(data);
    setFormKey((n) => n + 1);
  };
  const act = async (request, fallback) => {
    if (busy) return;
    setBusy(true);
    try {
      const res = await request();
      const data = ok(res, fallback);
      notifySuccess(res.message || "Done.");
      onSaved(data);
    } catch (error) {
      handleError(error, { context: TITLE, fallback });
    } finally {
      setBusy(false);
    }
  };
  const send = async () => {
    const sure = await confirmAction("Send for authorization?", `Netting voucher ${jv.id} (${amt3(jv.dr)}) will be sent for authorization.`, {
      note: "It is authorized and posted in the old EPP.",
    });
    if (sure) act(() => sendNetting(jv.id), "Unable to send the voucher for authorization.");
  };
  const remove = async (l) => {
    const sure = await confirmAction("Remove this line?", `${codeText(l.acct, l.acctName)}: ${amt3(l.amount)} ${l.drcr === "D" ? "debit" : "credit"}.`);
    if (sure) act(() => deleteNettingLine(jv.id, l.id), "Unable to remove the line.");
  };
  const oneSide = jv?.sides?.length === 1;

  return (
    <>
      <SetupHeader
        entry={task ? null : entry}
        title={TITLE}
        meta={<VoucherMeta voucher={jv} context={page.context} badges={STATUS_BADGE} />}
        note={
          task
            ? "Netting vouchers are authorized and posted in the old EPP for now. Please authorize this one there."
            : jv?.confirmed
              ? "Authorized. It can't be changed any more."
              : jv?.status === "T" && !readOnly
                ? "Awaiting authorization. Changing it takes it back to New; send it again afterwards."
                : jv && !jv.editable && page.access === "edit"
                  ? "This voucher can't be changed here (closed, or of another year)."
                  : null
        }
      >
        {!task && <VoucherPicker value={jv?.id} options={page.vouchers} onPick={pickVoucher} loading={Boolean(loadingId)} disabled={busy} />}
        {!task && <EppViewToggle view={view} onToggle={() => setView(view === "table" ? "form" : "table")} disabled={busy} />}
      </SetupHeader>
      {view === "table" && !task ? (
        <VoucherTable kind="nj" onOpen={pickVoucher} canEdit={page.access === "edit"} context={TITLE} />
      ) : (
      <>
      <div className="card">
        <div className="card-body">
          {!jv && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a voucher to see it.</p>
          ) : (
            <HeaderForm key={`${jv?.id || "new"}/${formKey}`} page={page} voucher={jv} readOnly={readOnly} onSaved={onSaved} onNew={task ? null : () => load("")} />
          )}
        </div>
      </div>
      {jv &&
        jv.sides.map((side) => (
          <SideCard
            key={`${jv.id}/${side.tab}`}
            voucher={jv}
            side={side}
            title={oneSide ? "Debit / Credit" : side.tab === "1" ? "Debit" : "Credit"}
            readOnly={readOnly}
            busy={busy}
            onAdd={setPopup}
            onDelete={remove}
          />
        ))}
      {jv && <SummaryCard key={`${jv.id}/s/${formKey}`} page={page} voucher={jv} readOnly={readOnly} busy={busy} onSaved={onSaved} onSend={send} />}
      {popup && jv && popup.type !== "G" && (
        <ItemsModal
          voucher={jv}
          side={popup}
          onClose={() => setPopup(null)}
          onSaved={(data) => {
            setPopup(null);
            onSaved(data);
          }}
        />
      )}
      {popup && jv && popup.type === "G" && (
        <GlModal
          page={page}
          voucher={jv}
          onClose={() => setPopup(null)}
          onSaved={(data) => {
            setPopup(null);
            onSaved(data);
          }}
        />
      )}
      </>
      )}
    </>
  );
};

/*
 * EPP > Accounts > Voucher > Netting of Journal Voucher (old journal_knowking.php): nets a party's
 * open items against each other, or two parties' (or a party's against General Ledger lines).
 * Save the head, add each side's details, balance with the rounding, then Send for Authorization.
 * Authorizing and posting are done in the old EPP; opened from its task, it shows read-only.
 */
const EppNettingJv = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <NettingBody key={version} entry={entry} task={task} />;
};

export default EppNettingJv;
