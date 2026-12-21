import { useCallback, useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { EPP_HOME } from "../../../menu/eppMenuData";
import { getRetail, retailAction } from "../../../services/eppRetailService";
import { ok } from "../../outward/outwardUtils";
import { money } from "../../purchase/po/poUtils";
import RtlLotsModal from "./RtlLotsModal";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "./retail.css";

const ACTIONS = {
  fetch: { label: "Get Data", busy: "Reading the web shop's orders..." },
  createSo: { label: "Create Sale Order", busy: "Making the sale orders..." },
  createInvoice: { label: "Create Invoice", busy: "Making the invoices and their postings..." },
};

const LineLots = ({ line, canEdit, onOpen }) => (
  <div className="epp-rtl-lots">
    {line.lots.map((l) => (
      <span
        key={l.lotNo}
        className={`epp-rtl-lot${l.short ? " is-short" : ""}`}
        title={l.short ? "Bin CAYURVED's stock doesn't cover this lot" : undefined}
      >
        {l.lotNo} × {l.qty}
      </span>
    ))}
    {line.canPick && canEdit ? (
      <button
        type="button"
        className={`btn btn-sm ${line.lotsOk ? "btn-outline-primary" : "btn-primary"} epp-rtl-lot-btn`}
        onClick={() => onOpen(line.id)}
      >
        {line.lots.length ? "Change" : "Pick Lots"}
      </button>
    ) : (
      line.lots.length === 0 && (
        <button type="button" className="btn btn-sm btn-link p-0" onClick={() => onOpen(line.id)}>
          View
        </button>
      )
    )}
  </div>
);

// A line's documents, stacked: sale order, invoice, and the sale return with its credit note.
const LineDocs = ({ line }) => {
  const docs = [
    ["SO", line.saleOrder],
    ["Inv", line.invoiceNo],
    ["Ret", line.sretNo],
    ["CN", line.crNo],
  ].filter(([, v]) => v);
  if (!docs.length) return <span className="text-muted">-</span>;
  return docs.map(([k, v]) => (
    <div key={k} className="epp-rtl-doc">
      <span className="text-muted">{k}</span> {v}
    </div>
  ));
};

const OrderLines = ({ order, canEdit, onOpen }) => (
  <table className="table table-sm mb-0 epp-rtl-lines">
    <colgroup>
      <col />
      <col className="epp-rtl-w-qty" />
      <col className="epp-rtl-w-amt" />
      <col className="epp-rtl-w-amt" />
      <col className="epp-rtl-w-lots" />
      <col className="epp-rtl-w-doc" />
    </colgroup>
    <thead>
      <tr>
        <th>Item</th>
        <th className="text-end">Qty</th>
        <th className="text-end">Rate</th>
        <th className="text-end">Amount</th>
        <th>Lots</th>
        <th>Documents</th>
      </tr>
    </thead>
    <tbody>
      {order.lines.map((l) => (
        <tr key={l.id}>
          <td>
            {l.descr || "-"}
            <div className="small text-muted">{l.itemCode}</div>
          </td>
          <td className="text-end">{l.qty}</td>
          <td className="text-end">{money(l.rate)}</td>
          <td className="text-end">{money(l.netAmt)}</td>
          <td>
            <LineLots line={l} canEdit={canEdit} onOpen={onOpen} />
          </td>
          <td>
            <LineDocs line={l} />
          </td>
        </tr>
      ))}
    </tbody>
  </table>
);

/*
 * Sales > Transaction > Retail Sales (old sales_order_retail.php). Get Data brings in the web shop's orders; each line
 * gets its lots; Create Sale Order and Create Invoice then make the EO orders and EI invoices with all their postings.
 * No task: each action is saved and posted straight away. Works on the chosen company.
 */
const EppRetailSales = ({ entry }) => {
  const [data, setData] = useState(null);
  const [running, setRunning] = useState("");
  const [lotLine, setLotLine] = useState(null);

  const apply = (d) => setData({ orders: [], counts: {}, ...d });

  const load = useCallback(() => {
    getRetail()
      .then((r) => apply(ok(r, "Unable to load the retail sales.")))
      .catch((error) => {
        if (error?.cancelled) return;
        handleError(error, { context: "Retail Sales", fallback: "Unable to load the retail sales." });
        setData((d) => d || { failed: true, orders: [], counts: {} });
      });
  }, []);

  useEffect(() => {
    let live = true;
    getRetail()
      .then((r) => live && apply(ok(r, "Unable to load the retail sales.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: "Retail Sales", fallback: "Unable to load the retail sales." });
        setData({ failed: true, orders: [], counts: {} });
      });
    return () => {
      live = false;
    };
  }, []);

  const run = async (action) => {
    const c = data.counts || {};
    if (action === "createSo") {
      const yes = await confirmAction(
        "Create Sale Order?",
        `Sale orders will be made for ${c.toOrder} line(s) with their lots picked.`,
        c.noLots ? { note: `${c.noLots} line(s) without lots are left out.` } : {},
      );
      if (!yes) return;
    }
    if (action === "createInvoice") {
      const yes = await confirmAction(
        "Create Invoice?",
        "The invoices will be made and posted (stock issue, accounts and the collection at the receipt site). This can't be undone here.",
        c.shortLots
          ? { note: `${c.shortLots} lot(s) are short of stock in bin CAYURVED; the invoice will stop on them.` }
          : {},
      );
      if (!yes) return;
    }
    setRunning(action);
    try {
      const r = await retailAction(action);
      apply(ok(r, `Unable to ${ACTIONS[action].label.toLowerCase()}.`));
      notifySuccess(r.message || "Done.");
    } catch (error) {
      handleError(error, { context: "Retail Sales", fallback: `Unable to ${ACTIONS[action].label.toLowerCase()}.` });
    } finally {
      setRunning("");
    }
  };

  // A line's lots were saved: the list again (the counts and short flags change with it).
  const lotsSaved = () => {
    setLotLine(null);
    load();
  };

  const pageTitle = entry?.screen.name || "Retail Sales";
  if (data === null) return <SDLPageLoader />;

  const c = data.counts || {};
  const canEdit = !!data.canEdit;
  const columns = [
    {
      header: "Web Order",
      style: { width: "135px" },
      body: (o) => (
        <>
          <div className="fw-semibold epp-rtl-break">{o.tranNo}</div>
          <div className="small text-muted">{formatDashDate(o.date)}</div>
        </>
      ),
    },
    {
      header: "Customer",
      style: { width: "150px" },
      body: (o) => (
        <>
          <div className="epp-rtl-break">{o.custName}</div>
          <div className="small text-muted">{o.state}</div>
        </>
      ),
    },
    { header: "Lines", body: (o) => <OrderLines order={o} canEdit={canEdit} onOpen={setLotLine} /> },
    {
      header: "Order Net",
      style: { width: "100px" },
      className: "text-end",
      alignHeader: "right",
      body: (o) => money(o.net),
    },
  ];

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Sales" },
            { text: entry?.menu.name || "Transaction" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">Retail Sales</h5>
            <div className="epp-mst-actions epp-vnd-actions">
              <label className="epp-rtl-date">
                <span>Date</span>
                <input type="text" className="form-control" value={formatDashDate(data.date) || ""} disabled />
              </label>
            </div>
          </div>

          {running ? (
            <div className="py-4 text-center">
              <SDLPageLoader />
              <div className="text-muted mt-2">{ACTIONS[running].busy}</div>
            </div>
          ) : (
            <>
              {!data.failed && (
                <div className="epp-rtl-counts">
                  <span>
                    Lines <b>{c.lines || 0}</b>
                  </span>
                  <span>
                    Waiting for lots <b>{c.noLots || 0}</b>
                  </span>
                  <span>
                    Ready for sale order <b>{c.toOrder || 0}</b>
                  </span>
                  <span>
                    Ready for invoice <b>{c.toInvoice || 0}</b>
                  </span>
                  {c.shortLots > 0 && (
                    <span className="text-danger">
                      Short lots <b>{c.shortLots}</b>
                    </span>
                  )}
                </div>
              )}
              <SDLDataTable
                data={data.orders}
                columns={columns}
                dataKey="tranNo"
                tableStyle={{ width: "100%", tableLayout: "fixed" }}
                emptyMessage="No web orders of today or waiting for an invoice. Use Get Data."
              />
              {canEdit && (
                <div className="epp-vnd-form-actions">
                  <button type="button" className="btn btn-primary" onClick={() => run("fetch")}>
                    <i className="ti ti-download me-1" />
                    Get Data
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => run("createSo")}
                    disabled={!c.toOrder}
                    title={c.toOrder ? undefined : "No lines with lots are waiting for a sale order"}
                  >
                    Create Sale Order
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => run("createInvoice")}
                    disabled={!c.toInvoice}
                    title={c.toInvoice ? undefined : "No sale orders are waiting for an invoice"}
                  >
                    Create Invoice
                  </button>
                  <button type="button" className="btn btn-secondary" onClick={load}>
                    Cancel
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {lotLine && (
        <RtlLotsModal lineId={lotLine} canEdit={canEdit} onClose={() => setLotLine(null)} onSaved={lotsSaved} />
      )}
    </>
  );
};

export default EppRetailSales;
