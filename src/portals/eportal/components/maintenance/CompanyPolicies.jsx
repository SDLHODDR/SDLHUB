import { useEffect, useState, useMemo } from "react";

import { getPolicies } from "../../services/policyService";
import "../../../../shared/assets/css/companyPolicies.css";

import BreadcrumbNav from "../../../../shared/components/BreadcrumbNav";
import SDLPageLoader from "../../../../shared/components/SDLPageLoader";
import SDLSearch from "../../../../shared/components/datatable/SDLSearch";
import { getPortalFromPath } from "../../../../shared/config/portalConfig";
import "../../assets/css/wideContentPages.css";
import EportalPageLoader from "../loader/EportalPageLoader";
import { handleError } from "../../../../shared/services/errorHandler";

const CompanyPolicies = () => {
    const [listData, setListData] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState("");

    // Get current portal dynamically
	const portal = getPortalFromPath(location.pathname);
	const portalHome = `/${portal.key}/dashboard`;

    useEffect(() => {
        let mounted = true;

        const loadPolicies = async () => {
            try {
                const response = await getPolicies();

                if (!mounted) return;

                if (response?.status) {
                    setListData(
                        (response.data || []).map((item, index) => ({
                            id: item.policyId || index,
                            policyName: item.policyName || "-",
                            description: item.description || "-",
                            startDate: item.startDate || "-",
                            endDate: item.endDate || "-",
                            previewUrl: item.previewUrl || null,
                        }))
                    );
                } else {
                    setListData([]);
                }
            } catch (error) {
                handleError(error, { context: "Load company policies", fallback: "Unable to load company policies." });

                if (mounted) {
                    setListData([]);
                }
            } finally {
                if (mounted) {
                    setLoading(false);
                }
            }
        };

        loadPolicies();

        return () => {
            mounted = false;
        };
    }, []);

    /* ================= SEARCH FILTER ================= */

    const filteredData = useMemo(() => {
        if (!searchQuery.trim()) return listData;

        const query = searchQuery.trim().toLowerCase();

        return listData.filter(
            (item) =>
                item.policyName.toLowerCase().includes(query) ||
                item.description.toLowerCase().includes(query)
        );
    }, [searchQuery, listData]);

    /* ================= SELECTED POLICY ================= */

    const [selectedId, setSelectedId] = useState(null);
    const [docLoading, setDocLoading] = useState(false);

    // keep a valid selection: first policy in the (filtered) list by default
    const selected =
        filteredData.find((p) => p.id === selectedId) || filteredData[0] || null;

    const selectPolicy = (item) => {
        if (item.id === selected?.id) return;
        setSelectedId(item.id);
        setDocLoading(!!item.previewUrl);
    };

    /* Active / Upcoming / Expired from the start and end dates (dd-Mon-yyyy) */
    const policyStatus = (item) => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const start = Date.parse(item.startDate);
        const end = Date.parse(item.endDate);
        if (!Number.isNaN(start) && start > today.getTime()) {
            return { label: "Upcoming", cls: "bg-info-transparent text-info" };
        }
        if (!Number.isNaN(end) && end < today.getTime()) {
            return { label: "Expired", cls: "bg-secondary-transparent text-secondary" };
        }
        return { label: "Active", cls: "bg-success-transparent text-success" };
    };

    return (
        <>
            {loading && <EportalPageLoader />}
            {/* ================= PAGE HEADER ================= */}

            <div className="page-header">
                <div className="page-title">
                    <h4>Company Policies</h4>
                </div>

                <BreadcrumbNav
                    items={[
                        { text: "Home", link: portalHome },
                        { text: "Company Policies" },
                    ]}
                />
            </div>

            {/* ================= CARD ================= */}

            <div className="card eportal-wide-card company-policies-page">
                <div className="card-body">
                    <div className="row">

                        {/* ================= LEFT: POLICY LIST ================= */}

                        <div className="col-xl-3 col-lg-4 border-end">
                            <div className="mb-3">
                                <SDLSearch
                                    value={searchQuery}
                                    onChange={setSearchQuery}
                                    placeholder="Search Policies..."
                                />
                            </div>

                            <nav className="nav nav-tabs flex-column nav-style-5 policy-list">
                                {!loading && filteredData.length === 0 && (
                                    <div className="text-muted p-2">No policies found</div>
                                )}

                                {filteredData.map((item) => {
                                    const status = policyStatus(item);
                                    return (
                                        <button
                                            key={item.id}
                                            type="button"
                                            className={`nav-link text-start ${selected?.id === item.id ? "active" : ""}`}
                                            onClick={() => selectPolicy(item)}
                                        >
                                            <span className="d-flex align-items-start justify-content-between gap-2">
                                                <span>
                                                    <i className="far fa-file-pdf me-2"></i>
                                                    {item.policyName}
                                                </span>
                                                <span className={`badge ${status.cls} policy-status`}>{status.label}</span>
                                            </span>
                                            <small>{item.startDate} to {item.endDate}</small>
                                        </button>
                                    );
                                })}
                            </nav>
                        </div>

                        {/* ================= RIGHT: DEFINITION + DOCUMENT ================= */}

                        <div className="col-xl-9 col-lg-8 d-flex flex-column">
                            {selected ? (
                                <>
                                    {/* Section 1: policy definition */}
                                    <div className="policy-definition mb-3">
                                        <div className="d-flex justify-content-between align-items-start gap-2 flex-wrap">
                                            <div>
                                                <h5 className="mb-1">{selected.policyName}</h5>
                                                <div className="text-muted small">
                                                    <i className="ti ti-calendar me-1"></i>
                                                    Effective {selected.startDate} to {selected.endDate}
                                                    <span className={`badge ${policyStatus(selected).cls} ms-2`}>
                                                        {policyStatus(selected).label}
                                                    </span>
                                                </div>
                                            </div>
                                            {selected.previewUrl && (
                                                <a
                                                    href={selected.previewUrl}
                                                    target="_blank"
                                                    rel="noopener noreferrer"
                                                    className="btn btn-sm btn-outline-primary d-inline-flex align-items-center"
                                                >
                                                    <i className="ti ti-external-link me-1"></i>
                                                    Open in New Tab
                                                </a>
                                            )}
                                        </div>
                                        <p className="mb-0 mt-2 policy-description">{selected.description}</p>
                                    </div>

                                    {/* Section 2: policy document */}
                                    <h6 className="mb-2">Policy Document</h6>
                                    {selected.previewUrl ? (
                                        <div className="position-relative flex-grow-1">
                                            {docLoading && (
                                                <div className="position-absolute top-50 start-50 translate-middle">
                                                    <SDLPageLoader />
                                                </div>
                                            )}
                                            <iframe
                                                key={selected.id}
                                                src={`${selected.previewUrl}#navpanes=0`}
                                                title="Policy Document"
                                                width="100%"
                                                onLoad={() => setDocLoading(false)}
                                                style={{
                                                    border: "1px solid #ddd",
                                                    borderRadius: "6px",
                                                    height: "75vh",
                                                    opacity: docLoading ? 0 : 1,
                                                    transition: "opacity 0.3s ease-in-out",
                                                }}
                                            />
                                        </div>
                                    ) : (
                                        <div className="policy-no-doc">
                                            <i className="ti ti-file-off"></i>
                                            <div className="fw-semibold">Document not available</div>
                                            <small className="text-muted">No document is attached to this policy. Please contact HR for a copy.</small>
                                        </div>
                                    )}
                                </>
                            ) : (
                                <div className="text-muted d-flex align-items-center justify-content-center h-100 py-5">
                                    {loading ? "" : "Select a policy to view it."}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
};

export default CompanyPolicies;
