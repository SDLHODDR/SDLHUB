import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { getStockTrfCtrl, saveStockTrfCtrl } from "../../../services/eppStockTrfCtrlService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";

const EMPTY = { siteFrom: "", siteTo: "", acctRcp: "", cctrRcp: "", acctPay: "", cctrPay: "" };
const valuesOf = (r) => ({
  siteFrom: r.siteFrom,
  siteTo: r.siteTo,
  acctRcp: r.acctRcp,
  cctrRcp: r.cctrRcp,
  acctPay: r.acctPay,
  cctrPay: r.cctrPay,
});
const withName = (code, name) => (code ? `${code}${name ? ` - ${name}` : ""}` : "-");

/*
 * EPP > Stores > Stock Transfer Control (old stock_transfer_ctrl.php): for each pair of the company's sites (from -> to,
 * of the chosen company's finance entity) the receipt and payment accounts / cost centres a stock transfer is posted to.
 * Opens on an empty form that adds a pair; the picker opens one to change it (the rows below highlight it). The navy
 * toggle beside the picker lists every pair with an Update button. Cancel goes back to the empty form.
 */
const EppStockTrfCtrl = ({ entry }) => {
  const [data, setData] = useState(null); // getStockTrfCtrl response | { failed }
  const [selected, setSelected] = useState(""); // id of the open row, "" = new
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  const [view, setView] = useState("form"); // form | table

  useEffect(() => {
    let live = true;
    getStockTrfCtrl()
      .then((res) => live && setData(ok(res, "Unable to load the stock transfer control.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, {
          context: "Stock Transfer Control",
          fallback: "Unable to load the stock transfer control.",
        });
        setData({ failed: true, list: [], sites: [], accounts: [], cctrs: [] });
      });
    return () => {
      live = false;
    };
  }, []);

  const list = data?.list || [];
  const record = selected ? list.find((r) => r.id === selected) || null : null;
  const editable = Boolean(data && data.canEdit && !data.failed);

  const open = (id) => {
    if (saving) return;
    const r = list.find((x) => x.id === id);
    setSelected(r ? id : "");
    setForm(r ? valuesOf(r) : EMPTY);
    setErrors({});
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value || "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const save = async () => {
    if (saving || !editable) return;
    const next = {};
    if (!form.siteFrom) next.siteFrom = "Please select the site from.";
    if (!form.siteTo) next.siteTo = "Please select the site to.";
    else if (form.siteTo === form.siteFrom) next.siteTo = "Site to must differ from site from.";
    if (!form.acctRcp) next.acctRcp = "Please select the receipt account.";
    if (!form.acctPay) next.acctPay = "Please select the payment account.";
    const dup = list.find((r) => r.siteFrom === form.siteFrom && r.siteTo === form.siteTo && r.id !== selected);
    if (!next.siteTo && dup) next.siteTo = `${form.siteFrom} → ${form.siteTo} already exists.`;
    setErrors(next);
    if (Object.keys(next).length) return;
    setSaving(true);
    try {
      const res = await saveStockTrfCtrl({ ...form, id: selected });
      const saved = ok(res, "Unable to save.");
      notifySuccess(res.message);
      setData((p) => ({ ...p, list: saved.list }));
      const r = saved.list.find((x) => x.id === saved.id);
      setSelected(r ? r.id : "");
      setForm(r ? valuesOf(r) : EMPTY);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: "Save Stock Transfer Control", fallback: "Unable to save." });
    } finally {
      setSaving(false);
    }
  };

  // Table <-> form; back to the form shows the empty form.
  const toggleView = () => {
    if (saving) return;
    if (view === "table") open("");
    setView(view === "table" ? "form" : "table");
  };
  const openFromTable = (id) => {
    open(id);
    setView("form");
  };

  const pageTitle = entry?.screen.name || "Stock Transfer Control";
  if (data === null) return <SDLPageLoader />;

  const recordsTable = (
    <EppRecordsTable
      rows={list}
      columns={[
        { field: "siteFrom", header: "Site From", sortable: true, className: "fw-semibold", style: { width: "100px" } },
        { field: "siteTo", header: "Site To", sortable: true, className: "fw-semibold", style: { width: "100px" } },
        { header: "Account Code RCP", body: (r) => withName(r.acctRcp, r.acctRcpName) },
        { header: "Cost Centre RCP", body: (r) => withName(r.cctrRcp, r.cctrRcpName) },
        { header: "Account Code Pay", body: (r) => withName(r.acctPay, r.acctPayName) },
        { header: "Cost Centre Pay", body: (r) => withName(r.cctrPay, r.cctrPayName) },
      ]}
      openCode={view === "form" ? selected || null : null}
      onOpen={openFromTable}
      disabled={saving}
      view={!editable}
    />
  );

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Stores" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {view === "table"
                ? `All Site Pairs (${list.length})`
                : record
                  ? `${record.siteFrom} → ${record.siteTo}`
                  : "New Site Pair"}
              {data.finEntity && (
                <span className="text-muted fw-normal ms-2 small">Finance Entity {data.finEntity}</span>
              )}
            </h5>
            <div className="epp-mst-actions epp-ct-actions">
              <EppChangeLogButton
                screen="stock_transfer_ctrl"
                code={selected}
                title={record ? `${record.siteFrom} → ${record.siteTo}` : ""}
                disabled={data.failed}
              />
              <div className="epp-ct-picker">
                <SDLReactSelect
                  value={selected}
                  options={list.map((r) => ({ value: r.id, label: r.label }))}
                  onChange={(next) => next && (next !== selected || view === "table") && openFromTable(next)}
                  placeholder={`Site Pairs (${list.length})`}
                  isClearable={false}
                  isDisabled={saving || data.failed}
                />
              </div>
              <EppViewToggle view={view} onToggle={toggleView} disabled={saving || data.failed} />
            </div>
          </div>

          {view === "table" && !data.failed && recordsTable}

          {view === "form" && (
            <>
              {record?.changedOn && (
                <div className="epp-ct-changed">
                  <i className="ti ti-history" /> Last changed on <b>{record.changedOn}</b>
                  {record.changedBy && (
                    <>
                      {" "}
                      by <b>{record.changedBy}</b>
                    </>
                  )}
                </div>
              )}
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  save();
                }}
              >
                <VendorGrid
                  fields={[
                    ["siteFrom", "Site From", "select", data.sites, true, "col-lg-3 col-md-6"],
                    ["siteTo", "Site To", "select", data.sites, true, "col-lg-3 col-md-6"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={!editable || saving}
                  idPrefix="epp-stc"
                />
                <div className="mt-3">
                  <VendorGrid
                    fields={[
                      ["acctRcp", "Account Code RCP", "select", data.accounts, true, "col-lg-3 col-md-6"],
                      ["cctrRcp", "Cost Centre RCP", "select", data.cctrs, false, "col-lg-3 col-md-6"],
                      ["acctPay", "Account Code Pay", "select", data.accounts, true, "col-lg-3 col-md-6"],
                      ["cctrPay", "Cost Centre Pay", "select", data.cctrs, false, "col-lg-3 col-md-6"],
                    ]}
                    values={form}
                    setField={setField}
                    errors={errors}
                    disabled={!editable || saving}
                    idPrefix="epp-stc"
                  />
                </div>
                <div className="d-flex justify-content-center gap-2 mt-4">
                  {editable && (
                    <SaveButton type="submit" onClick={undefined} isSubmitting={saving}>
                      {record ? "Update" : "Save"}
                    </SaveButton>
                  )}
                  {/* Cancel clears everything: empty form, nothing picked. */}
                  <CancelButton onClick={() => open("")} disabled={saving} />
                </div>
              </form>

              {record && (
                <>
                  <EppRecordsTitle>All Site Pairs ({list.length})</EppRecordsTitle>
                  {recordsTable}
                </>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppStockTrfCtrl;
