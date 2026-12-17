import { eportalRequest } from "../../../shared/services/request";
import { downloadFile } from "../../../shared/services/downloadFile";
import { EPORTAL_API } from "../config/eportalApiConfig";

/** The filters: { departments, employees }. */
export const getTelephoneExtensionFilters = () =>
  eportalRequest({ url: EPORTAL_API.TELEPHONE_EXTENSION.LIST, method: "GET" });

/** The list: [{ empCode, empName, extension }]; both filters are optional, "ALL" = everyone. */
export const getTelephoneExtensions = ({ department = "", employee = "" } = {}) =>
  eportalRequest({
    url: EPORTAL_API.TELEPHONE_EXTENSION.LIST,
    method: "GET",
    params: { show: 1, department, employee },
  });

/** Downloads the same list as a PDF. */
export const exportTelephoneExtensions = async ({ department = "", employee = "" } = {}) => {
  try {
    const response = await eportalRequest({
      url: EPORTAL_API.TELEPHONE_EXTENSION.LIST,
      method: "GET",
      params: { show: 1, pdf: 1, department, employee },
      responseType: "blob",
    });
    downloadFile(response, "Telephone_Extension_List.pdf");
  } catch (error) {
    // The server's { status, message } error arrives as a blob; show its message.
    if (error?.data instanceof Blob) {
      const body = await error.data.text().then(JSON.parse).catch(() => null);
      if (body?.message) error.message = body.message;
    }
    throw error;
  }
};
