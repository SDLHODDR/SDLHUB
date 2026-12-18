import { useEffect, useRef, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifyError, notifySuccess } from "../../../../../shared/services/alertService";
import {
  addWoContractPack,
  deleteWoContractPack,
  getWoContract,
  getWoContractBom,
  getWoContractMaterials,
  saveWoContract,
  sendWoContract,
} from "../../../services/eppWoContractService";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppTabs from "../../../components/common/EppTabs";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import { EppViewToggle } from "../../../components/common/EppRecordsTable";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors, showDate } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import WoMaterials from "../workOrder/WoMaterials";
import WcListView from "./WcListView";
import WcPacking from "./WcPacking";
import { choicesOf, EMPTY_PACK, EMPTY_WC, qtyOk, WC_STATUS_BADGE, wcErrors } from "./woContractUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../../purchase/eppPurchase.css";
import "../workOrder/eppWorkOrder.css";
import "./eppWoContract.css";

const FAILED = {
  failed: true,
  suppliers: [],
  boms: [],
  packBoms: [],
  contracts: [],
  contract: null,
  bom: null,
  lines: [],
  issued: [],
  packs: [],
};
const TABS = [
  { key: "wo", label: "Work Order" },
  { key: "pack", label: "Packing" },
];
const right = { className: "text-end", alignHeader: "right" };
const ISSUED_COLUMNS = [
  { field: "itemCode", header: "Item Code", style: { width: "130px" } },
  { field: "descr", header: "Description" },
  { field: "unit", header: "Unit", className: "text-center", style: { width: "70px" } },
  { field: "quantity", header: "Quantity", ...right, style: { width: "130px" } },
];

const formOf = (c, newDate = "") =>
  c
    ? {
        date: c.date,
        suppCode: c.suppCode,
        refOrder: c.refOrder,
        bomCode: c.bomCode,
        quantity: c.quantity,
        remarks: c.remarks,
      }
    : { ...EMPTY_WC, date: newDate };

/*
 * EPP > Production > Transaction > Work Order (Contract) (old subcontrct_wo.php): a work order made by a supplier.
 * Work Order tab: date, supplier, reference order, BOM, process quantity and remarks; Get Data lists the BOM's materials,
 * each with the item or one of its alternates to use (only with stock); Save saves both. Packing tab (once saved): the
 * packing BOMs with their pack quantity and the process quantity they use. Send For Authorization raises the
 * "wo_subcontract" task; only a New one can be changed. The picker at the top right opens an earlier one of the year, the
 * toggle beside it swaps the form for a month's list. Cancel goes back to an empty form.
 * Opened from the task (`task`): that one with Authorize / Reject; authorizing needs the release date and makes the work order.
 */
const EppWoContract = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getWoContract response | { failed }
  const [form, setForm] = useState(EMPTY_WC);
  const [errors, setErrors] = useState({});
  const [bom, setBom] = useState(null); // the chosen BOM
  const [lines, setLines] = useState(null); // its materials, null until Get Data
  const [choices, setChoices] = useState({}); // { lineId: itemCode | "" }
  const [pack, setPack] = useState(EMPTY_PACK);
  const [packBom, setPackBom] = useState(null);
  const [relDate, setRelDate] = useState("");
  const [tab, setTab] = useState("wo");
  const [loading, setLoading] = useState(false); // opening a contract
  const [busy, setBusy] = useState(""); // "" | bom | data | save | packBom | pack | delete | send
  const [view, setView] = useState("form"); // form | list
  const seq = useRef(0);

  const show = (res, keepTab = false) => {
    setData(res);
    setForm(formOf(res.contract, res.newDate));
    setErrors({});
    setBom(res.bom);
    setLines(res.contract && res.contract.status === "N" ? res.lines : null);
    setChoices(choicesOf(res.lines));
    setPack(EMPTY_PACK);
    setPackBom(null);
    setRelDate(res.contract?.relDate || "");
    if (!keepTab) setTab("wo");
  };

  const fail = (error) => {
    handleError(error, { context: "Work Order (Contract)", fallback: "Unable to load the work order (contract)." });
    setData((prev) => prev || FAILED);
  };

  const load = async (id = "", keepTab = false) => {
    const mine = ++seq.current;
    setLoading(true);
    try {
      const res = ok(await getWoContract(id, taskMode), "Unable to load the work order (contract).");
      if (mine !== seq.current) return;
      show(res, keepTab);
      setView("form");
    } catch (error) {
      if (mine === seq.current && !error?.cancelled) fail(error);
    } finally {
      if (mine === seq.current) setLoading(false);
    }
  };

  // First load (and a new task): the page loader shows until data arrives.
  useEffect(() => {
    const mine = ++seq.current;
    getWoContract(taskMode ? task.tranCode : "", taskMode)
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the work order (contract).")))
      .catch((error) => mine === seq.current && !error?.cancelled && fail(error));
  }, [taskMode, task?.tranCode]);

  const contract = data?.contract || null;
  const editable = Boolean(data?.canEdit && !taskMode && (!contract || contract.status === "N"));
  const deciding = Boolean(taskMode && task.canDecide && contract?.status === "T");

  /* ---------- the Work Order tab ---------- */
  const startNew = () => {
    seq.current++;
    setData((p) => ({ ...p, contract: null, bom: null, lines: [], issued: [], packs: [] }));
    setForm(formOf(null, data?.newDate));
    setErrors({});
    setBom(null);
    setLines(null);
    setChoices({});
    setPack(EMPTY_PACK);
    setPackBom(null);
    setTab("wo");
    setBusy("");
    setView("form");
  };

  const run = async (what, call, fallback) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine === seq.current) return { next, message: res.message };
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return null;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: "Work Order (Contract)", fallback });
    } finally {
      if (mine === seq.current) setBusy("");
    }
    return null;
  };

  const chooseBom = async (code) => {
    setForm((p) => ({ ...p, bomCode: code, quantity: "" }));
    setErrors((p) => ({ ...p, bomCode: "", quantity: "" }));
    setBom(null);
    setLines(null);
    if (!code) return;
    const done = await run("bom", () => getWoContractBom(code), "Unable to load the BOM.");
    if (!done) {
      setForm((p) => ({ ...p, bomCode: "" }));
      return;
    }
    setBom(done.next.bom);
    setForm((p) => ({ ...p, quantity: done.next.bom.batchQty }));
  };

  const setField = (name, value) => {
    if (name === "bomCode") {
      chooseBom(value || "");
      return;
    }
    setForm((p) => ({ ...p, [name]: value || "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
    // The materials shown were for another quantity / stock date: Get Data again.
    if (name === "quantity" || name === "date") setLines(null);
  };

  const getData = async () => {
    const next = wcErrors(form, data);
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    const done = await run(
      "data",
      () => getWoContractMaterials({ ...form, quantity: String(form.quantity).trim() }),
      "Unable to load the materials.",
    );
    if (done) {
      setBom(done.next.bom);
      setLines(done.next.lines);
      setChoices(choicesOf(done.next.lines));
    }
  };

  const pick = (row) => {
    if (row.short) {
      notifyError("Stock Not Available");
      return;
    }
    setChoices((p) => ({ ...p, [row.lineId]: row.itemCode }));
  };

  const save = async () => {
    const next = wcErrors(form, data);
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    const left = lines.filter((l) => !choices[l.id]);
    if (left.length === lines.length) {
      notifyError("Please choose the item of at least one material (one with stock).");
      return;
    }
    if (left.length) {
      const yes = await confirmAction(
        "Save without some materials?",
        `No item with stock is chosen for: ${left.map((l) => l.itemCode).join(", ")}. These won't be issued.`,
      );
      if (!yes) return;
    }
    const done = await run(
      "save",
      () => saveWoContract({ id: contract?.id || "", ...form, quantity: String(form.quantity).trim(), choices }),
      "Unable to save the work order (contract).",
    );
    if (!done) return;
    notifySuccess(done.message);
    window.scrollTo({ top: 0, behavior: "smooth" });
    load(done.next.contract.id); // with the new one in the picker
  };

  /* ---------- the Packing tab ---------- */
  const setPackField = async (name, value) => {
    setErrors((p) => ({ ...p, [name === "bomCode" ? "packBom" : name === "quantity" ? "packQty" : "packUsed"]: "" }));
    if (name !== "bomCode") {
      setPack((p) => ({ ...p, [name]: value || "" }));
      return;
    }
    setPack((p) => ({ ...p, bomCode: value || "" }));
    setPackBom(null);
    if (!value) return;
    const done = await run("packBom", () => getWoContractBom(value, true), "Unable to load the BOM.");
    if (done) setPackBom(done.next.bom);
    else setPack((p) => ({ ...p, bomCode: "" }));
  };

  const addPack = async () => {
    const next = {};
    if (!pack.bomCode) next.packBom = "Please select the packing BOM.";
    if (!qtyOk(pack.quantity)) next.packQty = "Please enter a pack quantity above 0 (up to 3 decimals).";
    if (!qtyOk(pack.used)) next.packUsed = "Please enter the process quantity used, above 0 (up to 3 decimals).";
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    const done = await run(
      "pack",
      () =>
        addWoContractPack(contract.id, {
          ...pack,
          quantity: String(pack.quantity).trim(),
          used: String(pack.used).trim(),
        }),
      "Unable to add the packing BOM.",
    );
    if (!done) return;
    notifySuccess(done.message);
    show(done.next, true);
  };

  const deletePack = async (p) => {
    const yes = await confirmAction("Delete packing BOM?", `${p.bomCode} - ${p.itemName}`);
    if (!yes) return;
    const done = await run(
      "delete",
      () => deleteWoContractPack(contract.id, p.id),
      "Unable to delete the packing BOM.",
    );
    if (!done) return;
    notifySuccess(done.message);
    show(done.next, true);
  };

  const send = async () => {
    const yes = await confirmAction(
      "Send for authorization?",
      `${contract.refOrder} - ${contract.bomCode} - ${contract.bomDescr}`,
    );
    if (!yes) return;
    const done = await run("send", () => sendWoContract(contract.id), "Unable to send for authorization.");
    if (!done) return;
    notifySuccess(done.message);
    window.scrollTo({ top: 0, behavior: "smooth" });
    show(done.next);
  };

  /* ---------- authorize ---------- */
  const authorizeExtra = () => {
    const error = !relDate
      ? "Please enter the release date."
      : (data.minDate && relDate < data.minDate) || (data.maxDate && relDate > data.maxDate)
        ? "The release date must be in the chosen year."
        : "";
    setErrors(error ? { relDate: error } : {});
    if (error) {
      setTab("wo");
      notifyError(error);
      return null;
    }
    return { relDate };
  };

  if (data === null) return <SDLPageLoader />;

  const screenName = entry?.screen.name || "Work Order (Contract)";
  const pageTitle = taskMode ? `Authorize ${task.name || "Work Order (Contract)"}` : screenName;
  const disabled = !editable || Boolean(busy);
  const blocked = editable && bom?.blocked;
  const bomOptions =
    contract && !(data.boms || []).some((b) => b.value === contract.bomCode)
      ? [{ value: contract.bomCode, label: `${contract.bomCode} - ${contract.bomDescr}` }, ...(data.boms || [])]
      : data.boms || [];
  const supplierOptions =
    contract && !(data.suppliers || []).some((s) => s.value === contract.suppCode)
      ? [{ value: contract.suppCode, label: `${contract.suppCode} - ${contract.suppName}` }, ...(data.suppliers || [])]
      : data.suppliers || [];
  const packs = data.packs || [];
  const issued = data.issued || [];
  const canSend = editable && contract && issued.length > 0 && packs.length > 0;

  const workOrderTab = (
    <>
      <form
        className="epp-vnd-inline-form"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (editable && bom && !blocked) getData();
        }}
      >
        <VendorGrid
          fields={[
            ["date", "Date", "date", null, true, "col-lg-3 col-md-6"],
            ["suppCode", "Supplier Code", "select", supplierOptions, true, "col-lg-3 col-md-6"],
            ["refOrder", "Reference Order", "text", null, true, "col-lg-3 col-md-6"],
            ["bomCode", "BOM Code", "select", bomOptions, true, "col-lg-3 col-md-6"],
            ["batchQty", "Batch Quantity", "number", null, false, "col-lg-3 col-md-6", { disabled: true }],
            ["unit", "Unit", "text", null, false, "col-lg-3 col-md-6", { disabled: true }],
            ["quantity", "Process Quantity", "number", null, true, "col-lg-3 col-md-6"],
            ["remarks", "Remarks", "text", null, true, "col-lg-6 col-md-12"],
          ]}
          values={{
            ...form,
            batchQty: bom?.batchQty || contract?.batchQty || "",
            unit: bom?.unit || contract?.unit || "",
          }}
          setField={setField}
          errors={errors}
          disabled={disabled}
          sizes={{ refOrder: data.refOrderMax, remarks: data.remarksMax, quantity: 15 }}
          idPrefix="epp-wc"
        />
        {deciding && (
          <div className="mt-3">
            <VendorGrid
              fields={[["relDate", "Release Date", "date", null, true, "col-lg-3 col-md-6"]]}
              values={{ relDate }}
              setField={(_, value) => {
                setRelDate(value || "");
                setErrors({});
              }}
              errors={errors}
              idPrefix="epp-wc"
            />
          </div>
        )}
        {blocked && <div className="text-danger text-center mt-3">{blocked}</div>}
        {!taskMode && (
          <div className="epp-vnd-form-actions">
            {editable && bom && !blocked && (
              <button type="submit" className="btn btn-primary" disabled={Boolean(busy)}>
                <i className="ti ti-list-search me-1" />
                Get Data
              </button>
            )}
            <CancelButton onClick={startNew} disabled={busy === "save"} />
          </div>
        )}
      </form>

      {editable && lines && (
        <>
          <div className="epp-enq-section">
            <h6>
              <i className="ti ti-list-details" /> Materials
              <span className="epp-mst-count">{lines.length}</span>
            </h6>
            {lines.some((l) => l.short) && (
              <span className="text-muted small">
                <span className="epp-wo-legend" />
                Not enough stock
              </span>
            )}
          </div>
          {errors.materials && <div className="text-danger small mb-2">{errors.materials}</div>}
          <WoMaterials lines={lines} choices={choices} onPick={pick} disabled={Boolean(busy)} />
          {lines.length > 0 && (
            <div className="epp-vnd-form-actions">
              <SaveButton onClick={save} isSubmitting={busy === "save"} disabled={Boolean(busy)} />
            </div>
          )}
        </>
      )}

      {contract && !editable && (
        <>
          <div className="epp-enq-section">
            <h6>
              <i className="ti ti-list-details" /> Materials
              <span className="epp-mst-count">{issued.length}</span>
            </h6>
          </div>
          <SDLDataTable
            data={issued.map((l, i) => ({ ...l, key: i }))}
            columns={ISSUED_COLUMNS}
            dataKey="key"
            paginator={false}
            tableStyle={{ width: "100%" }}
            emptyMessage="No materials saved."
          />
        </>
      )}
    </>
  );

  const packingTab = !contract ? (
    <div className="text-center text-muted py-4">Save the work order first, then add its packing BOMs here.</div>
  ) : (
    <>
      <div className="epp-enq-info">
        <span>
          Process Quantity <b>{contract.quantity}</b> {contract.unit}
        </span>
      </div>
      {editable && (
        <form
          className="epp-vnd-inline-form"
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            addPack();
          }}
        >
          <VendorGrid
            fields={[
              ["bomCode", "BOM Code", "select", data.packBoms || [], true, "col-lg-3 col-md-6"],
              ["batchQty", "Batch Quantity", "number", null, false, "col-lg-3 col-md-6", { disabled: true }],
              ["unit", "Unit", "text", null, false, "col-lg-3 col-md-6", { disabled: true }],
              ["quantity", "Pack Quantity", "number", null, true, "col-lg-3 col-md-6"],
              ["used", "Use Process Quantity", "number", null, true, "col-lg-3 col-md-6"],
            ]}
            values={{ ...pack, batchQty: packBom?.batchQty || "", unit: packBom?.unit || "" }}
            setField={setPackField}
            errors={{ bomCode: errors.packBom, quantity: errors.packQty, used: errors.packUsed }}
            disabled={Boolean(busy)}
            sizes={{ quantity: 15, used: 15 }}
            idPrefix="epp-wc-pack"
          />
          <div className="epp-vnd-form-actions">
            <button type="submit" className="btn btn-primary" disabled={Boolean(busy)}>
              <i className="ti ti-plus me-1" />
              {busy === "pack" ? "Processing..." : "Add Packing"}
            </button>
            <CancelButton
              onClick={() => {
                setPack(EMPTY_PACK);
                setPackBom(null);
                setErrors({});
              }}
              disabled={Boolean(busy)}
            />
          </div>
        </form>
      )}
      <div className="epp-enq-section">
        <h6>
          <i className="ti ti-package" /> Packing BOMs
          <span className="epp-mst-count">{packs.length}</span>
        </h6>
        {contract.status !== "A" && packs.some((p) => p.lines.some((l) => l.short)) && (
          <span className="text-muted small">
            <span className="epp-wo-legend" />
            Not enough stock
          </span>
        )}
      </div>
      {packs.length ? (
        <WcPacking
          packs={packs}
          marked={contract.status !== "A"}
          onDelete={editable ? deletePack : null}
          disabled={Boolean(busy)}
        />
      ) : (
        <div className="text-center text-muted py-3">No packing BOMs added.</div>
      )}
    </>
  );

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Work Order (Contract)" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "Production" },
                  { text: entry?.menu.name || "Transaction" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          getExtra={authorizeExtra}
          onDecided={(next) => {
            onTaskChange?.(next);
            load(task.tranCode, true);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{taskMode ? "Work Order (Contract) Details" : screenName}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <div className="epp-enq-picker">
                  <SDLReactSelect
                    value={contract?.id || ""}
                    options={data.contracts || []}
                    onChange={(next) => next && next !== contract?.id && load(next)}
                    placeholder={`Work Orders (${(data.contracts || []).length})`}
                    isClearable={false}
                    isDisabled={data.failed || loading || Boolean(busy)}
                  />
                </div>
                <EppViewToggle
                  view={view === "list" ? "table" : "form"}
                  onToggle={() => (view === "list" ? startNew() : setView("list"))}
                  disabled={data.failed || loading || Boolean(busy)}
                />
              </div>
            )}
          </div>

          {loading ? (
            <SDLPageLoader />
          ) : view === "list" && !taskMode ? (
            <WcListView onOpen={(id) => load(id)} />
          ) : (
            <>
              {busy && <SDLPageLoader />}
              {contract && (
                <div className="epp-enq-info">
                  {contract.workOrder && (
                    <span>
                      Work Order No <b>{contract.workOrder}</b>
                    </span>
                  )}
                  {contract.relDate && (
                    <span>
                      Release Date <b>{showDate(contract.relDate)}</b>
                    </span>
                  )}
                  <Badge text={contract.statusText} className={WC_STATUS_BADGE[contract.status] || "bg-secondary"} />
                </div>
              )}
              <EppTabs
                tabs={TABS.map((t) => (t.key === "pack" && contract ? { ...t, count: packs.length } : t))}
                active={tab}
                onChange={setTab}
              >
                {tab === "wo" ? workOrderTab : packingTab}
              </EppTabs>
              {canSend && (
                <div className="epp-vnd-form-actions">
                  <button type="button" className="btn btn-warning" onClick={send} disabled={Boolean(busy)}>
                    <i className="ti ti-send me-1" />
                    Send For Authorization
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppWoContract;
