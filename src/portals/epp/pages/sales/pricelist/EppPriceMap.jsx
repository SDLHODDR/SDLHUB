import { useEffect, useMemo, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { deletePriceMap, getPriceMap, savePriceMap } from "../../../services/eppPriceMapService";
import { EppRecordsTitle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "./pricelist.css";

const TITLE = "Pricelist Company Product Map";
const EMPTY = { compId: "", catId: "", prodCodes: [], bookRef: "" };
const FAILED = { failed: true, list: [], companies: [], categories: [], products: [], bookSize: 255 };

/*
 * EPP > Sales > Pricelist > Pricelist Company Product Map (old price_cmp_prod_map.php): the pricelist products each
 * company takes. A company + category shows the company's products of that category ticked; saving sets them
 * (unticked ones are removed, after a confirm), with one book reference. The table deletes single mappings and lists
 * the chosen company's (or all) mappings.
 */
const EppPriceMap = ({ entry }) => {
  const [data, setData] = useState(null); // getPriceMap response | FAILED
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // save | <mapping id> (deleting)
  const [search, setSearch] = useState("");

  useEffect(() => {
    let live = true;
    getPriceMap()
      .then((res) => live && setData(ok(res, "Unable to load the mappings.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the mappings." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const list = useMemo(() => data?.list || [], [data]);
  const editable = Boolean(data && data.canEdit && !data.failed);
  const catProducts = useMemo(
    () => (data?.products || []).filter((p) => form.catId && p.catId === form.catId),
    [data, form.catId],
  );
  // The company's current mappings in the chosen category.
  const current = useMemo(
    () =>
      list.filter((m) => form.compId && m.compId === form.compId && catProducts.some((p) => p.value === m.prodCode)),
    [list, form.compId, catProducts],
  );

  // A company + category: tick its mapped products and take their book reference (when they share one).
  const preset = (compId, catId, rows = list) => {
    const inCat = new Set((data?.products || []).filter((p) => p.catId === catId).map((p) => p.value));
    const mine = rows.filter((m) => compId && catId && m.compId === compId && inCat.has(m.prodCode));
    const books = [...new Set(mine.map((m) => m.bookRef))];
    return { prodCodes: [...new Set(mine.map((m) => m.prodCode))], bookRef: books.length === 1 ? books[0] : "" };
  };

  const setField = (name, value) => {
    setErrors((p) => ({ ...p, [name]: "" }));
    setForm((p) => {
      const next = { ...p, [name]: value ?? (name === "prodCodes" ? [] : "") };
      if (name === "compId" || name === "catId") return { ...next, ...preset(next.compId, next.catId) };
      return next;
    });
  };

  const reset = () => {
    setForm(EMPTY);
    setErrors({});
  };

  const save = async () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.compId) next.compId = "Please select the company.";
    if (!form.catId) next.catId = "Please select the category.";
    if (!form.prodCodes.length) next.prodCodes = "Please select at least one product.";
    setErrors(next);
    if (Object.keys(next).length) return;
    const dropped = current.filter((m) => !form.prodCodes.includes(m.prodCode));
    if (
      dropped.length &&
      !(await confirmAction(
        `Remove ${dropped.length} product(s) from ${dropped[0].company}?`,
        dropped.map((m) => m.product || m.prodCode).join(", "),
        { note: "Their packs leave the company's pricelist." },
      ))
    )
      return;
    setBusy("save");
    try {
      const res = await savePriceMap(form);
      const saved = ok(res, "Unable to save the mapping.");
      notifySuccess(res.message);
      setData((p) => ({ ...p, ...saved }));
      setForm((p) => ({ ...p, ...preset(p.compId, p.catId, saved.list || []) }));
      setErrors({});
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErrors(fe);
      else handleError(error, { context: TITLE, fallback: "Unable to save the mapping." });
    } finally {
      setBusy("");
    }
  };

  const remove = async (m) => {
    if (busy || !editable) return;
    if (
      !(await confirmAction(`Delete ${m.product || m.prodCode} from ${m.company}?`, "", {
        note: "Its packs leave the company's pricelist.",
      }))
    )
      return;
    setBusy(m.id);
    try {
      const res = await deletePriceMap(m.id);
      const saved = ok(res, "Unable to delete the mapping.");
      notifySuccess(res.message);
      setData((p) => ({ ...p, ...saved }));
      setForm((p) => ({ ...p, ...preset(p.compId, p.catId, saved.list || []) }));
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to delete the mapping." });
    } finally {
      setBusy("");
    }
  };

  if (data === null) return <SDLPageLoader />;

  const company = (data.companies || []).find((c) => c.value === form.compId);
  const words = search.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const rows = lastChangedFirst(
    list
      .filter((m) => !form.compId || m.compId === form.compId)
      .filter((m) => {
        const text = `${m.company} ${m.prodCode} ${m.product} ${m.category} ${m.bookRef}`.toLowerCase();
        return words.every((w) => text.includes(w));
      }),
  ).map((m) => ({ ...m, busy: Boolean(busy), deleting: busy === m.id }));

  const columns = [
    { header: "#", body: (_r, o) => o.rowIndex + 1, style: { width: "55px" }, className: "text-center" },
    ...(form.compId ? [] : [{ field: "company", header: "Company", sortable: true, style: { width: "18%" } }]),
    {
      field: "product",
      header: "Product",
      sortable: true,
      body: (r) => (
        <>
          <span className="fw-semibold">{r.prodCode}</span> {r.product ? `- ${r.product}` : "(not a product now)"}
        </>
      ),
    },
    { field: "category", header: "Category", sortable: true, style: { width: "18%" } },
    { field: "bookRef", header: "Book Reference", sortable: true, style: { width: "18%" } },
    {
      header: "Last Changed",
      style: { width: "170px" },
      className: "text-nowrap",
      body: (r) =>
        r.changedOn && (
          <>
            {r.changedOn}
            {r.changedBy && <div className="text-muted small">{r.changedBy}</div>}
          </>
        ),
    },
    ...(editable
      ? [
          {
            header: "Action",
            className: "text-center",
            style: { width: "75px" },
            body: (r) => (
              <DeleteButton
                ariaLabel={`Delete ${r.prodCode}`}
                onClick={() => remove(r)}
                disabled={r.busy}
                loading={r.deleting}
              />
            ),
          },
        ]
      : []),
  ];

  const picked = form.prodCodes.length;
  return (
    <>
      <EppPageHeader title={entry?.screen.name || TITLE}>
        <div className="epp-mst-actions epp-ct-actions">
          <EppChangeLogButton screen="price_cmp_prod_map" code="" title="" disabled={data.failed} />
        </div>
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {editable && (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                save();
              }}
            >
              <VendorGrid
                fields={[
                  ["compId", "Company", "select", data.companies || [], true, "col-lg-3 col-md-6"],
                  ["catId", "Category", "select", data.categories || [], true, "col-lg-3 col-md-6"],
                  [
                    "prodCodes",
                    "Products",
                    "multi",
                    catProducts,
                    true,
                    "col-lg-6 col-md-12",
                    { disabled: !form.catId },
                  ],
                  ["bookRef", "Book Ref", "formula", null, false, "col-lg-3 col-md-6"],
                ]}
                values={form}
                setField={setField}
                errors={errors}
                disabled={Boolean(busy)}
                sizes={{ bookRef: data.bookSize }}
                idPrefix="epp-pmp"
              />
              <div className="form-text">
                {form.compId && form.catId
                  ? `${company?.label || ""} has ${current.length} product(s) of this category; saving sets them to the ${picked} ticked.`
                  : "Choose a company and a category: the company's products of that category are ticked; saving sets them."}
              </div>
              <div className="epp-vnd-form-actions">
                <SaveButton type="submit" onClick={undefined} isSubmitting={busy === "save"} disabled={Boolean(busy)}>
                  Save
                </SaveButton>
                <CancelButton onClick={reset} disabled={Boolean(busy)} />
              </div>
            </form>
          )}

          <div className={`epp-prl-bar${editable ? " mt-3" : ""}`}>
            <EppRecordsTitle>
              {company ? `Products of ${company.label}` : "All mappings"} ({rows.length})
            </EppRecordsTitle>
            <input
              type="search"
              className="form-control epp-prl-search"
              placeholder="Search company / product / book ref"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              aria-label="Search mappings"
            />
          </div>
          {/* keyed: the Company column comes and goes, and PrimeReact keeps the cells of unchanged rows */}
          <SDLDataTable
            key={form.compId ? "one" : "all"}
            data={rows}
            columns={columns}
            dataKey="id"
            rows={25}
            tableStyle={{ width: "100%", tableLayout: "fixed" }}
            emptyMessage={data.failed ? "Unable to load the mappings." : "No mappings."}
          />
        </div>
      </div>
    </>
  );
};

export default EppPriceMap;
