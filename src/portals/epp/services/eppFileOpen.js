import { eppAPI } from "../../../shared/services/api";

/*
 * Opens a file served by an EPP API (photo / document) in a new tab, fetched with the login
 * session. The tab is opened before the request so the browser does not block it as a pop-up.
 */
export const openEppFile = async (url, params) => {
  const tab = window.open("", "_blank");
  try {
    const response = await eppAPI.get(url, { params, responseType: "blob" });
    const objectUrl = URL.createObjectURL(response.data);
    if (tab) tab.location.href = objectUrl;
    else window.open(objectUrl, "_blank");
    setTimeout(() => URL.revokeObjectURL(objectUrl), 60000);
  } catch (error) {
    tab?.close();
    const blob = error?.response?.data;
    if (blob instanceof Blob) {
      try {
        const body = JSON.parse(await blob.text());
        if (body?.message) error.message = body.message;
      } catch {
        // not JSON: keep the original error
      }
    }
    throw error;
  }
};

/* A JSON body + files as multipart form data (arrays of files under "name[]"). */
export const toFormData = (values, files = {}) => {
  const formData = new FormData();
  Object.entries(values).forEach(([key, value]) =>
    formData.append(key, typeof value === "object" && value !== null ? JSON.stringify(value) : (value ?? "")),
  );
  Object.entries(files).forEach(([key, value]) => {
    if (Array.isArray(value)) value.forEach((f) => formData.append(`${key}[]`, f));
    else if (value) formData.append(key, value);
  });
  return formData;
};
