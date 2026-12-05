import { Link, useNavigate, useLocation } from "react-router-dom";
import { LOGOS, STOREIMAGES } from "../assets/assets";
import { useEffect, useState, useContext } from "react";
import AuthContext from "../auth/AuthContext";

import AuthorizationDropdown from "../../portals/eportal/authorization/AuthorizationDropdown";
import AuthorizationHRMSDropdown from "../../portals/hrms/authorization/AuthorizationHRMSDropdown";
import EppHeaderTools from "../../portals/epp/header/EppHeaderTools";
import EppYearBadge from "../../portals/epp/header/EppYearBadge";
import { useDispatch, useSelector } from "react-redux";
import { getAuthroizationTaskCount } from "../../portals/eportal/store/ePortalAuthorizationCountSlice";
import { getHRMSAuthroizationTaskCount } from "../../portals/hrms/store/hrmsAuthorizationCountSlice";
import { PORTALS, getPortalFromPath } from "../config/portalConfig";
import PortalSwitcher from "./PortalSwitcher";
import SDLHUBNotification from "./SDLHUBNotification";
import ReceivedWishes from "../../portals/eportal/components/birthday/ReceivedWishes";
import { TELEGRAM_ENABLED } from "../config/featureFlags";
import TelegramHeaderMenu from "../../portals/telegram/new/TelegramHeaderMenu";
import { fetchTelegramCounts } from "../../portals/telegram/store/telegramCountSlice";

// A saved photo path whose file is missing falls back to the default picture (once, so it can't loop).
const showDefaultAvatar = (event) => {
  const img = event.currentTarget;
  if (img.dataset.fallback) return;
  img.dataset.fallback = "1";
  img.src = STOREIMAGES.PROFILE.AVATAR_1;
};

const HeaderTop = () => {
  const navigate = useNavigate();
  const location = useLocation();

  const activePortal = getPortalFromPath(location.pathname);

  const isPolicyPage = location.pathname === "/policy-acceptance";

  const { user, logout } = useContext(AuthContext);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [headerImage, setHeaderImage] = useState("");

  const successCnt = useSelector((state) => state.eportalAuthCounts.success);
  const hrmsSuccessCnt = useSelector((state) => state.hrmsAuthCounts.success);

  //const countData = useSelector((state) => state.eportalAuthCounts.data);
  //const countTotalData = useSelector((state) => state.eportalAuthCounts.subtotal);
  const dispatch = useDispatch();

  //console.log("==========SuccessCNT============", successCnt);
  console.log("==========hrmsSuccessCnt============", hrmsSuccessCnt);
  //console.log("==========countTotalData============", countTotalData);

  // useEffect(() => {
  //   dispatch(getAuthroizationTaskCount());
  // }, [dispatch]);

  // console.log("============ActivePortal============", activePortal);

  useEffect(() => {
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
  }, [dispatch, activePortal]);

  useEffect(() => {
    if (TELEGRAM_ENABLED) {
      dispatch(fetchTelegramCounts());
    }
  }, [dispatch]);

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

  useEffect(() => {
    if (user?.profile_image) {
      setHeaderImage(`${user.profile_image}?v=${new Date().getTime()}`);
    }
  }, [user?.profile_image]);

  // useEffect(() => {
  //   if (successCnt && countTotalData) {
  //     setAuthBellCount(countTotalData || 0);
  //   }
  // }, [successCnt, countTotalData]);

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
  useEffect(() => {
    const handleFullscreenChange = () => {
      setIsFullscreen(
        document.fullscreenElement ||
          document.mozFullScreenElement ||
          document.webkitFullscreenElement ||
          document.msFullscreenElement,
      );
    };

    document.addEventListener("fullscreenchange", handleFullscreenChange);
    document.addEventListener("mozfullscreenchange", handleFullscreenChange);
    document.addEventListener("webkitfullscreenchange", handleFullscreenChange);
    document.addEventListener("msfullscreenchange", handleFullscreenChange);

  const handlePortalSwitch = (portalKey) => {
    const portal = PORTALS[portalKey];

    if (!portal) {
      return;
    }

    if (portalKey === activePortal.key) {
      return;
    }

    navigate(portal.path);
  };

    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      document.removeEventListener(
        "mozfullscreenchange",
        handleFullscreenChange,
      );
      document.removeEventListener(
        "webkitfullscreenchange",
        handleFullscreenChange,
      );
      document.removeEventListener(
        "msfullscreenchange",
        handleFullscreenChange,
      );
    };
  }, []);

  const toggleFullscreen = (elem) => {
    const doc = document;
    elem = elem || document.documentElement;
    if (
      !doc.fullscreenElement &&
      !doc.mozFullScreenElement &&
      !doc.webkitFullscreenElement &&
      !doc.msFullscreenElement
    ) {
      if (elem.requestFullscreen) {
        elem.requestFullscreen();
      } else if (elem.msRequestFullscreen) {
        elem.msRequestFullscreen();
      } else if (elem.mozRequestFullScreen) {
        elem.mozRequestFullScreen();
      } else if (elem.webkitRequestFullscreen) {
        elem.webkitRequestFullscreen(1);
      }
    } else {
      if (doc.exitFullscreen) {
        doc.exitFullscreen();
      } else if (doc.mozCancelFullScreen) {
        doc.mozCancelFullScreen();
      } else if (doc.webkitExitFullscreen) {
        doc.webkitExitFullscreen();
      }
    }
  };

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

  const isEpp = activePortal.key === "epp";
  const welcome = (
    <span className={`header-welcome${isEpp ? " header-welcome-end" : ""}`}>
      <span className="welcome-text">Welcome,</span>
      <span className="welcome-user">{user?.name || "Guest User"}</span>
    </span>
  );

  const AuthorizationComponent = config?.Component;
  const showAuthorization = config?.success;


  //console.log("========AuthBellCount========", authBellCount);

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
          {/* <Link to="/eportal/dashboard" className="logo logo-normal">
            <img src={LOGOS.MAIN} alt="Img" style={{ width: 90 }} />
          </Link>

          <Link to="/eportal/dashboard" className="logo logo-white">
            <img src={LOGOS.MAIN} alt="Img" />
          </Link>

          <Link to="/eportal/dashboard" className="logo-small">
            <img src={LOGOS.MAIN} alt="Img" />
          </Link> */}
          <Link to={activePortal.path} className="logo logo-normal">
            <img src={LOGOS.MAIN} alt="Img" style={{ width: 90 }} />
          </Link>

          <Link to={activePortal.path} className="logo logo-white">
            <img src={LOGOS.MAIN} alt="Img" />
          </Link>

          <Link to={activePortal.path} className="logo-small">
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
          {/* Search */}
          <li className="nav-item nav-searchinputs ">
            <div className="top-nav-search d-none">
              <div className="searchinputs input-group">
                <input name="search" type="text" placeholder="Search" />
                <div className="search-addon">
                  <span>
                    <i className="ti ti-search"></i>
                  </span>
                </div>
              </div>
            </div>
          </li>

          {/* Select Store */}
          <li className="nav-item dropdown has-arrow main-drop select-store-dropdown d-none">
            <Link
              to="#"
              className="dropdown-toggle nav-link select-store"
              data-bs-toggle="dropdown"
            >
              <span className="user-info">
                <span className="user-letter">
                  <img
                    src={STOREIMAGES.STORE.STORE_01}
                    alt="Store Logo"
                    className="img-fluid"
                  />
                </span>
              </span>
            </Link>

            {showAuthorization && AuthorizationComponent && (
              <AuthorizationComponent />
            )}

            <div className="dropdown-menu dropdown-menu-right">
              <Link to="#" className="dropdown-item">
                <img
                  src={STOREIMAGES.STORE.STORE_01}
                  alt="Store Logo"
                  className="img-fluid"
                />
                Freshmart
              </Link>

              <Link to="#" className="dropdown-item">
                <img
                  src={STOREIMAGES.STORE.STORE_02}
                  alt="Store Logo"
                  className="img-fluid"
                />
                Grocery Apex
              </Link>

              <Link to="#" className="dropdown-item">
                <img
                  src={STOREIMAGES.STORE.STORE_03}
                  alt="Store Logo"
                  className="img-fluid"
                />
                Grocery Bevy
              </Link>

              <Link to="#" className="dropdown-item">
                <img
                  src={STOREIMAGES.STORE.STORE_04}
                  alt="Store Logo"
                  className="img-fluid"
                />
                Grocery Eden
              </Link>
            </div>
          </li>
          {/* /Select Store */}
          {/* <AuthorizationSettings /> */}

          <PortalSwitcher />

          {/* EPP shows the welcome next to the profile picture, after the icons. */}
          {!isEpp && welcome}

          {/* {successCnt && <AuthorizationDropdown />} */}
          {/* Birthday wishes received (ePortal only; hidden when there are none) */}
          {activePortal.key === "eportal" && (
            <li className="nav-item nav-item-box">
              <ReceivedWishes />
            </li>
          )}
          <li className="nav-item nav-item-box">
            <SDLHUBNotification />
          </li>
          {TELEGRAM_ENABLED && (
            <li className="nav-item nav-item-box">
              <TelegramHeaderMenu />
            </li>
          )}
          <li className="nav-item nav-item-box">
            {showAuthorization && AuthorizationComponent && (
              <AuthorizationComponent />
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

          {isEpp && welcome}

          {/* Profile Dropdown */}
          <li className="nav-item dropdown has-arrow main-drop profile-nav">
            <a href="#!" className="nav-link userset" data-bs-toggle="dropdown">
              <span className="user-info p-0">
                <span className="user-letter">
                  <img
                    src={headerImage || STOREIMAGES.PROFILE.AVATAR_1}
                    alt="Profile"
                    className="img-fluid"
                    onError={showDefaultAvatar}
                  />
                </span>
              </span>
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
                  <h6 className="fw-medium">{user?.name || "Guest User"}</h6>
                  <p>{user?.empcode || "User"}</p>
                </div>
              </div>

              <Link className="dropdown-item" to="/eportal/my-profile">
                <i className="ti ti-user-circle me-2"></i>MyProfile
              </Link>
              {/*}
              <Link className="dropdown-item" to="/reports">
                <i className="ti ti-file-text me-2"></i>Reports
              </Link> */}

              {/*<Link className="dropdown-item" to="/settings">
                <i className="ti ti-settings-2 me-2"></i>Settings
              </Link>*/}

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
          {activePortal.key === "eportal" && <ReceivedWishes />}
          {!isPolicyPage && <PortalSwitcher compact />}
          <SDLHUBNotification />
          {TELEGRAM_ENABLED && (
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
            <Link className="dropdown-item" to="/eportal/my-profile">
              My Profile
            </Link>
            {/*<Link className="dropdown-item" to="/settings">
              Settings
            </Link>*/}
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
    </div>
  );
};

export default HeaderTop;
