import { useState } from "react";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../../shared/services/alertService";
import { copyCadreAd, getCadreAdCopy } from "../../../services/eppCadreAdService";
import VendorGrid from "../../vendor/common/VendorGrid";
import { cadreAdColumns } from "./cadreAdColumns";
import "../../../components/common/eppGetData.css";

const EMPTY = { fromPayTable: "", fromCadre: "", toPayTable: "", toCadre: "" };
const COLUMNS = cadreAdColumns(false);

/*
 * Copy Pay Table (as the old tab): pick the "from" and "to" pay table + cadre, Get Data shows
 * both lists side by side, Copy Data replaces the "to" list with a copy of the "from" one.
 * onCopied(payTable, cadre): the "to" pair, after a copy.
 */
const CadreCopyTab = ({ setup, readOnly, onCopied }) => {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [lists, setLists] = useState(null); // { pair, from, to }
  const [busy, setBusy] = useState("");

  const fields = [
    ["fromPayTable", "Pay Table From", "select", setup.payTables, true, "col-xl-3 col-md-6"],
    ["fromCadre", "Cadre From", "select", setup.cadres, true, "col-xl-3 col-md-6"],
    ["toPayTable", "Pay Table To", "select", setup.payTables, true, "col-xl-3 col-md-6"],
    ["toCadre", "Cadre To", "select", setup.cadres, true, "col-xl-3 col-md-6"],
  ];
  const label = (code, list) => list.find((o) => o.value === code)?.label || code;

  const setField = (name, value) => {
    setValues((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => ({ ...prev, [name]: "" }));
    setLists(null); // the lists shown are of the pairs as they were
  };

  const getData = async () => {
    const next = {};
    fields.forEach(([name, text]) => {
      if (!values[name]) next[name] = `Please select the ${text.toLowerCase()}.`;
    });
    setErrors(next);
    if (Object.keys(next).length || busy) return;
    setBusy("get");
    try {
      const res = await getCadreAdCopy(values);
      if (!res?.status) throw new Error(res?.message || "Unable to load the data.");
      setLists({ pair: { ...values }, ...res.data });
    } catch (error) {
      handleError(error, { context: "Load pay tables", fallback: "Unable to load the data." });
    } finally {
      setBusy("");
    }
  };

  const copy = async () => {
    if (!lists || busy) return;
    const { pair } = lists;
    if (pair.fromPayTable === pair.toPayTable && pair.fromCadre === pair.toCadre) {
      setErrors({ toCadre: "Please select a different pay table or cadre to copy to." });
      return;
    }
    const ok = await confirmAction(
      "Copy the AD codes?",
      `${label(pair.toPayTable, setup.payTables)} / ${label(pair.toCadre, setup.cadres)}: its ${lists.to.length} AD code(s) will be replaced by the ${lists.from.length} of ${label(pair.fromPayTable, setup.payTables)} / ${label(pair.fromCadre, setup.cadres)}.`,
      { note: "The current AD codes of the pay table + cadre copied to are deleted." },
    );
    if (!ok) return;
    setBusy("copy");
    try {
      const res = await copyCadreAd(pair);
      if (!res?.status) throw new Error(res?.message || "Unable to copy.");
      notifySuccess(res.message || "Copied.");
      setLists({ pair, ...res.data });
      onCopied(pair.toPayTable, pair.toCadre);
    } catch (error) {
      handleError(error, { context: "Copy pay table", fallback: "Unable to copy." });
    } finally {
      setBusy("");
    }
  };

  const table = (title, rows) => (
    <div className="col-xl-6">
      <h6 className="mb-2">
        {title} <span className="epp-mst-count ms-1">{rows.length}</span>
      </h6>
      <SDLDataTable
        data={rows}
        columns={COLUMNS}
        dataKey="id"
        paginator={rows.length > 25}
        rows={25}
        tableStyle={{ minWidth: "560px" }}
        emptyMessage="No AD codes."
      />
    </div>
  );

  return (
    <>
      <form
        noValidate
        className="epp-vnd-inline-form"
        onSubmit={(event) => {
          event.preventDefault();
          getData();
        }}
      >
        <VendorGrid
          fields={fields}
          values={values}
          setField={setField}
          errors={errors}
          disabled={Boolean(busy)}
          idPrefix="epp-cad-copy"
        />
        <div className="epp-vnd-form-actions">
          <SaveButton className="epp-get-btn" type="submit" onClick={undefined} isSubmitting={busy === "get"}>
            Get Data
          </SaveButton>
          <CancelButton
            onClick={() => {
              setValues(EMPTY);
              setErrors({});
              setLists(null);
            }}
            disabled={Boolean(busy)}
          />
        </div>
      </form>

      {lists && (
        <>
          <div className="row g-3">
            {table(
              `From: ${label(lists.pair.fromPayTable, setup.payTables)} / ${label(lists.pair.fromCadre, setup.cadres)}`,
              lists.from,
            )}
            {table(
              `To: ${label(lists.pair.toPayTable, setup.payTables)} / ${label(lists.pair.toCadre, setup.cadres)}`,
              lists.to,
            )}
          </div>
          {!readOnly && (
            <div className="epp-vnd-form-actions mt-3">
              <SaveButton onClick={copy} isSubmitting={busy === "copy"} disabled={!lists.from.length}>
                Copy Data
              </SaveButton>
            </div>
          )}
        </>
      )}
    </>
  );
};

export default CadreCopyTab;
