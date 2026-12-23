import { useEffect, useRef, useState } from "react";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import Badge from "../../../../../shared/components/Badge";
import SDLDataTable from "../../../../../shared/components/datatable/SDLDataTable";
import SDLActionButtons from "../../../../../shared/components/buttons/SDLActionButtons";
import SaveButton from "../../../../../shared/components/buttons/SaveButton";
import CancelButton from "../../../../../shared/components/buttons/CancelButton";
import { handleError } from "../../../../../shared/services/errorHandler";
import {
  confirmAction,
  notifySuccess,
} from "../../../../../shared/services/alertService";
import EppModal from "../../../components/common/EppModal";
import VendorGrid from "../../vendor/common/VendorGrid";
import {
  createExpenseVoucher,
  deleteExpenseDoc,
  deleteExpenseLine,
  deleteExpenseRow,
  getExpense,
  getExpenseAcct,
  getExpenseLineAcct,
  getExpenseParties,
  getExpenseParty,
  getExpenseTax,
  openExpenseDoc,
  saveExpense,
  saveExpenseDocs,
  saveExpenseLine,
  saveExpenseRow,
} from "../../../services/eppVoucherService";
import { ok } from "../../outward/outwardUtils";
import { requireFields, useCoaForm } from "../chart/coaUtils";
import SetupHeader from "../setup/SetupHeader";
import {
  codeText,
  isoText,
  pickable,
  useEppContextVersion,
} from "../setup/setupUtils";
import { amountErrors, amountInput, money } from "../opbal/opBalUtils";
import { addDays, useRemote, withKept } from "./voucherUtils";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const TITLE = "Expense Voucher";
const DOC_ACCEPT = ".pdf,.doc,.docx,.xls,.xlsx,.jpg,.jpeg,.png";
const STATUS_BADGE = { N: "bg-secondary", A: "bg-success" };
const E_PAY = "E-PAY";
const num = (v) => Number(String(v ?? "").replace(/,/g, "")) || 0;

/** Adds or changes an account line: `row` null = new. Accounts are those set up for the expense description. */
const LineModal = ({ voucher, page, row, onSaved, onClose }) => {
  const [f, bindForm] = useCoaForm(
    row
      ? {
          acct: row.acct,
          cctr: row.cctr,
          anal: row.anal || "",
          amount: amountInput(row.amount),
          env: row.env || "",
          hsn: row.hsn,
          remarks: row.remarks,
        }
      : {
          acct: "",
          cctr: "",
          anal: "",
          amount: "",
          env: "",
          hsn: "",
          remarks: "",
        },
    (v) => {
      const e = {
        ...requireFields(v, {
          acct: "Please select the account.",
          cctr: "Please select the cost centre.",
          amount: "Please enter the amount.",
        }),
        ...amountErrors(v, { amount: "amount" }, { negative: ["amount"] }),
      };
      if (!e.amount && num(v.amount) === 0)
        e.amount = "The amount can't be zero.";
      return e;
    },
    TITLE,
  );
  const v = f.values;
  const acct = useRemote(
    v.acct,
    (a) => getExpenseLineAcct(voucher.setup, a),
    (d) => ({
      cctrs: d.cctrs || [],
      analyses: d.analyses || [],
      taxEnvs: d.taxEnvs || [],
    }),
    "account's options",
    TITLE,
  );
  const sameAcct = row && v.acct === row.acct;
  const cctrOptions = sameAcct
    ? withKept(acct.data.cctrs, row.cctr, codeText(row.cctr, row.cctrName))
    : acct.data.cctrs;
  const analOptions = sameAcct
    ? withKept(acct.data.analyses, row.anal, row.analName)
    : acct.data.analyses;
  const envOptions = sameAcct
    ? withKept(acct.data.taxEnvs, row.env, row.envName)
    : acct.data.taxEnvs;

  // The tax of the amount typed: asked shortly after the typing stops (only for a valid, non-zero amount).
  const amountOk =
    !Object.keys(
      amountErrors(v, { amount: "amount" }, { negative: ["amount"] }),
    ).length && num(v.amount) !== 0;
  const [taxKey, setTaxKey] = useState("");
  useEffect(() => {
    const next =
      v.env && amountOk ? `${v.env}|${num(v.amount).toFixed(2)}` : "";
    const t = setTimeout(() => setTaxKey(next), 400);
    return () => clearTimeout(t);
  }, [v.env, v.amount, amountOk]);
  const tax = useRemote(
    taxKey,
    (key) => {
      const [env, amount] = key.split("|");
      return getExpenseTax(voucher.id, env, amount);
    },
    (d) => d.tax ?? "0.00",
    "tax",
    TITLE,
  );
  const pendingTax =
    v.env &&
    amountOk &&
    (tax.loading || taxKey !== `${v.env}|${num(v.amount).toFixed(2)}`);
  const taxAmt = v.env && amountOk ? num(tax.data) : 0;

  const setField = (name, value) => {
    if (name === "acct" && value === v.acct) return;
    f.setField(name, value);
    // Another account: its cost centre, analysis and tax environment are picked again (the row's when going back to its own).
    if (name === "acct") {
      const back = row && value === row.acct;
      f.setField("cctr", back ? row.cctr : "");
      f.setField("anal", back ? row.anal || "" : "");
      f.setField("env", back ? row.env || "" : "");
    }
  };

  return (
    <EppModal
      title={row ? "Change Account Line" : "Add Account Line"}
      subtitle={`${TITLE} ${voucher.id}`}
      size="lg"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() =>
        f.save(
          (values) =>
            saveExpenseLine({
              ...values,
              tranId: voucher.id,
              id: row?.id || "",
            }),
          onSaved,
        )
      }
      footer={
        <>
          <SaveButton
            type="submit"
            onClick={undefined}
            isSubmitting={f.saving}
            isEditing={Boolean(row)}
          />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <VendorGrid
          idPrefix="epp-exl"
          fields={[
            [
              "acct",
              "A/C",
              "select",
              pickable(page.lineAccounts || [], row?.acct),
              true,
              "col-md-7",
            ],
            [
              "cctr",
              "Cost Center",
              "select",
              cctrOptions,
              true,
              "col-md-5",
              { loading: acct.loading, disabled: !v.acct },
            ],
            ["hsn", "HSN No", "text", null, false, "col-md-4 col-6"],
            [
              "anal",
              "A/C Analysis",
              "select",
              analOptions,
              false,
              "col-md-5",
              { loading: acct.loading, disabled: !v.acct },
            ],
            ["amount", "Amount", "text", null, true, "col-md-3 col-6"],
            [
              "env",
              "Tax Environment",
              "select",
              envOptions,
              false,
              "col-12",
              { loading: acct.loading, disabled: !v.acct },
            ],
            ["remarks", "Remarks", "text", null, false, "col-12"],
          ]}
          values={v}
          setField={setField}
          errors={f.errors}
          disabled={f.saving}
          sizes={{ amount: 18, hsn: 50, remarks: 60 }}
        />
        <div className="epp-jv-totals mt-3">
          <div>
            <span className="text-muted">Amount</span>
            <strong>{money(amountOk ? num(v.amount) : 0)}</strong>
          </div>
          <div>
            <span className="text-muted">Tax</span>
            <strong>{pendingTax ? "..." : money(taxAmt)}</strong>
          </div>
          <div>
            <span className="text-muted">Net</span>
            <strong>
              {pendingTax
                ? "..."
                : money((amountOk ? num(v.amount) : 0) + taxAmt)}
            </strong>
          </div>
        </div>
        {v.acct && acct.ready && !acct.data.taxEnvs.length && (
          <div className="form-text">
            No tax environment is set up for this account in the expense
            description.
          </div>
        )}
      </div>
    </EppModal>
  );
};

/** Adds or changes a detail row: a value for each of the expense description's columns. `row` null = new. */
const RowModal = ({ voucher, row, onSaved, onClose }) => {
  const columns = (voucher.columns || []).filter((c) => c.id);
  const name = (c) => `col_${c.id}`;
  const [f, bindForm] = useCoaForm(
    Object.fromEntries(
      columns.map((c) => [name(c), row?.values?.[String(c.seq)] ?? ""]),
    ),
    (v) => {
      const e = requireFields(
        v,
        Object.fromEntries(
          columns
            .filter((c) => c.required)
            .map((c) => [
              name(c),
              `Please enter the ${c.label.toLowerCase()}.`,
            ]),
        ),
      );
      columns.forEach((c) => {
        const text = String(v[name(c)] ?? "").trim();
        if (!text || e[name(c)]) return;
        if (c.type === "number") {
          const plain = text.replace(/,/g, "");
          if (!/^-?(\d+(\.\d*)?|\.\d+)$/.test(plain))
            e[name(c)] =
              `Please enter the ${c.label.toLowerCase()} as a number.`;
          else if (plain.length > c.len)
            e[name(c)] = `At most ${c.len} characters.`;
        }
      });
      if (
        !Object.keys(e).length &&
        columns.every((c) => !String(v[name(c)] ?? "").trim()) &&
        columns.length
      ) {
        e[name(columns[0])] = "Please enter the row's values.";
      }
      return e;
    },
    TITLE,
  );
  // Dates are kept as DD-MM-YYYY: the date picker works with YYYY-MM-DD.
  const toIso = (t) =>
    /^\d{2}-\d{2}-\d{4}$/.test(t || "")
      ? `${t.slice(6)}-${t.slice(3, 5)}-${t.slice(0, 2)}`
      : t || "";
  const values = Object.fromEntries(
    columns.map((c) => [
      name(c),
      c.type === "date" ? toIso(f.values[name(c)]) : f.values[name(c)],
    ]),
  );

  return (
    <EppModal
      title={row ? `Change Row ${row.line}` : "Add Details"}
      subtitle={`${TITLE} ${voucher.id}`}
      size="lg"
      busy={f.saving}
      onClose={onClose}
      onSubmit={() =>
        f.save(
          (v) =>
            saveExpenseRow(
              voucher.id,
              row?.line || "",
              Object.fromEntries(
                columns.map((c) => [
                  c.id,
                  c.type === "date" ? toIso(v[name(c)]) : (v[name(c)] ?? ""),
                ]),
              ),
            ),
          onSaved,
        )
      }
      footer={
        <>
          <SaveButton
            type="submit"
            onClick={undefined}
            isSubmitting={f.saving}
            isEditing={Boolean(row)}
          />
          <CancelButton onClick={onClose} disabled={f.saving} />
        </>
      }
    >
      <div ref={bindForm}>
        <VendorGrid
          idPrefix="epp-exr"
          fields={columns.map((c) => [
            name(c),
            c.label,
            c.type === "date"
              ? "date"
              : c.type === "number"
                ? "number"
                : "text",
            null,
            c.required,
            "col-md-4 col-sm-6",
          ])}
          values={values}
          setField={f.setField}
          errors={f.errors}
          disabled={f.saving}
          sizes={Object.fromEntries(
            columns
              .filter((c) => c.type !== "date")
              .map((c) => [name(c), c.len]),
          )}
        />
      </div>
    </EppModal>
  );
};

/** The voucher's header. `voucher` null = a new voucher. Expense descriptions of type E-PAY are for the party "Other". */
const HeaderForm = ({
  page,
  voucher,
  readOnly,
  busy,
  onSaved,
  onNew,
  onCreate,
}) => {
  const ctx = page.context;
  const [f, bindForm] = useCoaForm(
    voucher
      ? {
          date: voucher.date,
          setup: voucher.setup,
          type: voucher.type,
          code: voucher.code,
          billNo: voucher.billNo,
          billDate: voucher.billDate,
          acct: voucher.acct,
          cctr: voucher.cctr,
          crTerm: voucher.crTerm,
          remarks: voucher.remarks,
        }
      : {
          date: ctx.today,
          setup: "",
          type: "",
          code: "",
          billNo: "",
          billDate: "",
          acct: "",
          cctr: "",
          crTerm: "",
          remarks: "",
        },
    (v) => ({
      ...requireFields(v, {
        date: "Please enter the voucher date.",
        setup: "Please select the expense description.",
        type: "Please select the sundry type.",
        code: "Please select the sundry name.",
        billNo: "Please enter the bill no.",
        billDate: "Please enter the bill date.",
        acct: "Please select the account.",
        cctr: "Please select the cost centre.",
        crTerm: "Please select the credit term.",
      }),
      ...(v.date && (v.date < ctx.yearStart || v.date > ctx.yearEnd)
        ? {
            date: `The voucher date must be within ${isoText(ctx.yearStart)} and ${isoText(ctx.yearEnd)}.`,
          }
        : {}),
    }),
    TITLE,
  );
  const v = f.values;
  const disabled = readOnly || f.saving || busy;
  const setupOf = (id) => page.setups.find((s) => s.value === id);
  const ePay = (setupOf(v.setup)?.expType || "").toUpperCase() === E_PAY;
  const own = (name) =>
    voucher &&
    v.type === voucher.type &&
    (name === "type" || v.code === voucher.code);
  const hasRows =
    voucher &&
    ((voucher.lines || []).length > 0 || (voucher.rows || []).length > 0);

  const parties = useRemote(
    v.type,
    (t) => getExpenseParties(t),
    (d) => d.parties || [],
    "parties",
    TITLE,
  );
  const partyKey = v.type && v.code ? `${v.type}|${v.code}` : "";
  const party = useRemote(
    partyKey,
    (key) => getExpenseParty(...key.split("|")),
    (d) => ({ info: d.info || null, accounts: d.accounts || [] }),
    "party's details",
    TITLE,
  );
  const acct = useRemote(
    v.acct,
    (a) => getExpenseAcct(a),
    (d) => d.cctrs || [],
    "cost centres",
    TITLE,
  );

  // A party picked here: its account, cost centre and credit term are filled in once its details arrive.
  const defaultsFor = useRef("");
  useEffect(() => {
    if (!party.ready || defaultsFor.current !== partyKey) return;
    defaultsFor.current = "";
    const info = party.data.info || {};
    if (info.acct) f.setField("acct", info.acct);
    f.setField("cctr", info.cctr || "");
    if (info.crTerm) f.setField("crTerm", info.crTerm);
  }, [party.ready, partyKey]); // eslint-disable-line react-hooks/exhaustive-deps -- f.setField is stable enough here

  const partyOptions = own("type")
    ? withKept(parties.data, voucher.code, voucher.party)
    : parties.data;
  const accounts =
    partyKey && !(own("code") && !party.ready)
      ? party.data.accounts
      : page.accounts || [];
  const acctOptions = own("code") ? withKept(accounts, voucher.acct) : accounts;
  const cctrOptions =
    own("code") && v.acct === voucher.acct
      ? withKept(acct.data, voucher.cctr)
      : acct.data;
  const term = page.creditTerms.find((t) => t.value === v.crTerm);
  const dueDate = term ? addDays(v.billDate, term.days) : "";

  const setField = (name, value) => {
    if (
      (name === "type" ||
        name === "code" ||
        name === "acct" ||
        name === "setup") &&
      value === v[name]
    )
      return;
    f.setField(name, value);
    if (name === "setup") {
      const toEPay = (setupOf(value)?.expType || "").toUpperCase() === E_PAY;
      if (toEPay && !(v.type === "O" && v.code === "OTHER")) {
        f.setField("type", "O");
        f.setField("code", "OTHER");
        f.setField("acct", "");
        f.setField("cctr", "");
        defaultsFor.current = "O|OTHER";
      }
    }
    if (name === "type") {
      const back = voucher && value === voucher.type;
      f.setField("code", back ? voucher.code : "");
      f.setField("acct", back ? voucher.acct : "");
      f.setField("cctr", back ? voucher.cctr : "");
    }
    if (name === "code") {
      const back = voucher && v.type === voucher.type && value === voucher.code;
      f.setField("acct", back ? voucher.acct : "");
      f.setField("cctr", back ? voucher.cctr : "");
      defaultsFor.current = back || !value ? "" : `${v.type}|${value}`;
    }
    if (name === "acct")
      f.setField(
        "cctr",
        voucher && value === voucher.acct && own("code") ? voucher.cctr : "",
      );
  };

  return (
    <form
      ref={bindForm}
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        f.save(
          (values) => saveExpense({ ...values, id: voucher?.id || "" }),
          onSaved,
        );
      }}
    >
      <VendorGrid
        idPrefix="epp-ex"
        fields={[
          ["date", "Date", "date", null, true, "col-lg-3 col-md-4 col-sm-6"],
          [
            "setup",
            "Expense Description",
            "select",
            page.setups,
            true,
            "col-lg-3 col-md-4 col-sm-6",
            { disabled: disabled || hasRows },
          ],
          [
            "type",
            "Sundry Type",
            "select",
            page.sundryTypes,
            true,
            "col-lg-3 col-md-4 col-sm-6",
            { disabled: disabled || ePay },
          ],
          [
            "code",
            "Sundry Name",
            "select",
            partyOptions,
            true,
            "col-lg-3 col-md-4 col-sm-6",
            { loading: parties.loading, disabled: disabled || ePay || !v.type },
          ],
          [
            "billNo",
            "Bill No",
            "text",
            null,
            true,
            "col-lg-3 col-md-4 col-sm-6",
          ],
          [
            "billDate",
            "Bill Date",
            "date",
            null,
            true,
            "col-lg-3 col-md-4 col-sm-6",
          ],
          [
            "acct",
            "A/C",
            "select",
            acctOptions,
            true,
            "col-lg-3 col-md-4 col-sm-6",
            { loading: party.loading, disabled: disabled || !v.code },
          ],
          [
            "cctr",
            "Cost Center",
            "select",
            cctrOptions,
            true,
            "col-lg-3 col-md-4 col-sm-6",
            { loading: acct.loading, disabled: disabled || !v.acct },
          ],
          [
            "crTerm",
            "Credit Term",
            "select",
            pickable(page.creditTerms, voucher?.crTerm),
            true,
            "col-lg-3 col-md-4 col-sm-6",
          ],
          ["remarks", "Remarks", "text", null, false, "col-lg-9"],
        ]}
        values={v}
        setField={setField}
        errors={f.errors}
        disabled={disabled}
        sizes={{ billNo: 20, remarks: 60 }}
      />
      {hasRows && !readOnly && (
        <div className="form-text">
          The expense description can be changed only while the voucher has no
          account lines or detail rows.
        </div>
      )}
      <div className="epp-mv-facts mt-3">
        <div>
          <span className="text-muted">Due Date</span>
          <strong>{dueDate ? isoText(dueDate) : "-"}</strong>
        </div>
        {voucher && (
          <>
            <div>
              <span className="text-muted">Amount</span>
              <strong>{money(voucher.amount)}</strong>
            </div>
            <div>
              <span className="text-muted">Tax</span>
              <strong>{money(voucher.tax)}</strong>
            </div>
            <div>
              <span className="text-muted">Net</span>
              <strong>{money(voucher.net)}</strong>
            </div>
          </>
        )}
        {voucher?.misc && (
          <div>
            <span className="text-muted">Misc. Voucher</span>
            <strong>
              {voucher.misc.id} ({voucher.misc.statusText})
            </strong>
          </div>
        )}
      </div>
      {/* As the old page: Save, then Create Voucher (or Confirm for E-PAY) once it has lines, and Cancel (back to a new voucher). */}
      {(!readOnly || (voucher && onNew)) && (
        <div className="d-flex flex-wrap gap-2 justify-content-center mt-3">
          {!readOnly && (
            <SaveButton
              type="submit"
              onClick={undefined}
              isSubmitting={f.saving}
              isEditing={Boolean(voucher)}
              disabled={busy}
            />
          )}
          {!readOnly && voucher?.canCreate && (
            <button
              type="button"
              className="btn btn-warning"
              onClick={() => onCreate("create")}
              disabled={f.saving || busy}
            >
              {busy ? "Processing..." : "Create Voucher"}
            </button>
          )}
          {!readOnly && voucher?.canConfirm && (
            <button
              type="button"
              className="btn btn-success"
              onClick={() => onCreate("confirm")}
              disabled={f.saving || busy}
            >
              {busy ? "Processing..." : "Confirm"}
            </button>
          )}
          {voucher && onNew && (
            <CancelButton onClick={onNew} disabled={f.saving || busy} />
          )}
        </div>
      )}
    </form>
  );
};

/** The voucher's documents: open, remove (marked deleted) and add more. */
const DocsCard = ({ voucher, busy, act }) => {
  const [files, setFiles] = useState([]);
  const [error, setError] = useState("");
  const inputRef = useRef(null);
  const editable = voucher.docsEditable;
  const docs = voucher.docs || [];
  const open = (d) =>
    openExpenseDoc(voucher.id, d.id).catch((e) =>
      handleError(e, {
        context: TITLE,
        fallback: "Unable to open the document.",
      }),
    );
  const remove = async (d) => {
    const sure = await confirmAction("Remove this document?", d.name);
    if (sure)
      act(
        () => deleteExpenseDoc(voucher.id, d.id),
        "Unable to remove the document.",
      );
  };
  const add = async () => {
    if (!files.length) {
      setError("Please choose the documents to add.");
      inputRef.current?.focus();
      return;
    }
    const done = await act(
      () => saveExpenseDocs(voucher.id, files),
      "Unable to add the documents.",
      (e) => setError(e?.data?.errors?.documents || ""),
    );
    if (done) {
      setFiles([]);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return (
    <div className="card">
      <div className="card-body">
        <h5 className="mb-3">
          Documents ({docs.filter((d) => !d.deleted).length})
        </h5>
        {docs.length ? (
          <ul className="list-unstyled d-flex flex-wrap gap-3 mb-3">
            {docs.map((d) => (
              <li key={d.id} className="d-flex align-items-center gap-1">
                {d.deleted ? (
                  <span
                    className="text-muted text-decoration-line-through"
                    title="Deleted"
                  >
                    <i className="ti ti-file me-1" />
                    {d.name}
                  </span>
                ) : d.available ? (
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0"
                    onClick={() => open(d)}
                  >
                    <i className="ti ti-file-download me-1" />
                    {d.name}
                  </button>
                ) : (
                  <span
                    className="text-muted"
                    title="Not available on this server"
                  >
                    <i className="ti ti-file me-1" />
                    {d.name}
                  </span>
                )}
                {editable && !d.deleted && (
                  <button
                    type="button"
                    className="btn btn-link btn-sm text-danger p-0 ms-1"
                    onClick={() => remove(d)}
                    disabled={busy}
                    aria-label={`Remove ${d.name}`}
                  >
                    <i className="ti ti-trash" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-muted mb-3">No documents.</p>
        )}
        {editable && (
          <div className="row g-2 align-items-start">
            <div className="col-lg-6">
              <label className="form-label" htmlFor="epp-ex-documents">
                Add Documents
              </label>
              <input
                id="epp-ex-documents"
                ref={inputRef}
                type="file"
                multiple
                accept={DOC_ACCEPT}
                className={`form-control${error ? " is-invalid" : ""}`}
                onChange={(event) => {
                  setFiles(Array.from(event.target.files || []));
                  setError("");
                }}
                disabled={busy}
              />
              {error && <div className="invalid-feedback d-block">{error}</div>}
              <div className="form-text">
                PDF, Word, Excel, JPG or PNG, up to 2 MB each; at most 10 at a
                time.
              </div>
            </div>
            <div className="col-lg-3 pt-lg-4 mt-lg-2">
              <SaveButton
                type="button"
                onClick={add}
                isSubmitting={busy}
                disabled={busy}
              >
                Add
              </SaveButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

/** The page for one EPP year and site (remounted when they are changed). */
const ExpenseBody = ({ entry }) => {
  const [page, setPage] = useState(null); // getExpense's data | { failed }
  const [loadingId, setLoadingId] = useState("");
  const [line, setLine] = useState(null); // null | "new" | row
  const [detail, setDetail] = useState(null); // null | "new" | row
  const [busy, setBusy] = useState(false);
  const [formKey, setFormKey] = useState(0);
  const seq = useRef(0);

  const load = async (id) => {
    const mine = ++seq.current;
    setLoadingId(id || "");
    try {
      const data = ok(
        await getExpense(id),
        "Unable to load the expense vouchers.",
      );
      if (mine !== seq.current) return;
      setPage(data);
      setFormKey((n) => n + 1);
    } catch (error) {
      if (mine !== seq.current || error?.cancelled) return;
      handleError(error, {
        context: TITLE,
        fallback: "Unable to load the expense vouchers.",
      });
      setPage((p) => p || { failed: true });
    } finally {
      if (mine === seq.current) setLoadingId("");
    }
  };

  useEffect(() => {
    load(""); // eslint-disable-line react-hooks/set-state-in-effect
  }, []);

  if (!page) return <SDLPageLoader />;
  if (page.failed) {
    return (
      <>
        <SetupHeader entry={entry} title={TITLE} menu="Voucher" />
        <div className="card">
          <div className="card-body text-center text-muted py-5">
            Unable to load the expense vouchers. Please reload the page.
          </div>
        </div>
      </>
    );
  }

  const voucher = page.voucher || null;
  const readOnly = voucher ? !voucher.editable : page.access !== "edit";
  const lines = voucher?.lines || [];
  const rows = voucher?.rows || [];
  const columns = voucher?.columns || [];

  const onSaved = (data) => {
    setPage(data);
    setFormKey((n) => n + 1);
  };

  // Runs an action; true when it worked. `onFail` gets the error (e.g. for a field error).
  const act = async (run, fallback, onFail) => {
    if (busy) return false;
    setBusy(true);
    try {
      const res = await run();
      const data = ok(res, fallback);
      notifySuccess(res.message || "Saved.");
      onSaved(data);
      return true;
    } catch (error) {
      onFail?.(error);
      handleError(error, { context: TITLE, fallback });
      return false;
    } finally {
      setBusy(false);
    }
  };

  const create = async (action) => {
    const sure =
      action === "confirm"
        ? await confirmAction(
            "Confirm this expense voucher?",
            `${TITLE} ${voucher.id} can't be changed afterwards.`,
          )
        : await confirmAction(
            "Create the voucher?",
            `A miscellaneous voucher of ${money(voucher.net)} is made of ${TITLE.toLowerCase()} ${voucher.id} and sent for authorization.`,
            {
              note: "It is authorized and posted in the old EPP. The expense voucher can't be changed afterwards.",
            },
          );
    if (sure)
      act(
        () => createExpenseVoucher(voucher.id, action),
        action === "confirm"
          ? "Unable to confirm the voucher."
          : "Unable to create the voucher.",
      );
  };

  const removeLine = async (row) => {
    const sure = await confirmAction(
      "Remove this line?",
      `${codeText(row.acct, row.acctName)}: ${money(row.net)}.`,
    );
    if (sure)
      act(
        () => deleteExpenseLine(voucher.id, row.id),
        "Unable to remove the line.",
      );
  };
  const removeRow = async (row) => {
    const sure = await confirmAction(
      "Remove this row?",
      `Row ${row.line} of the details.`,
    );
    if (sure)
      act(
        () => deleteExpenseRow(voucher.id, row.line),
        "Unable to remove the row.",
      );
  };

  const actionColumn = (onEdit, onDelete, what) =>
    readOnly
      ? []
      : [
          {
            header: "",
            style: { width: "90px" },
            body: (r) => (
              <SDLActionButtons
                row={r}
                actions={[
                  {
                    key: "edit",
                    label: `Change this ${what}`,
                    onClick: onEdit,
                  },
                  {
                    key: "delete",
                    label: `Remove this ${what}`,
                    onClick: onDelete,
                  },
                ]}
              />
            ),
          },
        ];

  const lineColumns = [
    {
      header: "No",
      style: { width: "56px" },
      className: "text-center",
      body: (_r, o) => o.rowIndex + 1,
    },
    {
      field: "acct",
      header: "A/C",
      body: (r) => (
        <>
          <div>{codeText(r.acct, r.acctName)}</div>
          {r.remarks && <div className="text-muted small">{r.remarks}</div>}
        </>
      ),
    },
    {
      field: "cctr",
      header: "Cost Center",
      style: { width: "15%" },
      body: (r) => (
        <>
          <div>{codeText(r.cctr, r.cctrName)}</div>
          {r.anal && (
            <div className="text-muted small">{r.analName || r.anal}</div>
          )}
        </>
      ),
    },
    {
      field: "env",
      header: "Tax Environment",
      style: { width: "18%" },
      body: (r) => (
        <>
          <div>{r.env ? r.envName || r.env : "-"}</div>
          {r.hsn && <div className="text-muted small">HSN {r.hsn}</div>}
        </>
      ),
    },
    {
      header: "Amount",
      alignHeader: "right",
      style: { width: "11%" },
      className: "text-end text-nowrap",
      body: (r) => money(r.amount),
    },
    {
      header: "Tax",
      alignHeader: "right",
      style: { width: "10%" },
      className: "text-end text-nowrap",
      body: (r) => money(r.tax),
    },
    {
      header: "Net",
      alignHeader: "right",
      style: { width: "11%" },
      className: "text-end text-nowrap",
      body: (r) => money(r.net),
    },
    ...actionColumn((row) => setLine(row), removeLine, "line"),
  ];

  const rowColumns = [
    {
      header: "No",
      style: { width: "56px" },
      className: "text-center",
      body: (r) => r.line,
    },
    ...columns.map((c) => ({
      header: c.label,
      alignHeader: c.type === "number" ? "right" : undefined,
      className: c.type === "number" ? "text-end text-nowrap" : undefined,
      body: (r) => r.values?.[String(c.seq)] || "",
    })),
    ...actionColumn((row) => setDetail(row), removeRow, "row"),
  ];
  const canAddRow = columns.some((c) => c.id);

  return (
    <>
      <SetupHeader entry={entry} title={TITLE} menu="Voucher" />
      <div className="card">
        <div className="card-body">
          <div className="d-flex flex-wrap gap-2 align-items-start justify-content-between mb-3">
            <h5 className="mb-0">
              {voucher ? `Voucher No ${voucher.id}` : `New ${TITLE}`}
              <span className="text-muted fw-normal ms-2 small">
                {page.context.year} · Site {page.context.site}
              </span>
              {voucher && (
                <Badge
                  text={voucher.statusText}
                  className={`ms-2 ${STATUS_BADGE[voucher.status] || "bg-secondary"}`}
                />
              )}
            </h5>
            <div className="d-flex flex-wrap gap-2 align-items-end epp-jv-pick">
              <div className="flex-grow-1">
                <VendorGrid
                  idPrefix="epp-ex-pick"
                  fields={[
                    [
                      "id",
                      "Open a voucher",
                      "select",
                      page.vouchers,
                      false,
                      "col-12",
                      { loading: Boolean(loadingId) },
                    ],
                  ]}
                  values={{ id: voucher?.id || "" }}
                  setField={(_n, value) => load(value || "")}
                  errors={{}}
                  disabled={busy}
                />
              </div>
            </div>
          </div>
          {voucher && voucher.status === "A" && (
            <p className="text-muted small mb-3">
              {voucher.misc
                ? `Made into misc. voucher ${voucher.misc.id}: it can't be changed any more. The misc. voucher is authorized and posted in the old EPP.`
                : "Confirmed: it can't be changed any more."}
            </p>
          )}
          {voucher && voucher.status === "N" && !voucher.editable && (
            <p className="text-muted small mb-3">
              This voucher is of another year; it can&apos;t be changed here.
            </p>
          )}
          {!voucher && page.access !== "edit" ? (
            <p className="text-muted mb-0">Pick a voucher to see it.</p>
          ) : (
            <HeaderForm
              key={`${voucher?.id || "new"}/${formKey}`}
              page={page}
              voucher={voucher}
              readOnly={readOnly}
              busy={busy}
              onSaved={onSaved}
              onNew={() => load("")}
              onCreate={create}
            />
          )}
        </div>
      </div>

      {voucher && (
        <div className="card">
          <div className="card-body">
            <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
              <h5 className="mb-0">Account Lines ({lines.length})</h5>
              {!readOnly && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setLine("new")}
                  disabled={busy}
                >
                  <i className="ti ti-plus me-1" />
                  Add Account
                </button>
              )}
            </div>
            <SDLDataTable
              data={lines}
              columns={lineColumns}
              dataKey="id"
              rows={25}
              tableStyle={{ minWidth: "900px" }}
              emptyMessage={
                readOnly
                  ? "No account lines."
                  : "No account lines yet. Add the expense's accounts."
              }
            />
            <div className="epp-jv-totals">
              <div>
                <span className="text-muted">Amount</span>
                <strong>{money(voucher.amount)}</strong>
              </div>
              <div>
                <span className="text-muted">Tax</span>
                <strong>{money(voucher.tax)}</strong>
              </div>
              <div>
                <span className="text-muted">Net</span>
                <strong>{money(voucher.net)}</strong>
              </div>
            </div>
            {!readOnly &&
              !voucher.canCreate &&
              (voucher.expType || "").toUpperCase() !== E_PAY && (
                <div className="form-text text-center mt-2">
                  Add the account lines (with a net amount that isn&apos;t zero)
                  to create the voucher.
                </div>
              )}
          </div>
        </div>
      )}

      {voucher && (
        <div className="card">
          <div className="card-body">
            <div className="d-flex flex-wrap gap-2 align-items-center justify-content-between mb-3">
              <h5 className="mb-0">Details ({rows.length})</h5>
              {!readOnly && canAddRow && (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => setDetail("new")}
                  disabled={busy}
                >
                  <i className="ti ti-plus me-1" />
                  Add Details
                </button>
              )}
            </div>
            {columns.length ? (
              <SDLDataTable
                data={rows}
                columns={rowColumns}
                dataKey="line"
                rows={25}
                tableStyle={{
                  minWidth: `${Math.max(600, 56 + 120 * columns.length + (readOnly ? 0 : 100))}px`,
                }}
                emptyMessage={readOnly ? "No details." : "No details yet."}
              />
            ) : (
              <p className="text-muted mb-0">
                No detail columns are set up for this expense description.
              </p>
            )}
            {!readOnly &&
              !voucher.canConfirm &&
              (voucher.expType || "").toUpperCase() === E_PAY && (
                <div className="form-text text-center mt-2">
                  Add the details to confirm the voucher.
                </div>
              )}
          </div>
        </div>
      )}

      {voucher && (
        <DocsCard
          key={`docs/${voucher.id}/${formKey}`}
          voucher={voucher}
          busy={busy}
          act={act}
        />
      )}

      {line && voucher && (
        <LineModal
          voucher={voucher}
          page={page}
          row={line === "new" ? null : line}
          onClose={() => setLine(null)}
          onSaved={(data) => {
            onSaved(data);
            setLine(null);
          }}
        />
      )}
      {detail && voucher && (
        <RowModal
          voucher={voucher}
          row={detail === "new" ? null : detail}
          onClose={() => setDetail(null)}
          onSaved={(data) => {
            onSaved(data);
            setDetail(null);
          }}
        />
      )}
    </>
  );
};

/*
 * EPP > Accounts > Voucher > Expense Voucher (old exp_voucher.php): a site's expense bills of the
 * EPP year by expense description (BCS_EXP_SETUP). Save the header, add the account lines (tax
 * from the tax environment), the detail rows (the description's columns) and documents, then
 * Create Voucher: a miscellaneous voucher is made of it and sent for authorization (E-PAY
 * descriptions are only confirmed). Authorizing and posting are done in the old EPP.
 */
const EppExpenseVoucher = ({ entry }) => {
  const version = useEppContextVersion();
  return <ExpenseBody key={version} entry={entry} />;
};

export default EppExpenseVoucher;
