import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../../shared/components/form/SDLReactSelect";
import Badge from "../../../../../shared/components/Badge";
import { handleError } from "../../../../../shared/services/errorHandler";
import SDLTabsComponent from "../../../../hrms/components/tabs/SDLTabsComponent";
import { EPP_HOME } from "../../../menu/eppMenuData";
import EppRecordsTable, { EppRecordsTitle, EppViewToggle } from "../../../components/common/EppRecordsTable";
import EppChangeLogButton from "../../../components/common/EppChangeLogButton";
import { getAccount, getChart } from "../../../services/eppAccountsService";
import { ok } from "../../outward/outwardUtils";
import { CoaGroupForm, CoaSubGroupForm } from "./CoaGroupForms";
import CoaAccountForm from "./CoaAccountForm";
import { STATUS_BADGE, YES_NO_BADGE, optLabel, recordOptions } from "./coaUtils";
import "../../../components/common/eppPickerLayout.css";
import "../../system/codeTable/eppCodeTable.css";
import "../../vendor/common/vendorMaster.css";
import "../accounts.css";

const NEW = "__new__";
const TABS = [
  { key: "group", label: "Group" },
  { key: "subGroup", label: "Sub Group" },
  { key: "account", label: "Account" },
];
const NOUN = { group: "Group", subGroup: "Sub Group", account: "Account" };
const ROWS = { group: "groups", subGroup: "subGroups", account: "accounts" };

/*
 * EPP > Accounts > Masters > Chart of Account (old accounts.php): Group, Sub Group and Account tabs.
 * Each tab opens on an empty form for a new record; pick one to change it, or use the toggle beside the
 * picker to see every record in a table. An open group lists its sub-groups and an open sub-group its
 * accounts; a click opens that record in its own tab.
 */
const EppChartOfAccounts = ({ entry }) => {
  const [data, setData] = useState(null); // { groups, subGroups, accounts, options, sizes }
  const [tab, setTab] = useState("group");
  const [selected, setSelected] = useState({ group: NEW, subGroup: NEW, account: NEW });
  const [view, setView] = useState({ group: "form", subGroup: "form", account: "form" });
  const [account, setAccount] = useState(null); // the open account's details (while loading: another account's)

  useEffect(() => {
    let active = true;
    getChart()
      .then((res) => active && setData(ok(res, "Unable to load the chart of account.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Chart of Account", fallback: "Unable to load the chart of account." });
        setData({ groups: [], subGroups: [], accounts: [], options: {}, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, []);

  // The open account's cost centres, analysis codes and extra fields.
  const openAccount = selected.account;
  useEffect(() => {
    if (openAccount === NEW) return undefined;
    let active = true;
    getAccount(openAccount)
      .then((res) => active && setAccount(ok(res, "Unable to load the account.")))
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load account", fallback: "Unable to load the account." });
        setSelected((prev) => ({ ...prev, account: NEW }));
      });
    return () => {
      active = false;
    };
  }, [openAccount]);

  const pickerOptions = useMemo(
    () =>
      data
        ? {
            group: recordOptions(data.groups, (r) => r.status === "A"),
            subGroup: recordOptions(data.subGroups, (r) => r.status === "A"),
            account: recordOptions(data.accounts, (r) => r.active === "Y"),
          }
        : {},
    [data],
  );

  const pageTitle = entry?.screen.name || "Chart of Account";
  if (data === null) return <SDLPageLoader />;

  const opts = data.options || {};
  const groupName = (code) => data.groups.find((g) => g.code === code)?.descr || "";
  const subGroupName = (code) => data.subGroups.find((g) => g.code === code)?.descr || "";

  const open = (level, code) => {
    setSelected((prev) => ({ ...prev, [level]: code }));
    setView((prev) => ({ ...prev, [level]: "form" }));
    setTab(level);
  };
  const close = (level) => setSelected((prev) => ({ ...prev, [level]: NEW }));
  const toggleView = (level) => {
    if (view[level] === "table") close(level);
    setView((prev) => ({ ...prev, [level]: prev[level] === "table" ? "form" : "table" }));
  };

  const columns = {
    group: [
      { field: "code", header: "Group", sortable: true, className: "fw-semibold", style: { width: "100px" } },
      { field: "descr", header: "Description", sortable: true },
      { field: "cat", header: "Category", sortable: true, style: { width: "130px" }, body: (r) => optLabel(opts.cats, r.cat) },
      { field: "status", header: "Status", sortable: true, style: { width: "110px" }, body: (r) => STATUS_BADGE[r.status]?.[0] || r.status },
    ],
    subGroup: [
      { field: "code", header: "Sub Group", sortable: true, className: "fw-semibold", style: { width: "120px" } },
      { field: "descr", header: "Description", sortable: true },
      { field: "group", header: "Group", sortable: true, body: (r) => `${r.group} - ${groupName(r.group)}` },
      { field: "status", header: "Status", sortable: true, style: { width: "110px" }, body: (r) => STATUS_BADGE[r.status]?.[0] || r.status },
    ],
    account: [
      { field: "code", header: "Account", sortable: true, className: "fw-semibold", style: { width: "120px" } },
      { field: "descr", header: "Description", sortable: true },
      { field: "type", header: "Type", sortable: true, style: { width: "110px" }, body: (r) => optLabel(opts.acctTypes, r.type) },
      { field: "subGroup", header: "Sub Group", sortable: true, body: (r) => `${r.subGroup} - ${subGroupName(r.subGroup)}` },
      { field: "active", header: "Active", sortable: true, style: { width: "90px" }, body: (r) => (r.active === "Y" ? "Yes" : "No") },
    ],
  };

  const level = tab;
  const rows = data[ROWS[level]];
  const isNew = selected[level] === NEW;
  const record = isNew ? null : rows.find((r) => r.code === selected[level]) || null;
  const badge = level === "account" ? YES_NO_BADGE[record?.active] : STATUS_BADGE[record?.status];
  const table = (lvl, list, openCode) => (
    <EppRecordsTable rows={list} columns={columns[lvl]} openCode={openCode} onOpen={(code) => open(lvl, code)} />
  );

  // The open record's children: a group's sub-groups, a sub-group's accounts.
  let children = null;
  if (record && level === "group") {
    const list = data.subGroups.filter((g) => g.group === record.code);
    children = (
      <>
        <EppRecordsTitle>
          Sub Groups of {record.code} ({list.length})
        </EppRecordsTitle>
        {table("subGroup", list, null)}
      </>
    );
  } else if (record && level === "subGroup") {
    const list = data.accounts.filter((a) => a.subGroup === record.code);
    children = (
      <>
        <EppRecordsTitle>
          Accounts of {record.code} ({list.length})
        </EppRecordsTitle>
        {table("account", list, null)}
      </>
    );
  }

  let form;
  if (level === "group") {
    form = (
      <CoaGroupForm
        key={record ? `${record.code}/${record.descr}/${record.status}/${record.cat}` : NEW}
        record={record}
        options={opts}
        sizes={data.sizes || {}}
        onSaved={({ code, groups }) => {
          setData((prev) => ({ ...prev, groups }));
          setSelected((prev) => ({ ...prev, group: code }));
        }}
        onCancel={() => close("group")}
      />
    );
  } else if (level === "subGroup") {
    form = (
      <CoaSubGroupForm
        key={record ? `${record.code}/${record.descr}/${record.status}/${record.group}` : NEW}
        record={record}
        groups={data.groups}
        options={opts}
        sizes={data.sizes || {}}
        onSaved={({ code, subGroups }) => {
          setData((prev) => ({ ...prev, subGroups }));
          setSelected((prev) => ({ ...prev, subGroup: code }));
        }}
        onCancel={() => close("subGroup")}
      />
    );
  } else if (isNew || (account && account.code === selected.account)) {
    form = (
      <CoaAccountForm
        key={isNew ? NEW : `${account.code}/${JSON.stringify(account.values)}/${account.cctrs.join()}/${account.analysis.join()}`}
        account={isNew ? null : account}
        subGroups={data.subGroups}
        options={opts}
        sizes={data.sizes || {}}
        onSaved={({ code, accounts, account: saved }) => {
          setData((prev) => ({ ...prev, accounts }));
          setAccount(saved);
          setSelected((prev) => ({ ...prev, account: code }));
        }}
        onCancel={() => close("account")}
        onUdfs={(udfs) => setAccount((prev) => ({ ...prev, udfs }))}
      />
    );
  } else {
    form = <SDLPageLoader />;
  }

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={[
            { text: "Home", link: EPP_HOME },
            { text: entry?.module.name || "Accounts" },
            { text: entry?.menu.name || "Masters" },
            { text: pageTitle },
          ]}
        />
      </div>

      <div className="card">
        <div className="card-body">
          <SDLTabsComponent tabs={TABS} selectedTab={tab} onTabChange={setTab}>
            <div className="epp-mst-toolbar">
              <h5 className="epp-mst-title">
                {view[level] === "table"
                  ? `All ${NOUN[level]}s (${rows.length})`
                  : isNew
                    ? `New ${NOUN[level]}`
                    : `${NOUN[level]} Details`}
              </h5>
              <div className="epp-mst-actions epp-vnd-actions">
                <EppChangeLogButton screen="accounts" code={isNew ? "" : selected[level]} disabled={data.failed} />
                <div className="epp-vnd-picker">
                  <SDLReactSelect
                    value={isNew ? "" : selected[level]}
                    options={pickerOptions[level] || []}
                    onChange={(next) => next && open(level, next)}
                    placeholder={`Select ${NOUN[level].toLowerCase()} (${rows.length})`}
                    isClearable={false}
                    isDisabled={data.failed}
                  />
                </div>
                <EppViewToggle view={view[level]} onToggle={() => toggleView(level)} disabled={data.failed} />
              </div>
            </div>

            {view[level] === "table" && !data.failed && table(level, rows, null)}

            {view[level] === "form" && record && (
              <div className="epp-vnd-head">
                <span className="epp-vnd-code">
                  {record.code} - {record.descr}
                </span>
                {badge && <Badge text={badge[0]} className={badge[1]} />}
              </div>
            )}

            {view[level] === "form" && !data.failed && (isNew || record) && form}
            {view[level] === "form" && !data.failed && children}
          </SDLTabsComponent>
        </div>
      </div>
    </>
  );
};

export default EppChartOfAccounts;
