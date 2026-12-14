import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile, toFormData } from "./eppFileOpen";

/* Admin > Transaction > Ticket Booking and Ticket Booking Voucher. */

const T = EPP_API.TICKET_BOOK;
const V = EPP_API.TICKET_VOUCHER;
const multipart = { "Content-Type": "multipart/form-data" };

/* ---- Ticket Booking ---- */

// { site, options: {persons, events, suppliers, modes, descs, classes}, listOptions, monthFrom, monthTo, mailOn }
export const getTicketBookSetup = () => eppRequest({ url: T.GET, method: "GET" });

// { code, personName, status, billed, docs: [{id, name}], values, changedOn, changedBy }
export const getTicket = (id) => eppRequest({ url: T.GET, method: "GET", params: { kind: "ticket", id } });

// [{ code, travelDate, person, tfno, from, to, desc, pnr, remarks, status, cancelled, invRef, invVoucher, invAmt, cnRef, cnNote, cnAmt, mailed, docs }]
export const getTicketList = ({ from, to, person, supp }) =>
  eppRequest({ url: T.GET, method: "GET", params: { kind: "list", from, to, person, supp } });

// id "" = add; files: [File]. -> the ticket
export const saveTicket = (id, values, files) =>
  eppRequest({ url: T.SAVE, method: "POST", data: toFormData({ id: id || "", ...values }, { DOC_PATH: files }), headers: multipart });

export const sendTicketConf = (id) => eppRequest({ url: T.MAIL, method: "POST", data: { id } });

// -> { docs } (the ticket's documents now)
export const deleteTicketDoc = (id) => eppRequest({ url: T.DOC_DELETE, method: "POST", data: { id } });

export const openTicketDoc = (id) => openEppFile(T.DOC_VIEW, { id });

/* ---- Ticket Booking Voucher ---- */

// { site, bills: [{value, label}], options: {suppliers, types, rndAccounts}, defaultRndAcct }
export const getVoucherSetup = () => eppRequest({ url: V.GET, method: "GET" });

// { code, values, status, refNo, refLabel, persBook, totals, lines: [...], options: {accounts, taxEnvs}, canPost }
export const getVoucherBill = (id) => eppRequest({ url: V.GET, method: "GET", params: { kind: "bill", id } });

// -> { bill (as getVoucherBill), bills }
export const saveVoucherHead = (id, values) => eppRequest({ url: V.SAVE, method: "POST", data: { id: id || "", ...values } });

// lines: { <ticket id>: { AMOUNT, ACCT_CODE, ... } } (ticked ones) -> { bill }
export const saveVoucherLines = (id, lines, rndAmt, rndAcct) =>
  eppRequest({ url: V.SAVE_LINES, method: "POST", data: { id, lines, rndAmt, rndAcct } });

// -> { tax, total }
export const getVoucherTax = (id, env, amount, tranDate) =>
  eppRequest({ url: V.TAX, method: "POST", data: { id, env, amount, tranDate } });

// Create Voucher / Debit Note (or Confirm for personal bookings) -> { bill, bills }
export const postVoucher = (id) => eppRequest({ url: V.POST, method: "POST", data: { id } });

// -> { docs } (the ticket's documents now)
export const saveVoucherDocs = (billId, ticketId, files) =>
  eppRequest({ url: V.DOCS, method: "POST", data: toFormData({ billId, ticketId }, { DOC_PATH: files }), headers: multipart });
