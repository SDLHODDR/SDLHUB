import { useEffect, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLSearch from "../../../../../shared/components/datatable/SDLSearch";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import EppModal from "../../../components/common/EppModal";
import EppAddButton from "../../../components/common/EppAddButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { getAcctCtrl, saveAcctCtrl } from "../../../services/eppAcctSetupService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "./SetupHeader";
import { codeText, pickable, useEppContextVersion } from "./setupUtils";
import "../accounts.css";

const TITLES = { pay: "IBCA Payment", rcp: "IBCA Receipt", fund: "Fund Transfer" };
const FIELDS = ["SITE_CODE_FROM", "SITE_CODE_TO", "ACCT_CODE_RCP", "CCTR_CODE_RCP", "ACCT_CODE_PAY", "CCTR_CODE_PAY"];
const ROW_KEY = {
  SITE_CODE_FROM: "siteFrom",
  SITE_CODE_TO: "siteTo",
  ACCT_CODE_RCP: "acctRcp",
  CCTR_CODE_RCP: "cctrRcp",
  ACCT_CODE_PAY: "acctPay",
  CCTR_CODE_PAY: "cctrPay",
};

/** Add / change one site pair. `row` null = new. */
const CtrlModal = ({ kind, row, options, onClose, onSaved }) => {
  const [f, bindForm] = useCoaForm(
    Object.fromEntries(FIELDS.map((name) => [name, row ? row[ROW_KEY[name]] : ""])),
    (v) => ({
      ...requireFields(v, {
        SITE_CODE_FROM: "Please select the site from.",
        SITE_CODE_TO: "Please select the site to.",
        ACCT_CODE_RCP: "Please select the receipt account.",
        CCTR_CODE_RCP: "Please select the receipt cost center.",
        ACCT_CODE_PAY: "Please select the payment account.",
        CCTR_CODE_PAY: "Please select the payment cost center.",
      }),
      ...(v.SITE_CODE_FROM && v.SITE_CODE_FROM === v.SITE_CODE_TO ? { SITE_CODE_TO: "Site to must be another site." } : {}),
    }),
    `Save ${TITLES[kind]}`,
  );
  const v = f.values;
  const submit = () => f.save((values) => saveAcctCtrl(kind, row?.id || "", values), onSaved);

  return (
    <EppModal
      title={row ? `Change ${row.siteFrom} → ${row.siteTo}` : "Add Site Pair"}
      subtitle={TITLES[kind]}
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
          idPrefix={`epp-ctrl-${kind}`}
          fields={[
            ["SITE_CODE_FROM", "Site From", "select", options.sites, true, "col-sm-6"],
            ["SITE_CODE_TO", "Site To", "select", options.sites, true, "col-sm-6"],
            ["ACCT_CODE_RCP", "Account Code Receipt", "select", pickable(options.accounts, v.ACCT_CODE_RCP), true, "col-sm-6"],
            ["CCTR_CODE_RCP", "Cost Center Receipt", "select", pickable(options.cctrs, v.CCTR_CODE_RCP), true, "col-sm-6"],
            ["ACCT_CODE_PAY", "Account Code Payment", "select", pickable(options.accounts, v.ACCT_CODE_PAY), true, "col-sm-6"],
            ["CCTR_CODE_PAY", "Cost Center Payment", "select", pickable(options.cctrs, v.CCTR_CODE_PAY), true, "col-sm-6"],
          ]}
          values={v}
          setField={f.setField}
          errors={f.errors}
          disabled={f.saving}
        />
      </div>
    </EppModal>
  );
};

/*
 * EPP > Accounts > Transaction Setup > IBCA Payment / IBCA Receipt / Fund Transfer (old
 * ibca_pay_ctrl.php, ibca_rcp_ctrl.php, fund_transfer_ctrl.php): for each pair of sites of the
 * chosen site's company, the receipt and payment accounts and cost centres of the inter-branch
 * postings. Rows are added and changed (not deleted, as before).
 */
const EppAcctCtrl = ({ entry, kind }) => {
  const version = useEppContextVersion();
  const [data, setData] = useState({ version: -1, value: null }); // { company, rows, options }
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null); // { row } (row null = new)

  useEffect(() => {
    let active = true;
    getAcctCtrl(kind)
      .then((res) => active && setData({ version, value: ok(res, "Unable to load the setup.") }))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: TITLES[kind], fallback: "Unable to load the setup." });
        setData({ version, value: { company: "", rows: [], options: {}, failed: true } });
      });
    return () => {
      active = false;
    };
  }, [kind, version]);

  if (data.version !== version || !data.value) return <SDLPageLoader />;
  const { company, rows, options, failed } = data.value;

  const q = search.trim().toLowerCase();
  const shown = q
    ? rows.filter((r) =>
        [r.siteFrom, r.siteTo, r.acctRcp, r.acctRcpDescr, r.cctrRcp, r.cctrRcpDescr, r.acctPay, r.acctPayDescr, r.cctrPay, r.cctrPayDescr]
          .join(" ")
          .toLowerCase()
          .includes(q),
      )
    : rows;

  const columns = [
    { field: "siteFrom", header: "Site From", sortable: true, style: { width: "100px" } },
    { field: "siteTo", header: "Site To", sortable: true, style: { width: "100px" } },
    { field: "acctRcp", header: "Account Code Receipt", sortable: true, body: (r) => codeText(r.acctRcp, r.acctRcpDescr) },
    { field: "cctrRcp", header: "Cost Center Receipt", sortable: true, body: (r) => codeText(r.cctrRcp, r.cctrRcpDescr) },
    { field: "acctPay", header: "Account Code Payment", sortable: true, body: (r) => codeText(r.acctPay, r.acctPayDescr) },
    { field: "cctrPay", header: "Cost Center Payment", sortable: true, body: (r) => codeText(r.cctrPay, r.cctrPayDescr) },
    {
      header: "Action",
      style: { width: "90px" },
      body: (r) => (
        <SDLActionButtons row={r} actions={[{ key: "edit", label: "Change this row", onClick: (row) => setModal({ row }) }]} />
      ),
    },
  ];

  return (
    <>
      <SetupHeader entry={entry} title={TITLES[kind]} />
      <div className="card">
        <div className="card-body">
          <div className="epp-ts-toolbar">
            <h5 className="mb-0">
              Site Pairs ({rows.length})
              {company && <span className="text-muted fw-normal ms-2">Company {company}</span>}
            </h5>
            <div className="epp-ts-toolbar-actions">
              <SDLSearch value={search} onChange={setSearch} placeholder="Search site, account..." className="mb-0" />
              <EppAddButton onClick={() => setModal({ row: null })} disabled={failed} />
            </div>
          </div>
          <SDLDataTable
            data={shown}
            columns={columns}
            dataKey="id"
            tableStyle={{ minWidth: "1000px" }}
            emptyMessage={q ? "No rows match the search." : "No site pairs are set up for this company yet."}
          />
        </div>
      </div>
      {modal && (
        <CtrlModal
          kind={kind}
          row={modal.row}
          options={options}
          onClose={() => setModal(null)}
          onSaved={(saved) => {
            setData((prev) => ({ ...prev, value: { ...prev.value, ...saved } }));
            setModal(null);
          }}
        />
      )}
    </>
  );
};

export default EppAcctCtrl;
