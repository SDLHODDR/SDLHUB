/* Helpdesk attachments: the same rules as api/eportal/helpdesk/hdCommon.php (HD_DOC_*). */

export const HD_FILES = {
  MAX_BYTES: 2 * 1024 * 1024,
  MAX_LABEL: "2 MB",
  MAX_COUNT: 5,
  EXTENSIONS: [
    "pdf",
    "doc",
    "docx",
    "xls",
    "xlsx",
    "jpg",
    "jpeg",
    "png",
    "txt",
  ],
  TYPES_LABEL: "PDF, Word, Excel, text, JPG or PNG",
};

export const formatSize = (bytes) =>
  bytes < 1024 * 1024
    ? `${(bytes / 1024).toFixed(1)} KB`
    : `${(bytes / (1024 * 1024)).toFixed(2)} MB`;

/* "" when the files can be uploaded, otherwise the reason. */
export const checkFiles = (files) => {
  if (files.length > HD_FILES.MAX_COUNT)
    return `At most ${HD_FILES.MAX_COUNT} files can be attached at a time.`;
  for (const file of files) {
    const ext = String(file.name.split(".").pop() || "").toLowerCase();
    if (!HD_FILES.EXTENSIONS.includes(ext))
      return `${file.name}: only ${HD_FILES.TYPES_LABEL} files are allowed.`;
    if (file.size > HD_FILES.MAX_BYTES)
      return `${file.name} is ${formatSize(file.size)}; the limit is ${HD_FILES.MAX_LABEL}.`;
    if (file.size === 0) return `${file.name} is empty.`;
  }
  return "";
};
