import { useEffect, useMemo, useState } from "react";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLReactSelect from "../../../../shared/components/form/SDLReactSelect";
import Badge from "../../../../shared/components/Badge";
import { handleError } from "../../../../shared/services/errorHandler";
import { getCustomer, getCustomerSetup } from "../../services/eppCustomerService";
import { EPP_HOME } from "../../menu/eppMenuData";
import EppAddButton from "../../components/common/EppAddButton";
import EppTabs from "../../components/common/EppTabs";
import EppTaskApproval from "../tasks/EppTaskApproval";
import CustomerBasic from "./customer/CustomerBasic";
import { AddressTab, EmailsTab, LinksTab, SitesTab } from "./customer/CustomerTabs";
import "../../components/common/eppPickerLayout.css";
import "../system/codeTable/eppCodeTable.css";
import "./customer/eppCustomer.css";

const NEW = "__new__";
const STATUS = {
  A: ["Active", "bg-success"],
  T: ["Pending Authorization", "bg-warning"],
  N: ["Inactive", "bg-secondary"],
};
// [key, label, icon, list counted on the tab]
const TABS = [
  ["basic", "Basic Info", "ti ti-id"],
  ["address", "Address", "ti ti-map-pin", "addresses"],
  ["site", "Site Customer", "ti ti-building-store", "sites"],
  ["email", "Email", "ti ti-mail", "emails"],
  ["link", "SO-PO-SO", "ti ti-arrows-exchange", "links"],
];

/*
 * EPP > System > Vendor Master > Customer (old customer.php). Opens on an empty new-customer
 * form (users who may change customers); pick a customer to work on its tabs: Basic Info, Address, Site Customer, Email, SO-PO-SO. Every save sends
 * the customer for authorization (status pending, "customer" task raised or refreshed); a
 * pending customer can still be changed.
 *
 * Opened from a task (`task` given, by EppTaskOpen): the task's customer, read-only, with
 * Authorize / Reject on top. onTaskChange(task) gets the task after a decision.
 */
const EppCustomer = ({ entry, task, onTaskChange }) => {
  const taskMode = Boolean(task);
  const [setup, setSetup] = useState(null);
  const [selected, setSelected] = useState(taskMode ? task.tranCode : "");
  const [result, setResult] = useState({ key: null, data: null }); // the loaded customer
  const [reload, setReload] = useState(0);
  const [tab, setTab] = useState("basic");

  useEffect(() => {
    let active = true;
    getCustomerSetup()
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the customer page.");
        if (!active) return;
        setSetup(res.data);
        // The page opens on an empty new-customer form (view-only users pick one instead).
        if (!taskMode && res.data?.canEdit) setSelected((prev) => prev || NEW);
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load customer page", fallback: "Unable to load the customer page." });
        setSetup({ canEdit: false, customers: [], options: {}, sizes: {}, failed: true });
      });
    return () => {
      active = false;
    };
  }, [taskMode]);

  const requestKey = selected && selected !== NEW ? `${selected}/${reload}` : null;
  useEffect(() => {
    if (!requestKey) return undefined;
    let active = true;
    getCustomer(selected)
      .then((res) => {
        if (!res?.status) throw new Error(res?.message || "Unable to load the customer.");
        if (active) setResult({ key: requestKey, data: res.data });
      })
      .catch((error) => {
        if (!active || error?.cancelled) return;
        handleError(error, { context: "Load customer", fallback: "Unable to load the customer." });
        setResult({ key: requestKey, data: null });
      });
    return () => {
      active = false;
    };
  }, [requestKey, selected]);

  const customers = useMemo(() => (setup?.customers || []).map((c) => ({ value: c.code, label: c.label })), [setup]);

  const open = (code) => {
    setSelected(code);
    setTab("basic");
  };

  // A save returned the reloaded customer (and, after Basic Info, the picker list).
  const handleChanged = (customer, list) => {
    if (list) setSetup((prev) => ({ ...prev, customers: list }));
    const key = `${customer.code}/${reload}`;
    setSelected(customer.code);
    setResult({ key, data: customer });
  };

  const pageTitle = entry?.screen.name || "Customer";
  if (setup === null) return <SDLPageLoader />;

  const isNew = selected === NEW;
  const loading = Boolean(requestKey) && result.key !== requestKey;
  const customer = !isNew && !loading ? result.data : null;
  const locked = Boolean(customer?.openTask);
  // Pending customers stay editable: each save refreshes the same open task.
  const readOnly = taskMode || !setup.canEdit;
  const status = STATUS[customer?.status] || [customer?.status || "-", "bg-secondary"];
  const name = customer?.basic?.CUST_NAME;

  return (
    <>
      <div className="page-header">
        <div className="page-title">
          <h4>{taskMode ? `Authorize ${pageTitle}` : pageTitle}</h4>
        </div>
        <BreadcrumbNav
          items={
            taskMode
              ? [{ text: "Home", link: EPP_HOME }, { text: "Tasks" }, { text: task.name || "Customer" }]
              : [
                  { text: "Home", link: EPP_HOME },
                  { text: entry?.module.name || "System" },
                  { text: entry?.menu.name || "Vendor Master" },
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
            setReload((v) => v + 1);
          }}
        />
      )}

      <div className="card">
        <div className="card-body">
          <div className="epp-mst-toolbar">
            <h5 className="epp-mst-title">
              {isNew ? "New Customer" : customer || taskMode ? "Customer Details" : "Customers"}
              {!isNew && !customer && !taskMode && <span className="epp-mst-count">{customers.length}</span>}
            </h5>
            {!taskMode && (
              <div className="epp-mst-actions epp-cust-actions">
                <div className="epp-cust-picker">
                  <SDLReactSelect
                    value={isNew ? "" : selected}
                    options={customers}
                    onChange={(next) => next && next !== selected && open(next)}
                    placeholder={`Select customer (${customers.length})`}
                    isClearable={false}
                    isDisabled={setup.failed}
                  />
                </div>
                {setup.canEdit && <EppAddButton onClick={() => open(NEW)} disabled={setup.failed || isNew} />}
              </div>
            )}
          </div>

          {(isNew || customer) && (
            <div className="epp-tabs-row">
              <EppTabs
                tabs={TABS.map(([key, label, icon, listKey]) => ({
                  key,
                  label,
                  icon,
                  count: listKey && customer ? customer[listKey].length : undefined,
                  disabled: !customer && key !== "basic",
                }))}
                active={tab}
                onChange={setTab}
              />
            </div>
          )}

          {loading && <SDLPageLoader />}

          {!selected && <div className="text-center text-muted py-5">Select a customer to view it.</div>}

          {selected && !isNew && !loading && !customer && (
            <div className="text-center text-muted py-5">Unable to load this customer.</div>
          )}

          {customer && (
            <div className="epp-cust-head">
              <span className="epp-cust-code">
                {customer.code}
                {name && <> - {name}</>}
              </span>
              <Badge text={status[0]} className={status[1]} />
              {customer.currency && (
                <span>
                  Currency <b>{customer.currency}</b>
                </span>
              )}
              {customer.changedOn && (
                <span>
                  <i className="ti ti-history" /> Last changed on <b>{customer.changedOn}</b>
                  {customer.changedBy && (
                    <>
                      {" "}
                      by <b>{customer.changedBy}</b>
                    </>
                  )}
                </span>
              )}
            </div>
          )}

          {customer && !taskMode && locked && (
            <div className="epp-cust-note">
              <i className="ti ti-clock" />
              <span>
                This customer is awaiting authorization. You can still change it; further changes go into the same
                request.
              </span>
            </div>
          )}
          {customer && !taskMode && !locked && customer.status === "T" && (
            <div className="epp-cust-note">
              <i className="ti ti-alert-triangle" />
              <span>
                This customer isn't authorized (the last change was rejected). Correct it and save to send it again.
              </span>
            </div>
          )}
          {isNew && (
            <div className="epp-cust-note">
              <i className="ti ti-info-circle" />
              <span>
                Save the basic info first; the customer code is generated for your EPP site. Then add its addresses,
                sites, emails and SO-PO-SO links. Every save sends the customer for authorization.
              </span>
            </div>
          )}

          {(isNew || customer) && (
            <>
              {tab === "basic" && (
                <CustomerBasic
                  key={isNew ? NEW : `${customer.code}/${customer.changedOn}/${customer.status}`}
                  customer={isNew ? null : customer}
                  setup={setup}
                  readOnly={readOnly}
                  onSaved={(data) => handleChanged(data.customer, data.customers)}
                />
              )}
              {customer && tab === "address" && (
                <AddressTab customer={customer} setup={setup} readOnly={readOnly} onChanged={handleChanged} />
              )}
              {customer && tab === "site" && (
                <SitesTab customer={customer} setup={setup} readOnly={readOnly} onChanged={handleChanged} />
              )}
              {customer && tab === "email" && (
                <EmailsTab customer={customer} setup={setup} readOnly={readOnly} onChanged={handleChanged} />
              )}
              {customer && tab === "link" && (
                <LinksTab customer={customer} setup={setup} readOnly={readOnly} onChanged={handleChanged} />
              )}
            </>
          )}
        </div>
      </div>
    </>
  );
};

export default EppCustomer;
