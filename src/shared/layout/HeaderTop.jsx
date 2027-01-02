import { Link, useNavigate, useLocation } from "react-router-dom";
import { LOGOS, STOREIMAGES } from "../assets/assets";
import { useEffect, useContext, useState } from "react";
import AuthContext from "../auth/AuthContext";

import AuthorizationDropdown from "../../portals/eportal/authorization/AuthorizationDropdown";
import AuthorizationHRMSDropdown from "../../portals/hrms/authorization/AuthorizationHRMSDropdown";
import EppHeaderTools from "../../portals/epp/header/EppHeaderTools";
import EppYearBadge from "../../portals/epp/header/EppYearBadge";
import { useDispatch, useSelector } from "react-redux";
import { getAuthroizationTaskCount } from "../../portals/eportal/store/ePortalAuthorizationCountSlice";
import { getHRMSAuthroizationTaskCount } from "../../portals/hrms/store/hrmsAuthorizationCountSlice";
import { getPortalFromPath } from "../config/portalConfig";
import PortalSwitcher from "./PortalSwitcher";
import SDLHUBNotification from "./SDLHUBNotification";
import ReceivedWishes from "../../portals/eportal/components/birthday/ReceivedWishes";
import QuickEmployeeSearch from "../../portals/eportal/components/directory/QuickEmployeeSearch";
import { TELEGRAM_ENABLED } from "../config/featureFlags";
import TelegramHeaderMenu from "../../portals/telegram/new/TelegramHeaderMenu";
import { fetchTelegramCounts } from "../../portals/telegram/store/telegramCountSlice";
import "../assets/css/headerBar.css";
import usePortalVisit from "./usePortalVisit";
import ChangePasswordModal from "../auth/ChangePasswordModal";
import { guestHome } from "../config/guestAccess";

// A saved photo path whose file is missing falls back to the default picture (once, so it can't loop).
const showDefaultAvatar = (event) => {
  const img = event.currentTarget;
  if (img.dataset.fallback) return;
  img.dataset.fallback = "1";
  img.src = STOREIMAGES.PROFILE.AVATAR_1;
};

// First and last name only: "HARSHADA BHARAT PATIL" -> "HARSHADA PATIL".
const shortName = (name) => {
  const words = String(name || "").trim().split(/\s+/).filter(Boolean);
  return words.length > 2 ? `${words[0]} ${words[words.length - 1]}` : words.join(" ");
};

const HeaderTop = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const activePortal = getPortalFromPath(location.pathname);
  // Login log: which portal the user is in (time per portal in the User Login Report).
  usePortalVisit(location.pathname === "/policy-acceptance" ? "" : activePortal.key);

  const isPolicyPage = location.pathname === "/policy-acceptance";

  const { user, logout } = useContext(AuthContext);
  // Guest users (outside the company): only their pages; no colleague search, tasks to
  // authorize, Telegram, wishes, portal switch or My Profile.
  const isGuest = user?.isGuest === true;
  const homePath = isGuest ? guestHome(user) : activePortal.path;

  const successCnt = useSelector((state) => state.eportalAuthCounts.success);
  const hrmsSuccessCnt = useSelector((state) => state.hrmsAuthCounts.success);

  const dispatch = useDispatch();

  useEffect(() => {
    if (isGuest) return;
    switch (activePortal.key) {
      case "eportal":
        dispatch(getAuthroizationTaskCount());
        break;

      case "hrms":
        dispatch(getHRMSAuthroizationTaskCount());
        break;

      default:
        break;
    }
  }, [dispatch, activePortal, isGuest]);

  useEffect(() => {
    if (TELEGRAM_ENABLED && !isGuest) {
      dispatch(fetchTelegramCounts());
    }
  }, [dispatch, isGuest]);

  useEffect(() => {
    const refreshHrmsTaskCount = () => {
      if (activePortal.key === "hrms") {
        dispatch(getHRMSAuthroizationTaskCount());
      }
    };
    window.addEventListener("hrms-auth-tasks-changed", refreshHrmsTaskCount);
    return () => {
      window.removeEventListener("hrms-auth-tasks-changed", refreshHrmsTaskCount);
    };
  }, [dispatch, activePortal.key]);

  // The login already adds ?v=<file time>, so a new photo is not served from the cache.
  const headerImage = user?.profile_image || "";

  // Profile menu > Change Password (every portal).
  const [showChangePassword, setShowChangePassword] = useState(false);

  const handleLogout = async () => {
    await logout();
    navigate("/login", { replace: true });
  };

  //Mobile Menu starts
  const sidebarOverlay = () => {
    document?.querySelector(".main-wrapper")?.classList?.toggle("slide-nav");
    document?.querySelector(".sidebar-overlay")?.classList?.toggle("opened");
    document?.querySelector("html")?.classList?.toggle("menu-opened");
  };
  useEffect(() => {
    document.querySelector(".main-wrapper")?.classList.remove("slide-nav");
    document.querySelector(".sidebar-overlay")?.classList.remove("opened");
    document.querySelector("html")?.classList.remove("menu-opened");
  }, [location.pathname]);

  //Mobile Menu ends

  const authorizationConfig = {
    eportal: {
      success: successCnt,
      Component: AuthorizationDropdown,
    },
    hrms: {
      success: hrmsSuccessCnt,
      Component: AuthorizationHRMSDropdown,
    },
    // Company switcher + tasks (they load their own data).
    epp: {
      success: true,
      Component: EppHeaderTools,
    },
  };

  const config = authorizationConfig[activePortal.key];

  const AuthorizationComponent = config?.Component;
  const showAuthorization = config?.success && !isGuest;
  const showTelegram = TELEGRAM_ENABLED && !isGuest;


  return (
    <div className={`header ${isPolicyPage ? "policy-header" : ""}`}>
      <div
        className={`main-header ${isPolicyPage ? "policy-main-header" : ""}`}
      >
        {/* Logo Section */}
        <div
          className={`header-left active ${
            isPolicyPage ? "policy-header-left" : ""
          }`}
        >
          <Link to={homePath} className="logo logo-normal">
            <img src={LOGOS.MAIN} alt="Img" style={{ width: 90 }} />
          </Link>

          <Link to={homePath} className="logo logo-white">
            <img src={LOGOS.MAIN} alt="Img" />
          </Link>

          <Link to={homePath} className="logo-small">
            <img src={LOGOS.MAIN} alt="Img" />
          </Link>

          {/* EPP: the financial year chosen for this login, next to the logo (as the old EPP). */}
          {activePortal.key === "epp" && <EppYearBadge />}
        </div>

        {!isPolicyPage && (
          <Link
            id="mobile_btn"
            className="mobile_btn"
            to="#"
            onClick={sidebarOverlay}
          >
            <span className="bar-icon">
              <span />
              <span />
              <span />
            </span>
          </Link>
        )}

        <ul className="nav user-menu">
          {/* Spacer: .nav-searchinputs has margin-right:auto, which keeps the items below right-aligned.
              ePortal and EPP: the quick search for a colleague's extension sits in it. */}
          {["eportal", "epp"].includes(activePortal.key) && !isPolicyPage && !isGuest ? (
            <li className="nav-item nav-searchinputs">
              <QuickEmployeeSearch />
            </li>
          ) : (
            <li className="nav-item nav-searchinputs" aria-hidden="true"></li>
          )}

          {/* 1. Portals: a segmented switch */}
          {!isGuest && (
            <>
              <li className="nav-item hdr-portals">
                <PortalSwitcher />
              </li>

              <li className="hdr-sep" aria-hidden="true" />
            </>
          )}

          {/* 2. Alerts tray: notifications, tasks to authorize, Telegram, birthday wishes */}
          <li className="nav-item hdr-tray">
            <div className="hdr-tray-item hdr-tray-bell">
              <SDLHUBNotification />
            </div>
            {showAuthorization && AuthorizationComponent && (
              <div className="hdr-tray-item hdr-tray-tasks">
                <AuthorizationComponent />
              </div>
            )}
            {showTelegram && (
              <div className="hdr-tray-item hdr-tray-telegram">
                <TelegramHeaderMenu />
              </div>
            )}
            {/* Birthday wishes (ePortal only; renders nothing when there are none) */}
            {activePortal.key === "eportal" && !isGuest && (
              <div className="hdr-tray-item hdr-tray-wishes">
                <ReceivedWishes />
              </div>
            )}
          </li>
          {/*
      			<li className="nav-item nav-item-box">
              <Link
                to="#"
                id="btnFullscreen"
                onClick={() => toggleFullscreen()}
                className={isFullscreen ? "Exit Fullscreen" : "Go Fullscreen"}>

                {/* <i data-feather="maximize" /> *}
                <i className="ti ti-maximize"></i>
              </Link>
            </li>
            */}

          {/* 3. User chip: avatar + name, opens My Profile / Logout */}
          <li className="nav-item dropdown has-arrow main-drop profile-nav hdr-user">
            <a href="#!" className="nav-link userset hdr-user-chip" data-bs-toggle="dropdown">
              <span className="hdr-user-avatar">
                <img
                  src={headerImage || STOREIMAGES.PROFILE.AVATAR_1}
                  alt="Profile"
                  onError={showDefaultAvatar}
                />
              </span>
              <span className="hdr-user-text">
                <span className="hdr-user-hello">Welcome</span>
                <span className="hdr-user-name">{shortName(user?.name) || "Guest User"}</span>
              </span>
              <i className="ti ti-chevron-down hdr-user-caret" aria-hidden="true" />
            </a>

            <div className="dropdown-menu menu-drop-user">
              <div className="profileset d-flex align-items-center">
                <span className="user-img me-2">
                  <img
                    src={headerImage || STOREIMAGES.PROFILE.AVATAR_1}
                    alt="Profile"
                    onError={showDefaultAvatar}
                  />
                </span>
                <div>
                  <h6 className="fw-medium">{shortName(user?.name) || "Guest User"}</h6>
                  <p>{user?.empcode || "User"}</p>
                </div>
              </div>

              {!isGuest && (
                <Link className="dropdown-item" to="/eportal/my-profile">
                  <i className="ti ti-user-circle me-2"></i>MyProfile
                </Link>
              )}
              <button
                type="button"
                className="dropdown-item bg-transparent border-0"
                onClick={() => setShowChangePassword(true)}
              >
                <i className="ti ti-lock me-2"></i>Change Password
              </button>
              <hr className="my-2" />

              <button
                type="button"
                className="dropdown-item logout pb-0 bg-transparent border-0"
                onClick={handleLogout}
              >
                <i className="ti ti-logout me-2"></i>Logout
              </button>
            </div>
          </li>
        </ul>

        {/* Mobile Notification + Dropdown */}
        <div className="mobile-notification d-flex align-items-center d-lg-none">
          {activePortal.key === "eportal" && !isGuest && <ReceivedWishes />}
          {!isPolicyPage && !isGuest && <PortalSwitcher compact />}
          <SDLHUBNotification />
          {showTelegram && (
            <TelegramHeaderMenu mobile />
          )}
          {showAuthorization && AuthorizationComponent && (
            <AuthorizationComponent />
          )}
        </div>

        <div className="dropdown mobile-user-menu">
          <a
            href="#!"
            className="nav-link dropdown-toggle"
            data-bs-toggle="dropdown"
          >
            <i className="fa fa-ellipsis-v"></i>
          </a>

          <div className="dropdown-menu dropdown-menu-right">
            {!isGuest && (
              <Link className="dropdown-item" to="/eportal/my-profile">
                My Profile
              </Link>
            )}
            <button
              type="button"
              className="dropdown-item bg-transparent border-0"
              onClick={() => setShowChangePassword(true)}
            >
              Change Password
            </button>
            <button
              type="button"
              className="dropdown-item bg-transparent border-0"
              onClick={handleLogout}
            >
              Logout
            </button>
          </div>
        </div>
      </div>
      {showChangePassword && <ChangePasswordModal onClose={() => setShowChangePassword(false)} />}
    </div>
  );
};

export default HeaderTop;
