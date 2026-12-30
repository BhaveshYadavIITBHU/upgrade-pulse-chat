import { useDispatch, useSelector } from "react-redux";
import { createNewMessage, getAllMessages, markMessagesAsRead } from "../../../apiCalls/message";
import { hideLoader, showLoader } from "../../../redux/loaderSlice";
import toast from "react-hot-toast";
import { useEffect, useLayoutEffect, useState, useRef } from "react";
import { clearUnreadMessageCount } from "../../../apiCalls/chat";
import moment from "moment";
import store from "../../../redux/store";
import { setAllChats } from "../../../redux/usersSlice";
import EmojiPicker from "emoji-picker-react";

function ChatArea({ socket }) {
  const dispatch = useDispatch();
  const { selectedChat, user, allChats } = useSelector((state) => state.userReducer);
  const [message, setMessage] = useState("");
  const [allMessages, setAllMessages] = useState([]);
  const [isTyping, setIsTyping] = useState(false);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [typingData, setTypingData] = useState(null);

  // Pagination states
  const [nextCursor, setNextCursor] = useState(null);
  const [hasMore, setHasMore] = useState(true);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const chatContainerRef = useRef(null);
  const shouldAutoScrollRef = useRef(true);
  const pendingScrollRestoreRef = useRef(null);
  const typingTimeoutRef = useRef(null);
  const lastTypingEmitRef = useRef(0);

  const getId = (item) => {
    if (!item) return "";
    return typeof item === "object" ? String(item._id) : String(item);
  };

  const selectedUser = selectedChat?.members?.find((u) => {
    return getId(u) !== getId(user?._id);
  });

  const formatName = (targetUser) => {
    if (!targetUser || !targetUser.firstname) return "";
    const fname = targetUser.firstname.charAt(0).toUpperCase() + targetUser.firstname.slice(1).toLowerCase();
    const lname = targetUser.lastname ? targetUser.lastname.charAt(0).toUpperCase() + targetUser.lastname.slice(1).toLowerCase() : "";
    return `${fname} ${lname}`.trim();
  };

  const formatTime = (timestamp) => {
    if (!timestamp) return "";
    const now = moment();
    const diff = now.diff(moment(timestamp), "days");

    if (diff < 1) {
      return `Today ${moment(timestamp).format("hh:mm A")}`;
    } else if (diff === 1) {
      return `Yesterday ${moment(timestamp).format("hh:mm A")}`;
    } else {
      return moment(timestamp).format("MMM D, hh:mm A");
    }
  };

  // Mark as read only if there are unread messages received FROM THE OTHER USER
  const markChatAsRead = async (messagesList = allMessages) => {
    if (!selectedChat?._id || !user?._id) return;

    const hasUnreadFromOther = messagesList.some(
      (m) => getId(m.sender) !== getId(user._id) && m.read === false
    );

    if (!hasUnreadFromOther && Number(selectedChat.unreadMessageCount) === 0) {
      return; // Do nothing if there are no unread messages from the other user
    }

    try {
      await markMessagesAsRead(selectedChat._id);
      await clearUnreadMessageCount(selectedChat._id);

      socket.emit("mark-as-read", {
        chatId: selectedChat._id,
        members: selectedChat.members.map((m) => getId(m)),
        readBy: String(user._id),
      });

      if (allChats) {
        const updatedChats = allChats.map((chat) => {
          if (chat._id === selectedChat._id) {
            return { ...chat, unreadMessageCount: 0 };
          }
          return chat;
        });
        dispatch(setAllChats(updatedChats));
      }
    } catch (error) {
      console.error("Error marking messages as read:", error);
    }
  };

  // Initial load of latest 30 messages
  const getInitialMessages = async () => {
    if (!selectedChat?._id) return;
    try {
      dispatch(showLoader());
      const response = await getAllMessages(selectedChat._id);
      dispatch(hideLoader());

      if (response.success) {
        const fetchedMessages = response.data || [];
        setAllMessages(fetchedMessages);
        setNextCursor(response.nextCursor);
        setHasMore(fetchedMessages.length === 30);
        shouldAutoScrollRef.current = true;

        // Verify and mark incoming unread messages as read
        markChatAsRead(fetchedMessages);
      }
    } catch (error) {
      dispatch(hideLoader());
      toast.error(error.message);
    }
  };

  // Pagination: Load older messages on scroll-up
  const loadMoreMessages = async () => {
    if (!hasMore || !nextCursor || isLoadingMore || !selectedChat?._id) return;

    const container = chatContainerRef.current;
    const previousScrollHeight = container ? container.scrollHeight : 0;
    const previousScrollTop = container ? container.scrollTop : 0;

    setIsLoadingMore(true);
    try {
      const response = await getAllMessages(selectedChat._id, nextCursor);
      if (response.success) {
        const olderMessages = response.data || [];
        pendingScrollRestoreRef.current = { previousScrollHeight, previousScrollTop };
        shouldAutoScrollRef.current = false;
        setAllMessages((prev) => [...olderMessages, ...prev]);
        setNextCursor(response.nextCursor);
        setHasMore(olderMessages.length === 30);
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      setIsLoadingMore(false);
    }
  };

  const handleScroll = () => {
    const container = chatContainerRef.current;
    if (!container) return;

    if (container.scrollTop === 0 && hasMore && !isLoadingMore) {
      loadMoreMessages();
    }
  };

  const sendMessage = async (image = "") => {
    if (!message.trim() && !image) return;

    const currentText = message;
    setMessage("");
    setShowEmojiPicker(false);
    shouldAutoScrollRef.current = true;

    // Optimistic Message for instant UI update
    const tempId = "temp-" + Date.now();
    const optimisticMessage = {
      _id: tempId,
      chatId: selectedChat._id,
      sender: user._id,
      text: currentText,
      image: image,
      createdAt: new Date().toISOString(),
      read: false,
      isPending: true,
    };

    setAllMessages((prev) => [...prev, optimisticMessage]);

    try {
      const newMessagePayload = {
        chatId: selectedChat._id,
        sender: user._id,
        text: currentText,
        image: image,
      };

      const response = await createNewMessage(newMessagePayload);

      if (response.success) {
        const savedMessage = response.data;
        const memberIds = selectedChat.members.map((m) => getId(m));

        setAllMessages((prev) =>
          prev.map((m) => (m._id === tempId ? savedMessage : m))
        );

        socket.emit("send-message", {
          ...savedMessage,
          members: memberIds,
        });
      } else {
        toast.error(response.message || "Failed to send message");
        setAllMessages((prev) => prev.filter((m) => m._id !== tempId));
      }
    } catch (error) {
      toast.error(error.message);
      setAllMessages((prev) => prev.filter((m) => m._id !== tempId));
    }
  };

  const sendImage = (e) => {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.readAsDataURL(file);
    reader.onloadend = async () => {
      sendMessage(reader.result);
    };
  };

  useEffect(() => {
    if (!selectedChat?._id) return;

    setAllMessages([]);
    setNextCursor(null);
    setHasMore(true);

    getInitialMessages();

    // 1. Receive incoming message event
    const handleReceiveMessage = (incomingMessage) => {
      const currentSelectedChat = store.getState().userReducer.selectedChat;
      if (currentSelectedChat?._id === incomingMessage.chatId) {
        shouldAutoScrollRef.current = true;
        setAllMessages((prev) => {
          const exists = prev.some(
            (m) => m._id && incomingMessage._id && String(m._id) === String(incomingMessage._id)
          );
          if (exists) return prev;
          return [...prev, incomingMessage];
        });

        // If message is from the other user and chat is active, mark it as read immediately
        if (getId(incomingMessage.sender) !== getId(user?._id)) {
          markChatAsRead();
        }
      }
    };

    // 2. Real-time double tick receipt event
    const handleMessagesMarkedAsRead = (data) => {
      const currentSelectedChat = store.getState().userReducer.selectedChat;
      // Update checkmarks to read only if readBy is the OTHER user
      if (currentSelectedChat?._id === data.chatId && String(data.readBy) !== String(user?._id)) {
        setAllMessages((prevMsgs) =>
          prevMsgs.map((msg) => {
            if (getId(msg.sender) === getId(user?._id)) {
              return { ...msg, read: true };
            }
            return msg;
          })
        );
      }
    };

    // 3. Clear unread message badge event
    const handleMessageCountCleared = (clearData) => {
      const currentSelectedChat = store.getState().userReducer.selectedChat;
      const currentAllChats = store.getState().userReducer.allChats;

      if (currentSelectedChat?._id === clearData.chatId) {
        if (currentAllChats) {
          const updatedChats = currentAllChats.map((chat) => {
            if (chat._id === clearData.chatId) {
              return { ...chat, unreadMessageCount: 0 };
            }
            return chat;
          });
          dispatch(setAllChats(updatedChats));
        }
      }
    };

    // 4. Typing indicator event (debounced with clearTimeout to prevent flicker)
    const handleStartedTyping = (data) => {
      setTypingData(data);
      const currentSelectedChat = store.getState().userReducer.selectedChat;
      if (currentSelectedChat?._id === data.chatId && getId(data.sender) !== getId(user?._id)) {
        setIsTyping(true);
        if (typingTimeoutRef.current) {
          clearTimeout(typingTimeoutRef.current);
        }
        typingTimeoutRef.current = setTimeout(() => {
          setIsTyping(false);
        }, 2000);
      }
    };

    socket.on("receive-message", handleReceiveMessage);
    socket.on("messages-marked-as-read", handleMessagesMarkedAsRead);
    socket.on("message-count-cleared", handleMessageCountCleared);
    socket.on("started-typing", handleStartedTyping);

    return () => {
      if (typingTimeoutRef.current) {
        clearTimeout(typingTimeoutRef.current);
      }
      socket.off("receive-message", handleReceiveMessage);
      socket.off("messages-marked-as-read", handleMessagesMarkedAsRead);
      socket.off("message-count-cleared", handleMessageCountCleared);
      socket.off("started-typing", handleStartedTyping);
    };
  }, [selectedChat?._id]);

  // Restore scroll position synchronously before paint when prepending older messages
  useLayoutEffect(() => {
    if (pendingScrollRestoreRef.current && chatContainerRef.current) {
      const { previousScrollHeight, previousScrollTop } = pendingScrollRestoreRef.current;
      chatContainerRef.current.scrollTop =
        chatContainerRef.current.scrollHeight - previousScrollHeight + previousScrollTop;
      pendingScrollRestoreRef.current = null;
    } else if (shouldAutoScrollRef.current && chatContainerRef.current) {
      chatContainerRef.current.scrollTop = chatContainerRef.current.scrollHeight;
    }
  }, [allMessages, isTyping]);

  if (!selectedChat) return null;

  return (
    <div className="app-chat-area">
      <div className="app-chat-area-header">{formatName(selectedUser)}</div>

      <div
        className="main-chat-area"
        id="main-chat-area"
        ref={chatContainerRef}
        onScroll={handleScroll}
      >
        {isLoadingMore && (
          <div style={{ textAlign: "center", padding: "8px", fontSize: "0.8rem", color: "#6366f1" }}>
            <i className="fa fa-spinner fa-spin"></i> Loading older messages...
          </div>
        )}

        {allMessages.map((msg, index) => {
          const isCurrentUserSender = getId(msg.sender) === getId(user?._id);

          return (
            <div
              key={msg._id || index}
              className="message-container"
              style={{ justifyContent: isCurrentUserSender ? "flex-end" : "flex-start" }}
            >
              <div>
                <div className={isCurrentUserSender ? "send-message" : "received-message"}>
                  {msg.text && <div>{msg.text}</div>}
                  {msg.image && (
                    <div>
                      <img
                        src={msg.image}
                        alt="uploaded media"
                        style={{ maxWidth: "200px", borderRadius: "8px", marginTop: "5px" }}
                      />
                    </div>
                  )}
                </div>
                <div
                  className="message-timestamp"
                  style={{
                    float: isCurrentUserSender ? "right" : "left",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                  }}
                >
                  <span>{formatTime(msg.createdAt)}</span>

                  {/* Single Tick (Sent) vs Double Green Tick (Read) */}
                  {isCurrentUserSender && (
                    <span style={{ fontSize: "0.85rem", marginLeft: "2px" }}>
                      {msg.isPending ? (
                        <i className="fa fa-clock-o" style={{ color: "#94a3b8" }}></i>
                      ) : msg.read ? (
                        <span title="Read" style={{ color: "#10b981", fontWeight: "bold" }}>
                          ✓✓
                        </span>
                      ) : (
                        <span title="Delivered" style={{ color: "#94a3b8", fontWeight: "bold" }}>
                          ✓
                        </span>
                      )}
                    </span>
                  )}
                </div>
              </div>
            </div>
          );
        })}

        {isTyping && typingData?.chatId === selectedChat._id && (
          <div className="typing-indicator">
            <i>{formatName(selectedUser)} is typing...</i>
          </div>
        )}
      </div>

      {showEmojiPicker && (
        <div style={{ width: "100%", display: "flex", padding: "0px 20px", justifyContent: "flex-end" }}>
          <EmojiPicker
            style={{ width: "300px", height: "400px" }}
            onEmojiClick={(e) => setMessage((prev) => prev + e.emoji)}
          />
        </div>
      )}

      <div className="send-message-div">
        <input
          type="text"
          className="send-message-input"
          placeholder="Type a message..."
          value={message}
          onChange={(e) => {
            setMessage(e.target.value);
            const now = Date.now();
            if (now - lastTypingEmitRef.current > 800) {
              lastTypingEmitRef.current = now;
              socket.emit("user-typing", {
                chatId: selectedChat._id,
                members: selectedChat.members.map((m) => getId(m)),
                sender: user._id,
              });
            }
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") sendMessage("");
          }}
        />

        <label htmlFor="file" style={{ cursor: "pointer" }}>
          <i className="fa fa-picture-o send-image-btn" aria-hidden="true"></i>
          <input
            type="file"
            id="file"
            style={{ display: "none" }}
            accept="image/jpg,image/png,image/jpeg,image/gif"
            onChange={sendImage}
          />
        </label>

        <button
          type="button"
          className="send-emoji-btn"
          onClick={() => setShowEmojiPicker(!showEmojiPicker)}
        >
          <i className="fa fa-smile-o" aria-hidden="true"></i>
        </button>

        <button
          type="button"
          className="send-message-btn"
          onClick={() => sendMessage("")}
        >
          <i className="fa fa-paper-plane" aria-hidden="true"></i>
        </button>
      </div>
    </div>
  );
}

export default ChatArea;