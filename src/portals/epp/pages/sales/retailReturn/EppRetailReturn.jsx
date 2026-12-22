import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import EppPageHeader from "../../../components/common/EppPageHeader";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import { findRetailInvoices, getRetailReturn, returnRetailInvoice } from "../../../services/eppRetailReturnService";
import { srBadge } from "../saleReturn/srUtils";
import { RrListView, RrTableView } from "./RrViews";
import { amountInWords } from "./rrUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "./retailReturn.css";

const num = { className: "text-end", alignHeader: "right" };

const columns = [
  { field: "lotNo", header: "Batch", style: { width: "120px" } },
  {
    header: "Name Of The Product",
    body: (l) => (
      <div className="epp-rr-prod">
        {l.descr || l.itemCode}
        {l.free && <Badge text="Free" className="bg-info ms-2" />}
        <small>{l.itemCode}</small>
      </div>
    ),
  },
  { header: "MRP", body: (l) => money(l.mrp), style: { width: "100px" }, ...num },
  { header: "Rate", body: (l) => money(l.rate), style: { width: "100px" }, ...num },
  { field: "qty", header: "Qty", style: { width: "80px" }, ...num },
  { header: "Scheme Discount", body: (l) => money(l.scheme), style: { width: "120px" }, ...num },
  { header: "Amount", body: (l) => money(l.amount), style: { width: "120px" }, ...num },
];

const Kv = ({ label, children }) => (
  <div className="epp-rr-kv">
    <span>{label}</span>
    <b>{children}</b>
  </div>
);

/*
 * Sales > Transaction > Sale Return (Retail Sales) (old so_return_retail.php). A retail invoice (made by Retail Sales)
 * is shown as the old page did; Return takes the whole invoice back and authorizes it at once: stock back into bin
 * CAYURVED, the credit note (its own "so_cr_note" task) and the S-RET posting. No task of its own.
 */
const EppRetailReturn = ({ entry }) => {
  const [data, setData] = useState(null);
  const [view, setView] = useState("form");
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const [found, setFound] = useState(null); // the picker's search results (null: the latest invoices)
  const [finding, setFinding] = useState(false);
  const findSeq = useRef(0);
  const findTimer = useRef(null);

  // The picker searches the server as you type (there are tens of thousands of retail invoices).
  const find = (text) => {
    clearTimeout(findTimer.current);
    const q = text.trim();
    const mine = ++findSeq.current;
    if (q.length < 2) {
      setFound(null);
      setFinding(false);
      return;
    }
    setFinding(true);
    findTimer.current = setTimeout(async () => {
      try {
        const res = ok(await findRetailInvoices(q), "Unable to search the invoices.");
        if (mine === findSeq.current) setFound(res);
      } catch (error) {
        if (mine === findSeq.current && !error?.cancelled) {
          handleError(error, { context: "Sale Return (Retail Sales)", fallback: "Unable to search the invoices." });
        }
      } finally {
        if (mine === findSeq.current) setFinding(false);
      }
    }, 350);
  };

  useEffect(() => () => clearTimeout(findTimer.current), []);

  const failedData = { failed: true, invoices: [], inv: null };

  const load = async (inv = "") => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getRetailReturn(inv), "Unable to load the invoice.");
      if (mine !== seq.current) return;
      // The picker list is read once (it goes back to 2022); an invoice opened from the lists is added to it.
      setData((prev) => {
        const list = prev?.invoices || [];
        const id = res.inv?.invoiceId;
        return {
          ...res,
          pending: prev?.pending ?? null,
          invoices: id && !list.some((o) => o.value === id) ? [{ value: id, label: id }, ...list] : list,
        };
      });
      setView("form");
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, { context: "Sale Return (Retail Sales)", fallback: "Unable to load the invoice." });
      setData((prev) => prev || failedData);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  useEffect(() => {
    const mine = ++seq.current;
    getRetailReturn("", true)
      .then((res) => mine === seq.current && setData(ok(res, "Unable to load the page.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: "Sale Return (Retail Sales)", fallback: "Unable to load the page." });
        setData(failedData);
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const startNew = () => {
    seq.current++;
    // An invoice already returned (opened from the lists, or just returned) leaves the picker.
    setData((d) => ({
      ...d,
      inv: null,
      invoices: d.inv?.ret ? (d.invoices || []).filter((o) => o.value !== d.inv.invoiceId) : d.invoices,
    }));
  };

  const doReturn = async () => {
    const inv = data?.inv;
    if (!inv) return;
    const yes = await confirmAction(
      "Return this invoice?",
      `Every line of invoice ${inv.invoiceId} comes back into stock (bin CAYURVED) and its credit note goes for approval. This can't be undone.`,
    );
    if (!yes) return;
    setBusy(true);
    try {
      const res = await returnRetailInvoice(inv.invoiceId);
      const d = ok(res, "Unable to return the invoice.");
      notifySuccess(res?.message || `Sale return ${d.id} made.`);
      setData((prev) => ({ ...prev, inv: d.inv || prev.inv, pending: Math.max((prev.pending || 1) - 1, 0) }));
    } catch (error) {
      handleError(error, { context: "Sale Return (Retail Sales)", fallback: "Unable to return the invoice." });
    } finally {
      setBusy(false);
    }
  };

  const pageTitle = entry?.screen.name || "Sale Return (Retail Sales)";
  if (data === null) return <SDLPageLoader />;

  const inv = data.inv;
  const ret = inv?.ret || null;
  const pending = data.pending ?? (data.invoices || []).length;
  const latest = data.invoices || [];
  const pickerOptions =
    found && inv && !found.some((o) => o.value === inv.invoiceId)
      ? [...latest.filter((o) => o.value === inv.invoiceId), ...found]
      : found || latest;
  const pick = (next, opt) => {
    if (!next || next === inv?.invoiceId) return;
    // Keep the chosen invoice (maybe from a search) in the list so the picker shows its label.
    if (opt && !latest.some((o) => o.value === next)) {
      setData((d) => ({ ...d, invoices: [{ value: opt.value, label: opt.label }, ...(d.invoices || [])] }));
    }
    setFound(null);
    load(next);
  };

  return (
    <>
      <EppPageHeader title={pageTitle}>
        <div className="epp-mst-actions epp-vnd-actions">
          <button
            type="button"
            className={`btn ${view === "month" ? "btn-secondary" : "btn-primary"} epp-ct-view-btn`}
            onClick={() => setView((v) => (v === "month" ? "form" : "month"))}
            disabled={data.failed || loading}
            title={view === "month" ? "Back to the form" : "Retail sale returns by month"}
            aria-label={view === "month" ? "Back to the form" : "Retail sale returns by month"}
          >
            <i className={view === "month" ? "fas fa-edit" : "ti ti-list"} />
          </button>
          <div className="epp-enq-picker">
            <SDLReactSelect
              value={inv?.invoiceId || ""}
              options={pickerOptions}
              onChange={pick}
              onFilterChange={find}
              isLoading={finding}
              placeholder={`Search Invoices (${Math.max(pending, 0).toLocaleString("en-IN")})`}
              isClearable={false}
              isDisabled={data.failed || loading || busy}
            />
          </div>
          <EppViewToggle
            view={view === "list" ? "table" : "form"}
            onToggle={() => setView((v) => (v === "list" ? "form" : "list"))}
            disabled={data.failed || loading}
          />
        </div>
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {loading ? (
            <SDLPageLoader />
          ) : busy ? (
            <div className="py-4 text-center">
              <SDLPageLoader />
              <div className="text-muted mt-2">Returning the invoice: stock, credit note and postings...</div>
            </div>
          ) : view === "month" ? (
            <RrListView onOpen={(id) => id && load(id)} />
          ) : view === "list" ? (
            <RrTableView onOpen={(id) => id && load(id)} />
          ) : !inv ? (
            <div className="epp-rr-empty">
              Choose a retail invoice to return. Only invoices made by Retail Sales and not yet returned are listed.
            </div>
          ) : (
            <>
              {ret && (
                <div className="epp-enq-info epp-rr-info">
                  <span>
                    Return No <b>{ret.id}</b>
                  </span>
                  {ret.tranDate && (
                    <span>
                      Date <b>{formatDashDate(ret.tranDate)}</b>
                    </span>
                  )}
                  {ret.statusText && <Badge text={ret.statusText} className={srBadge(ret.status)} />}
                  {ret.crNo && (
                    <span>
                      Credit Note <b className={ret.crConfirmed ? "" : "text-danger"}>{ret.crNo}</b>
                      {!ret.crConfirmed && <span className="text-muted small"> (not authorized yet)</span>}
                    </span>
                  )}
                </div>
              )}

              <div className="epp-rr-parties">
                <div>
                  <Kv label="Online Order No :">
                    {inv.online.tranNo}
                    {inv.online.more > 0 && ` (+${inv.online.more} more)`}
                    {inv.online.date && ` (${formatDashDate(inv.online.date)})`}
                  </Kv>
                  <Kv label="Invoice No :">
                    {inv.invoiceId} ({formatDashDate(inv.invDate)})
                  </Kv>
                  <h6>Details of Receiver | Bill To</h6>
                  <div className="epp-rr-addr">
                    <div>{inv.billTo.name}</div>
                    {inv.billTo.lines.map((l, i) => (
                      <div key={i}>{l}</div>
                    ))}
                    <div>
                      State : {inv.billTo.gstState || "-"}
                      {inv.billTo.gstCode && `, State Code : ${inv.billTo.gstCode}`}
                    </div>
                    <div>
                      GSTIN : {inv.billTo.gstNo || "-"}, PAN No. : {inv.billTo.panNo || "-"}
                    </div>
                  </div>
                </div>
                <div>
                  <Kv label="Online Order Date :">{inv.online.date ? formatDashDate(inv.online.date) : "-"}</Kv>
                  <Kv label="Sale Order :">
                    {inv.soNo || "-"}
                    {inv.soDate && ` (${formatDashDate(inv.soDate)})`}
                  </Kv>
                  <h6>Details of Consignee | Shipped To</h6>
                  <div className="epp-rr-addr">
                    <div>{inv.online.custName || "-"}</div>
                    {inv.online.state && <div>{inv.online.state}</div>}
                  </div>
                </div>
              </div>

              <SDLDataTable
                data={inv.lines}
                columns={columns}
                dataKey="id"
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                emptyMessage="This invoice has no lines."
              />

              {inv.lines.length > 0 && (
                <div className="epp-rr-summ">
                  <div>
                    <table className="table table-sm mb-0">
                      <tbody>
                        <tr>
                          <td>Gross Total (Rs.)</td>
                          <td className="text-end">{money(inv.gross)}</td>
                        </tr>
                        {inv.taxes.map((t, i) => (
                          <tr key={i}>
                            <td>{t.descr}</td>
                            <td className="text-end">{money(t.amount)}</td>
                          </tr>
                        ))}
                        {Number(inv.rounding) !== 0 && (
                          <tr>
                            <td>Round Off</td>
                            <td className="text-end">{money(inv.rounding)}</td>
                          </tr>
                        )}
                        <tr className="fw-semibold">
                          <td>Total Amount</td>
                          <td className="text-end">{money(inv.total)}</td>
                        </tr>
                      </tbody>
                    </table>
                    <div className="epp-rr-words">{amountInWords(inv.total).toUpperCase()}</div>
                  </div>
                </div>
              )}

              {!ret && !inv.canReturn && (
                <div className="form-text text-center mt-3">
                  This invoice isn't authorized or has no lines, so it can't be returned.
                </div>
              )}
              <div className="epp-vnd-form-actions">
                {data.canEdit && inv.canReturn && (
                  <button type="button" className="btn btn-danger" onClick={doReturn} disabled={busy}>
                    <i className="ti ti-arrow-back-up me-1" />
                    Return
                  </button>
                )}
                <CancelButton onClick={startNew} disabled={busy} />
              </div>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppRetailReturn;
