import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { confirmAction, notifySuccess } from "../../../../shared/services/alertService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppAddButton from "../../components/common/EppAddButton";
import EppChangeLogButton from "../../components/common/EppChangeLogButton";
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import EppTaskApproval from "../tasks/EppTaskApproval";
import { getTaxCode, getTaxEnv, getTaxSetup, sendTaxEnvAuth } from "../../services/eppTaxSetupService";
import TaxSectionForm from "./setup/TaxSectionForm";
import TaxRowsSection from "./setup/TaxRowsSection";
import { STATUS_BADGE } from "./setup/taxSetupConfig";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "../vendor/common/vendorMaster.css";
import "./setup/eppTaxSetup.css";

const NEW = "__new__";
const TABS = [
  ["code", "Tax Code"],
  ["base", "Tax Base"],
  ["set", "Tax Set"],
  ["envState", "Tax Environment State"],
  ["envSeq", "Tax Environment Sequence"],
];
const ENV_TABS = ["envState", "envSeq"];

const badge = (status) => STATUS_BADGE[status] || [status || "-", "bg-secondary"];

/** Loads a record by code ({ key, version, data }); reload() fetches it again. */
const useRecord = (code, load, what) => {
  const [result, setResult] = useState({ key: null, data: null, version: 0 });
  const [reload, setReload] = useState(0);
  const requestKey = code && code !== NEW ? `${code}/${reload}` : null;

  useEffect(() => {
    if (!requestKey) return undefined;
    let active = true;
    load(code)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || `Unable to load the ${what}.`);
        if (active) setResult((prev) => ({ key: requestKey, data: res.data, version: prev.version + 1 }));
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: `Load ${what}`, fallback: `Unable to load the ${what}.` });
        setResult((prev) => ({ key: requestKey, data: null, version: prev.version + 1 }));
      });
    return () => {
      active = false;
    };
  }, [requestKey, code, load, what]);

  const loading = Boolean(requestKey) && result.key !== requestKey;
  return {
    data: code && code !== NEW && !loading ? result.data : null,
    version: result.version,
    loading,
    reload: () => setReload((v) => v + 1),
    // A save returned the record: show it without fetching again.
    set: (data) => setResult((prev) => ({ key: `${data.code}/${reload}`, data, version: prev.version + 1 })),
  };
};

/*
 * EPP > System > Tax Master > Tax Environments: tax codes (with their base, set and rates) and
 * tax environments (states, tax code sequence) on one screen (old tax_codes.php +
 * tax_environments.php).
 *
 * New records are pending until authorized; a change of an Active record keeps it Active
 * (reviewed afterwards). One "Send for Authorization" per environment covers it and every
 * pending tax code in its sequence, so a new tax code can be set up and used in the sequence
 * without waiting for a separate authorization.
 *
 * Opened from a task (`task`, by EppTaskOpen): the task's environment and its tax codes,
 * read-only, with Authorize / Reject on top.
 */
const EppTaxSetup = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [setup, setSetup] = useState(null);
  const [envSel, setEnvSel] = useState(taskMode ? task.tranCode : "");
  const [codeSel, setCodeSel] = useState("");
  const [tab, setTab] = useState(taskMode ? "envSeq" : "code");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let active = true;
    getTaxSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the page.");
        if (!active) return;
        setSetup(res.data);
        if (!taskMode && res.data?.canEdit) {
          setEnvSel((prev) => prev || NEW);
          setCodeSel((prev) => prev || NEW);
        }
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load tax set-up page", fallback: "Unable to load the page." });
        setSetup({ canEdit: false, envs: [], codes: [], options: {}, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, [taskMode]);

  const envRec = useRecord(envSel, getTaxEnv, "tax environment");
  const codeRec = useRecord(codeSel, getTaxCode, "tax code");
  const env = envRec.data;
  const code = codeRec.data;

  const envOptions = useMemo(() => (setup?.envs || []).map((e) => ({ value: e.code, label: e.label })), [setup]);
  // From a task: only the tax codes of the environment's sequence.
  const codeOptions = useMemo(() => {
    if (!taskMode) return (setup?.codes || []).map((c) => ({ value: c.code, label: c.label }));
    const seen = new Map();
    (env?.seqs || []).forEach((s) => {
      if (!seen.has(s.taxCode))
        seen.set(s.taxCode, {
          value: s.taxCode,
          label: `${s.taxCode} - ${s.descr}${s.codeStatus === "T" ? " (pending)" : ""}`,
        });
    });
    return [...seen.values()];
  }, [setup, taskMode, env]);

  if (setup === null) return <SDLPageLoader />;

  const readOnly = taskMode || !setup.canEdit;
  const pageTitle = entry?.screen.name || "Tax Environments";
  const envIsNew = envSel === NEW;
  const codeIsNew = codeSel === NEW;

  const handleCodeSaved = (data) => {
    if (data.codes || data.seqCodes)
      setSetup((prev) => ({
        ...prev,
        codes: data.codes || prev.codes,
        options: data.seqCodes ? { ...prev.options, seqCodes: data.seqCodes } : prev.options,
      }));
    if (data.taxCode) {
      codeRec.set(data.taxCode);
      setCodeSel(data.taxCode.code);
    }
    // What the environment's request covers may have changed (a code of its sequence).
    if (env && data.taxCode && env.seqs.some((s) => s.taxCode === data.taxCode.code)) envRec.reload();
  };

  const handleEnvSaved = (data) => {
    if (data.envs) setSetup((prev) => ({ ...prev, envs: data.envs }));
    if (data.env) {
      envRec.set(data.env);
      setEnvSel(data.env.code);
    }
  };

  const handleSend = async () => {
    if (!env || sending) return;
    const pendingNote = env.pending.length
      ? `It also covers ${env.pending.length} pending tax code${env.pending.length > 1 ? "s" : ""}: ${env.pending
          .map((p) => p.code)
          .join(", ")}.`
      : "";
    const ok = await confirmAction("Send for authorization?", `${env.code} - ${env.descr}`, {
      note: pendingNote || "The environment goes to the authorizers for review.",
      confirmButtonClass: "dreampos-btn-primary",
    });
    if (!ok) return;
    setSending(true);
    try {
      const res = await sendTaxEnvAuth(env.code);
      if (!res?.status) throw new Error(res?.message || "Unable to send for authorization.");
      notifySuccess(res.message || "Sent for authorization.");
      envRec.set(res.data.env);
    } catch (error) {
      handleError(error, { context: "Send tax environment", fallback: "Unable to send for authorization." });
    } finally {
      setSending(false);
    }
  };

  const envStatus = badge(env?.status);
  const codeStatus = badge(code?.status);

  /* ---------- tax code panel (Tax Code / Tax Base / Tax Set tabs) ---------- */
  const codePicker = (
    <div className="epp-tax-subbar">
      <span className="epp-tax-subbar-label">Tax Code</span>
      <div className="epp-vnd-picker">
        <SDLReactSelect
          value={codeIsNew ? "" : codeSel}
          options={codeOptions}
          onChange={(next) => next && next !== codeSel && setCodeSel(next)}
          placeholder={`Select tax code (${codeOptions.length})`}
          isClearable={false}
          isDisabled={setup.failed}
        />
      </div>
      {!readOnly && <EppAddButton onClick={() => setCodeSel(NEW)} disabled={setup.failed || codeIsNew} />}
    </div>
  );

  const codeHead = code && (
    <div className="epp-vnd-head">
      <span className="epp-vnd-code">
        {code.code} - {code.descr}
      </span>
      <Badge text={codeStatus[0]} className={codeStatus[1]} />
      <span>
        Used in <b>{code.usedIn.length}</b> environment{code.usedIn.length === 1 ? "" : "s"}
      </span>
      {code.changedOn && (
        <span>
          <i className="ti ti-history" /> Last changed on <b>{code.changedOn}</b>
          {code.changedBy && (
            <>
              {" "}
              by <b>{code.changedBy}</b>
            </>
          )}
        </span>
      )}
    </div>
  );

  const codePendingNote = code && !taskMode && code.status === "T" && code.usedIn.length === 0 && (
    <div className="epp-vnd-note">
      <i className="ti ti-alert-triangle" />
      <span>
        This tax code is pending and isn&apos;t in any environment yet. Add it to an environment&apos;s Tax Environment
        Sequence and send that environment for authorization; it becomes Active with it.
      </span>
    </div>
  );

  const partStatus = (part) =>
    part?.status && part.status !== "A" ? (
      <Badge text={badge(part.status)[0]} className={`${badge(part.status)[1]} ms-2`} />
    ) : null;

  const renderCodeTab = () => {
    if (codeRec.loading) return <SDLPageLoader />;
    if (!codeIsNew && !code)
      return <div className="text-center text-muted py-5">{codeSel ? "Unable to load this tax code." : "Select a tax code."}</div>;
    const v = codeRec.version;

    if (tab === "code") {
      return (
        <TaxSectionForm
          key={codeIsNew ? NEW : `${code.code}/${v}`}
          section="code"
          recordKey={codeIsNew ? "" : code.code}
          values={code?.values}
          cctr={code?.cctr}
          setup={setup}
          readOnly={readOnly}
          isNew={codeIsNew}
          onSaved={handleCodeSaved}
        />
      );
    }
    if (!code) return <div className="text-center text-muted py-5">Save the tax code first.</div>;

    if (tab === "base") {
      return (
        <>
          <div className="epp-tax-caption">
            Description: <b>{code.code} - {code.descr}</b>
            {partStatus(code.base)}
          </div>
          <TaxSectionForm
            key={`${code.code}/${v}`}
            section="base"
            recordKey={code.code}
            values={code.base?.values}
            setup={setup}
            readOnly={readOnly}
            isNew={!code.base}
            onSaved={handleCodeSaved}
          />
          {code.base && (
            <TaxRowsSection
              title="Tax Base Sequence"
              section="baseSeq"
              recordKey={code.code}
              rows={code.baseSeq}
              columns={[
                { header: "Tax Code", body: (r) => `${r.taxCode} - ${r.descr}` },
                { header: "Sequence No", field: "seqNo", style: { width: "140px", textAlign: "center" } },
              ]}
              setup={setup}
              readOnly={readOnly}
              canDelete
              describe={(r) => `${r.taxCode} - ${r.descr} (sequence ${r.seqNo})`}
              onChanged={handleCodeSaved}
            />
          )}
        </>
      );
    }

    // Tax Set
    if (!code.base) return <div className="text-center text-muted py-5">Save the tax base first (the tax set uses it).</div>;
    return (
      <>
        <div className="epp-tax-caption">
          Tax Code: <b>{code.code} - {code.descr}</b>
          {partStatus(code.set)}
        </div>
        <TaxSectionForm
          key={`${code.code}/${v}`}
          section="set"
          recordKey={code.code}
          values={code.set?.values}
          cctr={code.set?.cctr}
          setup={setup}
          readOnly={readOnly}
          isNew={!code.set}
          onSaved={handleCodeSaved}
        />
        {code.set && (
          <TaxRowsSection
            title="Tax Set Rates"
            section="rate"
            recordKey={code.code}
            rows={code.rates}
            columns={[
              { header: "Rate Slab", field: "rateSlab", style: { width: "100px" } },
              { header: "Rate", field: "rate", style: { width: "100px", textAlign: "right" } },
              { header: "Tax Type", field: "taxType" },
              { header: "Min Slab", field: "minSlab", style: { textAlign: "right" } },
              { header: "Max Slab", field: "maxSlab", style: { textAlign: "right" } },
              { header: "Effect From", field: "effFrom", style: { width: "130px", textAlign: "center" } },
              { header: "Effect To", field: "effTo", style: { width: "130px", textAlign: "center" } },
              {
                header: "Status",
                body: (r) => <Badge text={badge(r.status)[0]} className={badge(r.status)[1]} />,
                style: { width: "170px" },
              },
            ]}
            setup={setup}
            readOnly={readOnly}
            canDelete={false}
            onChanged={handleCodeSaved}
          />
        )}
      </>
    );
  };

  /* ---------- environment tabs ---------- */
  const renderEnvTab = () => {
    if (envRec.loading) return <SDLPageLoader />;
    if (!env)
      return (
        <div className="text-center text-muted py-5">
          {envIsNew ? "Save the tax environment above first." : "Select a tax environment above."}
        </div>
      );
    if (tab === "envState") {
      return (
        <TaxRowsSection
          title="Tax Environment States"
          section="envState"
          recordKey={env.code}
          rows={env.states}
          columns={[
            { header: "State Code From", field: "from" },
            { header: "State Code To", field: "to" },
            { header: "Tax Class", field: "taxClass" },
            { header: "Tax Chapter", field: "taxChap" },
          ]}
          setup={setup}
          readOnly={readOnly}
          canDelete
          describe={(r) => `${r.from} > ${r.to}, ${r.taxClass}, ${r.taxChap}`}
          onChanged={handleEnvSaved}
        />
      );
    }
    return (
      <TaxRowsSection
        title="Tax Environment Sequence"
        section="envSeq"
        recordKey={env.code}
        rows={env.seqs}
        columns={[
          { header: "Reference Series", field: "refSer" },
          { header: "Sequence No", field: "seqNo", style: { width: "120px", textAlign: "center" } },
          {
            header: "Tax Code",
            body: (r) => (
              <button type="button" className="btn btn-link p-0 epp-tax-code-link" onClick={() => {
                setCodeSel(r.taxCode);
                setTab("code");
              }}>
                {r.taxCode}
              </button>
            ),
            style: { width: "110px", textAlign: "center" },
          },
          {
            header: "Tax Description",
            body: (r) => (
              <>
                {r.descr}
                {r.codeStatus && r.codeStatus !== "A" && (
                  <Badge text={badge(r.codeStatus)[0]} className={`${badge(r.codeStatus)[1]} ms-2`} />
                )}
              </>
            ),
          },
          {
            header: "Tax Rate",
            body: (r) => (r.rate == null ? "-" : Number(r.rate).toFixed(2)),
            style: { width: "100px", textAlign: "right" },
          },
        ]}
        setup={setup}
        readOnly={readOnly}
        canDelete
        describe={(r) => `${r.refSer}, sequence ${r.seqNo}: ${r.taxCode} - ${r.descr}`}
        onChanged={handleEnvSaved}
      />
    );
  };

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{taskMode ? `Authorize ${task.name || "Tax Environment"}` : pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Tax Environments" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "System" },
                  { text: entry?.menu.name || "Tax Master" },
                  { text: pageTitle },
                ]
          }
        />
      </div>

      {taskMode && (
        <EppTaskApproval
          task={task}
          onDecided={(next) => {
            onTaskChange?.(next);
            envRec.reload();
            if (code) codeRec.reload();
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          {/* Environment: picker, header form, request status */}
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">{envIsNew ? "New Tax Environment" : "Tax Environment"}</h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-vnd-actions">
                <EppChangeLogButton screen="tax_environments" code={envIsNew ? "" : envSel} disabled={setup.failed} />
                <div className="epp-vnd-picker">
                  <SDLReactSelect
                    value={envIsNew ? "" : envSel}
                    options={envOptions}
                    onChange={(next) => next && next !== envSel && setEnvSel(next)}
                    placeholder={`Select tax environment (${envOptions.length})`}
                    isClearable={false}
                    isDisabled={setup.failed}
                  />
                </div>
                {!readOnly && <EppAddButton onClick={() => setEnvSel(NEW)} disabled={setup.failed || envIsNew} />}
              </div>
            )}
          </div>

          {envRec.loading && <SDLPageLoader />}

          {(envIsNew || env) && !setup.failed && (
            <TaxSectionForm
              key={envIsNew ? NEW : `${env.code}/${envRec.version}`}
              section="env"
              recordKey={envIsNew ? "" : env.code}
              values={env ? { TAX_ENV: env.code, DESCR: env.descr, STATUS_DATE: env.validTo } : null}
              setup={setup}
              readOnly={readOnly}
              isNew={envIsNew}
              inlineActions
              onSaved={handleEnvSaved}
            />
          )}

          {env && (
            <div className="epp-vnd-head mt-3">
              <span className="epp-vnd-code">{env.code}</span>
              <Badge text={envStatus[0]} className={envStatus[1]} />
              {env.expired && <Badge text="Expired" className="bg-danger" />}
              <span>
                Valid up to <b>{env.validToText || "no end date"}</b>
              </span>
              {env.site && (
                <span>
                  Site <b>{env.site}</b>
                </span>
              )}
              <span>
                <b>{env.states.length}</b> states, <b>{env.seqs.length}</b> sequence rows
              </span>
              {env.changedOn && (
                <span>
                  <i className="ti ti-history" /> Last changed on <b>{env.changedOn}</b>
                  {env.changedBy && (
                    <>
                      {" "}
                      by <b>{env.changedBy}</b>
                    </>
                  )}
                </span>
              )}
              {!readOnly && (
                <button
                  type="button"
                  className="btn btn-primary btn-sm ms-auto"
                  onClick={handleSend}
                  disabled={sending || env.seqs.length === 0}
                  title={env.seqs.length === 0 ? "Add the tax code sequence first" : undefined}
                >
                  {sending ? "Sending..." : env.openTask ? "Send Again for Authorization" : "Send for Authorization"}
                </button>
              )}
            </div>
          )}

          {env && (env.openTask || env.pending.length > 0) && (
            <div className="epp-vnd-note">
              <i className={env.openTask ? "ti ti-clock" : "ti ti-info-circle"} />
              <span>
                {env.openTask
                  ? "Awaiting authorization. Further changes go into the same request; send it again after changing."
                  : "Not sent for authorization yet."}
                {env.pending.length > 0 && (
                  <>
                    {" "}
                    Pending tax codes this request covers:{" "}
                    {env.pending.map((p, i) => (
                      <span key={p.code}>
                        {i > 0 && "; "}
                        <b>{p.code}</b> ({p.parts.join(", ")})
                      </span>
                    ))}
                    .
                  </>
                )}
              </span>
            </div>
          )}

          <div className="mt-3">
            <SDLTabsComponent
              tabs={TABS.map(([key, label]) => ({ key, label }))}
              selectedTab={tab}
              onTabChange={setTab}
            >
              {ENV_TABS.includes(tab) ? (
                renderEnvTab()
              ) : (
                <>
                  {codePicker}
                  {codeHead}
                  {codePendingNote}
                  {renderCodeTab()}
                </>
              )}
            </SDLTabsComponent>
          </div>
        </div>
      </div>
    </>
  );
};

export default EppTaxSetup;
