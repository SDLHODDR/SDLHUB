import { useEffect, useRef, useState } from "react";

import { STOREIMAGES } from "../../../assets/assets";

import { uploadProfileImage } from "../../../services/profile/profileService";

import { notifySuccess, notifyError } from "../../../services/alertService";

import SDLImageViewer from "../../../components/SDLImageViewer";

import SDLPhotoCropper from "../../../components/SDLPhotoCropper";

const ProfileHeader = ({ profile = {}, onProfileImageUpdated }) => {
  /* =========================================================
     EMPLOYEE DATA
  ========================================================= */

  const emp = profile?.employee || {};

  /* =========================================================
     FILE INPUT
  ========================================================= */

  const fileInputRef = useRef(null);

  /* =========================================================
     DEFAULT IMAGE
  ========================================================= */

  const DEFAULT_PROFILE_IMAGE = STOREIMAGES?.PROFILE?.AVATAR_1 || "";

  const [imgSrc, setImgSrc] = useState(DEFAULT_PROFILE_IMAGE);

  // Large photo view (click on the picture)
  const [viewerOpen, setViewerOpen] = useState(false);

  // The photo picked, being cropped before upload; and whether the upload is running.
  const [cropFile, setCropFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const hasPhoto = !!imgSrc && imgSrc !== DEFAULT_PROFILE_IMAGE;

  /* =========================================================
     PROFILE IMAGE
  ========================================================= */

  useEffect(() => {
    const profileImage = emp?.profile_image || emp?.PROFILE_IMAGE || "";

    if (typeof profileImage === "string" && profileImage.trim() !== "") {
      setImgSrc(profileImage);
    } else {
      setImgSrc(DEFAULT_PROFILE_IMAGE);
    }
  }, [emp?.profile_image, emp?.PROFILE_IMAGE, DEFAULT_PROFILE_IMAGE]);

  /* =========================================================
     HELPERS
  ========================================================= */

  const getFullName = () => {
    const name = `${emp?.FNAME || ""}  ${emp?.LNAME || ""}`
      .replace(/\s+/g, " ")
      .trim();

    return name || "Employee Profile";
  }; //${emp?.MNAME || ''}

  const formatDOB = (dob) => {
    if (!dob) {
      return "";
    }

    try {
      const parts = String(dob).split("-");

      if (parts.length !== 3) {
        return dob;
      }

      const [day, mon, year] = parts;

      const monthIndex = new Date(`${mon} 1, 2000`).getMonth();

      const date = new Date(Number(year), monthIndex, Number(day));

      if (isNaN(date.getTime())) {
        return dob;
      }

      const weekday = date.toLocaleDateString("en-IN", {
        weekday: "long",
      });

      const month = date.toLocaleDateString("en-IN", {
        month: "long",
      });

      const getOrdinal = (d) => {
        if (d > 3 && d < 21) {
          return "th";
        }

        switch (d % 10) {
          case 1:
            return "st";

          case 2:
            return "nd";

          case 3:
            return "rd";

          default:
            return "th";
        }
      };

      return `${weekday}, ${day}${getOrdinal(Number(day))} ${month} ${year}`;
    } catch {
      return dob;
    }
  };

  const getDesignation = () => {
    const department = emp?.DEPT_NAME || "";

    const designation = emp?.DESIG_NAME || "";

    return `${department} ${designation}`.replace(/\s+/g, " ").trim();
  };

  const getGender = (gender) => {
    if (gender === null || gender === undefined || gender === "") {
      return "";
    }

    return Number(gender) === 1 ? "Male" : "Female";
  };

  /* =========================================================
     IMAGE CLICK
  ========================================================= */

  const handleImageClick = (e) => {
    e?.preventDefault();

    fileInputRef.current?.click();
  };

  // The photo itself: show it large; with no photo yet, choose one.
  const handlePhotoClick = () => {
    if (hasPhoto) setViewerOpen(true);
    else fileInputRef.current?.click();
  };

  /* =========================================================
     IMAGE UPLOAD
  ========================================================= */

  // A photo picked: checked, then cropped (SDLPhotoCropper) before it is uploaded.
  const handleImageUpload = (e) => {
    const file = e?.target?.files?.[0];
    if (e?.target) e.target.value = ""; // the same photo can be picked again

    if (!file) {
      return;
    }

    if (!file.type.startsWith("image/")) {
      notifyError("Please select a valid image file.");
      return;
    }

    // Only the cropped photo (a small JPEG) is uploaded, so large camera photos are fine here.
    if (file.size > 25 * 1024 * 1024) {
      notifyError("Please choose a photo smaller than 25 MB.");
      return;
    }

    setCropFile(file);
  };

  const uploadCropped = async (blob) => {
    setUploading(true);

    try {
      const formData = new FormData();

      formData.append("profile_image", new File([blob], "profile.jpg", { type: "image/jpeg" }));

      const res = await uploadProfileImage(formData);

      if (!res?.status) {
        notifyError(res?.message || "Unable to update profile image.");

        return;
      }

      const updatedImage = res?.data?.image || res?.image || "";

      if (updatedImage) {
        setImgSrc(updatedImage);

        /* ================= UPDATE PARENT ================= */

        if (typeof onProfileImageUpdated === "function") {
          onProfileImageUpdated(updatedImage);
        }
      }

      setCropFile(null);
      notifySuccess(res?.message || "Profile image updated successfully.");
    } catch (error) {
      console.error("PROFILE IMAGE UPLOAD ERROR:", error);

      notifyError(
        error?.response?.data?.message ||
          error?.message ||
          "Unable to update profile image.",
      );
    } finally {
      setUploading(false);
    }
  };

  /* =========================================================
     RENDER
  ========================================================= */

  return (
    <div
      className="card"
      style={{
        minHeight: "402px",
      }}
    >
      {/* =====================================================
          PROFILE HEADER
      ===================================================== */}

      <div
        className="card-header rounded-0 d-flex align-items-center"
        style={{
          background: "linear-gradient(135deg, #ff9800, #ffb74d)",
          minHeight: "123px",
          padding: "18px 22px",
        }}
      >
        {/* ===================================================
            PROFILE IMAGE
        =================================================== */}

        <div
          className="me-3"
          style={{
            position: "relative",
            width: "80px",
            height: "80px",
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className="avatar avatar-xl avatar-rounded border border-white border-3 profile-photo-btn"
            title={hasPhoto ? "View photo" : "Add photo"}
            aria-label={hasPhoto ? "View profile photo" : "Add profile photo"}
            onClick={handlePhotoClick}
            style={{
              width: "76px",
              height: "76px",
              cursor: hasPhoto ? "zoom-in" : "pointer",
            }}
          >
            <img
              src={imgSrc}
              alt="Profile"
              style={{
                width: "100%",
                height: "100%",
                objectFit: "cover",
              }}
              onError={() => {
                if (imgSrc !== DEFAULT_PROFILE_IMAGE) {
                  setImgSrc(DEFAULT_PROFILE_IMAGE);
                }
              }}
            />
          </button>

          {/* =================================================
              EDIT IMAGE
          ================================================= */}

          <a
            href="#"
            title="Change Image"
            onClick={handleImageClick}
            style={{
              position: "absolute",
              bottom: "0px",
              right: "0px",
              width: "30px",
              height: "30px",
              borderRadius: "50%",
              background: "#ffffff",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow: "0 2px 6px rgba(0,0,0,0.25)",
              textDecoration: "none",
              color: "#0d6efd",
              zIndex: 5,
            }}
          >
            <i className="ti ti-pencil"></i>
          </a>

          {/* =================================================
              HIDDEN FILE INPUT
          ================================================= */}

          <input name="profileImage"
            ref={fileInputRef}
            type="file"
            hidden
            accept="image/*"
            onChange={handleImageUpload}
          />
        </div>

        {/* ===================================================
            NAME / DESIGNATION
        =================================================== */}

        <div className="me-3">
          <h3
            className="text-white mb-1"
            style={{
              fontSize: "23px",
              fontWeight: "600",
            }}
          >
            {getFullName()}
          </h3>

          <span
            className="badge bg-purple-transparent text-purple"
            style={{
              fontSize: "13px",
            }}
          >
            {getDesignation() || "Employee"}
          </span>
        </div>
      </div>

      {cropFile && (
        <SDLPhotoCropper
          file={cropFile}
          title="Adjust profile photo"
          busy={uploading}
          onCancel={() => setCropFile(null)}
          onDone={uploadCropped}
        />
      )}

      {viewerOpen && (
        <SDLImageViewer
          src={imgSrc}
          alt={`${getFullName()} profile photo`}
          caption={getFullName()}
          subCaption={getDesignation()}
          actions={[
            {
              label: "Change photo",
              icon: "ti ti-pencil",
              onClick: () => {
                setViewerOpen(false);
                fileInputRef.current?.click();
              },
            },
          ]}
          onClose={() => setViewerOpen(false)}
        />
      )}

      {/* =====================================================
          EMPLOYEE DETAILS
      ===================================================== */}

      <div className="card-body">
        {/* ===================================================
            EMPLOYEE ID
        =================================================== */}

        <div className="d-flex align-items-center justify-content-between border-bottom pb-2 mb-2">
          <span className="d-inline-flex align-items-center">
            <i className="ti ti-id me-2"></i>
            Employee ID
          </span>

          <p className="text-dark mb-0">{emp?.EMP_CODE || "-"}</p>
        </div>

        {/* ===================================================
            DATE OF JOIN
        =================================================== */}

        <div className="d-flex align-items-center justify-content-between border-bottom pb-2 mb-2">
          <span className="d-inline-flex align-items-center">
            <i className="ti ti-calendar-check me-2"></i>
            Date of Joining
          </span>

          <p className="text-dark mb-0">{emp?.DOJ || "-"}</p>
        </div>

        {/* ===================================================
            MOBILE
        =================================================== */}

        <div className="d-flex align-items-center justify-content-between border-bottom pb-2 mb-2">
          <span className="d-inline-flex align-items-center">
            <i className="ti ti-phone me-2"></i>
            Mobile
          </span>

          <p className="text-dark mb-0">{emp?.CELL || "-"}</p>
        </div>

        {/* ===================================================
            OFFICE EMAIL
        =================================================== */}

        <div className="d-flex align-items-center justify-content-between border-bottom pb-2 mb-2">
          <span className="d-inline-flex align-items-center">
            <i className="ti ti-mail me-2"></i>
            Email (Office)
          </span>

          <p
            className="text-dark mb-0 text-end"
            style={{
              maxWidth: "220px",
              wordBreak: "break-word",
            }}
          >
            {emp?.COM_EMAIL || "-"}
          </p>
        </div>

        {/* ===================================================
            PERSONAL EMAIL
        =================================================== */}

        <div className="d-flex align-items-center justify-content-between border-bottom pb-2 mb-2">
          <span className="d-inline-flex align-items-center">
            <i className="ti ti-mail me-2"></i>
            Email (Personal)
          </span>

          <p
            className="text-dark mb-0 text-end"
            style={{
              maxWidth: "220px",
              wordBreak: "break-word",
            }}
          >
            {emp?.PER_EMAIL || "-"}
          </p>
        </div>

        {/* ===================================================
            BIRTHDAY
        =================================================== */}

        <div className="d-flex align-items-center justify-content-between border-bottom pb-2 mb-2">
          <span className="d-inline-flex align-items-center">
            <i className="ti ti-calendar-check me-2"></i>
            Birth Date
          </span>

          <p className="text-dark mb-0 text-end">
            {formatDOB(emp?.DOB) || "-"}
          </p>
        </div>

        {/* ===================================================
            GENDER
        =================================================== */}

        <div className="d-flex align-items-center justify-content-between">
          <span className="d-inline-flex align-items-center">
            <i className="ti ti-gender-bigender me-2"></i>
            Gender
          </span>

          <p className="text-dark mb-0">{getGender(emp?.GENDER) || "-"}</p>
        </div>
      </div>
    </div>
  );
};

export default ProfileHeader;
