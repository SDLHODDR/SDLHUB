import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import EditButton from "../../../../../shared/components/buttons/EditButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import {
  getPricePackDefaults,
  getPricePackSdlItems,
  getPriceProd,
  getPriceProdNextCode,
  savePricePack,
  savePriceProduct,
} from "../../../services/eppPriceProdService";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import EppTabs from "../../../components/common/EppTabs";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";

const TITLE = "Pricelist Prods and Packs";
const EMPTY = { catId: "", code: "", name: "" };
const EMPTY_PACK = { id: "", trade: "", code: "", name: "", sdlCode: "" };
const FAILED = { failed: true, list: [], categories: [], trades: [], sizes: {} };

const COLUMNS = [
  { field: "productCode", header: "Product Code", sortable: true, className: "fw-semibold", style: { width: "140px" } },
  { field: "name", header: "Product Name", sortable: true },
  { field: "category", header: "Category", sortable: true, style: { width: "220px" } },
  {
    field: "packs",
    header: "Packs",
    sortable: true,
    className: "text-end",
    alignHeader: "right",
    style: { width: "90px" },
  },
];

const valuesOf = (p) => (p ? { catId: p.catId, code: p.code, name: p.name } : EMPTY);

/*
 * EPP > Sales > Pricelist > Pricelist Prods and Packs (old price_pack.php, "Product Maintenance"): a pricelist product
 * (category, code, name; Product tab) and its packs (Packs tab, once saved: a trade, pack code / name and the SDL item).
 * A new product's code is suggested from its category; a pack's code / name from the product and the trade.
 */
const EppPriceProd = ({ entry }) => {
  const [data, setData] = useState(null); // getPriceProd response | FAILED
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [pack, setPack] = useState(EMPTY_PACK);
  const [packErrors, setPackErrors] = useState({});
  const [sdlItems, setSdlItems] = useState([]);
  const [tab, setTab] = useState("product");
  const [busy, setBusy] = useState(""); // load | save | pack | defaults
  const [view, setView] = useState("form"); // form | table
  const suggested = useRef(""); // the code last suggested (replaced when the category changes)
  const sdlSeq = useRef(0);
  const sdlTimer = useRef(null);

  useEffect(() => {
    let live = true;
    getPriceProd()
      .then((res) => live && setData(ok(res, "Unable to load the products.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the products." });
        setData(FAILED);
      });
    return () => {
      live = false;
      clearTimeout(sdlTimer.current);
    };
  }, []);

  const list = useMemo(() => data?.list || [], [data]);
  const options = useMemo(() => list.map((r) => ({ value: r.id, label: `${r.code} - ${r.name}` })), [list]);
  const tableRows = useMemo(
    () => lastChangedFirst(list.map((r) => ({ ...r, productCode: r.code, code: r.id }))),
    [list],
  );
  const record = data?.product || null;
  const packs = useMemo(() => data?.packs || [], [data]);
  const editable = Boolean(data && data.canEdit && !data.failed);

  const clearPack = () => {
    setPack(EMPTY_PACK);
    setPackErrors({});
    setSdlItems([]);
    sdlSeq.current++;
  };

  const show = (res, nextTab = null) => {
    setData((p) => ({ ...p, ...res, product: res.product || null, packs: res.packs || [] }));
    setForm(valuesOf(res.product));
    setErrors({});
    clearPack();
    suggested.current = "";
    if (nextTab) setTab(nextTab);
  };

  const reset = () => {
    setForm(EMPTY);
    setErrors({});
    clearPack();
    suggested.current = "";
    setTab("product");
    setData((p) => ({ ...p, product: null, packs: [] }));
  };

  const open = async (id) => {
    if (busy) return;
    setBusy("load");
    try {
      show(ok(await getPriceProd(id), "Unable to load the product."));
      setView("form");
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to load the product." });
    } finally {
      setBusy("");
    }
  };

  const toggleView = () => {
    if (busy) return;
    reset();
    setView(view === "table" ? "form" : "table");
  };

  const setField = async (name, value) => {
    setForm((p) => ({ ...p, [name]: value ?? "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
    // A new product: its code follows the category (unless typed over).
    if (name === "catId" && !record && value) {
      try {
        const { code } = ok(await getPriceProdNextCode(value), "Unable to suggest the code.");
        setForm((p) => (p.code === "" || p.code === suggested.current ? { ...p, code } : p));
        suggested.current = code;
      } catch (error) {
        handleError(error, { context: TITLE, fallback: "Unable to suggest the code." });
      }
    }
  };

  const save = async () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.catId) next.catId = "Please select the category.";
    if (!form.code.trim()) next.code = "Please enter the product code.";
    if (!form.name.trim()) next.name = "Please enter the product name.";
    setErrors(next);
    if (Object.keys(next).length) return;
    setBusy("save");
    try {
      const res = await savePriceProduct(record?.id || "", form);
      const saved = ok(res, "Unable to save the product.");
      notifySuccess(res.message);
      show(saved, record ? null : "packs");
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: TITLE, fallback: "Unable to save the product." });
    } finally {
      setBusy("");
    }
  };

  // The SDL items for a pack code, plus any item matching `q` (typed in the field); `keep`: an item to keep offered
  // (the selected one).
  const loadSdl = (code, q = "", keep = null) => {
    const mine = ++sdlSeq.current;
    clearTimeout(sdlTimer.current);
    const text = q.trim();
    if (!code && text.length < 2) {
      setSdlItems(keep ? [keep] : []);
      return;
    }
    sdlTimer.current = setTimeout(async () => {
      try {
        const res = ok(await getPricePackSdlItems(code, text.length >= 2 ? text : ""), "Unable to load the SDL items.");
        if (mine !== sdlSeq.current) return;
        const items = res.sdlItems || [];
        setSdlItems(keep && !items.some((o) => o.value === keep.value) ? [keep, ...items] : items);
      } catch (error) {
        if (mine === sdlSeq.current) handleError(error, { context: TITLE, fallback: "Unable to load the SDL items." });
      }
    }, 350);
  };
  const sdlSelected = () => sdlItems.find((o) => o.value === pack.sdlCode) || null;
  const searchSdl = (text) => loadSdl(pack.code.trim().toUpperCase(), text || "", sdlSelected());

  const setPackField = async (name, value) => {
    const v = value ?? "";
    setPack((p) => ({ ...p, [name]: v }));
    setPackErrors((p) => ({ ...p, [name]: "" }));
    if (name === "code") loadSdl(v.trim().toUpperCase(), "", sdlSelected());
    // A new pack: its code, name and SDL items follow the trade.
    if (name === "trade" && v && !pack.id) {
      const mine = ++sdlSeq.current;
      setBusy("defaults");
      try {
        const d = ok(await getPricePackDefaults(record.id, v), "Unable to fill the pack.");
        if (mine !== sdlSeq.current) return;
        setPack((p) => ({ ...p, code: d.packCode, name: d.packName, sdlCode: "" }));
        setSdlItems(d.sdlItems || []);
      } catch (error) {
        handleError(error, { context: TITLE, fallback: "Unable to fill the pack." });
      } finally {
        setBusy("");
      }
    }
  };

  const editPack = (r) => {
    setPack({ id: r.id, trade: r.trade, code: r.code, name: r.name, sdlCode: r.sdlCode });
    setPackErrors({});
    loadSdl(r.code, "", r.sdlCode ? { value: r.sdlCode, label: `${r.sdlCode} - ${r.sdlText}` } : null);
  };

  const savePack = async () => {
    if (busy || !editable || !record) return;
    const next = {};
    if (!pack.trade) next.trade = "Please select the trade.";
    if (!pack.code.trim()) next.code = "Please enter the pack code.";
    if (!pack.name.trim()) next.name = "Please enter the pack name.";
    setPackErrors(next);
    if (Object.keys(next).length) return;
    setBusy("pack");
    try {
      const res = await savePricePack(record.id, pack);
      const saved = ok(res, "Unable to save the pack.");
      notifySuccess(res.message);
      show(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setPackErrors(fe);
      else handleError(error, { context: TITLE, fallback: "Unable to save the pack." });
    } finally {
      setBusy("");
    }
  };

  if (data === null) return <SDLPageLoader />;

  const pageTitle = entry?.screen.name || TITLE;
  const disabled = !editable || Boolean(busy);
  const sizes = data.sizes || {};
  const codeLocked = Boolean(record && (record.packs > 0 || record.companies > 0));
  // A trade once per product: the others' trades aren't offered (the open pack keeps its own).
  const usedTrades = packs.filter((k) => k.id !== pack.id).map((k) => k.trade);
  const tradeOpts = (data.trades || []).filter((o) => !usedTrades.includes(o.value));

  const packColumns = [
    { header: "#", body: (_r, o) => o.rowIndex + 1, style: { width: "50px" }, className: "text-center" },
    { field: "code", header: "Pack Code", className: "fw-semibold", style: { width: "150px" } },
    { field: "name", header: "Pack Name" },
    { field: "tradeText", header: "Trade", style: { width: "140px" }, body: (r) => r.tradeText || r.trade || "-" },
    {
      field: "sdlCode",
      header: "SDL Pack Code",
      style: { width: "260px" },
      body: (r) => (r.sdlCode ? `${r.sdlCode} - ${r.sdlText || ""}` : "-"),
    },
    ...(editable
      ? [
          {
            header: "Action",
            className: "text-center",
            style: { width: "75px" },
            body: (r) => <EditButton ariaLabel={`Edit ${r.code}`} onClick={() => editPack(r)} disabled={r.busy} />,
          },
        ]
      : []),
  ];

  const productTab = (
    <form
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <VendorGrid
        fields={[
          ["catId", "Category", "select", data.categories || [], true, "col-lg-4 col-md-6"],
          ["code", "Product Code", "text", null, true, "col-lg-3 col-md-6", { disabled: codeLocked }],
          ["name", "Product Name", "text", null, true, "col-lg-5 col-md-12"],
        ]}
        values={form}
        setField={setField}
        errors={errors}
        disabled={disabled}
        sizes={{ code: sizes.prodCode, name: sizes.prodName }}
        idPrefix="epp-ppk"
      />
      {!record && <div className="form-text">The product code is suggested from the category; it can be changed.</div>}
      {codeLocked && editable && (
        <div className="form-text">
          The product code can&apos;t change: its packs{record.companies > 0 ? " and company mappings" : ""} use it.
        </div>
      )}
      <div className="epp-vnd-form-actions">
        {editable && (
          <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "save"} disabled={Boolean(busy)}>
            {record ? "Update" : "Save"}
          </SaveButton>
        )}
        <CancelButton onClick={reset} disabled={Boolean(busy)} />
      </div>
    </form>
  );

  const packsTab = record && (
    <>
      {editable && (
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            savePack();
          }}
        >
          <VendorGrid
            fields={[
              ["trade", "Trade", "select", tradeOpts, true, "col-lg-3 col-md-6", { loading: busy === "defaults" }],
              ["code", "Pack Code", "text", null, true, "col-lg-3 col-md-6", { disabled: Boolean(pack.id) }],
              ["name", "Pack Name", "text", null, true, "col-lg-3 col-md-6"],
              [
                "sdlCode",
                "SDL Pack Code",
                "select",
                sdlItems,
                false,
                "col-lg-3 col-md-6",
                { onSearch: searchSdl, placeholder: "Type to search items" },
              ],
            ]}
            values={pack}
            setField={setPackField}
            errors={packErrors}
            disabled={Boolean(busy) && busy !== "defaults"}
            sizes={{ code: sizes.packCode, name: sizes.packName }}
            idPrefix="epp-ppk-pack"
          />
          <div className="form-text">
            Choosing a trade fills the pack code and name from {record.code} - {record.name}; the SDL pack code lists
            the items marked with the pack code; type 2+ letters to search any item.
          </div>
          <div className="epp-vnd-form-actions">
            <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "pack"} disabled={Boolean(busy)}>
              {pack.id ? "Update Pack" : "Add Pack"}
            </SaveButton>
            {(pack.id || pack.trade || pack.code || pack.name) && (
              <CancelButton onClick={clearPack} disabled={busy === "pack"} />
            )}
          </div>
        </form>
      )}
      <EppRecordsTitle>
        Packs of {record.name} ({packs.length})
      </EppRecordsTitle>
      <SDLDataTable
        data={packs.map((r) => ({ ...r, editing: r.id === pack.id, busy: Boolean(busy) }))}
        columns={packColumns}
        dataKey="id"
        tableStyle={{ width: "100%", tableLayout: "fixed" }}
        rowClassName={(r) => (r.editing ? "table-active" : "")}
        emptyMessage="No packs yet."
      />
    </>
  );

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader title={pageTitle}>
        <div className="epp-mst-actions epp-ct-actions">
          <EppChangeLogButton
            screen="price_pack"
            code={record?.id || ""}
            title={record ? `${record.code} - ${record.name}` : ""}
            disabled={data.failed}
          />
          <div className="epp-ct-picker">
            <SDLReactSelect
              value={record?.id || ""}
              options={options}
              onChange={(next) => next && (next !== record?.id || view === "table") && open(next)}
              placeholder={`Products (${list.length})`}
              isClearable={false}
              isDisabled={Boolean(busy) || data.failed}
            />
          </div>
          <EppViewToggle view={view} onToggle={toggleView} disabled={Boolean(busy) || data.failed} />
        </div>
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {view === "table" && !data.failed && (
            <EppRecordsTable
              rows={tableRows}
              columns={COLUMNS}
              changedWidth="190px"
              openCode={null}
              onOpen={(id) => open(id)}
              disabled={Boolean(busy)}
              view={!editable}
            />
          )}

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
              <EppTabs
                tabs={[
                  { key: "product", label: "Product" },
                  ...(record ? [{ key: "packs", label: "Packs", count: packs.length }] : []),
                ]}
                active={record ? tab : "product"}
                onChange={setTab}
              >
                {record && tab === "packs" ? packsTab : productTab}
              </EppTabs>
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppPriceProd;
