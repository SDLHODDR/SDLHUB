import { useEffect, useState, useRef } from "react";
import { getPayslips } from "../../services/payslipService";
import { getDocuments } from "../../services/documentService";
import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import "../../assets/css/wideContentPages.css";
import EportalPageLoader from "../loader/EportalPageLoader";

import {MY_DOCUMENTS_MESSAGES} from "../../constants/policies-documentsConstants";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader"
import SDLTabsComponent from "../../../hrms/components/tabs/SDLTabsComponent";
import { myDocumentUrl, payslipUrl } from "../../../../shared/config/documentPaths";
import { handleError } from "../../../../shared/services/errorHandler";

const DOC_TABS = [
  { key: "payslips", label: "Payslips" },
  { key: "documents", label: "My Documents" },
];

const MyDocuments = () => {
  const [activeTab, setActiveTab] = useState("payslips");
  const [payslips, setPayslips] = useState([]);
  const [documents, setDocuments] = useState([]);

  const [selectedPdf, setSelectedPdf] = useState(null);
  const [selectedDoc, setSelectedDoc] = useState(null);

  const [loadingPayslip, setLoadingPayslip] = useState(true);
  const [loadingDocs, setLoadingDocs] = useState(true);

  const [pdfLoading, setPdfLoading] = useState(false);
  const [docLoading, setDocLoading] = useState(false);

  const [error, setError] = useState(null);

  const payslipFetchedRef = useRef(false);
  const documentFetchedRef = useRef(false);

  // Get current portal dynamically
  const portal = getPortalFromPath(window.location.pathname);
  const portalHome = `/${portal.key}/dashboard`;

  /* ================= FETCH DATA ================= */

  const fetchPayslips = async () => {
    if (payslipFetchedRef.current) return; //prevent duplicate call

    payslipFetchedRef.current = true;
    setLoadingPayslip(true);

    try {
      const response = await getPayslips();

      // Build each PDF link here from VITE_API_URL (same server as the page),
      // not the backend's absolute URL, which could point at localhost.
      const payslips =
        response?.status && Array.isArray(response.data)
          ? response.data.map((p) => ({ ...p, downloadUrl: payslipUrl(p.prdCode) }))
          : [];

      setPayslips(payslips);

      setSelectedPdf(
        payslips.length > 0 ? payslips[0].downloadUrl : null
      );

      // Clear any previous error
      setError(null);
    } catch (err) {
      // Ignore cancelled requests
      if (!err.cancelled) {
        console.error("Payslip fetch error:", err);
        setError(err.message || "Failed to load payslips");
      }

      setPayslips([]);
      setSelectedPdf(null);
    } finally {
      setLoadingPayslip(false);
    }
  };

  const fetchDocuments = async () => {
    if (documentFetchedRef.current) return; // prevent duplicate call
    documentFetchedRef.current = true;
    setLoadingDocs(true);

    try {
      const response = await getDocuments();

      const documents = (
        response?.status && Array.isArray(response.data) ? response.data : []
      ).map((d) => ({ ...d, previewUrl: d.hasFile ? myDocumentUrl(d.docId) : null }));

      setDocuments(documents);

      setSelectedDoc(
        documents.length > 0 ? documents[0].previewUrl : null
      );
    } catch (err) {
      // handleError ignores cancelled requests
      handleError(err, { context: "Load documents", fallback: "Unable to load documents." });

      setDocuments([]);
      setSelectedDoc(null);
    } finally {
      setLoadingDocs(false);
    }
  };

  useEffect(() => {
    fetchPayslips();
    fetchDocuments();
  }, []);

  return (
    <>
      {(loadingPayslip || loadingDocs) && <EportalPageLoader />}
      {/* ================= HEADER ================= */}
      <div className="page-header">
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>My Documents</h4>
          </div>
        </div>

         <BreadcrumbNav
          items={[
              { text: "Home", link: portalHome },
              { text: "My Documents" },
          ]}
          />

      </div>

      {/* ================= MAIN CARD ================= */}
      <div className="card eportal-wide-card">
        <div className="card-body">

          <SDLTabsComponent tabs={DOC_TABS} selectedTab={activeTab} onTabChange={setActiveTab}>
          <div className="tab-content">

            {/* ================= PAYSLIPS TAB ====================== */}

            <div className={`tab-pane ${activeTab === "payslips" ? "show active" : ""}`} id="bottom-tab1">
              <div className="row h-100">

                {/* LEFT LIST */}
                <div className="col-lg-3 border-end">
                  <nav className="nav nav-tabs flex-column flex-nowrap nav-style-5 eportal-doc-list">

                    {loadingPayslip && (
                      <div className="text-muted p-2">
                        {MY_DOCUMENTS_MESSAGES.LOADING_PAYSLIPS}
                      </div>
                    )}

                    {error && (
                      <div className="text-danger p-2">
                        {error}
                      </div>
                    )}

                    {!loadingPayslip && payslips.length === 0 && (
                      <div className="text-muted p-2">
                        {MY_DOCUMENTS_MESSAGES.NO_PAYSLIPS}
                      </div>
                    )}

                    {payslips.map((item) => (
                      <button
                        key={item.id || item.downloadUrl}
                        type="button"
                        className={`nav-link text-start
                          ${selectedPdf === item.downloadUrl ? "active" : ""}`}
                        onClick={() => {
                          if (selectedPdf !== item.downloadUrl) {
                            setPdfLoading(true);
                            setSelectedPdf(item.downloadUrl);
                          }
                        }}
                      >
                        <i className="far fa-file-pdf me-2"></i>
                        {item.monthName} - {item.year}
                      </button>
                    ))}

                  </nav>
                </div>

                {/* RIGHT PREVIEW */}
                <div className="col-lg-9 d-flex flex-column">

                  {selectedPdf ? (
                    <>
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <h6 className="mb-0">Payslip Preview</h6>
                      </div>

                      <div className="position-relative flex-grow-1">

                        {pdfLoading && (
                          <div className="position-absolute top-50 start-50 translate-middle">
                            <SDLPageLoader />
                          </div>
                        )}

                        <iframe
                          src={`${selectedPdf}#navpanes=0`}
                          title="Payslip Preview"
                          width="100%"
                          className="eportal-doc-preview"
                          onLoad={() => setPdfLoading(false)}
                          style={{
                            border: "1px solid #ddd",
                            borderRadius: "6px",
                            opacity: pdfLoading ? 0 : 1,
                            transition: "opacity 0.3s ease-in-out"
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="text-muted d-flex align-items-center justify-content-center h-100">
                      {MY_DOCUMENTS_MESSAGES.SELECT_PAYSLIP}
                    </div>
                  )}

                </div>
              </div>
            </div>

            {/* ================= DOCUMENTS TAB ===================== */}

            <div className={`tab-pane ${activeTab === "documents" ? "show active" : ""}`} id="bottom-tab2">
              <div className="row h-100">

                {/* LEFT LIST */}
                <div className="col-lg-3 border-end">
                  <nav className="nav nav-tabs flex-column flex-nowrap nav-style-5 eportal-doc-list">

                    {loadingDocs && (
                      <div className="text-muted p-2">
                        {MY_DOCUMENTS_MESSAGES.LOADING_DOCUMENTS}
                      </div>
                    )}

                    {!loadingDocs && documents.length === 0 && (
                      <div className="text-muted p-2">
                         {MY_DOCUMENTS_MESSAGES.NO_DOCUMENTS}
                      </div>
                    )}

                    {documents.map((doc) => (
                      <button
                        key={doc.docId}
                        type="button"
                        className={`nav-link text-start
                          ${selectedDoc === doc.previewUrl ? "active" : ""}`}
                        onClick={() => {
                          if (selectedDoc !== doc.previewUrl) {
                            setDocLoading(true);
                            setSelectedDoc(doc.previewUrl);
                          }
                        }}
                      >
                        <i className="far fa-file-pdf me-2"></i>
                        {doc.docDesc}
                        <br />
                        <small>{doc.docDate}</small>
                      </button>
                    ))}

                  </nav>
                </div>

                {/* RIGHT DOCUMENT PREVIEW */}
                <div className="col-lg-9 d-flex flex-column">

                  {selectedDoc ? (
                    <>
                      <div className="d-flex justify-content-between align-items-center mb-2">
                        <h6 className="mb-0">Document Preview</h6>
                      </div>

                      <div className="position-relative flex-grow-1">

                        {docLoading && (
                          <div className="position-absolute top-50 start-50 translate-middle">
                            <SDLPageLoader />
                          </div>
                        )}

                        <iframe
                          src={`${selectedDoc}#navpanes=0`}
                          title="Document Preview"
                          width="100%"
                          className="eportal-doc-preview"
                          onLoad={() => setDocLoading(false)}
                          style={{
                            border: "1px solid #ddd",
                            borderRadius: "6px",
                            opacity: docLoading ? 0 : 1,
                            transition: "opacity 0.3s ease-in-out"
                          }}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="text-muted d-flex align-items-center justify-content-center h-100">
                      {MY_DOCUMENTS_MESSAGES.SELECT_DOCUMENT}
                    </div>
                  )}

                </div>
              </div>
            </div>

          </div>
          </SDLTabsComponent>
        </div>
      </div>
    </>
  );
};

export default MyDocuments;
