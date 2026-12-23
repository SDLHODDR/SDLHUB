import { useEffect, useMemo, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import DeleteButton from "../../../../../shared/components/buttons/DeleteButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { formatDashDate } from "../../../../../shared/utils/formatUtils";
import { addDeprRate, deleteDeprRate, getDeprGroup, saveDeprGroup } from "../../../services/eppDeprGroupService";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import { lastChangedFirst } from "../../../components/common/eppRecordsUtils";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import EppPageHeader from "../../../components/common/EppPageHeader";
import VendorGrid from "../../vendor/common/VendorGrid";
import { fieldErrors } from "../../attendance/attendanceUtils";
import { ok } from "../../outward/outwardUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "./asset.css";

const TITLE = "Item Group";
const EMPTY = { descr: "", itemGroup: "", method: "", purpose: "", type: "" };
const EMPTY_RATE = { perc: "", from: "", to: "" };
const FAILED = { failed: true, list: [], sizes: {}, itemGroups: [], methods: [], purposes: [], types: [] };
const groupLabel = (g) => `${g.descr}${g.itemGroupText ? ` - ${g.itemGroupText}` : ""}`;

/*
 * EPP > Accounts > Asset > Item Group (old depr_item_groups.php "Depreciation Item Groups"): a depreciation group of an
 * item group (method, purpose, type) and its rates by period. The yearly process takes the rate whose dates meet the
 * year, so a group's periods can't overlap.
 */
const EppDeprItemGroups = ({ entry }) => {
  const [data, setData] = useState(null); // getDeprGroup response | FAILED
  const [view, setView] = useState("form");
  const [form, setForm] = useState(EMPTY);
  const [rate, setRate] = useState(EMPTY_RATE);
  const [errors, setErrors] = useState({});
  const [rateErrors, setRateErrors] = useState({});
  const [busy, setBusy] = useState(""); // load | save | rate | del<id>

  useEffect(() => {
    let live = true;
    getDeprGroup()
      .then((res) => live && setData(ok(res, "Unable to load the item groups.")))
      .catch((error) => {
        if (!live || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the item groups." });
        setData(FAILED);
      });
    return () => {
      live = false;
    };
  }, []);

  const list = useMemo(() => lastChangedFirst(data?.list || []), [data]);
  const group = data?.group || null;
  const editable = Boolean(data && data.canEdit && !data.failed);

  // A getDeprGroup / save response: the form shows the group open (or is empty).
  const show = (next) => {
    setData(next);
    const g = next.group;
    setForm(g ? { descr: g.descr, itemGroup: g.itemGroup, method: g.method, purpose: g.purpose, type: g.type } : EMPTY);
    setErrors({});
    setRate(EMPTY_RATE);
    setRateErrors({});
  };

  const open = async (id) => {
    if (busy) return;
    if (!id) {
      show({ ...data, group: undefined, rates: undefined });
      return;
    }
    setBusy("load");
    try {
      show(ok(await getDeprGroup(id), "Unable to load the item group."));
      setView("form");
    } catch (error) {
      handleError(error, { context: TITLE, fallback: "Unable to load the item group." });
    } finally {
      setBusy("");
    }
  };

  const toggleView = () => {
    if (busy) return;
    show({ ...data, group: undefined, rates: undefined });
    setView(view === "table" ? "form" : "table");
  };

  const setField = (name, value) => {
    setForm((p) => ({ ...p, [name]: value ?? "" }));
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const setRateField = (name, value) => {
    const v = value ?? "";
    if (name === "perc" && !/^\d{0,3}(\.\d{0,4})?$/.test(v)) return;
    setRate((p) => ({ ...p, [name]: v }));
    setRateErrors((p) => ({ ...p, [name]: "" }));
  };

  // Runs a save; field errors go to setErr.
  const run = async (what, call, fallback, setErr) => {
    setBusy(what);
    try {
      const res = await call();
      const saved = ok(res, fallback);
      notifySuccess(res.message);
      show(saved);
    } catch (error) {
      const fe = fieldErrors(error);
      if (Object.keys(fe).length) setErr(fe);
      else handleError(error, { context: TITLE, fallback });
    } finally {
      setBusy("");
    }
  };

  const save = () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.descr.trim()) next.descr = "Please enter the description.";
    if (!form.itemGroup) next.itemGroup = "Please select the item group.";
    if (!form.method) next.method = "Please select the depreciation method.";
    if (!form.purpose) next.purpose = "Please select the purpose.";
    if (!form.type) next.type = "Please select the depreciation type.";
    setErrors(next);
    if (Object.keys(next).length) return;
    run("save", () => saveDeprGroup(group?.id || "", form), "Unable to save the item group.", setErrors);
  };

  const addRate = () => {
    if (busy || !editable || !group) return;
    const next = {};
    if (!rate.perc || Number(rate.perc) <= 0 || Number(rate.perc) > 100)
      next.perc = "Please enter a depreciation % above 0, at most 100.";
    if (!rate.from) next.from = "Please enter the effective from date.";
    if (!rate.to) next.to = "Please enter the effective to date.";
    else if (rate.from && rate.to < rate.from) next.to = "The effective to date can't be before the from date.";
    setRateErrors(next);
    if (Object.keys(next).length) return;
    run("rate", () => addDeprRate(group.id, rate), "Unable to add the rate.", setRateErrors);
  };

  const removeRate = async (r) => {
    if (busy || !editable) return;
    const period = `${formatDashDate(r.from)} to ${formatDashDate(r.to)}`;
    if (!(await confirmAction(`Delete the rate of ${r.perc}%?`, period))) return;
    run(
      `del${r.id}`,
      () => deleteDeprRate(group.id, r.id),
      "Unable to delete the rate.",
      () => {},
    );
  };

  if (!data) return <SDLPageLoader />;

  const pageTitle = entry?.screen?.name || TITLE;
  const rates = data.rates || [];
  const rateRows = rates.map((r) => ({ ...r, busy: Boolean(busy) }));
  const rateColumns = [
    { field: "perc", header: "Depreciation (%)", className: "text-end", alignHeader: "right" },
    { header: "Effective From", body: (r) => formatDashDate(r.from) },
    { header: "Effective To", body: (r) => (r.to ? formatDashDate(r.to) : "") },
    ...(editable
      ? [
          {
            header: "Action",
            className: "text-center",
            style: { width: "80px" },
            body: (r) => (
              <DeleteButton
                ariaLabel={`Delete the rate of ${r.perc}%`}
                onClick={() => removeRate(r)}
                disabled={r.busy}
              />
            ),
          },
        ]
      : []),
  ];
  const recordColumns = [
    { field: "descr", header: "Description" },
    { field: "itemGroupText", header: "Item Group", style: { width: "15%" } },
    { field: "methodText", header: "Depreciation Method", style: { width: "15%" } },
    { field: "purposeText", header: "Purpose", style: { width: "12%" } },
    { field: "typeText", header: "Depreciation Type", style: { width: "12%" } },
    { field: "rates", header: "Rates", style: { width: "7%" }, className: "text-end", alignHeader: "right" },
  ];

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader title={pageTitle}>
        <div className="epp-mst-actions epp-ct-actions">
          <EppChangeLogButton
            screen="depr_item_groups"
            code={group?.id || ""}
            title={group ? groupLabel(group) : ""}
            disabled={data.failed}
          />
          <div className="epp-ct-picker">
            <SDLReactSelect
              value={group?.id || ""}
              options={list.map((g) => ({ value: g.id, label: groupLabel(g) }))}
              onChange={(id) => open(id || "")}
              placeholder={`Item Groups (${list.length})`}
              isDisabled={Boolean(busy) || data.failed}
            />
          </div>
          <EppViewToggle view={view} onToggle={toggleView} disabled={Boolean(busy) || data.failed} />
        </div>
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {view === "table" ? (
            <>
              <EppRecordsTitle>Item Groups ({list.length})</EppRecordsTitle>
              <EppRecordsTable
                rows={list.map((g) => ({ ...g, code: g.id }))}
                columns={recordColumns}
                openCode={group?.id ?? null}
                disabled={Boolean(busy)}
                changedWidth="150px"
                onOpen={(id) => open(id)}
              />
            </>
          ) : (
            <>
              <form
                noValidate
                onSubmit={(event) => {
                  event.preventDefault();
                  save();
                }}
              >
                <VendorGrid
                  fields={[
                    ["descr", "Description", "formula", null, true, "col-lg-6 col-md-12"],
                    ["itemGroup", "Item Group", "select", data.itemGroups, true, "col-lg-3 col-md-6"],
                    ["method", "Depreciation Method", "select", data.methods, true, "col-lg-3 col-md-6"],
                    ["purpose", "Purpose", "select", data.purposes, true, "col-lg-3 col-md-6"],
                    ["type", "Depreciation Type", "select", data.types, true, "col-lg-3 col-md-6"],
                  ]}
                  values={form}
                  setField={setField}
                  errors={errors}
                  disabled={Boolean(busy) || !editable}
                  sizes={{ descr: data.sizes?.descr }}
                  idPrefix="epp-dig"
                />
                {editable && (
                  <div className="epp-vnd-form-actions">
                    <SaveButton
                      type="submit"
                      onClick={undefined}
                      isSubmitting={busy === "save"}
                      disabled={Boolean(busy)}
                    >
                      {group ? "Update" : "Save"}
                    </SaveButton>
                    <CancelButton onClick={() => open("")} disabled={Boolean(busy)} />
                  </div>
                )}
              </form>

              {group && (
                <div className="epp-dig-rates">
                  <EppRecordsTitle>Rates ({rates.length})</EppRecordsTitle>
                  {editable && (
                    <form
                      noValidate
                      className="epp-dig-rate-form"
                      onSubmit={(event) => {
                        event.preventDefault();
                        addRate();
                      }}
                    >
                      <VendorGrid
                        fields={[
                          ["perc", "Depreciation %", "number", null, true, "col-lg-3 col-md-4"],
                          ["from", "Effective From", "date", null, true, "col-lg-3 col-md-4"],
                          ["to", "Effective To", "date", null, true, "col-lg-3 col-md-4"],
                        ]}
                        values={rate}
                        setField={setRateField}
                        errors={rateErrors}
                        disabled={Boolean(busy)}
                        idPrefix="epp-dig-rate"
                      />
                      <div className="epp-dig-rate-add">
                        <button type="submit" className="btn btn-primary" disabled={Boolean(busy)}>
                          {busy === "rate" ? "Adding..." : "Add Rate"}
                        </button>
                      </div>
                    </form>
                  )}
                  <SDLDataTable
                    data={rateRows}
                    columns={rateColumns}
                    dataKey="id"
                    rows={25}
                    tableStyle={{ width: "100%", tableLayout: "fixed" }}
                    emptyMessage="No rates yet."
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppDeprItemGroups;
