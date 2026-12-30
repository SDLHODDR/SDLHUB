import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { focusFirstInvalid } from "../../../../../shared/utils/focusFirstInvalid";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import {
  deleteIbcaDet,
  getIbca,
  getIbcaCtrl,
  getIbcaItems,
  getIbcaParties,
  saveIbca,
  saveIbcaDet,
  sendIbca,
} from "../../../services/eppVoucherService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { VoucherPicker, VoucherMeta } from "./VoucherHeader";
import VoucherTable from "./VoucherTable";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { isoText, useEppContextVersion } from "../setup/setupUtils";
import { amountErrors, amountInput, money } from "../opbal/opBalUtils";
import { useRemote, withKept } from "./voucherUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const KINDS = {
  P: { title: "IBCA Payable", party: "Sundry Name", net: "Payable" },
  R: { title: "IBCA Receivable", party: "Customer", net: "Receivable" },
};
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", Y: "bg-success" };
const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;

/** The IBCA's head: date, site to (its accounts come from the IBCA setup), remarks. `ibca` null = a new one. */
const HeadForm = ({ kind, page, ibca, readOnly, onSaved, onNew }) => {
  const k = KINDS[kind];
  const ctx = page.context;
  const ib = ibca;
  const hasLines = Boolean(ib?.lines?.length);
  const [f, bindForm] = useCoaForm(
    ib ? { date: ib.date, siteTo: ib.siteTo, remarks: ib.remarks } : { date: ctx.today, siteTo: "", remarks: "" },
    (v) => {
      const e = requireFields(v, { date: "Please enter the date.", siteTo: "Please select the site to." });
      if (v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)) {
        e.date = `The date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.`;
      }
      if (!e.siteTo && ctrl.ready && !ctrl.data) {
        e.siteTo = `There is no IBCA setup from ${ctx.site} to ${v.siteTo}. Please define it in Transaction Setup first.`;
      }
      return e;
    },
    k.title,
  );
  const v = f.values;
  const disabled = readOnly || f.saving;
  // The accounts of the IBCA setup from this site to the one picked (the IBCA's own until Site To is changed).
  const own = ib && v.siteTo === ib.siteTo;
  const ctrl = useRemote(own ? "" : v.siteTo, (s) => getIbcaCtrl(kind, s), (d) => d.ctrl || null, "IBCA setup", k.title);
  const acc = own
    ? { acctFrom: ib.acctFromName, cctrFrom: ib.cctrFromName, acctTo: ib.acctToName, cctrTo: ib.cctrToName }
    : ctrl.data
      ? { acctFrom: ctrl.data.acctFromName, cctrFrom: ctrl.data.cctrFromName, acctTo: ctrl.data.acctToName, cctrTo: ctrl.data.cctrToName }
      : {};
  const noSetup = !own && v.siteTo && ctrl.ready && !ctrl.data;
  const shown = {
    ...v,
    siteFrom: ctx.site,
    acctFrom: acc.acctFrom || "",
    cctrFrom: acc.cctrFrom || "",
    acctTo: acc.acctTo || "",
    cctrTo: acc.cctrTo || "",
    amount: money(ib?.amount),
  };
  const col = "col-lg-3 col-md-6";
  const grid = (fields) => (
    <VendorGrid idPrefix="epp-ib" fields={fields} values={shown} setField={f.setField} errors={f.errors} disabled={disabled} sizes={{ remarks: 60 }} />
  );

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => saveIbca(kind, { ...values, id: ib?.id || "" }), onSaved);
      }}
    >
      {grid([
        ["date", "Date", "date", null, true, col],
        ["siteFrom", "Site From", "text", null, false, col, { disabled: true }],
        [
          "siteTo",
          "Site To",
          "select",
          ib ? withKept(page.sites, ib.siteTo) : page.sites,
          true,
          col,
          { disabled: hasLines, loading: ctrl.loading },
        ],
        ["amount", "Amount", "text", null, false, col, { disabled: true }],
      ])}
      {hasLines && !readOnly && <div className="form-text">Site To can&apos;t be changed while the IBCA has details.</div>}
      {noSetup && !f.errors.siteTo && (
        <div className="text-danger small mt-1">
          There is no IBCA setup from {ctx.site} to {v.siteTo}. Please define it in Transaction Setup first.
        </div>
      )}
      <h6 className="epp-ft-side">Accounts (from the IBCA setup)</h6>
      {grid([
        ["acctFrom", "A/c From", "text", null, false, col, { disabled: true }],
        ["cctrFrom", "Cost Center From", "text", null, false, col, { disabled: true }],
        ["acctTo", "A/c To", "text", null, false, col, { disabled: true }],
        ["cctrTo", "Cost Center To", "text", null, false, col, { disabled: true }],
        ["remarks", "Remarks", "text", null, false, "col-12"],
      ])}
      {(!readOnly || (ib && onNew)) && (
        <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
          {!readOnly && <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(ib)} />}
          {ib && onNew && <CancelButton onClick={onNew} disabled={f.saving} />}
        </div>
      )}
    </form>
  );
};

/** The party's items with the amounts on the IBCA (loaded already). */
const ItemsForm = ({ kind, ibca, party, items, onClose, onSaved }) => {
  const k = KINDS[kind];
  const name = (it) => `amt_${it.id}`;
  const [f, bindForm] = useCoaForm(
    Object.fromEntries(items.map((it) => [name(it), amountInput(it.amount)])),
    (v) => {
      const e = {};
      items.forEach((it) => {
        const field = name(it);
        const bad = amountErrors(v, { [field]: "amount" }, { negative: [field] })[field];
        const amt = num(v[field]);
        if (bad) e[field] = bad;
        else if (amt && amt < 0 !== num(it.left) < 0) {
          e[field] = num(it.left) < 0 ? "This item's balance is negative: please enter a negative amount." : "The amount can't be negative.";
        } else if (Math.abs(amt) > Math.abs(num(it.left)) + 0.0001) e[field] = `At most ${money(it.left)} is left on ${it.refNo}.`;
      });
      return e;
    },
    k.title,
  );
  const total = items.reduce((s, it) => s + num(f.values[name(it)]), 0);
  // The table redraws its cells only when its rows change: the amounts typed and their errors go in them.
  const rows = items.map((it) => ({ ...it, typed: f.values[name(it)] ?? "", error: f.errors[name(it)] || "" }));
  // Ticked = taken in full (all that is left on it).
  const full = (it) => num(it.left) !== 0 && num(it.typed) === num(it.left);
  const allOn = items.length > 0 && rows.every(full);

  const columns = [
    {
      header: (
        <input
          type="checkbox"
          className="form-check-input"
          aria-label="Take all the items in full"
          checked={allOn}
          disabled={f.saving || !items.length}
          onChange={(event) => items.forEach((it) => f.setField(name(it), event.target.checked ? amountInput(it.left) : ""))}
        />
      ),
      style: { width: "40px" },
      body: (it) => (
        <input
          type="checkbox"
          className="form-check-input"
          aria-label={`Take ${it.refNo} in full`}
          checked={full(it)}
          disabled={f.saving}
          onChange={(event) => f.setField(name(it), event.target.checked ? amountInput(it.left) : "")}
        />
      ),
    },
    {
      field: "refNo",
      header: "Ref No",
      body: (it) => (
        <>
          <div>{it.refNo}</div>
          <div className="text-muted small">
            {it.ser} · {it.date}
          </div>
        </>
      ),
    },
    { header: "Total", alignHeader: "right", className: "text-end text-nowrap", body: (it) => money(it.tot) },
    { header: "Adjusted", alignHeader: "right", className: "text-end text-nowrap", body: (it) => money(it.adjusted) },
    { header: "Left", alignHeader: "right", className: "text-end text-nowrap", body: (it) => money(it.left) },
    {
      header: "Amount",
      alignHeader: "right",
      style: { width: "170px" },
      body: (it) => (
        <>
          <input
            id={`epp-ibi-${it.id}`}
            aria-label={`Amount of ${it.refNo}`}
            inputMode="decimal"
            maxLength={16}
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
      title="IBCA Details"
      subtitle={`${k.title} ${ibca.id} · ${party.label}`}
      size="xl"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() =>
        f.save(
          (v) =>
            saveIbcaDet(
              kind,
              ibca.id,
              party.type,
              party.code,
              items.map((it) => ({ id: it.id, amount: v[name(it)] || "" })),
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
          tableStyle={{ minWidth: "760px" }}
          emptyMessage="No open items of this party at this site."
        />
        <div className="d-flex flex-wrap gap-3 justify-content-between mt-3">
          <div className="form-text mt-0">Tick an item to take what is left on it, or type a part of it. An empty amount leaves it off the IBCA.</div>
          <div>
            <span className="text-muted me-2">Total</span>
            <strong>{money(total)}</strong>
          </div>
        </div>
      </div>
    </EppModal>
  );
};

/** The details popup: loads the party's items, then shows them. */
const ItemsModal = ({ kind, ibca, party, onClose, onSaved }) => {
  const k = KINDS[kind];
  const [items, setItems] = useState(null);
  useEffect(() => {
    let active = true;
    getIbcaItems(kind, ibca.id, party.type, party.code)
      .then((res) => active && setItems(ok(res, "Unable to load the party's items.").items || []))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: k.title, fallback: "Unable to load the party's items." });
        onClose();
      });
    return () => {
      active = false;
    };
  }, [kind, ibca.id, party.type, party.code]); // eslint-disable-line react-hooks/exhaustive-deps -- onClose / k are fixed per popup
  if (!items) {
    return (
      <EppModal title="IBCA Details" subtitle={`${k.title} ${ibca.id} · ${party.label}`} size="xl" onClose={onClose}>
        <div className="text-center text-muted py-4">Loading the party&apos;s items...</div>
      </EppModal>
    );
  }
  return <ItemsForm kind={kind} ibca={ibca} party={party} items={items} onClose={onClose} onSaved={onSaved} />;
};

/** The IBCA's details: a party to add, and its lines by party. */
const DetailsCard = ({ kind, page, ibca, readOnly, busy, onEdit, onDelete }) => {
  const k = KINDS[kind];
  const types = page.sundryTypes || [];
  const [pick, setPick] = useState({ type: types.length === 1 ? types[0].value : "", code: "" });
  const [errors, setErrors] = useState({});
  const parties = useRemote(pick.type, (t) => getIbcaParties(kind, t), (d) => d.parties || [], "parties", k.title);
  const lines = ibca.lines || [];
  const credit = lines.reduce((s, l) => s + num(l.credit), 0);
  const debit = lines.reduce((s, l) => s + num(l.debit), 0);
  const boxRef = useRef(null);

  const add = () => {
    const e = requireFields(pick, { type: "Please select the sundry type.", code: `Please select the ${k.party.toLowerCase()}.` });
    setErrors(e);
    if (Object.keys(e).length) {
      setTimeout(() => focusFirstInvalid(boxRef.current), 0);
      return;
    }
    const label = (parties.data || []).find((o) => o.value === pick.code)?.label || pick.code;
    onEdit({ type: pick.type, code: pick.code, label });
  };

  const columns = [
    {
      field: "party",
      header: k.party,
      body: (l) => (
        <>
          <div>{l.party || l.code}</div>
          <div className="text-muted small">
            {l.type} · {l.code}
          </div>
        </>
      ),
    },
    {
      field: "refNo",
      header: "Ref No",
      body: (l) => (
        <>
          <div>{l.refNo}</div>
          <div className="text-muted small">
            {l.ser} · {l.date}
          </div>
        </>
      ),
    },
    { header: "Credit", alignHeader: "right", className: "text-end text-nowrap", body: (l) => (num(l.credit) ? money(l.credit) : "") },
    { header: "Debit", alignHeader: "right", className: "text-end text-nowrap", body: (l) => (num(l.debit) ? money(l.debit) : "") },
    { header: `Party ${k.net}`, alignHeader: "right", className: "text-end text-nowrap text-muted", body: (l) => money(l.partyNet) },
  ];
  if (!readOnly) {
    columns.push({
      header: "",
      style: { width: "90px" },
      body: (l) => (
        <div className="d-flex gap-1 justify-content-end">
          <button
            type="button"
            className="btn btn-sm btn-outline-primary"
            title="Change this party's items"
            aria-label={`Change the items of ${l.party || l.code}`}
            disabled={busy}
            onClick={() => onEdit({ type: l.type, code: l.code, label: l.party || l.code })}
          >
            <i className="ti ti-edit" />
          </button>
          <button
            type="button"
            className="btn btn-sm btn-outline-danger"
            title="Remove this line"
            aria-label={`Remove ${l.refNo}`}
            disabled={busy}
            onClick={() => onDelete(l)}
          >
            <i className="ti ti-trash" />
          </button>
        </div>
      ),
    });
  }

  return (
    <div className="card">
      <div className="card-body">
        <h5 className="mb-3">Details ({lines.length})</h5>
        {!readOnly && (
          <div ref={boxRef} className="row g-2 align-items-end mb-3">
            <div className="col-md-9">
              <VendorGrid
                idPrefix="epp-ibd"
                fields={[
                  ["type", "Sundry Type", "select", types, true, "col-md-4"],
                  ["code", k.party, "select", parties.data || [], true, "col-md-8", { loading: parties.loading, disabled: !pick.type }],
                ]}
                values={pick}
                setField={(field, value) => {
                  setPick((p) => (field === "type" ? { type: value, code: p.type === value ? p.code : "" } : { ...p, [field]: value }));
                  setErrors((e) => ({ ...e, [field]: "" }));
                }}
                errors={errors}
                disabled={busy}
              />
            </div>
            <div className="col-md-3 d-flex">
              <button type="button" className="btn btn-primary w-100" onClick={add} disabled={busy}>
                <i className="ti ti-list-check me-1" />
                Add Details
              </button>
            </div>
          </div>
        )}
        <SDLDataTable data={lines} columns={columns} dataKey="id" rows={10} tableStyle={{ minWidth: "760px" }} emptyMessage="No details yet." />
        <div className="epp-mv-facts mt-3">
          <div>
            <span className="text-muted">Credit</span>
            <strong>{money(credit)}</strong>
          </div>
          <div>
            <span className="text-muted">Debit</span>
            <strong>{money(debit)}</strong>
          </div>
          <div>
            <span className="text-muted">IBCA Amount</span>
            <strong>{money(ibca.amount)}</strong>
          </div>
        </div>
      </div>
    </div>
  );
};

/** The page for one EPP year and site (remounted when they are changed). `task`: opened from its task (read-only). */
const IbcaBody = ({ kind, entry, task }) => {
  const k = KINDS[kind];
  const [page, setPage] = useState(null); // getIbca's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [party, setParty] = useState(null); // the details popup's party { type, code, label }
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const [view, setView] = useState("form"); // form | table (the year's records)

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(await getIbca(kind, id), "Unable to load the IBCAs.");
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((n) => n + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: k.title, fallback: "Unable to load the IBCAs." });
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
  }, [task?.tranCode]); // eslint-disable-line react-hooks/exhaustive-deps -- load is per render

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={k.title} />
        <div className="card">
          <div className="card-body text-center text-muted py-5">Unable to load the IBCAs. Please reload the page.</div>
        </div>
      </>
    );
  }

  const ib = page.ibca || null;
  const readOnly = Boolean(task) || (ib ? !ib.editable : page.access !== "edit");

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
      handleError(error, { context: k.title, fallback });
    } finally {
      setBusy(false);
    }
  };

  const send = async () => {
    const sure = await confirmAction("Send for authorization?", `${k.title} ${ib.id} (${money(ib.amount)}) will be sent for authorization.`, {
      note: "It is authorized and posted in the old EPP.",
    });
    if (sure) act(() => sendIbca(kind, ib.id), "Unable to send the IBCA for authorization.");
  };

  const remove = async (line) => {
    const sure = await confirmAction("Remove this line?", `${line.party || line.code}: ${line.refNo} (${money(num(line.credit) || num(line.debit))}).`);
    if (sure) act(() => deleteIbcaDet(kind, ib.id, line.id), "Unable to remove the line.");
  };

  return (
    <>
      <SetupHeader
        entry={task ? null : entry}
        title={k.title}
        meta={<VoucherMeta voucher={ib} context={page.context} badges={STATUS_BADGE} label="IBCA" />}
        note={
          task
            ? "IBCAs are authorized and posted in the old EPP for now. Please authorize this one there."
            : ib?.confirmed
              ? "Authorized. It can't be changed any more."
              : ib?.status === "T" && !readOnly
                ? "Awaiting authorization. Changing it takes it back to New; send it again afterwards."
                : ib && !ib.editable && page.access === "edit"
                  ? "This IBCA is of another year; it can't be changed here."
                  : null
        }
      >
        {!task && (
          <VoucherPicker value={ib?.id} options={page.ibcas} onPick={pickVoucher} loading={Boolean(loadingId)} disabled={busy} placeholder="Open an IBCA" />
        )}
        {!task && <EppViewToggle view={view} onToggle={() => setView(view === "table" ? "form" : "table")} disabled={busy} />}
      </SetupHeader>
      {view === "table" && !task ? (
        <VoucherTable
          kind={kind === "R" ? "ir" : "ip"}
          onOpen={pickVoucher}
          canEdit={page.access === "edit"}
          context={k.title}
        />
      ) : (
      <>
      <div className="card">
        <div className="card-body">
          {!ib && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick an IBCA to see it.</p>
          ) : (
            <HeadForm
              key={`${ib?.id || "new"}/${formKey}`}
              kind={kind}
              page={page}
              ibca={ib}
              readOnly={readOnly}
              onSaved={onSaved}
              onNew={task ? null : () => load("")}
            />
          )}
          {ib && !readOnly && ib.status === "N" && (
            <div className="d-flex flex-column align-items-center gap-1 mt-3">
              <button type="button" className="btn btn-warning" onClick={send} disabled={busy || !ib.canSend}>
                {busy ? "Processing..." : "Send for Authorization"}
              </button>
              {!ib.canSend && <span className="text-muted small">Add its details first.</span>}
            </div>
          )}
        </div>
      </div>
      {ib && (
        <DetailsCard
          key={`${ib.id}/d`}
          kind={kind}
          page={page}
          ibca={ib}
          readOnly={readOnly}
          busy={busy}
          onEdit={setParty}
          onDelete={remove}
        />
      )}
      {party && ib && (
        <ItemsModal
          kind={kind}
          ibca={ib}
          party={party}
          onClose={() => setParty(null)}
          onSaved={(data) => {
            setParty(null);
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
 * EPP > Accounts > Voucher > IBCA Payable / IBCA Receivable (old ibca_payable.php /
 * ibca_receivable.php): a site's payables (receivables) moved to another site of the company. Save
 * the head (the accounts come from the IBCA setup), add each party's open items, then Send for
 * Authorization. Authorizing and posting are done in the old EPP; opened from its task, the IBCA
 * shows read-only.
 */
const EppIbcaPayable = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <IbcaBody key={`P/${version}`} kind="P" entry={entry} task={task} />;
};

export const EppIbcaReceivable = ({ entry, task }) => {
  const version = useEppContextVersion();
  return <IbcaBody key={`R/${version}`} kind="R" entry={entry} task={task} />;
};

export default EppIbcaPayable;
