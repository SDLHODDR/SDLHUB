import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import PrintButton from "../../../../../shared/components/buttons/PrintButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppHeaderControls from "../../../components/common/EppHeaderControls";
import EppYearTable from "../../../components/common/EppYearTable";
import TickBox from "../../../components/common/EppTickBox";
import { listTicks, tickColumn, tickRows } from "../../../components/common/eppTickColumn";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import PurchaseMonthList from "../../purchase/PurchaseMonthList";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import { claimAction, getClaim, getClaimOptions, printClaim } from "../../../services/eppClaimService";
import ClaimLineModal from "./ClaimLineModal";
import ClaimAddItemModal from "./ClaimAddItemModal";
import ClaimInfoModal from "./ClaimInfoModal";
import { claimBadge, money, monthText } from "./claimUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "./claims.css";

const ro = { disabled: true };
const statusCell = (r) => <Badge text={r.statusText} className={claimBadge(r.status)} />;
const LIST_COLUMNS = [
  { field: "date", header: "Date", sortable: true, body: (r) => formatDashDate(r.date), style: { width: "115px" } },
  { field: "type", header: "Type", sortable: true, style: { width: "150px" } },
  { field: "customer", header: "Customer", sortable: true },
  { field: "net", header: "Amount", style: { width: "110px" }, className: "text-end", alignHeader: "right" },
  { field: "statusText", header: "Status", sortable: true, body: statusCell, style: { width: "170px" } },
];

const receiptOf = (c) => ({
  receivedOn: c?.receivedOn || "",
  lrNo: c?.lrNo || "",
  lrDate: c?.lrDate || "",
  articles: c?.articles || "",
  transporter: c?.transporter || "",
});

const infoOf = (c) => ({
  claimNo: c.claimNo,
  date: c.date,
  customer: c.customer,
  type: c.typeText,
  site: c.siteText,
  claimBy: c.claimBy,
  authorizedBy: c.authorizedBy,
  net: money(c.net),
  remarks: c.remarks,
  mgrRemarks: c.mgrRemarks,
  receivedOn: c.receivedOn,
  creditNotes: c.creditNotes,
});

/*
 * Sales > Transaction > Claims (old claims.php). A customer's stock claim from TeamSDL, through its tasks:
 *   HO Approval (release to a store employee / reject) -> Item Verification (store: items, receipt, send) -> Store
 *   Confirmation (confirm / reject back) -> HO Confirmation (delete items, full settlement, confirm) -> Credit Note
 *   (accounts: credit note no., close).
 * From the menu a claim is only viewed.
 * expired: Sales > Transaction > Claims - Expired (old claims_exp.php): closed claims with Expired items; only those items
 * show, and are edited (they stay Expired; the claim's total isn't changed).
 */
const EppClaims = ({ entry, task, onTaskChange, expired = false }) => {
  const taskMode = Boolean(task) && !expired;
  const [data, setData] = useState(null);
  const [view, setView] = useState("form");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [ticked, setTicked] = useState([]);
  const [editLine, setEditLine] = useState(null);
  const [adding, setAdding] = useState(false);
  const [info, setInfo] = useState(""); // "docs" | "log"
  const [receipt, setReceipt] = useState(receiptOf(null));
  const [receiptErrors, setReceiptErrors] = useState({});
  const [release, setRelease] = useState({ storeEmp: "" });
  const [crn, setCrn] = useState({ creditNotes: [] });
  const [stepErrors, setStepErrors] = useState({});
  const [printing, setPrinting] = useState(""); // the print being made
  const seq = useRef(0);

  const show = (res) => {
    setData((prev) => ({ ...(prev || {}), ...res }));
    setReceipt(receiptOf(res.claim));
    setReceiptErrors({});
    setTicked([]);
  };

  // The request; `mine` is its turn (a later one wins).
  const request = (params, mine) =>
    getClaim(expired ? { ...params, expired: true } : params)
      .then((res) => {
        if (mine !== seq.current) return;
        const d = ok(res, "Unable to load the claim.");
        setData(d);
        setReceipt(receiptOf(d.claim));
        setReceiptErrors({});
        setStepErrors({});
        setRelease({ storeEmp: "" });
        setCrn({ creditNotes: [] });
        setTicked([]);
        setView("form");
      })
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "Claims", fallback: "Unable to load the claim." });
        setData((prev) => prev || { failed: true, list: [], claim: null, lines: [] });
      })
      .finally(() => mine === seq.current && setLoading(false));

  const fetchClaim = (params) => {
    setLoading(true);
    request(params, ++seq.current);
  };

  useEffect(() => {
    request(taskMode ? { task: task.id } : {}, ++seq.current);
    // request only reads expired / the task, which are the deps
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskMode, task?.id, expired]);

  const run = async (action, extra = {}, confirm = null) => {
    if (confirm) {
      const yes = await confirmAction(confirm[0], confirm[1]);
      if (!yes) return;
    }
    setBusy(true);
    try {
      const res = await claimAction(action, task.id, extra);
      notifySuccess(res.message);
      show(ok(res, "Unable to save."));
    } catch (error) {
      const fe = fieldErrors(error);
      if (action === "receipt" && Object.keys(fe).length) setReceiptErrors(fe);
      else handleError(error, { context: "Claims", fallback: "Unable to save." });
    } finally {
      setBusy(false);
    }
  };

  if (data === null) return <SDLPageLoader />;

  const claim = data.claim;
  const step = data.step || null;
  const lines = data.lines || [];
  const markable = step && (step.canMark || step.canDelete);
  const canTick = (l) => (step?.canDelete ? l.status !== "S" : true);
  const ticks = listTicks({ rows: lines, ticked, setTicked, keyOf: (l) => l.id, canTick });
  // PrimeReact redraws a cell only when its row's data changes: ticks and busy go into the rows.
  const rows = tickRows(lines, ticked, (l) => l.id, { busy, canEdit: Boolean(step?.canEditLines) });

  // The items by site (the old page's site rows), each site with the total of its Not Salable items.
  const bySite = [...rows].sort((a, b) => (a.site || "").localeCompare(b.site || ""));
  const siteTotal = (site) =>
    lines.filter((l) => l.site === site && l.status === "N").reduce((t, l) => t + Number(l.net || 0), 0);
  const itemClass = (l) =>
    ["D", "S"].includes(l.status)
      ? "text-decoration-line-through"
      : l.status === "X"
        ? "text-decoration-underline"
        : "";
  const num = (field, header, width) => ({
    field,
    header,
    style: { width },
    className: "text-end",
    alignHeader: "right",
  });

  const columns = [
    markable
      ? tickColumn({
          ...ticks,
          allDisabled: ticks.allDisabled || busy,
          rowDisabled: (r) => r.busy,
          after: (_r, o) => o.rowIndex + 1,
          columnClassName: "",
          style: { width: "54px" },
        })
      : { header: "No", body: (_r, o) => o.rowIndex + 1, style: { width: "34px" }, className: "text-center" },
    { field: "invoice", header: "Invoice No", style: { width: "78px" }, body: (l) => l.invoice || "-" },
    { field: "itemCode", header: "Item Code", style: { width: "62px" }, className: "epp-clm-wide" },
    {
      header: "Description",
      body: (l) => (
        <span
          className={`${itemClass(l)}${!l.siteItem ? " text-danger" : ""}`}
          title={[l.itemCode, l.statusText, l.taxEnv && `Tax Env ${l.taxEnv}`, !l.siteItem && `Item not at ${l.site}`]
            .filter(Boolean)
            .join(" · ")}
        >
          {l.descr || "-"}
        </span>
      ),
    },
    { field: "lot", header: "Lot No", style: { width: "70px" }, body: (l) => l.lot || "-" },
    { header: "Mfg Date", style: { width: "60px" }, body: (l) => monthText(l.mfg) || "-" },
    {
      header: "Exp Date",
      style: { width: "60px" },
      body: (l) => (
        <span className={`epp-clm-exp-${l.expiry}`} title={l.expSaved ? undefined : "From the stock / shelf life"}>
          {monthText(l.exp) || "-"}
        </span>
      ),
    },
    {
      ...num("mrp", "MRP", "52px"),
      body: (l) => (
        <span
          className={l.mrpDiffers ? "text-danger fw-semibold" : ""}
          title={l.listMrp ? `MRP list: ${l.listMrp}` : undefined}
        >
          {l.mrp || "-"}
        </span>
      ),
    },
    { ...num("rate", "Rate", "52px"), body: (l) => l.rate || "-" },
    num("qty", "Qty", "40px"),
    { field: "scheme", header: "Scheme", style: { width: "62px" }, body: (l) => l.scheme || "-" },
    num("schemeDisc", "Scheme Discount", "58px"),
    {
      field: "taxEnv",
      header: "Tax Env",
      style: { width: "50px" },
      className: "epp-clm-wide",
      body: (l) => l.taxEnv || "-",
    },
    num("taxAmt", "Tax Amount", "56px"),
    { ...num("net", "Total Amount", "66px"), className: "text-end fw-semibold" },
    ...(step?.canEditLines
      ? [
          {
            header: "Edit",
            style: { width: "44px" },
            className: "text-center",
            body: (l) => (
              <EditButton ariaLabel={`Edit ${l.itemCode}`} disabled={l.busy} onClick={() => setEditLine(l)} />
            ),
          },
        ]
      : []),
  ];

  // What Release / Close Task send with the decision (null: not filled in, nothing sent).
  const getExtra = () => {
    if (step?.step === "N") {
      if (!release.storeEmp) {
        setStepErrors({ storeEmp: "Please select who verifies the material." });
        return null;
      }
      return { storeEmp: release.storeEmp };
    }
    if (step?.step === "C") {
      if (!crn.creditNotes.length) {
        setStepErrors({ creditNotes: "Please select the credit note(s)." });
        return null;
      }
      return { creditNotes: crn.creditNotes };
    }
    return undefined;
  };

  const print = async (kind) => {
    setPrinting(kind);
    try {
      await printClaim(kind, taskMode ? { task: task.id } : { id: claim.id, expired });
    } catch (error) {
      handleError(error, { context: "Claims", fallback: "Unable to print." });
    } finally {
      setPrinting("");
    }
  };

  const pageTitle = taskMode ? task.name || "Claims" : entry?.screen.name || (expired ? "Claims - Expired" : "Claims");
  const meta = claim ? <Badge text={claim.statusText} className={claimBadge(claim.status)} /> : null;
  const note = claim?.docPending ? "Pending for document upload" : "";
  const tickedCount = ticked.length;
  const tickedNames = `${tickedCount} item(s)`;

  return (
    <>
      <EppPageHeader title={pageTitle} meta={meta} note={note} noteIcon="ti-alert-triangle">
        {!taskMode && (
          <EppHeaderControls
            month={
              expired
                ? null
                : {
                    open: view === "month",
                    onToggle: () => setView((v) => (v === "month" ? "form" : "month")),
                    disabled: data.failed || loading,
                    label: "Claims by month",
                  }
            }
            picker={{
              value: claim?.id || "",
              options: data.list || [],
              onChange: (next) => next && next !== claim?.id && fetchClaim({ id: next }),
              placeholder: `Claims (${(data.list || []).length})`,
              isClearable: false,
              isDisabled: data.failed || loading,
            }}
            table={{
              view: view === "list" ? "table" : "form",
              onToggle: () => setView((v) => (v === "list" ? "form" : "list")),
              disabled: data.failed || loading,
            }}
          />
        )}
      </EppPageHeader>

      {taskMode && (
        <EppTaskApproval
          task={task}
          closeOnly={Boolean(step) && !step.canReject}
          actionLabel={step?.action || ""}
          askRemarks
          getExtra={getExtra}
          onDecided={(next) => {
            onTaskChange?.(next);
            fetchClaim({ task: task.id });
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          {loading ? (
            <SDLPageLoader />
          ) : view === "month" ? (
            <PurchaseMonthList
              onOpen={(r) => fetchClaim({ id: r.id })}
              viewOnly={() => true}
              fetchMonth={(month) => getClaimOptions("month", { month })}
              columns={[
                {
                  field: "claimNo",
                  header: "Claim No",
                  sortable: true,
                  style: { width: "150px" },
                  className: "fw-semibold",
                },
                ...LIST_COLUMNS,
              ]}
              dataKey="id"
              noun="claim(s)"
              emptyMessage="No claims in this month."
            />
          ) : view === "list" ? (
            <EppYearTable
              load={() => getClaimOptions("all", expired ? { expired: 1 } : {})}
              codeOf={(r) => r.claimNo}
              columns={[
                {
                  field: "code",
                  header: "Claim No",
                  sortable: true,
                  style: { width: "150px" },
                  className: "fw-semibold",
                },
                ...LIST_COLUMNS,
                ...(expired
                  ? [
                      {
                        field: "expAmt",
                        header: "Expired Amount",
                        style: { width: "130px" },
                        className: "text-end",
                        alignHeader: "right",
                      },
                    ]
                  : []),
              ]}
              onOpen={(_code, r) => fetchClaim({ id: r.id })}
              view={() => true}
              context={expired ? "Claims - Expired" : "Claims"}
              what={expired ? "the claims with expired items" : "the claims"}
            />
          ) : !claim ? (
            <div className="text-muted text-center py-5">
              {taskMode ? "This claim couldn't be loaded." : "Choose a claim from the list above to view it."}
            </div>
          ) : (
            <>
              <VendorGrid
                fields={[
                  ["claimNo", "Claim No", "text", null, false, "col-lg-3 col-md-4", ro],
                  ["date", "Date", "date", null, false, "col-lg-3 col-md-4", ro],
                  ["customer", "Party Name", "text", null, false, "col-lg-6 col-md-4", ro],
                  ["claimBy", "Claim By", "text", null, false, "col-lg-3 col-md-4", ro],
                  ["authorizedBy", "Authorized By", "text", null, false, "col-lg-3 col-md-4", ro],
                  ["type", "Claim Type", "text", null, false, "col-lg-3 col-md-4", ro],
                  ["site", "Claim Site To", "text", null, false, "col-lg-3 col-md-4", ro],
                  ["remarks", "Remarks", "text", null, false, "col-lg-9 col-md-8", ro],
                  ["net", "Claim Amount", "text", null, false, "col-lg-3 col-md-4", ro],
                  ...(expired
                    ? [["expAmt", "Expired Claim Amount", "text", null, false, "col-lg-3 col-md-4", ro]]
                    : []),
                  ["mgrRemarks", "Manager Remarks", "text", null, false, "col-lg-9 col-md-8", ro],
                  ...(["P", "Y", "C"].includes(claim.status)
                    ? [["receivedOn", "Item Received On", "date", null, false, "col-lg-3 col-md-4", ro]]
                    : []),
                  ...(claim.creditNotes
                    ? [["creditNotes", "Credit Note No", "text", null, false, "col-lg-6 col-md-8", ro]]
                    : []),
                ]}
                values={{ ...infoOf(claim), expAmt: money(data.expAmt) }}
                setField={() => {}}
                errors={{}}
                disabled
                idPrefix="epp-clm"
              />
              <div className="epp-clm-links">
                <button type="button" className="btn btn-link p-0" onClick={() => setInfo("docs")}>
                  <i className="ti ti-paperclip me-1" />
                  Documents ({claim.docs})
                </button>
                <button type="button" className="btn btn-link p-0" onClick={() => setInfo("log")}>
                  <i className="ti ti-history me-1" />
                  Log
                </button>
              </div>

              {step?.step === "N" && (
                <div className="epp-clm-step">
                  <VendorGrid
                    fields={[
                      ["storeEmp", "Material verification by", "select", data.storeEmps || [], true, "col-md-5"],
                    ]}
                    values={release}
                    setField={(name, value) => {
                      setRelease({ [name]: value });
                      setStepErrors({});
                    }}
                    errors={stepErrors}
                    idPrefix="epp-clm-rel"
                  />
                  <div className="form-text">Release sends the claim to this store employee for item verification.</div>
                </div>
              )}

              <div className="epp-clm-items-head">
                <h6 className="mb-0">
                  {expired ? "Expired Items" : "Items"} ({lines.length})
                </h6>
                {step?.canAddItem && (
                  <button
                    type="button"
                    className="btn btn-outline-primary btn-sm"
                    onClick={() => setAdding(true)}
                    disabled={busy}
                  >
                    <i className="ti ti-plus me-1" />
                    Add Item
                  </button>
                )}
              </div>
              <SDLDataTable
                data={bySite}
                columns={columns}
                dataKey="id"
                className="epp-clm-table"
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                emptyMessage="This claim has no items."
                rowGroupMode="subheader"
                groupRowsBy="site"
                rowGroupHeaderTemplate={(l) => (
                  <div className="epp-clm-site-row">
                    <b>{l.site || "No site"}</b>
                    <b>{money(siteTotal(l.site))}</b>
                  </div>
                )}
              />

              {lines.length > 0 && !expired && (
                <div className="epp-clm-totals">
                  <span>
                    Expiry +6M <b>{money(data.totals?.near)}</b>
                  </span>
                  <span>
                    Expired <b>{money(data.totals?.expired)}</b>
                  </span>
                  <span>
                    Non Salable <b>{money(data.totals?.salable)}</b>
                  </span>
                  <span>
                    Removed / Deleted <b>{money(data.totals?.deleted)}</b>
                  </span>
                </div>
              )}

              {markable && (
                <div className="epp-clm-mark">
                  {step.canMark && (
                    <>
                      <button
                        type="button"
                        className="btn btn-danger"
                        disabled={busy || !tickedCount}
                        onClick={() =>
                          run("mark", { ids: ticked, status: "D" }, [
                            "Remove the ticked items?",
                            `${tickedNames} will be removed from the claim.`,
                          ])
                        }
                      >
                        Remove Item
                      </button>
                      <button
                        type="button"
                        className="btn btn-dark"
                        disabled={busy || !tickedCount}
                        onClick={() =>
                          run("mark", { ids: ticked, status: "X" }, [
                            "Mark the ticked items expired?",
                            `${tickedNames} will be marked Expired.`,
                          ])
                        }
                      >
                        Expired Item
                      </button>
                    </>
                  )}
                  {step.canDelete && (
                    <button
                      type="button"
                      className="btn btn-danger"
                      disabled={busy || !tickedCount}
                      onClick={() =>
                        run("delete", { ids: ticked }, [
                          "Delete the ticked items?",
                          `${tickedNames} will be deleted from the claim.`,
                        ])
                      }
                    >
                      Delete Item
                    </button>
                  )}
                  <span className="text-muted small">{tickedCount ? `${tickedCount} ticked` : "Tick items first"}</span>
                </div>
              )}

              {step?.canSettle && (
                <div className="epp-clm-step">
                  <TickBox
                    id="epp-clm-full"
                    checked={claim.fullSettlement}
                    disabled={busy}
                    onChange={(on) =>
                      run(
                        "settle",
                        { full: on },
                        on ? ["Full settlement?", "Removed and deleted items will count in the claim again."] : null,
                      )
                    }
                  />
                  <label className="ms-2" htmlFor="epp-clm-full">
                    Full Settlement
                  </label>
                </div>
              )}

              {step?.canReceipt && (
                <form
                  className="epp-clm-step"
                  onSubmit={(event) => {
                    event.preventDefault();
                    run("receipt", receipt);
                  }}
                >
                  <h6>Receipt</h6>
                  <VendorGrid
                    fields={[
                      ["receivedOn", "Material Received Date", "date", null, false, "col-lg-3 col-md-4"],
                      ["lrNo", "LR No", "text", null, false, "col-lg-3 col-md-4"],
                      ["lrDate", "LR Date", "date", null, false, "col-lg-3 col-md-4"],
                      ["articles", "Number of Articles", "number", null, false, "col-lg-3 col-md-4"],
                      ["transporter", "Transporter", "select", data.transporters || [], false, "col-lg-6 col-md-8"],
                    ]}
                    values={receipt}
                    setField={(name, value) => {
                      setReceipt((p) => ({ ...p, [name]: name === "articles" ? value.replace(/[^\d]/g, "") : value }));
                      setReceiptErrors((p) => ({ ...p, [name]: "" }));
                    }}
                    errors={receiptErrors}
                    disabled={busy}
                    sizes={{ lrNo: 50 }}
                    idPrefix="epp-clm-rcp"
                  />
                  <div className="epp-vnd-form-actions">
                    <SaveButton type="submit" isSubmitting={busy}>
                      Save Receipt
                    </SaveButton>
                  </div>
                </form>
              )}

              {step?.step === "C" && (
                <div className="epp-clm-step">
                  <VendorGrid
                    fields={[["creditNotes", "Credit Note No", "multi", data.creditNotes || [], true, "col-md-6"]]}
                    values={crn}
                    setField={(name, value) => {
                      setCrn({ [name]: value });
                      setStepErrors({});
                    }}
                    errors={stepErrors}
                    idPrefix="epp-clm-crn"
                  />
                  <div className="form-text">Close Task saves the credit note(s) issued for this claim.</div>
                </div>
              )}

              <div className="epp-vnd-form-actions">
                {[
                  ["claim", "Print"],
                  ["summary", "Summary"],
                  ["destruction", "Destruction"],
                ]
                  .filter(([kind]) => !expired || kind !== "destruction")
                  .map(([kind, text]) => (
                    <PrintButton
                      key={kind}
                      busy={printing === kind}
                      disabled={Boolean(printing) || busy}
                      onClick={() => print(kind)}
                    >
                      {text}
                    </PrintButton>
                  ))}
                {!taskMode && (
                  <CancelButton onClick={() => setData((d) => ({ ...d, claim: null, lines: [], step: null }))} />
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {editLine && (
        <ClaimLineModal
          claim={claim}
          line={editLine}
          task={task}
          expired={expired}
          onClose={() => setEditLine(null)}
          onSaved={(res) => {
            setEditLine(null);
            show(res);
          }}
        />
      )}
      {adding && (
        <ClaimAddItemModal
          claim={claim}
          task={task}
          onClose={() => setAdding(false)}
          onSaved={(res) => {
            setAdding(false);
            show(res);
          }}
        />
      )}
      {info && claim && (
        <ClaimInfoModal
          kind={info}
          claim={claim}
          task={taskMode ? task : null}
          expired={expired}
          onClose={() => setInfo("")}
        />
      )}
    </>
  );
};

export default EppClaims;
