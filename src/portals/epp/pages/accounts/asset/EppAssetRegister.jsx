import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import {
  getAssetReg,
  getAssetRegTask,
  saveAssetReg,
  searchAssetRegItems,
  searchAssetRegSuppliers,
  sendAssetReg,
} from "../../../services/eppAssetRegService";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppTaskApproval from "../../tasks/EppTaskApproval";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "./asset.css";

const TITLE = "Asset Register";
const FAILED = {
  failed: true,
  list: [],
  asset: null,
  sizes: {},
  itemGroups: [],
  locations: [],
  assetTypes: [],
  deprTypes: [],
  currencies: [],
  deprGroups: [],
};
const STATUS_BADGE = { N: "bg-secondary", T: "bg-warning", A: "bg-success" };
// What the user may change; the rest of the form shows the asset as it is.
const EDIT = [
  "descr",
  "life",
  "group",
  "location",
  "assetType",
  "instDate",
  "useDate",
  "deprType",
  "curr",
  "exch",
  "grpIt",
  "grpComp",
  "remarks",
];
const CHARGES = ["taxReco", "excise", "install", "comm", "insur", "other", "diffExch"];
const EMPTY = Object.fromEntries([...EDIT, ...CHARGES].map((k) => [k, ""]));
// A new asset also takes these (an existing one shows them as they are).
const FRESH = { code: "", item: "", supp: "", grn: "", grnDate: "", billNo: "", original: "", tax: "" };
const AMOUNT_RE = /^\d{0,12}(\.\d{0,2})?$/;
const typing = {
  life: /^\d{0,4}$/,
  exch: /^\d{0,7}(\.\d{0,4})?$/,
  diffExch: /^-?\d{0,12}(\.\d{0,2})?$/,
  ...Object.fromEntries([...CHARGES.filter((k) => k !== "diffExch"), "original", "tax"].map((k) => [k, AMOUNT_RE])),
};
const formOf = (a) => (a ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, a[k] ?? ""])) : EMPTY);
const money = (v) =>
  v === "" || v == null
    ? ""
    : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const assetLabel = (a) => `${a.code}${a.descr ? ` - ${a.descr}` : ""}`;

/*
 * EPP > Accounts > Asset > Asset Register (old asset_register.php): the details of an asset of the site (Add Asset
 * makes them). Pick one, change its details and Save (status Not Authorized), then Send For Authorization ("asset_register"
 * task). With nothing picked, the form adds a new asset (code, item, supplier, GRN / bill details and values typed in).
 * The old page's Save went to code that doesn't exist; edit and add, with authorization, was chosen with the user.
 * Total Value is the original value, tax and charges added up. Opened from the task: read-only, Authorize / Reject.
 */
const EppAssetRegister = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [data, setData] = useState(null); // getAssetReg response | FAILED
  const [view, setView] = useState("form");
  const [form, setForm] = useState(EMPTY);
  const [fresh, setFresh] = useState(FRESH); // a new asset's own fields
  const [opts, setOpts] = useState({ item: [], supp: [] }); // the new asset's item / supplier pickers
  const timers = useRef({});
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "" | load | save | send
  const seq = useRef(0);

  const show = (next) => {
    setData((prev) => ({ ...next, list: taskMode ? [] : next.list || prev?.list || [] }));
    setForm(formOf(next.asset));
    setFresh(FRESH);
    setErrors({});
    if (!next.asset && next.canEdit) {
      find("item", "");
      find("supp", "");
    }
  };

  // The item / supplier picker's matches for what is typed (the latest answer only, a moment after typing stops).
  function find(kind, q) {
    clearTimeout(timers.current[kind]);
    timers.current[kind] = setTimeout(
      () => {
        const mine = (timers.current[`${kind}Seq`] || 0) + 1;
        timers.current[`${kind}Seq`] = mine;
        (kind === "item" ? searchAssetRegItems(q) : searchAssetRegSuppliers(q))
          .then((res) => {
            if (mine !== timers.current[`${kind}Seq`] || !res?.status) return;
            setOpts((p) => {
              const chosen = p[kind].filter((o) => o.value === timers.current[`${kind}Value`]);
              const found = res.data || [];
              return { ...p, [kind]: [...chosen.filter((c) => !found.some((f) => f.value === c.value)), ...found] };
            });
          })
          .catch(() => {});
      },
      q ? 300 : 0,
    );
  }

  useEffect(() => {
    const mine = ++seq.current;
    (taskMode ? getAssetRegTask(task.id) : getAssetReg())
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the asset register.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the asset register." });
        setData(FAILED);
      });
  }, [taskMode, task?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const run = async (what, call, fallback) => {
    const mine = ++seq.current;
    setBusy(what);
    try {
      const res = await call();
      const next = ok(res, fallback);
      if (mine !== seq.current) return false;
      show(next);
      if (what !== "load") notifySuccess(res.message || "Saved.");
      return true;
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return false;
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      handleError(error, { context: TITLE, fallback });
      return false;
    } finally {
      if (mine === seq.current) setBusy("");
    }
  };

  const list = useMemo(() => lastChangedFirst(data?.list || []), [data]);
  const asset = data?.asset || null;
  const editable = Boolean(data?.canEdit);
  const dirty = Boolean(asset) && Object.keys(EMPTY).some((k) => (form[k] ?? "") !== (asset[k] ?? ""));

  const open = (id) => {
    if (busy) return;
    if (!id) {
      seq.current++;
      show({ ...data, asset: null, canEdit: Boolean(data.canAdd), canSend: false });
      return;
    }
    run("load", () => getAssetReg(id), "Unable to load the asset.").then((done) => done && setView("form"));
  };

  const setField = (name, value) => {
    const v = value ?? "";
    if (typing[name] && !typing[name].test(v)) return;
    if (name in FRESH) {
      if (name === "item" || name === "supp") timers.current[`${name}Value`] = v;
      setFresh((p) => ({ ...p, [name]: v }));
      setErrors((p) => ({ ...p, [name]: "" }));
      return;
    }
    setForm((p) => {
      const next = { ...p, [name]: v };
      // Depreciation groups belong to an item group: a new group code clears them.
      if (name === "group" && v !== p.group) Object.assign(next, { grpIt: "", grpComp: "" });
      return next;
    });
    setErrors((p) => ({ ...p, [name]: "", ...(name === "group" ? { grpIt: "", grpComp: "" } : {}) }));
  };

  const total = [
    asset ? asset.original : fresh.original,
    asset ? asset.tax : fresh.tax,
    ...CHARGES.map((k) => form[k]),
  ].reduce((s, v) => s + (Number(v) || 0), 0);

  const handleSave = () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.life || Number(form.life) <= 0) next.life = "Please enter the useful life in months.";
    if (!form.instDate) next.instDate = "Please enter the install date.";
    if (!form.useDate) next.useDate = "Please enter the use date.";
    if (!form.deprType) next.deprType = "Please select the depreciation type.";
    if (!form.curr) next.curr = "Please select the currency.";
    if (!asset) {
      if (!fresh.code.trim()) next.code = "Please enter the asset code.";
      if (!fresh.item) next.item = "Please select the item.";
      if (!fresh.supp) next.supp = "Please select the supplier.";
    }
    setErrors(next);
    if (Object.keys(next).length) return;
    run(
      "save",
      () => (asset ? saveAssetReg(asset.id, form) : saveAssetReg("", { ...form, ...fresh })),
      "Unable to save the asset.",
    );
  };

  const handleSend = async () => {
    if (busy || !data?.canSend || dirty) return;
    if (await confirmAction("Send For Authorization?", assetLabel(asset), { confirmButtonClass: "btn btn-warning" }))
      run("send", () => sendAssetReg(asset.id), "Unable to send the asset.");
  };

  if (!data) return <SDLPageLoader />;

  const groupsOf = (g) => (data.deprGroups || []).filter((o) => o.group === g);
  const ro = { disabled: true };
  const a = asset || {};
  // Read-only values shown in the grid beside the inputs.
  const values = asset
    ? {
        ...form,
        code: a.code || "",
        itemText: a.itemText || "",
        itemSer: a.itemSer || "",
        grn: a.grn || "",
        grnDate: a.grnDate || "",
        billNo: a.billNo || "",
        supplier: a.supplier || "",
        original: money(a.original),
        tax: money(a.tax),
        total: asset ? money(total) : "",
        deprAmtIt: money(a.deprAmtIt),
        residualIt: money(a.residualIt),
        deprAmtComp: money(a.deprAmtComp),
        residualComp: money(a.residualComp),
        profitLoss: money(a.profitLoss),
      }
    : { ...form, ...fresh, itemSer: data.itemSer || "", total: money(total) };
  const isNew = !asset && !taskMode;
  // A field typed in for a new asset; shown as it is for an existing one.
  const newField = (field) => (isNew ? field : [...field.slice(0, 6), ro]);
  const half = "col-lg-6 col-md-12";
  const q = "col-lg-3 col-md-6";
  const fields = [
    newField(["code", "Asset Code", "text", null, isNew, half]),
    isNew
      ? [
          "item",
          "Item Description",
          "select",
          opts.item,
          true,
          half,
          { onSearch: (t) => find("item", t), placeholder: "Type to search items" },
        ]
      : ["itemText", "Item Description", "formula", null, false, half, ro],
    ["descr", "Description", "formula", null, false, half],
    ["itemSer", "Item Series", "formula", null, false, q, ro],
    ["life", "Useful Life [Months]", "number", null, true, q],
    ["group", "Group Code", "select", data.itemGroups, false, q],
    ["location", "Location", "select", data.locations, false, q],
    ["assetType", "Asset Type", "select", data.assetTypes, false, q],
    newField(["grn", "GRN No", "text", null, false, q]),
    newField(["grnDate", "GRN Date", "date", null, false, q]),
    newField(["billNo", "Bill No", "text", null, false, q]),
    ["instDate", "Install Date", "date", null, true, q],
    ["useDate", "Use Date", "date", null, true, q],
    ["deprType", "Depreciation Type", "select", data.deprTypes, true, q],
    isNew
      ? [
          "supp",
          "Supplier",
          "select",
          opts.supp,
          true,
          q,
          { onSearch: (t) => find("supp", t), placeholder: "Type to search" },
        ]
      : ["supplier", "Supplier", "formula", null, false, q, ro],
    ["curr", "Curr Code", "select", data.currencies, true, q],
    ["exch", "Exch Rate", "number", null, false, q],
    newField(["original", "Original Value", "number", null, false, q]),
    newField(["tax", "Tax Amt", "number", null, false, q]),
    ["taxReco", "Tax Reco Amt", "number", null, false, q],
    ["excise", "Excise Amt", "number", null, false, q],
    ["install", "Install Charges", "number", null, false, q],
    ["comm", "Commission Charges", "number", null, false, q],
    ["insur", "Insurance", "number", null, false, q],
    ["other", "Other Charges", "number", null, false, q],
    ["diffExch", "Diff Amt Exch", "number", null, false, q],
    ["total", "Total Value", "formula", null, false, q, ro],
    ["grpIt", "Depr. Group IT", "select", groupsOf(form.group), false, q],
    ["deprAmtIt", "Depr. Amt IT", "formula", null, false, q, ro],
    ["residualIt", "Residual Value IT", "formula", null, false, q, ro],
    ["grpComp", "Depr. Group Comp", "select", groupsOf(form.group), false, q],
    ["deprAmtComp", "Depr. Amt Comp", "formula", null, false, q, ro],
    ["residualComp", "Residual Value Comp", "formula", null, false, q, ro],
    ["profitLoss", "Profit / Loss", "formula", null, false, q, ro],
    ["remarks", "Remarks", "formula", null, false, half],
  ];
  const recordColumns = [
    { field: "code", header: "Asset Code", style: { width: "14%" } },
    { field: "descr", header: "Description" },
    { field: "item", header: "Item", style: { width: "11%" } },
    { field: "location", header: "Location", style: { width: "9%" } },
    {
      field: "total",
      header: "Total Value",
      style: { width: "12%" },
      className: "text-end",
      alignHeader: "right",
      body: (r) => money(r.total),
    },
    { field: "statusText", header: "Status", style: { width: "14%" } },
  ];
  const pageTitle = taskMode ? task.name || TITLE : entry?.screen?.name || TITLE;

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader
        title={pageTitle}
        meta={asset ? <Badge text={asset.statusText} className={STATUS_BADGE[asset.status] || "bg-secondary"} /> : null}
      >
        {!taskMode && (
          <div className="epp-mst-actions epp-ct-actions">
            <EppChangeLogButton
              screen="asset_register"
              code={asset?.id || ""}
              title={asset ? assetLabel(asset) : ""}
              disabled={data.failed}
            />
            <div className="epp-ct-picker">
              <SDLReactSelect
                value={asset?.id || ""}
                options={list.map((r) => ({ value: r.id, label: assetLabel(r) }))}
                onChange={(id) => open(id || "")}
                placeholder={`Assets (${list.length})`}
                isDisabled={Boolean(busy) || data.failed}
                maxShown={200}
              />
            </div>
            <EppViewToggle
              view={view}
              onToggle={() => {
                if (busy) return;
                open("");
                setView(view === "table" ? "form" : "table");
              }}
              disabled={Boolean(busy) || data.failed}
            />
          </div>
        )}
      </EppPageHeader>

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            run("load", () => getAssetRegTask(task.id), "Unable to load the asset.");
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          {view === "table" && !taskMode ? (
            <>
              <EppRecordsTitle>Assets ({list.length})</EppRecordsTitle>
              <EppRecordsTable
                rows={list.map((r) => ({ ...r, code: r.id, assetCode: r.code }))}
                columns={recordColumns.map((c) => (c.field === "code" ? { ...c, field: "assetCode" } : c))}
                openCode={asset?.id ?? null}
                disabled={Boolean(busy)}
                changedWidth="150px"
                onOpen={(id) => open(id)}
              />
            </>
          ) : data.failed ? (
            <div className="text-center text-muted py-5">Unable to load the asset register. Please try again.</div>
          ) : (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                handleSave();
              }}
            >
              <VendorGrid
                fields={fields}
                values={values}
                setField={setField}
                errors={errors}
                disabled={Boolean(busy) || !editable}
                sizes={{ descr: data.sizes?.descr, remarks: data.sizes?.remarks }}
                idPrefix="epp-asr"
              />
              {!asset && (
                <p className="text-muted small mt-3 mb-0 text-center">
                  {editable
                    ? "A new asset: fill in its details and Save. To change an existing one, pick it at the top right."
                    : "Pick an asset at the top right to see its details."}
                </p>
              )}
              {asset?.status === "T" && !taskMode && (
                <p className="text-muted small mt-3 mb-0 text-center">
                  Waiting for authorization: it can be changed again once authorized or rejected.
                </p>
              )}
              {(editable || (!asset && !taskMode)) && (
                <div className="epp-vnd-form-actions">
                  <SaveButton
                    type="submit"
                    onClick={undefined}
                    isSubmitting={busy === "save"}
                    disabled={Boolean(busy) || !editable}
                  />
                  <CancelButton onClick={() => open("")} disabled={Boolean(busy)} />
                  <button
                    type="button"
                    className="btn btn-warning"
                    onClick={handleSend}
                    disabled={Boolean(busy) || !data.canSend || dirty}
                    title={
                      !asset
                        ? "Save the new asset first"
                        : dirty
                          ? "Save first"
                          : !data.canSend
                            ? "Already authorized: change something and save first"
                            : ""
                    }
                  >
                    <i className="ti ti-send me-1" />
                    {busy === "send" ? "Sending..." : "Send For Authorization"}
                  </button>
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </>
  );
};

export default EppAssetRegister;
