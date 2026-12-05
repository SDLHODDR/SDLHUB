import { useEffect, useState } from "react";
import { ColumnGroup } from "primereact/columngroup";
import { Row } from "primereact/row";
import { Column } from "primereact/column";
import Badge from "../../../../../shared/components/Badge";
import { getCustomerOptions } from "../../../services/eppCustomerService";
import CustomerRowsTab from "./CustomerRowsTab";
import CustField from "./CustField";

/* The list tabs of the Customer page: Address, Site Customer, Email and SO-PO-SO. */

const dash = <span className="text-muted">-</span>;
const show = (v) => (v ? v : dash);
const labelOf = (options, value) => options?.find((o) => o.value === value)?.label || value;
const required = (values, list) =>
  Object.fromEntries(list.filter(([name]) => !String(values[name] || "").trim()).map(([name, msg]) => [name, msg]));

/** Renders [name, label, type, options, required, col] fields in a grid. */
const Grid = ({ fields, values, setField, errors, disabled, sizes, idPrefix }) => (
  <div className="row g-3">
    {fields.map(([name, label, type, options, isRequired, col, extra]) => (
      <div className={col || "col-md-4 col-sm-6"} key={name}>
        <CustField
          type={type}
          name={name}
          label={label}
          value={values[name]}
          onChange={setField}
          options={options}
          required={isRequired}
          error={errors[name]}
          disabled={disabled || extra?.disabled}
          isLoading={extra?.loading}
          maxLength={sizes?.[name]}
          idPrefix={idPrefix}
        />
      </div>
    ))}
  </div>
);

/* ---------- Address (BCS_CUSTOMER_ADDR) ---------- */

const ADDRESS_EMPTY = {
  ADDR1: "",
  ADDR2: "",
  ADDR3: "",
  CITY: "",
  STATE_CODE: "",
  COUNT_CODE: "",
  PIN: "",
  TELE1: "",
  TELE2: "",
  TELE3: "",
  GST_NO: "",
  EMAIL_ADDR: "",
  BILL_ADDR_FLAG: "N",
};

// As the old page: Address 1-3; City, State, Country, Pin; Telephone 1-3, GST No; Billing.
// (The email of an address isn't on the old form either; an existing one is kept.)
const AddressForm = ({ values, setField, errors, disabled, setup }) => {
  const o = setup.options;
  const col3 = "col-md-3 col-sm-6";
  return (
    <>
      <Grid
        idPrefix="epp-cust-addr"
        sizes={setup.sizes?.BCS_CUSTOMER_ADDR}
        values={values}
        setField={setField}
        errors={errors}
        disabled={disabled}
        fields={[
          ["ADDR1", "Address 1", "text", null, true, "col-md-4"],
          ["ADDR2", "Address 2", "text", null, false, "col-md-4"],
          ["ADDR3", "Address 3", "text", null, false, "col-md-4"],
          ["CITY", "City", "text", null, true, col3],
          ["STATE_CODE", "State Code", "select", o.states, true, col3],
          ["COUNT_CODE", "Country", "select", o.countries, false, col3],
          ["PIN", "Pin Code", "text", null, true, col3],
          ["TELE1", "Telephone 1", "text", null, true, col3],
          ["TELE2", "Telephone 2", "text", null, false, col3],
          ["TELE3", "Telephone 3", "text", null, false, col3],
          ["GST_NO", "GST No", "text", null, false, col3],
        ]}
      />
      <div className="mt-3">
        <CustField
          type="check"
          name="BILL_ADDR_FLAG"
          label="Billing Address"
          value={values.BILL_ADDR_FLAG}
          onChange={setField}
          disabled={disabled}
          idPrefix="epp-cust-addr"
        />
      </div>
    </>
  );
};

export const AddressTab = ({ customer, setup, readOnly, onChanged }) => {
  return (
    <CustomerRowsTab
      code={customer.code}
      rows={customer.addresses}
      section="address"
      noun="Address"
      title="Addresses"
      readOnly={readOnly}
      onChanged={onChanged}
      emptyRow={ADDRESS_EMPTY}
      Form={AddressForm}
      formProps={{ setup }}
      inline
      describe={(r) => [r.CITY, r.PIN].filter(Boolean).join(" - ")}
      validate={(v) =>
        required(v, [
          ["ADDR1", "Please enter the address."],
          ["CITY", "Please enter the city."],
          ["STATE_CODE", "Please select the state."],
          ["PIN", "Please enter the pin code."],
          ["TELE1", "Please enter the telephone."],
        ])
      }
      columns={[
        { header: "City", field: "CITY", style: { width: "130px" } },
        {
          header: "Address",
          body: (r) => (
            <>
              {[r.ADDR1, r.ADDR2, r.ADDR3].filter(Boolean).join(", ")}
              {r.BILL_ADDR_FLAG === "Y" && <Badge text="Billing" className="bg-success ms-1" />}
            </>
          ),
          style: { minWidth: "240px" },
        },
        {
          header: "State",
          body: (r) => show(r.stateName ? `${r.STATE_CODE} - ${r.stateName}` : r.STATE_CODE),
          style: { width: "150px" },
        },
        { header: "Country", body: (r) => show(r.COUNT_CODE), style: { width: "80px" } },
        { header: "Pin", field: "PIN", style: { width: "80px" } },
        { header: "Email", body: (r) => show(r.EMAIL_ADDR) },
        { header: "Telephone", body: (r) => show([r.TELE1, r.TELE2, r.TELE3].filter(Boolean).join(", ")) },
        { header: "GST No", body: (r) => show(r.GST_NO), style: { width: "150px" } },
      ]}
    />
  );
};

/* ---------- Site Customer (BCS_SITE_CUSTOMER), one row per site, never deleted ---------- */

const SITE_EMPTY = {
  SITE_CODE: "",
  TAX_CLASS: "",
  PRICE_LIST: "",
  PRICE_LIST_CLG: "",
  SITE_CODE_RCP: "",
  GST_STATE_CODE: "",
  REPT_GRP: "",
  EWAYBILL_DISTANCE: "",
  PDC_APPL: "N",
};

const SiteForm = ({ values, setField, errors, disabled, isNew, setup, customer }) => {
  const o = setup.options;
  const used = new Set(customer.sites.map((s) => s.SITE_CODE));
  return (
    <>
      <Grid
        idPrefix="epp-cust-site"
        sizes={setup.sizes?.BCS_SITE_CUSTOMER}
        values={values}
        setField={setField}
        errors={errors}
        disabled={disabled}
        fields={[
          [
            "SITE_CODE",
            "Site",
            "select",
            isNew ? o.sites.filter((s) => !used.has(s.value)) : o.sites,
            isNew,
            null,
            { disabled: !isNew },
          ],
          ["TAX_CLASS", "Tax Class", "select", o.taxClasses],
          ["GST_STATE_CODE", "GST State", "select", o.gstStates],
          ["PRICE_LIST", "Price List", "select", o.priceLists],
          ["PRICE_LIST_CLG", "Price List Clg", "select", o.priceLists],
          ["SITE_CODE_RCP", "Receivable Site", "select", o.sites],
          ["REPT_GRP", "Group Company", "text"],
          ["EWAYBILL_DISTANCE", "E-Way Bill Distance", "number"],
        ]}
      />
      <div className="mt-3">
        <CustField
          type="check"
          name="PDC_APPL"
          label="PDC applicable"
          value={values.PDC_APPL}
          onChange={setField}
          disabled={disabled}
          idPrefix="epp-cust-site"
        />
      </div>
    </>
  );
};

export const SitesTab = ({ customer, setup, readOnly, onChanged }) => {
  const o = setup.options;
  return (
    <CustomerRowsTab
      code={customer.code}
      rows={customer.sites}
      section="site"
      noun="Site"
      title="Sites"
      canDelete={false}
      readOnly={readOnly}
      onChanged={onChanged}
      emptyRow={SITE_EMPTY}
      Form={SiteForm}
      formProps={{ setup, customer }}
      describe={(r) => labelOf(o.sites, r.SITE_CODE)}
      validate={(v, isNew) => (isNew ? required(v, [["SITE_CODE", "Please select the site."]]) : {})}
      columns={[
        {
          header: "Site",
          body: (r) => <span className="epp-cust-strong">{labelOf(o.sites, r.SITE_CODE)}</span>,
          style: { minWidth: "180px" },
        },
        { header: "Tax Class", body: (r) => show(r.TAX_CLASS), style: { width: "100px" } },
        { header: "Price List", body: (r) => show(r.PRICE_LIST), style: { width: "100px" } },
        { header: "Price List Clg", body: (r) => show(r.PRICE_LIST_CLG), style: { width: "120px" } },
        { header: "Receivable Site", body: (r) => show(r.SITE_CODE_RCP), style: { width: "130px" } },
        { header: "GST State", body: (r) => show(r.GST_STATE_CODE), style: { width: "100px" } },
        { header: "Group Company", body: (r) => show(r.REPT_GRP), style: { width: "130px" } },
        { header: "E-Way Distance", body: (r) => show(r.EWAYBILL_DISTANCE), style: { width: "120px" } },
        { header: "PDC", body: (r) => (r.PDC_APPL === "Y" ? "Yes" : "No"), style: { width: "70px" } },
      ]}
    />
  );
};

/* ---------- Email (BCS_SUNDRY_EMAIL, type C) ---------- */

const EMAIL_EMPTY = { DIVSN: "", DIVSN_STATE_CODE: "", EMAIL_ID: "", KYC_FLAG: "N" };

// As the old page: Division, State Code, Email Id (and KYC) on one row.
const EmailForm = ({ values, setField, errors, disabled, setup }) => (
  <Grid
    idPrefix="epp-cust-mail"
    sizes={setup.sizes?.BCS_SUNDRY_EMAIL}
    values={values}
    setField={setField}
    errors={errors}
    disabled={disabled}
    fields={[
      ["DIVSN", "Division", "select", setup.options.divisions, true, "col-lg-3 col-md-4"],
      ["DIVSN_STATE_CODE", "State Code", "select", setup.options.states, false, "col-lg-2 col-md-4"],
      ["EMAIL_ID", "Email Id", "email", null, true, "col-lg-4 col-md-8"],
      ["KYC_FLAG", "KYC", "check", null, false, "col-auto"],
    ]}
  />
);

export const EmailsTab = ({ customer, setup, readOnly, onChanged }) => {
  const o = setup.options;
  return (
    <CustomerRowsTab
      code={customer.code}
      rows={customer.emails}
      section="email"
      noun="Email"
      title="Emails"
      readOnly={readOnly}
      onChanged={onChanged}
      emptyRow={EMAIL_EMPTY}
      Form={EmailForm}
      formProps={{ setup }}
      inline
      describe={(r) => `${r.DIVSN} - ${r.EMAIL_ID}`}
      validate={(v) =>
        required(v, [
          ["DIVSN", "Please select the division."],
          ["EMAIL_ID", "Please enter the email."],
        ])
      }
      columns={[
        { header: "Division", field: "DIVSN", style: { width: "140px" } },
        {
          header: "State",
          body: (r) => <span title={labelOf(o.states, r.DIVSN_STATE_CODE)}>{show(r.DIVSN_STATE_CODE)}</span>,
          style: { width: "110px" },
        },
        { header: "Email Id", field: "EMAIL_ID", style: { minWidth: "260px" } },
        { header: "KYC", body: (r) => (r.KYC_FLAG === "Y" ? "Yes" : "No"), style: { width: "70px" } },
      ]}
    />
  );
};

/* ---------- SO-PO-SO (BCS_SO_PO_SO) ---------- */

const LINK_EMPTY = {
  SITE_CODE: "",
  SITE_CODE_PO: "",
  SUPP_CODE_PO: "",
  ITEM_SER_PO: "",
  ORD_TYPE_PO: "",
  DLV_TERM_PO: "",
  SITE_CODE_SO: "",
  CUST_CODE_SO: "",
  CUST_CODE_DLV_SO: "",
  ITEM_SER_SO: "",
  ORD_TYPE_SO: "",
  ORDER_CAT: "",
};
const NO_LISTS = { parties: [], itemSers: [], ordTypes: [] };

/** Suppliers / customers, item series and order types of a site (+ item series). */
const useSiteLists = (kind, site, itemSer) => {
  const [lists, setLists] = useState({ key: "", data: NO_LISTS });
  const key = site ? `${site}|${itemSer || ""}` : "";
  useEffect(() => {
    if (!key) return undefined;
    let active = true;
    getCustomerOptions(kind, { site, itemSer })
      .then((res) => active && setLists({ key, data: res?.status ? res.data : NO_LISTS }))
      .catch((error) => active && !error?.cancelled && setLists({ key, data: NO_LISTS }));
    return () => {
      active = false;
    };
  }, [kind, key, site, itemSer]);
  return { lists: key && lists.key === key ? lists.data : NO_LISTS, loading: Boolean(key) && lists.key !== key };
};

const LinkForm = ({ values, setField, errors, disabled, customer, setup }) => {
  const o = setup.options;
  const po = useSiteLists("po", values.SITE_CODE_PO, values.ITEM_SER_PO);
  const so = useSiteLists("so", values.SITE_CODE_SO, values.ITEM_SER_SO);
  const custSites = customer.sites.map((s) => ({ value: s.SITE_CODE, label: labelOf(o.sites, s.SITE_CODE) }));

  // Changing a site clears what depends on it; changing an item series clears the order type.
  const change = (name, value) => {
    const clear = {
      SITE_CODE_PO: { SUPP_CODE_PO: "", ITEM_SER_PO: "", ORD_TYPE_PO: "" },
      ITEM_SER_PO: { ORD_TYPE_PO: "" },
      SITE_CODE_SO: { CUST_CODE_SO: "", CUST_CODE_DLV_SO: "", ITEM_SER_SO: "", ORD_TYPE_SO: "" },
      ITEM_SER_SO: { ORD_TYPE_SO: "" },
    }[name];
    setField(name, value, clear || {});
  };
  const grid = (fields) => (
    <Grid
      fields={fields}
      values={values}
      setField={change}
      errors={errors}
      disabled={disabled}
      idPrefix="epp-cust-link"
    />
  );

  const c2 = "col-lg-2 col-md-4 col-sm-6";
  const c3 = "col-lg-3 col-md-4 col-sm-6";
  return (
    <>
      {grid([["SITE_CODE", "Site Code", "select", custSites, true, c3]])}
      <div className="epp-ct-section">
        <i className="ti ti-shopping-cart" />
        Purchase Order
      </div>
      {grid([
        ["SITE_CODE_PO", "Site Code", "select", o.sites, true, c2],
        [
          "SUPP_CODE_PO",
          "Supplier Code",
          "select",
          po.lists.parties,
          true,
          c3,
          { disabled: !values.SITE_CODE_PO, loading: po.loading },
        ],
        [
          "ITEM_SER_PO",
          "Item Series",
          "select",
          po.lists.itemSers,
          true,
          c2,
          { disabled: !values.SITE_CODE_PO, loading: po.loading },
        ],
        [
          "ORD_TYPE_PO",
          "Order Type",
          "select",
          po.lists.ordTypes,
          true,
          c2,
          { disabled: !values.ITEM_SER_PO, loading: po.loading },
        ],
        ["DLV_TERM_PO", "Delivery Term", "select", o.dlvTerms, true, c3],
      ])}
      <div className="epp-ct-section">
        <i className="ti ti-receipt" />
        Sale Order
      </div>
      {grid([
        ["SITE_CODE_SO", "Site Code", "select", o.sites, true, c2],
        [
          "CUST_CODE_SO",
          "Customer Code",
          "select",
          so.lists.parties,
          false,
          c3,
          { disabled: !values.SITE_CODE_SO, loading: so.loading },
        ],
        [
          "CUST_CODE_DLV_SO",
          "Customer Code Delivery",
          "select",
          so.lists.parties,
          false,
          c3,
          { disabled: !values.SITE_CODE_SO, loading: so.loading },
        ],
        [
          "ITEM_SER_SO",
          "Item Series",
          "select",
          so.lists.itemSers,
          false,
          c2,
          { disabled: !values.SITE_CODE_SO, loading: so.loading },
        ],
        [
          "ORD_TYPE_SO",
          "Order Type",
          "select",
          so.lists.ordTypes,
          false,
          c2,
          { disabled: !values.ITEM_SER_SO, loading: so.loading },
        ],
        ["ORDER_CAT", "Order Category", "select", o.orderCats, false, c3],
      ])}
    </>
  );
};

/** Two-level header as the old page: Site Code | Purchase Order (5) | Sale Order (6). */
const linkHeader = (withAction) => (
  <ColumnGroup>
    <Row>
      <Column header="#" rowSpan={2} style={{ width: "45px" }} />
      <Column header="Site Code" rowSpan={2} />
      <Column header="Purchase Order" colSpan={5} alignHeader="center" />
      <Column header="Sale Order" colSpan={6} alignHeader="center" />
      {withAction && <Column header="Action" rowSpan={2} alignHeader="center" />}
    </Row>
    <Row>
      {["Site Code", "Supplier Name", "Order Type", "Item Series", "Delivery Term"].map((h) => (
        <Column key={`po-${h}`} header={h} />
      ))}
      {["Site Code", "Customer Name", "Customer Name Dlv", "Order Type", "Item Series", "Order Category"].map((h) => (
        <Column key={`so-${h}`} header={h} />
      ))}
    </Row>
  </ColumnGroup>
);

/** Name with its code under it (old list showed the name). */
const named = (code, name) =>
  code ? (
    <>
      {name || code}
      {name && <div className="text-muted small">{code}</div>}
    </>
  ) : (
    dash
  );

export const LinksTab = ({ customer, setup, readOnly, onChanged }) => {
  const o = setup.options;

  return (
    <CustomerRowsTab
      code={customer.code}
      rows={customer.links}
      section="link"
      noun="SO-PO-SO"
      title="SO-PO-SO"
      readOnly={readOnly}
      onChanged={onChanged}
      emptyRow={LINK_EMPTY}
      Form={LinkForm}
      formProps={{ setup, customer }}
      describe={(r) => `${r.SITE_CODE}: PO ${r.SITE_CODE_PO} / SO ${r.SITE_CODE_SO}`}
      validate={(v) => {
        if (!customer.sites.length) return { SITE_CODE: "Add the customer to a site first (Site Customer tab)." };
        return required(v, [
          ["SITE_CODE", "Please select the site."],
          ["SITE_CODE_PO", "Please select the PO site."],
          ["SUPP_CODE_PO", "Please select the supplier."],
          ["ITEM_SER_PO", "Please select the item series."],
          ["ORD_TYPE_PO", "Please select the order type."],
          ["DLV_TERM_PO", "Please select the delivery term."],
          ["SITE_CODE_SO", "Please select the SO site."],
        ]);
      }}
      inline
      headerGroup={linkHeader}
      columns={[
        { field: "SITE_CODE", style: { width: "80px" } },
        { field: "SITE_CODE_PO", style: { width: "80px" } },
        { body: (r) => named(r.SUPP_CODE_PO, r.suppName), style: { minWidth: "170px" } },
        { body: (r) => show(r.ORD_TYPE_PO), style: { width: "90px" } },
        { body: (r) => show(r.ITEM_SER_PO), style: { width: "90px" } },
        { body: (r) => show(r.DLV_TERM_PO), style: { width: "100px" } },
        { body: (r) => show(r.SITE_CODE_SO), style: { width: "80px" } },
        { body: (r) => named(r.CUST_CODE_SO, r.custName), style: { minWidth: "170px" } },
        { body: (r) => named(r.CUST_CODE_DLV_SO, r.custDlvName), style: { minWidth: "170px" } },
        { body: (r) => show(r.ORD_TYPE_SO), style: { width: "90px" } },
        { body: (r) => show(r.ITEM_SER_SO), style: { width: "90px" } },
        { body: (r) => show(labelOf(o.orderCats, r.ORDER_CAT)), style: { width: "120px" } },
      ]}
    />
  );
};
