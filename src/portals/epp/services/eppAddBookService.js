import { eppRequest } from "../../../shared/services/request";
import { EPP_API } from "../config/eppApiConfig";
import { openEppFile, toFormData } from "./eppFileOpen";

/* Admin > Transaction > Address Book. */

const A = EPP_API.ADD_BOOK;

// { finEntity, options: { owners, titles, states }, sizes, rows: [contact] }
export const getAddBook = () => eppRequest({ url: A.GET, method: "GET" });

// [{ code, name, company, group, mobile, email, city, speedDial }]
export const getAddBookEmployees = () => eppRequest({ url: A.GET, method: "GET", params: { kind: "employees" } });

// id "" = add; photo: File or null. -> { id, rows }
export const saveAddBook = (id, values, photo) =>
  eppRequest({
    url: A.SAVE,
    method: "POST",
    data: toFormData({ id: id || "", ...values }, { PHOTO: photo }),
    headers: { "Content-Type": "multipart/form-data" },
  });

export const openAddBookPhoto = (id) => openEppFile(A.PHOTO, { id });
