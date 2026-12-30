import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import VendorGrid from "../../vendor/common/VendorGrid";
import { getBillParties, getBillRows, getOpenBills, saveOpenBill } from "../../../services/eppOpBalService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import VoucherTable from "../voucher/VoucherTable";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import { codeText, isoText, pickable } from "../setup/setupUtils";
import { amountErrors, amountInput, money, useAcctCctrs } from "./opBalUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const BILL_KINDS = {
  rcv: { title: "Receivables", party: "customer", billRequired: true, cctrRequired: true, billMax: 15 },
  pay: { title: "Payables", party: "party", billRequired: false, cctrRequired: false, billMax: 30 },
};

/** A bill of the party: `row` null = new (account and cost centre start from the party's own). */
const BillForm = ({ kind, party, view, context, row, onSaved, onCancel }) => {
  const k = BILL_KINDS[kind];
  const [f, bindForm] = useCoaForm(
    row
      ? {
          dueDate: row.dueDate, tranDate: row.tranDate, tranSer: row.tranSer, acct: row.acct, cctr: row.cctr,
          tot: amountInput(row.tot), adj: amountInput(row.adj), billNo: row.billNo, billDate: row.billDate,
        }
      : {
          dueDate: "", tranDate: context.openDate || "", tranSer: "", acct: view.defaults.acct || "", cctr: view.defaults.cctr || "",
          tot: "", adj: "", billNo: "", billDate: "",
        },
    (v) => ({
      ...requireFields(v, {
        dueDate: "Please enter the due date.",
        tranDate: "Please enter the tran date.",
        tranSer: "Please select the tran series.",
        acct: "Please select the account.",
        tot: "Please enter the total amount.",
        ...(k.cctrRequired ? { cctr: "Please select the cost centre." } : {}),
        ...(k.billRequired ? { billNo: "Please enter the bill no." } : {}),
      }),
      ...amountErrors(v, { tot: "total amount", adj: "adjust amount" }, { negative: ["tot", "adj"] }),
    }),
    k.title,
  );
  const keep = row && f.values.acct === row.acct ? row.cctr : f.values.acct === view.defaults.acct ? view.defaults.cctr : "";
  const cctrs = useAcctCctrs(kind, f.values.acct, keep);

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => saveOpenBill(kind, { ...values, tranId: row?.tranId || "", type: party.type, code: party.code }), onSaved);
      }}
    >
      <h6 className="mb-3">{row ? `Change bill ${row.tranId}` : "New Bill"}</h6>
      <VendorGrid
        idPrefix={`epp-ob-${kind}`}
        fields={[
          ["tranDate", "Tran Date", "date", null, true, "col-lg-3 col-md-6"],
          ["dueDate", "Due Date", "date", null, true, "col-lg-3 col-md-6"],
          ["tranSer", "Tran Series", "select", pickable(view.tranSers, row?.tranSer), true, "col-lg-3 col-md-6"],
          ["acct", "A/C", "select", pickable(view.accounts, row?.acct), true, "col-lg-3 col-md-6"],
          ["cctr", "Cost Center", "select", pickable(cctrs.options, keep), k.cctrRequired, "col-lg-3 col-md-6", { loading: cctrs.loading }],
          ["tot", "Total Amount", "number", null, true, "col-lg-3 col-md-6"],
          ["adj", "Adjust Amount", "number", null, false, "col-lg-3 col-md-6"],
          ["billNo", "Bill No", "text", null, k.billRequired, "col-lg-3 col-md-6"],
          ["billDate", "Bill Date", "date", null, false, "col-lg-3 col-md-6"],
        ]}
        values={f.values}
        setField={(name, value) => {
          if (name === "acct" && value === f.values.acct) return;
          f.setField(name, value);
          // A new account: its cost centre is the row's / the party's own when going back to that account.
          if (name === "acct") f.setField("cctr", row && value === row.acct ? row.cctr : value === view.defaults.acct ? view.defaults.cctr || "" : "");
        }}
        errors={f.errors}
        disabled={f.saving}
        sizes={{ tot: 15, adj: 15, billNo: k.billMax }}
      />
      <div className="d-flex gap-2 justify-content-center mt-3">
        <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(row)} />
        {row && <CancelButton onClick={onCancel} disabled={f.saving} />}
      </div>
    </form>
  );
};

/*
 * Op. Balance > Receivables / Payables (old receivables.php / paybles.php): a party's opening
 * bills at the site. Receivables are customers'; Payables pick the sundry type first. A new
 * bill starts from the party's own account, and the tran date from the day before the EPP year.
 */
const EppOpenBills = ({ kind, entry }) => {
  const k = BILL_KINDS[kind];
  const [setup, setSetup] = useState(null); // { context, customers | types, tranSers, accounts } | { failed }
  const [type, setType] = useState(kind === "rcv" ? "C" : "");
  const [parties, setParties] = useState({ type: "", list: null });
  const [code, setCode] = useState("");
  const [view, setView] = useState(null); // { key, defaults, rows, accounts, tranSers }
  const [editing, setEditing] = useState(null);
  const [mode, setMode] = useState("form"); // form | table (Receivables: the site's opening bills)
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getOpenBills(kind)
      .then((res) => {
        if (!active) return;
        const value = ok(res, "Unable to load the page.");
        setSetup(value);
        if (kind === "rcv") setParties({ type: "C", list: value.customers || [] });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: k.title, fallback: "Unable to load the page." });
        setSetup({ failed: true, types: [] });
      });
    return () => {
      active = false;
    };
  }, [kind, k.title]);

  const chooseType = async (value) => {
    const mine = ++seq.current;
    setType(value);
    setCode("");
    setView(null);
    setEditing(null);
    setParties({ type: value, list: null });
    if (!value) return;
    try {
      const res = ok(await getBillParties(kind, value), "Unable to load the parties.");
      if (mine === seq.current) setParties({ type: value, list: res.parties || [] });
    } catch (error) {
      if (mine !== seq.current) return;
      handleError(error, { context: k.title, fallback: "Unable to load the parties." });
      setParties({ type: value, list: [] });
    }
  };

  // tranId: the bill to open in the form once the party's bills are loaded (from the table view).
  const chooseParty = async (value, tranId = "") => {
    const mine = ++seq.current;
    setMode("form");
    setCode(value);
    setView(null);
    setEditing(null);
    if (!value) return;
    try {
      const res = ok(await getBillRows(kind, type, value), "Unable to load the bills.");
      if (mine !== seq.current) return;
      setView({ key: `${type}/${value}`, ...res });
      if (tranId) setEditing((res.rows || []).find((r) => r.tranId === tranId) || null);
    } catch (error) {
      if (mine !== seq.current) return;
      handleError(error, { context: k.title, fallback: "Unable to load the bills." });
      setCode("");
    }
  };

  if (!setup) return <SDLPageLoader />;
  const list = parties.type === type ? parties.list : null;
  const partyName = (list || []).find((p) => p.value === code)?.label || code;
  const shown = view && view.key === `${type}/${code}` ? view : null;
  const totals = (shown?.rows || []).reduce((s, r) => ({ tot: s.tot + (Number(r.tot) || 0), adj: s.adj + (Number(r.adj) || 0) }), { tot: 0, adj: 0 });

  const columns = [
    { header: "No", style: { width: "56px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    { field: "tranDate", header: "Date", style: { width: "110px" }, className: "text-nowrap", body: (r) => isoText(r.tranDate) },
    { field: "tranSer", header: "Tran Series", style: { width: "100px" } },
    { field: "acct", header: "Account Code", body: (r) => codeText(r.acct, r.acctName) },
    { field: "billNo", header: "Bill No", style: { width: "130px" }, body: (r) => r.billNo || "-" },
    { field: "billDate", header: "Bill Date", style: { width: "110px" }, className: "text-nowrap", body: (r) => isoText(r.billDate) || "-" },
    { field: "tot", header: "Total Amount", style: { width: "130px" }, className: "text-end text-nowrap", body: (r) => money(r.tot) },
    { field: "adj", header: "Adjustment Amount", style: { width: "130px" }, className: "text-end text-nowrap", body: (r) => money(r.adj) },
    {
      header: "",
      style: { width: "70px" },
      body: (r) => <SDLActionButtons row={r} actions={[{ key: "edit", label: "Change this bill", onClick: (row) => setEditing(row) }]} />,
    },
  ];


  return (
    <>
      <SetupHeader
        entry={entry}
        title={k.title}
        meta={setup.context && <span className="text-muted small">Site {setup.context.site}</span>}
      >
        {kind === "pay" && (
          <div className="epp-page-picker-sm">
            <SDLReactSelect
              value={type}
              options={setup.types}
              onChange={(value) => chooseType(value || "")}
              placeholder="Sundry type"
              isDisabled={setup.failed}
            />
          </div>
        )}
        <div className="epp-page-picker">
          <SDLReactSelect
            value={code}
            options={list || []}
            onChange={(value) => chooseParty(value || "")}
            placeholder={kind !== "pay" ? "Select the customer" : type ? "Select the sundry name" : "Sundry name"}
            isLoading={Boolean(type) && !list}
            isDisabled={setup.failed || (kind === "pay" && !type)}
            maxShown={100}
          />
        </div>
        {kind === "rcv" && (
          <EppViewToggle view={mode} onToggle={() => setMode(mode === "table" ? "form" : "table")} disabled={setup.failed} />
        )}
      </SetupHeader>
      {mode === "table" ? (
        <VoucherTable kind="rcv" onOpen={(_id, row) => chooseParty(row.cust, row.tranId)} canEdit context={k.title} />
      ) : (
      <>
      <div className="card">
        <div className="card-body">
          {!code && (
            <p className="text-muted small mb-0">
              {kind === "pay" ? "Select the sundry type and name" : "Select the customer"} at the top right to enter or see the {k.party}&apos;s opening bills.
            </p>
          )}
          {code && !shown && <SDLPageLoader />}
          {shown && (
            <div>
              <BillForm
                key={`${shown.key}/${editing?.tranId || "new"}/${shown.rows.length}`}
                kind={kind}
                party={{ type, code }}
                view={shown}
                context={setup.context}
                row={editing}
                onSaved={(saved) => {
                  setView((p) => ({ ...p, ...saved }));
                  setEditing(null);
                }}
                onCancel={() => setEditing(null)}
              />
            </div>
          )}
        </div>
      </div>
      {shown && (
        <div className="card">
          <div className="card-body">
            <h5 className="mb-2">
              Opening Bills ({shown.rows.length})<span className="text-muted fw-normal ms-2">{partyName}</span>
            </h5>
            <div className="epp-ob-totals">
              <span>
                Total <b>{money(totals.tot)}</b>
              </span>
              <span>
                Adjusted <b>{money(totals.adj)}</b>
              </span>
              <span>
                Open <b>{money(totals.tot - totals.adj)}</b>
              </span>
            </div>
            <SDLDataTable
              data={shown.rows}
              columns={columns}
              dataKey="tranId"
              rows={25}
              tableStyle={{ minWidth: "980px" }}
              emptyMessage={`No opening bills for this ${k.party} at ${setup.context?.site || "this site"} yet.`}
            />
          </div>
        </div>
      )}
      </>
      )}
    </>
  );
};

export default EppOpenBills;
