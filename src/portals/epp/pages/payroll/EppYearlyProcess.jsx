import { useEffect, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SaveButton from "../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../shared/services/errorHandler";
import { notifyInfo } from "../../../../shared/services/alertService";
import { getYearlyProcessSetup } from "../../services/eppYearlyProcessService";
import { EPP_HOME } from "../../menu/eppMenuData";
import VendorGrid from "../vendor/common/VendorGrid";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";

const PROCESSES = [{ value: "deprcal", label: "Depreciation Calculation" }];
const EMPTY = { acctPrd: "", itemGrp: "" };
const COL = "col-lg-4 col-md-6";

/*
 * EPP > Admin > Payroll Process > Yearly Process (old yearly_process.php): choose a process on the
 * left and fill its form on the right. Its one process, Depreciation Calculation, takes the
 * accounting period and item group. Process isn't available yet: the old calculation never saved
 * anything, and it is to be built once Accounts confirms the depreciation rules.
 */
const EppYearlyProcess = ({ entry }) => {
  const [setup, setSetup] = useState(null);
  const [process, setProcess] = useState("");
  const [form, setForm] = useState(EMPTY);
  const [errors, setErrors] = useState({});

  useEffect(() => {
    let active = true;
    getYearlyProcessSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (active) setSetup(res.data);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load yearly process", fallback: "Unable to load the page." });
        setSetup({ acctPeriods: [], itemGroups: [], failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  const choose = (value) => {
    setProcess(value);
    setForm(EMPTY);
    setErrors({});
  };

  const setField = (name, value) => {
    setForm((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
  };

  const handleProcess = () => {
    const found = {};
    if (!form.acctPrd) found.acctPrd = "Please select the a/c period.";
    if (!form.itemGrp) found.itemGrp = "Please select the item group.";
    setErrors(found);
    if (Object.keys(found).length) return;
    notifyInfo(
      "Depreciation calculation isn't available in the new EPP yet. It will be added once Accounts confirms the depreciation rules.",
      "Not available yet",
    );
  };

  const pageTitle = entry?.screen.name || "Yearly Process";
  if (setup === null) return <SDLPageLoader />;

  const fields = [
    ["acctPrd", "A/c Period", "select", setup.acctPeriods, true, COL],
    ["itemGrp", "Item Group", "select", setup.itemGroups, true, COL],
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
            { text: entry?.module.name || "Admin" },
            { text: entry?.menu.name || "Payroll Process" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">Yearly Process</h5>
          </div>

          <div className="row">
            <div className="col-md-3 epp-proc-list">
              {PROCESSES.map((p) => (
                <div className="form-check" key={p.value}>
                  <input
                    id={`epp-yp-${p.value}`}
                    type="radio"
                    name="epp-yp-process"
                    className="form-check-input"
                    checked={process === p.value}
                    onChange={() => choose(p.value)}
                    disabled={setup.failed}
                  />
                  <label className="form-check-label" htmlFor={`epp-yp-${p.value}`}>
                    {p.label}
                  </label>
                </div>
              ))}
            </div>

            <div className="col-md-9">
              {!process && <div className="text-muted py-4">Choose a process on the left.</div>}
              {process === "deprcal" && (
                <>
                  <VendorGrid
                    fields={fields}
                    values={form}
                    setField={setField}
                    errors={errors}
                    disabled={setup.failed}
                    idPrefix="epp-yp"
                  />
                  <div className="row">
                    <div className="col-lg-8">
                      <div className="epp-vnd-form-actions">
                        <SaveButton onClick={handleProcess} disabled={setup.failed}>
                          Process
                        </SaveButton>
                        <CancelButton onClick={() => choose("")} />
                      </div>
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default EppYearlyProcess;
