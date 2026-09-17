import toast from "react-hot-toast";
import { useDispatch, useSelector } from "react-redux";
import { createNewChat, getAllChats } from "./../../../apiCalls/chat";
import { getAllUsers } from "./../../../apiCalls/users";
import { hideLoader, showLoader } from "../../../redux/loaderSlice";
import { setAllChats, setAllUsers, setSelectedChat } from "./../../../redux/usersSlice";
import moment from "moment";
import { useEffect } from "react";
import store from "../../../redux/store";

function UsersList({ searchKey, socket, onlineUser = [] }) {
  const { allUsers = [], allChats = [], user: currentUser, selectedChat } = useSelector(
    (state) => state.userReducer
  );
  const dispatch = useDispatch();

  // Helper function to safely extract String ID
  const getId = (item) => {
    if (!item) return "";
    return typeof item === "object" ? String(item._id) : String(item);
  };

  // 1. Fetch initial chat list and registered users
  useEffect(() => {
    const fetchInitialData = async () => {
      try {
        dispatch(showLoader());
        const [chatsRes, usersRes] = await Promise.all([
          getAllChats(),
          getAllUsers(),
        ]);
        dispatch(hideLoader());

        if (chatsRes.success) {
          dispatch(setAllChats(chatsRes.data || []));
        }
        if (usersRes.success) {
          dispatch(setAllUsers(usersRes.data || []));
        }
      } catch (error) {
        dispatch(hideLoader());
        toast.error(error.message);
      }
    };

    if (currentUser?._id) {
      fetchInitialData();
    }
  }, [currentUser?._id, dispatch]);

  // 2. Start a new chat with a searched user
  const startNewChat = async (e, searchedUserId) => {
    e.stopPropagation();
    try {
      dispatch(showLoader());
      const response = await createNewChat([getId(currentUser?._id), getId(searchedUserId)]);
      dispatch(hideLoader());

      if (response.success) {
        toast.success(response.message);
        const newChat = response.data;
        const currentChats = store.getState().userReducer.allChats || [];
        
        const exists = currentChats.some((c) => getId(c._id) === getId(newChat._id));
        if (!exists) {
          dispatch(setAllChats([newChat, ...currentChats]));
        }
        dispatch(setSelectedChat(newChat));
      } else {
        toast.error(response.message);
      }
    } catch (error) {
      dispatch(hideLoader());
      toast.error(error.message);
    }
  };

  // 3. Open existing chat
  const openChat = (targetUserId) => {
    const chat = allChats.find(
      (c) =>
        c.members?.some((m) => getId(m) === getId(currentUser?._id)) &&
        c.members?.some((m) => getId(m) === getId(targetUserId))
    );

    if (chat) {
      dispatch(setSelectedChat(chat));
    }
  };

  const isSelectedChat = (targetUser) => {
    if (selectedChat?.members) {
      return selectedChat.members.some((m) => getId(m) === getId(targetUser._id));
    }
    return false;
  };

  const getLastMessageTimeStamp = (userId) => {
    const chat = allChats.find((c) =>
      c.members?.some((m) => getId(m) === getId(userId))
    );
    if (!chat?.lastMessage?.createdAt) return "";
    const msgDate = moment(chat.lastMessage.createdAt);
    const diffDays = moment().diff(msgDate, "days");

    if (diffDays < 1) return msgDate.format("hh:mm A");
    if (diffDays === 1) return "Yesterday";
    return msgDate.format("DD/MM/YY");
  };

  const getLastMessage = (userId) => {
    const chat = allChats.find((c) =>
      c.members?.some((m) => getId(m) === getId(userId))
    );
    if (!chat?.lastMessage) return "";
    const isSenderMe = getId(chat.lastMessage.sender) === getId(currentUser?._id);
    const prefix = isSenderMe ? "You: " : "";
    const textPreview = chat.lastMessage.text
      ? chat.lastMessage.text.substring(0, 25)
      : chat.lastMessage.image
      ? "📷 Photo"
      : "";
    return prefix + textPreview;
  };

  const formatName = (targetUser) => {
    if (!targetUser || !targetUser.firstname) return "";
    const fname =
      targetUser.firstname.charAt(0).toUpperCase() +
      targetUser.firstname.slice(1).toLowerCase();
    const lname = targetUser.lastname
      ? targetUser.lastname.charAt(0).toUpperCase() +
        targetUser.lastname.slice(1).toLowerCase()
      : "";
    return `${fname} ${lname}`.trim();
  };

  const getInitials = (targetUser) => {
    if (!targetUser || !targetUser.firstname) return "";
    const f = targetUser.firstname.charAt(0).toUpperCase();
    const l = targetUser.lastname
      ? targetUser.lastname.charAt(0).toUpperCase()
      : "";
    return `${f}${l}`;
  };

  // 4. Socket listener for real-time unread badges & sorting chats to top
  useEffect(() => {
    if (!socket) return;

    const handleSetMessageCount = (message) => {
      const currentSelectedChat = store.getState().userReducer.selectedChat;
      let currentAllChats = [...(store.getState().userReducer.allChats || [])];

      if (getId(currentSelectedChat?._id) !== getId(message.chatId)) {
        currentAllChats = currentAllChats.map((c) => {
          if (getId(c._id) === getId(message.chatId)) {
            return {
              ...c,
              unreadMessageCount: (c.unreadMessageCount || 0) + 1,
              lastMessage: message,
            };
          }
          return c;
        });
      } else {
        currentAllChats = currentAllChats.map((c) => {
          if (getId(c._id) === getId(message.chatId)) {
            return {
              ...c,
              lastMessage: message,
            };
          }
          return c;
        });
      }

      const latestChat = currentAllChats.find((c) => getId(c._id) === getId(message.chatId));
      const otherChats = currentAllChats.filter((c) => getId(c._id) !== getId(message.chatId));

      if (latestChat) {
        dispatch(setAllChats([latestChat, ...otherChats]));
      }
    };

    socket.on("set-message-count", handleSetMessageCount);
    return () => {
      socket.off("set-message-count", handleSetMessageCount);
    };
  }, [socket, dispatch]);

  const getUnreadMessageCount = (userId) => {
    const chat = allChats.find((c) =>
      c.members?.some((m) => getId(m) === getId(userId))
    );
    if (
      chat &&
      chat.unreadMessageCount > 0 &&
      getId(chat.lastMessage?.sender) !== getId(currentUser?._id)
    ) {
      return <div className="unread-message-counter">{chat.unreadMessageCount}</div>;
    }
    return null;
  };

  // 5. Filter list logic based on search input
  const getData = () => {
    if (!searchKey || searchKey.trim() === "") {
      return allChats;
    }
    return (allUsers || []).filter(
      (u) =>
        getId(u._id) !== getId(currentUser?._id) &&
        (u.firstname?.toLowerCase().includes(searchKey.toLowerCase()) ||
          u.lastname?.toLowerCase().includes(searchKey.toLowerCase()) ||
          u.email?.toLowerCase().includes(searchKey.toLowerCase()))
    );
  };

  const displayData = getData();

  if (!displayData || displayData.length === 0) {
    return (
      <div style={{ padding: "20px", textAlign: "center", color: "#888" }}>
        {searchKey ? "No users found" : "Search for users above to start chatting!"}
      </div>
    );
  }

  return (
    <div className="users-list-container">
      {displayData.map((obj) => {
        let targetUser = obj;
        if (obj.members) {
          targetUser = obj.members.find(
            (mem) => getId(mem._id) !== getId(currentUser?._id)
          );
        }

        if (!targetUser) return null;

        const hasExistingChat = allChats.some((c) =>
          c.members?.some((m) => getId(m) === getId(targetUser._id))
        );

        const isOnline = (onlineUser || []).some(
          (onlineId) => String(onlineId) === getId(targetUser._id)
        );

        return (
          <div
            className="user-search-filter"
            onClick={() => (hasExistingChat ? openChat(targetUser._id) : null)}
            key={targetUser._id || obj._id}
          >
            <div className={isSelectedChat(targetUser) ? "selected-user" : "filtered-user"}>
              <div className="filter-user-display">
                {targetUser.profilePic ? (
                  <img
                    src={targetUser.profilePic}
                    alt="Profile Pic"
                    className="user-profile-image"
                    style={isOnline ? { border: "#82e0aa 3px solid" } : {}}
                  />
                ) : (
                  <div
                    className={
                      isSelectedChat(targetUser)
                        ? "user-selected-avatar"
                        : "user-default-avatar"
                    }
                    style={isOnline ? { border: "#82e0aa 3px solid" } : {}}
                  >
                    {getInitials(targetUser)}
                  </div>
                )}

                <div className="filter-user-details">
                  <div className="user-display-name">{formatName(targetUser)}</div>
                  <div className="user-display-email">
                    {getLastMessage(targetUser._id) || targetUser.email}
                  </div>
                </div>

                <div>
                  {getUnreadMessageCount(targetUser._id)}
                  <div className="last-message-timestamp">
                    {getLastMessageTimeStamp(targetUser._id)}
                  </div>
                </div>

                {!hasExistingChat && (
                  <div className="user-start-chat">
                    <button
                      className="user-start-chat-btn"
                      onClick={(e) => startNewChat(e, targetUser._id)}
                    >
                      Start Chat
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export default UsersList;