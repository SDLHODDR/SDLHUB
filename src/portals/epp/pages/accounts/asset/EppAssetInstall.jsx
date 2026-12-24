import { useEffect, useMemo, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { notifySuccess } from "../../../../../shared/services/alertService";
import { getAssetInstall, saveAssetInstall } from "../../../services/eppAssetInstallService";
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

const TITLE = "Asset Installation";
const FAILED = { failed: true, list: [], install: null, assets: [], locations: [], sizes: {} };
const EMPTY = { code: "", instDate: "", location: "", descr: "", useDate: "", original: "", remarks: "", install: "" };
// Filled from the picked asset's register details when still empty.
const FROM_ASSET = ["descr", "original", "location", "instDate", "useDate"];
const AMOUNT_RE = /^\d{0,12}(\.\d{0,2})?$/;
const typing = { original: AMOUNT_RE, install: AMOUNT_RE };
const formOf = (r) => (r ? Object.fromEntries(Object.keys(EMPTY).map((k) => [k, r[k] ?? ""])) : EMPTY);
const money = (v) =>
  v === "" || v == null
    ? ""
    : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/*
 * EPP > Accounts > Asset > Asset Install (old asset_install.php): an asset's installation at the site (one per asset).
 * With nothing picked the form adds one (the site's assets not installed yet); pick an install at the top right to
 * change it. Save only, as the old page (no authorization; the register isn't changed).
 */
const EppAssetInstall = ({ entry }) => {
  const [data, setData] = useState(null); // getAssetInstall response | FAILED
  const [view, setView] = useState("form");
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [busy, setBusy] = useState(""); // "" | load | save
  const seq = useRef(0);

  const show = (next) => {
    setData(next);
    setForm(formOf(next.install));
    setErrors({});
  };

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

  useEffect(() => {
    const mine = ++seq.current;
    getAssetInstall()
      .then((res) => mine === seq.current && show(ok(res, "Unable to load the asset installs.")))
      .catch((error) => {
        if (mine !== seq.current || error?.cancelled) return;
        handleError(error, { context: TITLE, fallback: "Unable to load the asset installs." });
        setData(FAILED);
      });
  }, []);

  const list = useMemo(() => lastChangedFirst(data?.list || []), [data]);
  const install = data?.install || null;
  const editable = Boolean(data?.canEdit) && !data?.failed;

  // Nothing picked: a new install, with the not-installed assets to choose from.
  const open = (id) => {
    if (busy) return;
    run("load", () => getAssetInstall(id), "Unable to load the asset install.").then(
      (done) => done && id && setView("form"),
    );
  };

  const setField = (name, value) => {
    const v = value ?? "";
    if (typing[name] && !typing[name].test(v)) return;
    setForm((p) => {
      const next = { ...p, [name]: v };
      if (name === "code" && v !== p.code) {
        const a = (data?.assets || []).find((o) => o.value === v);
        if (a) FROM_ASSET.forEach((k) => !next[k] && a[k] && (next[k] = a[k]));
      }
      return next;
    });
    setErrors((p) => ({ ...p, [name]: "" }));
  };

  const handleSave = () => {
    if (busy || !editable) return;
    const next = {};
    if (!form.code) next.code = "Please select the asset.";
    if (!form.instDate) next.instDate = "Please enter the install date.";
    if (!form.location) next.location = "Please select the location.";
    if (form.install === "") next.install = "Please enter the install charges (0 when none).";
    setErrors(next);
    if (Object.keys(next).length) return;
    run("save", () => saveAssetInstall(install?.id || "", form), "Unable to save the asset install.");
  };

  if (!data) return <SDLPageLoader />;

  const half = "col-lg-6 col-md-12";
  const q = "col-lg-3 col-md-6";
  const fields = [
    ["code", "Asset Code", "select", data.assets, true, half, { placeholder: `Please Select (${data.assets.length})` }],
    ["instDate", "Install Date", "date", null, true, q],
    ["location", "Location", "select", data.locations, true, q],
    ["descr", "Description", "text", null, false, half],
    ["useDate", "Use Date", "date", null, false, q],
    ["original", "Original Value", "number", null, false, q],
    ["remarks", "Remarks", "text", null, false, half],
    ["install", "Install Charges", "number", null, true, q],
  ];
  const label = (r) => r.label || r.code;
  const recordColumns = [
    { field: "label", header: "Asset" },
    { field: "descr", header: "Description", style: { width: "22%" } },
    { field: "location", header: "Location", style: { width: "10%" } },
    { field: "instDate", header: "Install Date", style: { width: "12%" } },
    {
      field: "install",
      header: "Install Charges",
      style: { width: "13%" },
      className: "text-end",
      alignHeader: "right",
      body: (r) => money(r.install),
    },
  ];

  return (
    <>
      {busy === "load" && <SDLPageLoader />}
      <EppPageHeader title={entry?.screen?.name || TITLE}>
        <div className="epp-mst-actions epp-ct-actions">
          <EppChangeLogButton
            screen="asset_install"
            code={install?.id || ""}
            title={install ? label(list.find((r) => r.id === install.id) || install) : ""}
            disabled={data.failed}
          />
          <div className="epp-ct-picker">
            <SDLReactSelect
              value={install?.id || ""}
              options={list.map((r) => ({ value: r.id, label: label(r) }))}
              onChange={(id) => open(id || "")}
              placeholder={`Installs (${list.length})`}
              isDisabled={Boolean(busy) || data.failed}
              maxShown={200}
            />
          </div>
          <EppViewToggle
            view={view}
            onToggle={() => {
              if (busy) return;
              if (install) open("");
              setView(view === "table" ? "form" : "table");
            }}
            disabled={Boolean(busy) || data.failed}
          />
        </div>
      </EppPageHeader>

      <div className="card">
        <div className="card-body">
          {view === "table" ? (
            <>
              <EppRecordsTitle>Asset Installs ({list.length})</EppRecordsTitle>
              <EppRecordsTable
                rows={list.map((r) => ({ ...r, code: r.id }))}
                columns={recordColumns}
                openCode={install?.id ?? null}
                disabled={Boolean(busy)}
                changedWidth="150px"
                onOpen={(id) => open(id)}
              />
            </>
          ) : data.failed ? (
            <div className="text-center text-muted py-5">Unable to load the asset installs. Please try again.</div>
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
                values={form}
                setField={setField}
                errors={errors}
                disabled={Boolean(busy) || !editable}
                sizes={{ descr: data.sizes?.descr, remarks: data.sizes?.remarks }}
                idPrefix="epp-asi"
              />
              {!install && editable && (
                <p className="text-muted small mt-3 mb-0 text-center">
                  A new install: pick the asset and Save. To change an install, pick it at the top right.
                </p>
              )}
              {editable && (
                <div className="epp-vnd-form-actions">
                  <SaveButton
                    type="submit"
                    onClick={undefined}
                    isSubmitting={busy === "save"}
                    disabled={Boolean(busy)}
                  />
                  <CancelButton onClick={() => open("")} disabled={Boolean(busy)} />
                </div>
              )}
            </form>
          )}
        </div>
      </div>
    </>
  );
};

export default EppAssetInstall;
