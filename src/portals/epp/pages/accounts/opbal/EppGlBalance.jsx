import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import { getGlBal, saveGlBal } from "../../../services/eppOpBalService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import { codeText, pickable, useEppContextVersion } from "../setup/setupUtils";
import { amountErrors, amountInput, money } from "./opBalUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

/** Add (`row` null) or change an opening balance. */
const GlForm = ({ view, row, onSaved, onClose }) => {
  const [f, bindForm] = useCoaForm(
    row
      ? { acct: row.acct, cctr: row.cctr, dr: amountInput(row.dr), cr: amountInput(row.cr) }
      : { acct: "", cctr: "", dr: "", cr: "" },
    (v) => ({
      ...requireFields(v, { acct: "Please select the account.", cctr: "Please select the cost centre." }),
      ...amountErrors(v, { dr: "debit amount", cr: "credit amount" }),
    }),
    "GL Balance",
  );
  // EppModal's <form> has already stopped the browser's submit.
  const submit = () => {
    f.save((values) => saveGlBal({ ...values, id: row?.id || "" }), onSaved);
  };
  return (
    <EppModal
      title={row ? "Change Opening Balance" : "Add Opening Balance"}
      subtitle={`${view.context.year} · ${view.context.site}`}
      size="lg"
      busy={f.saving}
      onClose={onClose}
      onSubmit={submit}
      footer={
        <>
          <SaveButton type="submit" onClick={undefined} isSubmitting={f.saving} isEditing={Boolean(row)} />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <VendorGrid
          idPrefix="epp-glb"
          fields={[
            ["acct", "Account Code", "select", pickable(view.accounts, row?.acct), true, "col-md-6"],
            ["cctr", "Cost Center", "select", pickable(view.cctrs, row?.cctr), true, "col-md-6"],
            ["dr", "Debit Amount", "number", null, false, "col-md-6"],
            ["cr", "Credit Amount", "number", null, false, "col-md-6"],
          ]}
          values={f.values}
          setField={f.setField}
          errors={f.errors}
          disabled={f.saving}
          sizes={{ dr: 17, cr: 17 }}
        />
      </div>
    </EppModal>
  );
};

/** The page for one EPP year and site (remounted when they are changed). */
const GlBody = ({ entry }) => {
  const [view, setView] = useState(null); // { context, accounts, cctrs, rows } | { failed }
  const [search, setSearch] = useState("");
  const [editing, setEditing] = useState(null); // null | "new" | row

  useEffect(() => {
    let active = true;
    getGlBal()
      .then((res) => active && setView(ok(res, "Unable to load the GL balances.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "GL Balance", fallback: "Unable to load the GL balances." });
        setView({ failed: true, rows: [] });
      });
    return () => {
      active = false;
    };
  }, []);

  if (!view) return <SDLPageLoader />;
  const rows = (view.rows || []).map((r) => ({ ...r, drN: Number(r.dr) || 0, crN: Number(r.cr) || 0 }));
  const q = search.trim().toLowerCase();
  const shown = rows.filter(
    (r) => !q || [r.acct, r.acctName, r.cctr, r.cctrName].some((v) => String(v || "").toLowerCase().includes(q)),
  );
  const total = (field) => shown.reduce((s, r) => s + r[field], 0);

  const columns = [
    { header: "Account Year", style: { width: "110px" }, body: () => view.context.year },
    { field: "acct", header: "Account Code", sortable: true, body: (r) => codeText(r.acct, r.acctName) },
    { field: "cctr", header: "Cost Center", sortable: true, style: { width: "22%" }, body: (r) => codeText(r.cctr, r.cctrName) },
    { field: "drN", header: "Debit Amount", sortable: true, style: { width: "15%" }, className: "text-end text-nowrap", body: (r) => money(r.dr) },
    { field: "crN", header: "Credit Amount", sortable: true, style: { width: "15%" }, className: "text-end text-nowrap", body: (r) => money(r.cr) },
    {
      header: "",
      style: { width: "70px" },
      body: (r) => <SDLActionButtons row={r} actions={[{ key: "edit", label: "Change this balance", onClick: (row) => setEditing(row) }]} />,
    },
  ];

  return (
    <>
      <SetupHeader entry={entry} title="GL Balance" menu="Op. Balance" />
      <div className="card">
        <div className="card-body">
          <div className="epp-ts-toolbar">
            <h5 className="mb-0">
              GL Open Balances
              {view.context && (
                <span className="text-muted fw-normal ms-2">
                  {view.context.year} · Site {view.context.site}
                </span>
              )}
            </h5>
            <div className="epp-ts-toolbar-actions">
              <SDLSearch value={search} onChange={setSearch} placeholder="Search accounts..." className="mb-0" />
              <button type="button" className="btn btn-primary text-nowrap" onClick={() => setEditing("new")} disabled={view.failed}>
                <i className="ti ti-plus me-1" />
                Add
              </button>
            </div>
          </div>
          <div className="epp-ob-totals">
            <span>
              <b>{shown.length}</b> balance(s)
            </span>
            <span>
              Debit <b>{money(total("drN"))}</b>
            </span>
            <span>
              Credit <b>{money(total("crN"))}</b>
            </span>
          </div>
          <SDLDataTable
            data={shown}
            columns={columns}
            dataKey="id"
            rows={50}
            removableSort
            tableStyle={{ minWidth: "860px" }}
            emptyMessage={q ? "No balance matches the search." : `No opening balances for ${view.context?.year || "this year"} yet.`}
          />
        </div>
      </div>
      {editing && (
        <GlForm
          view={view}
          row={editing === "new" ? null : editing}
          onSaved={(saved) => {
            setView((p) => ({ ...p, ...saved }));
            setEditing(null);
          }}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  );
};

/*
 * EPP > Accounts > Op. Balance > GL Balance (old gl_balances.php): each account and cost centre's
 * opening debit / credit at the site for the EPP year chosen. Add one, or change one from the
 * list; the year's total moves with it.
 */
const EppGlBalance = ({ entry }) => {
  const version = useEppContextVersion();
  return <GlBody key={version} entry={entry} />;
};

export default EppGlBalance;
