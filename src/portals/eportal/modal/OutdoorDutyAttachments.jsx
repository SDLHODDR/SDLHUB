import { outdoorDutyFiles } from "../utils/outdoorDutyFiles";
import "../assets/css/outdoorDutyPopup.css";

const ICONS = {
  pdf: "ti-file-type-pdf",
  doc: "ti-file-text", docx: "ti-file-text",
  xls: "ti-table", xlsx: "ti-table",
  jpg: "ti-photo", jpeg: "ti-photo", png: "ti-photo",
  mp4: "ti-video", mov: "ti-video", avi: "ti-video", mkv: "ti-video",
};

/* Files attached to the Post Meeting Remarks; the whole row opens the file. */
const OutdoorDutyAttachments = ({ requestId, value }) => {
  const files = outdoorDutyFiles(requestId, value);
  if (!files.length) return null;
  return (
    <div className="od-attachments">
      <div className="od-attachments-title">Attachments ({files.length})</div>
      {files.map((file) => (
        <a key={file.url} href={file.url} target="_blank" rel="noopener noreferrer" className="od-attachment">
          <i className={`ti ${ICONS[file.name.split(".").pop().toLowerCase()] || "ti-paperclip"}`} aria-hidden="true" />
          <span className="od-attachment-name">{file.name}</span>
          <span className="od-attachment-view">
            <i className="ti ti-eye" aria-hidden="true" /> View
          </span>
        </a>
      ))}
    </div>
  );
};

export default OutdoorDutyAttachments;
