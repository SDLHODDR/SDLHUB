import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import VendorGrid from "../../vendor/common/VendorGrid";
import { getSundryBal, getSundryBalRows, getSundryParties, saveSundryBal } from "../../../services/eppOpBalService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { codeText, pickable, useEppContextVersion } from "../setup/setupUtils";
import { amountErrors, amountInput, money, useAcctCctrs } from "./opBalUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

/** A balance of the party: `row` null = new (account and cost centre start from the party's own). */
const SundryForm = ({ party, view, row, onSaved, onCancel }) => {
  const [f, bindForm] = useCoaForm(
    row
      ? { acct: row.acct, cctr: row.cctr, dr: amountInput(row.dr), cr: amountInput(row.cr), adv: amountInput(row.adv) }
      : { acct: view.defaults.acct || "", cctr: view.defaults.cctr || "", dr: "", cr: "", adv: "" },
    (v) => ({
      ...requireFields(v, { acct: "Please select the account.", cctr: "Please select the cost centre." }),
      ...amountErrors(v, { dr: "debit amount", cr: "credit amount", adv: "advance amount" }),
    }),
    "Sundry Balance",
  );
  const keep = row && f.values.acct === row.acct ? row.cctr : f.values.acct === view.defaults.acct ? view.defaults.cctr : "";
  const cctrs = useAcctCctrs("sundry", f.values.acct, keep);

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save((values) => saveSundryBal({ ...values, id: row?.id || "", type: party.type, code: party.code }), onSaved);
      }}
    >
      <h6 className="mb-3">{row ? `Change the balance on ${codeText(row.acct, row.acctName)}` : "New Balance"}</h6>
      <VendorGrid
        idPrefix="epp-sob"
        fields={[
          ["acct", "A/C", "select", pickable(view.accounts, row?.acct), true, "col-lg-6"],
          ["cctr", "Cost Center", "select", pickable(cctrs.options, keep), true, "col-lg-6", { loading: cctrs.loading }],
          ["dr", "Debit Amount", "number", null, false, "col-lg-4 col-md-6"],
          ["cr", "Credit Amount", "number", null, false, "col-lg-4 col-md-6"],
          ["adv", "Advance Amount", "number", null, false, "col-lg-4 col-md-6"],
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
        sizes={{ dr: 17, cr: 17, adv: 15 }}
      />
      <div className="d-flex gap-2 justify-content-center mt-3">
        <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(row)} />
        {row && <CancelButton onClick={onCancel} disabled={f.saving} />}
      </div>
    </form>
  );
};

/** The page for one EPP year and site (remounted when they are changed). */
const SundryBody = ({ entry }) => {
  const [setup, setSetup] = useState(null); // { context, types, accounts } | { failed }
  const [type, setType] = useState("");
  const [parties, setParties] = useState({ type: "", list: null });
  const [code, setCode] = useState("");
  const [view, setView] = useState(null); // { key, defaults, rows, accounts }
  const [editing, setEditing] = useState(null);
  const seq = useRef(0);

  useEffect(() => {
    let active = true;
    getSundryBal()
      .then((res) => active && setSetup(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Sundry Balance", fallback: "Unable to load the page." });
        setSetup({ failed: true, types: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  const chooseType = async (value) => {
    const mine = ++seq.current;
    setType(value);
    setCode("");
    setView(null);
    setEditing(null);
    setParties({ type: value, list: null });
    if (!value) return;
    try {
      const res = ok(await getSundryParties(value), "Unable to load the parties.");
      if (mine === seq.current) setParties({ type: value, list: res.parties || [] });
    } catch (error) {
      if (mine !== seq.current) return;
      handleError(error, { context: "Sundry Balance", fallback: "Unable to load the parties." });
      setParties({ type: value, list: [] });
    }
  };

  const chooseParty = async (value) => {
    const mine = ++seq.current;
    setCode(value);
    setView(null);
    setEditing(null);
    if (!value) return;
    try {
      const res = ok(await getSundryBalRows(type, value), "Unable to load the balances.");
      if (mine === seq.current) setView({ key: `${type}/${value}`, ...res });
    } catch (error) {
      if (mine !== seq.current) return;
      handleError(error, { context: "Sundry Balance", fallback: "Unable to load the balances." });
      setCode("");
    }
  };

  if (!setup) return <SDLPageLoader />;
  const list = parties.type === type ? parties.list : null;
  const partyName = (list || []).find((p) => p.value === code)?.label || code;
  const shown = view && view.key === `${type}/${code}` ? view : null;

  const columns = [
    { header: "No", style: { width: "60px" }, className: "text-center", body: (_r, o) => o.rowIndex + 1 },
    { field: "acct", header: "Account Code", body: (r) => codeText(r.acct, r.acctName) },
    { field: "cctr", header: "Cost Center", style: { width: "20%" }, body: (r) => codeText(r.cctr, r.cctrName) },
    { field: "adv", header: "Advance Amount", style: { width: "14%" }, className: "text-end text-nowrap", body: (r) => money(r.adv) },
    { field: "cr", header: "Credit Amount", style: { width: "14%" }, className: "text-end text-nowrap", body: (r) => money(r.cr) },
    { field: "dr", header: "Debit Amount", style: { width: "14%" }, className: "text-end text-nowrap", body: (r) => money(r.dr) },
    {
      header: "",
      style: { width: "70px" },
      body: (r) => <SDLActionButtons row={r} actions={[{ key: "edit", label: "Change this balance", onClick: (row) => setEditing(row) }]} />,
    },
  ];

  return (
    <>
      <SetupHeader
        entry={entry}
        title="Sundry Balance"
        meta={
          setup.context && (
            <span className="text-muted small">
              {setup.context.year} · Site {setup.context.site}
            </span>
          )
        }
      >
        <div className="epp-page-picker-sm">
          <SDLReactSelect
            value={type}
            options={setup.types}
            onChange={(value) => chooseType(value || "")}
            placeholder="Sundry type"
            isDisabled={setup.failed}
          />
        </div>
        <div className="epp-page-picker">
          <SDLReactSelect
            value={code}
            options={list || []}
            onChange={(value) => chooseParty(value || "")}
            placeholder={type ? "Select the sundry name" : "Sundry name"}
            isLoading={Boolean(type) && !list}
            isDisabled={setup.failed || !type}
            maxShown={100}
          />
        </div>
      </SetupHeader>
      <div className="card">
        <div className="card-body">
          {!code && <p className="text-muted small mb-0">Select the sundry type and name at the top right to enter or see the party&apos;s opening balances.</p>}
          {code && !shown && <SDLPageLoader />}
          {shown && (
            <div>
              <SundryForm
                key={`${shown.key}/${editing?.id || "new"}/${shown.rows.length}`}
                party={{ type, code }}
                view={shown}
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
            <h5 className="mb-3">
              Balances ({shown.rows.length})<span className="text-muted fw-normal ms-2">{partyName}</span>
            </h5>
            <SDLDataTable
              data={shown.rows}
              columns={columns}
              dataKey="id"
              rows={25}
              tableStyle={{ minWidth: "860px" }}
              emptyMessage={`No opening balances for this party in ${setup.context?.year || "this year"} yet.`}
            />
          </div>
        </div>
      )}
    </>
  );
};

/*
 * EPP > Accounts > Op. Balance > Sundry Balance (old sundry_opening_bal.php): a party's opening
 * debit / credit / advance on each account at the site for the EPP year chosen. Pick the sundry
 * type and name; a new balance starts from the party's own account. The year's total moves with it.
 */
const EppSundryBalance = ({ entry }) => {
  const version = useEppContextVersion();
  return <SundryBody key={version} entry={entry} />;
};

export default EppSundryBalance;
