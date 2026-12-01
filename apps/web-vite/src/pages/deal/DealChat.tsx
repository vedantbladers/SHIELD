import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useParams, Link } from "react-router-dom";
import { Send, Shield, Lock, ArrowLeft, RefreshCw } from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { useSocket } from "@/hooks/useSocket";
import { api } from "@/lib/api";
import {
  generateKeyPair,
  getKeysForDeal,
  storeKeysForDeal,
  encodeKey,
  decodeKey,
  encryptMessage,
  decryptMessage,
} from "@/lib/crypto/encryption";

export default function DealChat() {
  const { id: dealId } = useParams<{ id: string }>();
  const [messages, setMessages] = useState<any[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [deal, setDeal] = useState<any>(null);
  const [chatKeys, setChatKeys] = useState<Array<{ alias: string; public_key: string }>>([]);
  const [myKeys, setMyKeys] = useState<{ publicKey: Uint8Array; secretKey: Uint8Array } | null>(null);
  const [sending, setSending] = useState(false);
  const [isOtherTyping, setIsOtherTyping] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const typingTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const { alias: myAlias, role: myRole } = useAuth();
  const { socket, isConnected } = useSocket();

  // Initialize local NaCl keypair for this deal
  useEffect(() => {
    if (!dealId) return;
    let keys = getKeysForDeal(dealId);
    if (!keys) {
      keys = generateKeyPair();
      storeKeysForDeal(dealId, keys.publicKey, keys.secretKey);
    }
    setMyKeys(keys);

    api
      .post(`/api/deals/${dealId}/chat-key`, { public_key: encodeKey(keys.publicKey) })
      .then((res: any) => {
        if (res?.data?.chat_keys) {
          setChatKeys(res.data.chat_keys);
        }
      })
      .catch(() => {});
  }, [dealId]);

  const peerPublicKey = useMemo(() => {
    const peer = chatKeys.find((k) => k.alias !== myAlias);
    if (!peer?.public_key) return null;
    try {
      return decodeKey(peer.public_key);
    } catch {
      return null;
    }
  }, [chatKeys, myAlias]);

  const fetchMessages = useCallback(async () => {
    if (!dealId) return;
    try {
      const res: any = await api.get(`/api/deals/${dealId}/events`);
      if (res && Array.isArray(res.data)) {
        setMessages(res.data);
      }
    } catch (err) {
      console.error("Failed to fetch messages:", err);
    }
  }, [dealId]);

  // Load deal info and messages
  useEffect(() => {
    const init = async () => {
      if (!dealId) return;
      try {
        const dealRes: any = await api.get(`/api/deals/${dealId}`);
        if (dealRes && dealRes.data) {
          setDeal(dealRes.data);
          if (Array.isArray(dealRes.data.chat_keys)) {
            setChatKeys(dealRes.data.chat_keys);
          }
        }
        await fetchMessages();
      } catch (err) {
        console.error("Failed to load chat:", err);
      } finally {
        setLoading(false);
      }
    };
    init();
  }, [dealId, fetchMessages]);

  // Socket.IO real-time subscription
  useEffect(() => {
    if (!socket || !dealId) return;

    socket.emit("join-deal", dealId);

    socket.on("new-message", (message: any) => {
      setMessages((prev) => {
        if (prev.some((m) => m.id === message.id)) return prev;
        return [...prev, message];
      });
    });

    socket.on("user-typing", (data: { alias: string; isTyping: boolean }) => {
      if (data.alias !== myAlias) {
        setIsOtherTyping(data.isTyping);
      }
    });

    return () => {
      socket.emit("leave-deal", dealId);
      socket.off("new-message");
      socket.off("user-typing");
    };
  }, [socket, dealId, myAlias]);

  // Auto-scroll
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isOtherTyping]);

  const handleInputChange = (value: string) => {
    setNewMessage(value);
    if (!socket || !myAlias) return;

    socket.emit("typing", {
      dealId,
      alias: myAlias,
      isTyping: true,
    });

    if (typingTimerRef.current) {
      clearTimeout(typingTimerRef.current);
    }

    typingTimerRef.current = setTimeout(() => {
      socket.emit("typing", {
        dealId,
        alias: myAlias,
        isTyping: false,
      });
    }, 1500);
  };

  const handleSend = useCallback(async () => {
    if (!newMessage.trim() || sending || !myAlias || !dealId) return;
    setSending(true);
    try {
      const plaintext = newMessage.trim();
      const payloadContent =
        myKeys && peerPublicKey
          ? encryptMessage(plaintext, peerPublicKey, myKeys.secretKey)
          : plaintext;

      const res: any = await api.post(`/api/deals/${dealId}/events`, {
        type: "MESSAGE",
        content: payloadContent,
      });

      const insertedMessage = res.data?.message || {
        id: Math.random().toString(),
        deal_id: dealId,
        sender_alias: myAlias,
        encrypted_content: payloadContent,
        message_type: "text",
        created_at: new Date().toISOString(),
      };

      setNewMessage("");
      setMessages((prev) => {
        if (prev.some((m) => m.id === insertedMessage.id)) return prev;
        return [...prev, insertedMessage];
      });
    } catch (err: any) {
      console.error("Failed to send:", err);
    } finally {
      setSending(false);
    }
  }, [newMessage, sending, dealId, myAlias, myKeys, peerPublicKey]);

  const renderMessageContent = (msg: any) => {
    const raw = msg.encrypted_content || msg.content || "";
    if (!myKeys || !peerPublicKey || msg.message_type === "system") {
      return raw;
    }
    try {
      return decryptMessage(raw, peerPublicKey, myKeys.secretKey);
    } catch {
      return raw;
    }
  };

  if (loading) {
    return (
      <div className="h-[calc(100vh-8rem)] flex items-center justify-center bg-slate-50">
        <RefreshCw className="w-8 h-8 text-indigo-600 animate-spin" />
      </div>
    );
  }

  const backLink = `/dashboard/${myRole || "buyer"}/deals/${dealId}`;

  return (
    <div className="h-[calc(100vh-8rem)] flex flex-col bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
      {/* Header */}
      <div className="bg-white border-b border-slate-200 px-4 py-3 flex items-center gap-3">
        <Link to={backLink} className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors">
          <ArrowLeft className="w-5 h-5" />
        </Link>
        <div className="flex items-center gap-2.5">
          <Lock className="w-4 h-4 text-emerald-600" />
          <div>
            <p className="text-slate-900 font-semibold text-sm">
              Deal #{dealId?.slice(0, 8)} •
              <span className="text-indigo-600 font-mono ml-1">
                {deal?.buyer_alias === myAlias ? deal?.vendor_alias : deal?.buyer_alias}
              </span>
            </p>
            <p className="text-emerald-600 text-xs flex items-center gap-1">
              <Shield className="w-3 h-3" />{" "}
              {isConnected
                ? peerPublicKey
                  ? "Connected — TweetNaCl E2E Encrypted"
                  : "Connected — Waiting for peer key"
                : "Reconnecting..."}
            </p>
          </div>
        </div>
        <span
          className={`ml-auto px-2.5 py-0.5 rounded-full text-xs font-medium ${
            deal?.status === "IN_PROGRESS"
              ? "bg-purple-100 text-purple-700"
              : "bg-slate-100 text-slate-600"
          }`}
        >
          {deal?.status}
        </span>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-slate-50" ref={scrollRef}>
        {messages.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-full text-center">
            <Shield className="w-14 h-14 text-slate-300 mb-3" />
            <p className="text-slate-700 font-medium text-sm">Secure conversation started</p>
            <p className="text-slate-500 text-xs mt-1">
              Messages are end-to-end encrypted. Only you and your counterpart can read them.
            </p>
          </div>
        ) : (
          messages.map((msg: any) => {
            const isMe = msg.sender_alias === myAlias;
            const isSystem = msg.sender_alias === "SYSTEM" || msg.message_type === "system";

            if (isSystem) {
              return (
                <div key={msg.id} className="flex justify-center">
                  <div className="px-4 py-1.5 bg-white border border-slate-200 rounded-full shadow-sm">
                    <p className="text-xs text-slate-600 text-center">
                      {msg.encrypted_content || msg.content}
                    </p>
                  </div>
                </div>
              );
            }

            return (
              <div key={msg.id} className={`flex ${isMe ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[70%] rounded-xl px-4 py-2.5 shadow-sm ${
                    isMe
                      ? "bg-indigo-600 text-white"
                      : "bg-white border border-slate-200 text-slate-800"
                  }`}
                >
                  <p className={`text-xs font-mono mb-1 ${isMe ? "text-indigo-200" : "text-indigo-600"}`}>
                    {msg.sender_alias}
                  </p>
                  <p className="text-sm whitespace-pre-wrap">{renderMessageContent(msg)}</p>
                  <p className={`text-xs mt-1 ${isMe ? "text-indigo-200/80" : "text-slate-400"}`}>
                    {new Date(msg.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </p>
                </div>
              </div>
            );
          })
        )}

        {isOtherTyping && (
          <div className="flex justify-start">
            <div className="bg-white border border-slate-200 rounded-xl px-4 py-2.5 flex items-center gap-1.5">
              <span className="text-xs text-slate-500 italic">Typing</span>
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" />
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce delay-100" />
              <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce delay-200" />
            </div>
          </div>
        )}
      </div>

      {/* Input */}
      <div className="bg-white border-t border-slate-200 px-4 py-3">
        <div className="flex gap-2">
          <input
            type="text"
            value={newMessage}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && !e.shiftKey && (e.preventDefault(), handleSend())}
            className="flex-1 bg-white border border-slate-200 rounded-xl px-4 py-2.5 text-slate-900 placeholder-slate-400 focus:border-indigo-500 outline-none text-sm"
            placeholder="Type a secure message..."
            disabled={sending}
          />
          <button
            onClick={handleSend}
            disabled={sending || !newMessage.trim()}
            className="px-4 py-2.5 bg-indigo-600 hover:bg-indigo-700 text-white rounded-xl transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
