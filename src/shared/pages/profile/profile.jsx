import BreadcrumbNav from "../../components/BreadcrumbNav";
import SDLPageLoader from "../../components/SDLPageLoader";
import { useState, useEffect, useContext } from "react";
import AuthContext from "../../auth/AuthContext";

import { getProfile, hideProfileDetails } from "../../services/profile/profileService";

import { notifyError } from "../../services/alertService";

import ProfileHeader from "./components/profileHeader";
import ProfileRevealModal from "./components/profileRevealModal";

import PersonalDetailsTab from "./components/personaldetails/personalDetailsTab";
import OfficeDetailsTab from "./components/officedetails/officeDetailsTab";
import BankDetailsTab from "./components/bankdetails/bankDetailsTab";
import FamilyDetailsTab from "./components/familydetails/familyDetailsTab";
import SDLTabsComponent from "../../../portals/hrms/components/tabs/SDLTabsComponent";

const PROFILE_TABS = [
  { key: "personal", label: "Personal Details" },
  { key: "family", label: "Family Details" },
  { key: "office", label: "Office Details" },
  { key: "bank", label: "Bank & Other Details" },
];

const Profile = () => {
  const { setUser: setAuthUser } = useContext(AuthContext);
  /* =========================================================
     STATE
  ========================================================= */

  const [activeTab, setActiveTab] = useState("personal");

  const [profile, setProfile] = useState(null);

  const [loading, setLoading] = useState(true);

  /* Key details are masked by the server until the email OTP is verified. */
  const [showReveal, setShowReveal] = useState(false);
  const [revealLeft, setRevealLeft] = useState(0);

  /* =========================================================
     LOAD PROFILE
  ========================================================= */

  const loadProfile = async () => {
    try {
      const res = await getProfile();

      if (res?.status) {
        const data = res?.data || {};

        const emp = data?.employee || {};

        setRevealLeft(data?.masked === false ? Number(data?.reveal_seconds_left) || 0 : 0);

        setProfile({
          ...data,

          employee: {
            ...emp,

            profile_image:
              typeof emp?.PROFILE_IMAGE === "string"
                ? emp.PROFILE_IMAGE
                : emp?.PROFILE_IMAGE?.image || emp?.profile_image || null,
          },
        });
      } else {
        notifyError(res?.message || "Unable to load profile.");
      }
    } catch (error) {
      console.error("PROFILE LOAD ERROR:", error);

      notifyError(
        error?.response?.data?.message ||
          error?.message ||
          "Unable to load profile.",
      );
    } finally {
      setLoading(false);
    }
  };

  /* =========================================================
     INITIAL LOAD
  ========================================================= */

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- legitimate fetch-on-open
    loadProfile();

    /*
     * Keep the same auto-refresh behavior
     * from your old profile page.
     */

    const interval = setInterval(loadProfile, 30000);

    return () => clearInterval(interval);
  }, []);

  /* =========================================================
     REVEAL COUNTDOWN: mask again when the unlock runs out
  ========================================================= */

  const revealActive = revealLeft > 0;

  useEffect(() => {
    if (!revealActive) return undefined;
    const t = setInterval(() => {
      setRevealLeft((s) => {
        if (s <= 1) {
          loadProfile();
          return 0;
        }
        return s - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [revealActive]);

  /*
   * Edit forms need the real values. While masked, open the OTP
   * step instead and return false; the caller then stops.
   */
  const requireReveal = () => {
    if (!profile?.masked) return true;
    setShowReveal(true);
    return false;
  };

  // The OTP popup stays open ("Loading your details...") until the unmasked
  // profile is on screen, so there is no gap in which the user clicks again.
  const handleRevealVerified = async () => {
    await loadProfile();
    setShowReveal(false);
  };

  const handleHideDetails = async () => {
    try {
      await hideProfileDetails();
    } catch {
      /* the next load masks anyway once the unlock runs out */
    }
    await loadProfile();
  };

  const formatLeft = (sec) =>
    `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, "0")}`;

  /* =========================================================
     PROFILE IMAGE UPDATED
  ========================================================= */

  const handleProfileImageUpdated = (updatedImage) => {
    // The header photo reads the logged-in user: update it now, not only at the next login.
    setAuthUser?.((prev) => (prev ? { ...prev, profile_image: updatedImage } : prev));

    setProfile((prev) => {
      if (!prev) {
        return prev;
      }

      return {
        ...prev,

        employee: {
          ...prev.employee,

          profile_image: updatedImage,
        },
      };
    });
  };

  /* =========================================================
     LOADING
  ========================================================= */

  if (loading) {
    return (
      <SDLPageLoader />
    );
  }

  /* =========================================================
     NO DATA
  ========================================================= */

  if (!profile || !profile.employee) {
    return (
      <div className="page-wrapper">
        <div className="content">
          <div className="alert alert-warning">
            Unable to load employee profile.
          </div>
        </div>
      </div>
    );
  }

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <>
      {/* =====================================================
            PAGE HEADER
        ===================================================== */}

      <div className="page-header" style={{ marginBottom: '8px' }}>
        <div className="add-item d-flex">
          <div className="page-title">
            <h4>Profile</h4>
          </div>
        </div>

        <BreadcrumbNav items={[{ text: 'Home' }, { text: 'Profile' }]} />
      </div>

      {showReveal && (
        <ProfileRevealModal
          onClose={() => setShowReveal(false)}
          onVerified={handleRevealVerified}
        />
      )}

      {/* =====================================================
            MAIN PROFILE AREA
        ===================================================== */}

      <div className="row">
        {/* ===================================================
              LEFT SIDE - PROFILE HEADER
          =================================================== */}

        <div className="col-xl-4 col-lg-4">
          <ProfileHeader
            profile={profile}
            onProfileImageUpdated={handleProfileImageUpdated}
          />
        </div>

        {/* ===================================================
              RIGHT SIDE - TABS
          =================================================== */}

        <div className="col-xl-8 col-lg-8">
          <div
            className="card"
            style={{
              minHeight: "402px",
            }}
          >
            <div className="card-body">
              {/* Privacy strip: key details are masked until the email OTP is verified */}
              <div
                className={`profile-privacy-strip ${profile.masked ? "is-masked" : "is-visible"}`}
              >
                <div className="d-flex align-items-center gap-2">
                  <i
                    className={`ti ${profile.masked ? "ti-shield-lock" : "ti-shield-check"} fs-20`}
                    aria-hidden="true"
                  />
                  <span>
                    {profile.masked
                      ? "Mobile, personal email, bank account, PAN, Aadhaar, UAN and ESI are hidden for your privacy."
                      : `Protected details are visible for ${formatLeft(revealLeft)}.`}
                  </span>
                </div>
                {profile.masked ? (
                  <button
                    type="button"
                    className="btn btn-primary btn-sm d-inline-flex align-items-center text-nowrap"
                    onClick={() => setShowReveal(true)}
                  >
                    <i className="ti ti-eye me-1" aria-hidden="true" />
                    Show Details
                  </button>
                ) : (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm d-inline-flex align-items-center text-nowrap"
                    onClick={handleHideDetails}
                  >
                    <i className="ti ti-eye-off me-1" aria-hidden="true" />
                    Hide Details
                  </button>
                )}
              </div>

              <SDLTabsComponent tabs={PROFILE_TABS} selectedTab={activeTab} onTabChange={setActiveTab}>
                {activeTab === "personal" && (
                  <PersonalDetailsTab profile={profile} onProfileUpdated={loadProfile} onRequireReveal={requireReveal} />
                )}
                {activeTab === "family" && <FamilyDetailsTab profile={profile} setProfile={setProfile} onRequireReveal={requireReveal} />}
                {activeTab === "office" && <OfficeDetailsTab profile={profile} />}
                {activeTab === "bank" && <BankDetailsTab profile={profile} onRequireReveal={requireReveal} />}
              </SDLTabsComponent>
            </div>
          </div>
        </div>
      </div>
    </>
  );
};

export default Profile;
