import moment from "moment";
import { useEffect, useState, useRef } from "react";
import { useDispatch, useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";
import { uploadProfilePic } from "../../apiCalls/users";
import { hideLoader, showLoader } from "../../redux/loaderSlice";
import toast from "react-hot-toast";
import { setUser } from "../../redux/usersSlice";

function Profile() {
  const { user } = useSelector((state) => state.userReducer);
  const [image, setImage] = useState("");
  const [formData, setFormData] = useState({
    firstname: "",
    lastname: "",
    about: "Hey there! I am using Pulse Chat.",
  });
  
  const fileInputRef = useRef(null);
  const dispatch = useDispatch();
  const navigate = useNavigate();

  useEffect(() => {
    if (user) {
      if (user.profilePic) setImage(user.profilePic);
      setFormData({
        firstname: user.firstname || "",
        lastname: user.lastname || "",
        about: user.about || "Hey there! I am using Pulse Chat.",
      });
    }
  }, [user]);

  function getInitials() {
    if (!formData.firstname) return "U";
    const f = formData.firstname.charAt(0).toUpperCase();
    const l = formData.lastname ? formData.lastname.charAt(0).toUpperCase() : "";
    return `${f}${l}`;
  }

  const onFileSelect = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onloadend = () => {
      setImage(reader.result);
    };
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    try {
      dispatch(showLoader());
      const response = await uploadProfilePic(image);
      dispatch(hideLoader());

      if (response.success) {
        toast.success(response.message || "Profile updated successfully!");
        dispatch(setUser({ ...response.data, ...formData }));
      } else {
        toast.error(response.message || "Update failed");
      }
    } catch (err) {
      dispatch(hideLoader());
      toast.error(err.message || "Failed to update profile");
    }
  };

  return (
    <div className="profile-page-wrapper">
      <div className="profile-top-nav">
        <button className="back-btn" onClick={() => navigate("/")}>
          <i className="fa fa-arrow-left" aria-hidden="true"></i> Back to Chats
        </button>
      </div>

      <div className="profile-card">
        {/* Left Side: Avatar Section */}
        <div className="profile-avatar-section">
          <div className="avatar-wrapper" onClick={() => fileInputRef.current?.click()}>
            {image ? (
              <img src={image} alt="Profile" className="profile-avatar-img" />
            ) : (
              <div className="profile-avatar-placeholder">{getInitials()}</div>
            )}
            <div className="avatar-edit-badge" title="Change photo">
              <i className="fa fa-camera" aria-hidden="true"></i>
            </div>
          </div>

          <input
            type="file"
            ref={fileInputRef}
            style={{ display: "none" }}
            accept="image/*"
            onChange={onFileSelect}
          />

          <h3 className="profile-name-tag">
            {formData.firstname} {formData.lastname}
          </h3>
          <span className="profile-email-tag">{user?.email}</span>

          <div className="profile-meta-badge">
            <i className="fa fa-calendar-o" aria-hidden="true"></i>
            Joined {user?.createdAt ? moment(user.createdAt).format("MMM DD, YYYY") : "Recently"}
          </div>
        </div>

        {/* Right Side: Form Details */}
        <div className="profile-details-section">
          <div className="section-title">
            <i className="fa fa-user-circle-o" aria-hidden="true"></i>
            <h2>Edit Profile</h2>
          </div>

          <form className="profile-form" onSubmit={handleSaveProfile}>
            <div className="form-row">
              <div className="form-group">
                <label>First Name</label>
                <div className="input-with-icon">
                  <i className="fa fa-user" aria-hidden="true"></i>
                  <input
                    type="text"
                    value={formData.firstname}
                    onChange={(e) => setFormData({ ...formData, firstname: e.target.value })}
                    required
                  />
                </div>
              </div>

              <div className="form-group">
                <label>Last Name</label>
                <div className="input-with-icon">
                  <i className="fa fa-user" aria-hidden="true"></i>
                  <input
                    type="text"
                    value={formData.lastname}
                    onChange={(e) => setFormData({ ...formData, lastname: e.target.value })}
                    required
                  />
                </div>
              </div>
            </div>

            <div className="form-group">
              <label>Email Address</label>
              <div className="input-with-icon">
                <i className="fa fa-envelope" aria-hidden="true"></i>
                <input type="email" value={user?.email || ""} disabled className="input-disabled" />
              </div>
            </div>

            <div className="form-group">
              <label>About Me / Bio</label>
              <div className="input-with-icon textarea-icon">
                <i className="fa fa-pencil" aria-hidden="true"></i>
                <textarea
                  rows="3"
                  placeholder="Tell people a bit about yourself..."
                  value={formData.about}
                  onChange={(e) => setFormData({ ...formData, about: e.target.value })}
                ></textarea>
              </div>
            </div>

            <button type="submit" className="save-profile-btn">
              <i className="fa fa-check" aria-hidden="true"></i> Save Changes
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}

export default Profile;