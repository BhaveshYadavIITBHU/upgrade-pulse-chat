import { useSelector } from "react-redux";
import { useNavigate } from "react-router-dom";

function Header({ socket }) {
  const { user } = useSelector((state) => state.userReducer);
  const navigate = useNavigate();

  function getFullname() {
    if (!user || !user.firstname) return "";
    let fname = user.firstname.charAt(0).toUpperCase() + user.firstname.slice(1).toLowerCase();
    let lname = user.lastname ? user.lastname.charAt(0).toUpperCase() + user.lastname.slice(1).toLowerCase() : "";
    return `${fname} ${lname}`.trim();
  }

  function getInitials() {
    if (!user || !user.firstname) return "";
    let f = user.firstname.charAt(0).toUpperCase();
    let l = user.lastname ? user.lastname.charAt(0).toUpperCase() : "";
    return `${f}${l}`;
  }

  const logout = () => {
    if (socket) {
      if (user?._id) {
        socket.emit("user-offline", user._id);
      }
      socket.disconnect();
    }
    localStorage.removeItem("token");
    navigate("/login");
  };

  return (
    <div className="app-header">
      <div className="app-logo">
        <i className="fa fa-comments" aria-hidden="true"></i>
        Pulse Chat
      </div>
      <div className="app-user-profile">
        {user?.profilePic ? (
          <img
            src={user.profilePic}
            alt="profile"
            className="logged-user-profile-pic"
            onClick={() => navigate("/profile")}
          />
        ) : (
          <div className="logged-user-profile-pic" onClick={() => navigate("/profile")}>
            {getInitials()}
          </div>
        )}
        <div className="logged-user-name">{getFullname()}</div>
        <button className="logout-button" onClick={logout}>
          <i className="fa fa-power-off" aria-hidden="true"></i>
        </button>
      </div>
    </div>
  );
}

export default Header;