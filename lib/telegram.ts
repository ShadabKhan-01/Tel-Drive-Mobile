import * as SecureStore from 'expo-secure-store';

export const DEFAULT_TELEGRAM_API_BASE = "https://api.telegram.org";

export const getApiBase = async (): Promise<string> => {
  const customBase = await SecureStore.getItemAsync('telegram_api_base');
  if (customBase && customBase.trim().length > 0) {
    return customBase.trim().replace(/\/$/, "");
  }
  return DEFAULT_TELEGRAM_API_BASE;
};

// Clean and normalize input (support @username or raw https://t.me/username link)
export const normalizeChatId = (input: string): string => {
  let cleaned = input.trim();
  // If user pasted a full public link, e.g. https://t.me/my_channel or t.me/my_channel
  const tmeMatch = cleaned.match(/(?:https?:\/\/)?(?:www\.)?t\.me\/([a-zA-Z0-9_]+)/i);
  if (tmeMatch && !tmeMatch[1].startsWith("+") && !tmeMatch[1].toLowerCase().startsWith("joinchat")) {
    return `@${tmeMatch[1]}`;
  }
  return cleaned;
};

// Helper function to pull the encrypted keys right before a network call
export const getCredentials = async () => {
  const botToken = await SecureStore.getItemAsync('telegram_bot_token');
  const rawChatId = await SecureStore.getItemAsync('telegram_chat_id');
  const apiBase = await getApiBase();

  if (!botToken || !rawChatId) {
    throw new Error("Missing Credentials. Please configure Telegram in the Settings tab.");
  }
  const chatId = normalizeChatId(rawChatId);
  return { botToken, chatId, apiBase };
};

export interface UploadResult {
  fileId: string;
  messageId: number;
}

export interface DetectedChat {
  id: string;
  title: string;
  type: string;
  username?: string;
}

// Automatically detects channels/groups where the bot was added or received updates
export const detectBotChannels = async (
  botToken: string,
  customBaseUrl?: string
): Promise<DetectedChat[]> => {
  const base = customBaseUrl ? customBaseUrl.trim().replace(/\/$/, "") : await getApiBase();
  const token = botToken.trim();

  if (!token) {
    throw new Error("Please enter your Bot Token first.");
  }

  // 1. Verify token first
  const meRes = await fetch(`${base}/bot${token}/getMe`);
  const meData = await meRes.json();
  if (!meData.ok) {
    throw new Error(meData.description || "Invalid Bot Token. Check that you copied it accurately from @BotFather.");
  }

  // 2. Fetch updates to inspect chats the bot was added to
  const updatesRes = await fetch(`${base}/bot${token}/getUpdates`);
  const updatesData = await updatesRes.json();
  if (!updatesData.ok) {
    throw new Error(updatesData.description || "Could not fetch updates from Telegram.");
  }

  const chatsMap = new Map<string, DetectedChat>();

  for (const update of updatesData.result || []) {
    const candidates = [
      update.my_chat_member?.chat,
      update.channel_post?.chat,
      update.message?.chat,
      update.chat_member?.chat,
    ];

    for (const chat of candidates) {
      if (chat && (chat.type === "channel" || chat.type === "supergroup" || chat.type === "group")) {
        const idStr = String(chat.id);
        if (!chatsMap.has(idStr)) {
          chatsMap.set(idStr, {
            id: idStr,
            title: chat.title || chat.username || "Storage Channel",
            type: chat.type,
            username: chat.username,
          });
        }
      }
    }
  }

  const detected = Array.from(chatsMap.values());
  if (detected.length === 0) {
    throw new Error(
      "No channels detected yet! To auto-detect:\n1. Open your Telegram channel\n2. Add your bot as Administrator\n3. Post any message (e.g. 'hello') in the channel\n4. Tap 'Auto-Detect Channel' again!"
    );
  }

  return detected;
};

export const verifyTelegramCredentials = async (
  botToken: string,
  chatIdInput: string,
  customBaseUrl?: string
): Promise<{ botUsername: string; chatTitle: string }> => {
  const base = (customBaseUrl ? customBaseUrl.trim().replace(/\/$/, "") : await getApiBase());
  const token = botToken.trim();
  const chatId = normalizeChatId(chatIdInput);

  // 1. Verify Bot Token with getMe
  const meRes = await fetch(`${base}/bot${token}/getMe`);
  const meData = await meRes.json();
  if (!meData.ok) {
    throw new Error(meData.description || "Invalid Bot Token. Check that you copied it accurately from @BotFather.");
  }

  // 2. Verify Channel ID and Bot Access with getChat
  const chatRes = await fetch(`${base}/bot${token}/getChat?chat_id=${chatId}`);
  const chatData = await chatRes.json();
  if (!chatData.ok) {
    throw new Error(
      chatData.description ||
        "Could not access channel. Ensure the Channel ID or @username is correct and your Bot has been added as an Administrator."
    );
  }

  return {
    botUsername: meData.result.username || meData.result.first_name,
    chatTitle: chatData.result.title || "Private Channel",
  };
};

export const uploadFileToTelegram = async (
  fileUri: string,
  mimeType: string,
  fileName: string
): Promise<UploadResult> => {
  try {
    const { botToken, chatId, apiBase } = await getCredentials();
    
    const formData = new FormData();
    formData.append('chat_id', chatId);
    formData.append('document', {
      uri: fileUri,
      name: fileName,
      type: mimeType || 'application/octet-stream',
    } as any);

    const response = await fetch(`${apiBase}/bot${botToken}/sendDocument`, {
      method: 'POST',
      body: formData,
    });

    const data = await response.json();

    if (!data.ok) {
      if (data.description?.toLowerCase().includes("file is too big") || response.status === 413) {
        throw new Error(
          "Telegram Bot API limits uploads to 50MB. Run a local Bot API server or configure a custom endpoint in Settings for larger files."
        );
      }
      throw new Error(data.description || 'Failed to upload to Telegram');
    }

    const document = data.result.document || data.result.audio || data.result.video;
    const fileId = document?.file_id;
    const messageId = data.result.message_id;

    if (!fileId) {
      throw new Error("Telegram did not return a valid file ID.");
    }

    return { fileId, messageId };
  } catch (error) {
    console.error('Telegram Upload Error:', error);
    throw error;
  }
};

export const getTelegramDownloadUrl = async (fileId: string): Promise<string> => {
  try {
    const { botToken, apiBase } = await getCredentials();

    const response = await fetch(`${apiBase}/bot${botToken}/getFile?file_id=${fileId}`);
    const data = await response.json();
    
    if (!data.ok) {
      if (data.description?.toLowerCase().includes("file is too big")) {
        throw new Error(
          "Telegram limits downloads to 20MB over standard Bot API. Use a Local Bot API server in Settings for larger files."
        );
      }
      throw new Error(data.description || "Failed to retrieve download link from Telegram.");
    }
    
    // Construct the actual download stream URL
    return `${apiBase}/file/bot${botToken}/${data.result.file_path}`;
  } catch (error) {
    console.error('Telegram Get File Error:', error);
    throw error;
  }
};

export const deleteTelegramMessage = async (messageId: number): Promise<boolean> => {
  try {
    const { botToken, chatId, apiBase } = await getCredentials();

    const response = await fetch(`${apiBase}/bot${botToken}/deleteMessage`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        chat_id: chatId,
        message_id: messageId,
      }),
    });

    const data = await response.json();
    return !!data.ok;
  } catch (error) {
    console.warn(`Could not delete Telegram message #${messageId}:`, error);
    return false;
  }
};