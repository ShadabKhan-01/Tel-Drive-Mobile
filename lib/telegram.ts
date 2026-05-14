// lib/telegram.ts

// NOTE: For the absolute simplest MVP, you can hardcode these. 
// Later, you can move these to expo-secure-store and have the user enter them on a Login screen.
const BOT_TOKEN = '7927642673:AAEwYyQhcmhDlut0cb-qmB77v3aP4rj1Bz4'; 
const CHAT_ID = '-1003921139642'; // Usually starts with -100

const TELEGRAM_API = `https://api.telegram.org/bot${BOT_TOKEN}`;

/**
 * Uploads a local file to the Telegram Private Channel
 * Returns the Telegram file_id
 */
export const uploadFileToTelegram = async (localFileUri: string, mimeType: string, fileName: string): Promise<string> => {
  const formData = new FormData();
  formData.append('chat_id', CHAT_ID);
  
  // React Native requires this specific object structure to upload files via FormData
  formData.append('document', {
    uri: localFileUri,
    name: fileName,
    type: mimeType,
  } as any);

  try {
    const response = await fetch(`${TELEGRAM_API}/sendDocument`, {
      method: 'POST',
      body: formData,
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });

    const data = await response.json();

    if (!data.ok) {
      throw new Error(data.description || 'Failed to upload to Telegram');
    }

    // This is the golden ID we save in our SQLite database
    return data.result.document.file_id;
  } catch (error) {
    console.error('Telegram Upload Error:', error);
    throw error;
  }
};

/**
 * Gets the temporary, direct download URL for a file
 * Note: Telegram download URLs are only valid for 1 hour.
 */
export const getTelegramDownloadUrl = async (fileId: string): Promise<string> => {
  try {
    const response = await fetch(`${TELEGRAM_API}/getFile?file_id=${fileId}`);
    const data = await response.json();

    if (!data.ok) {
      throw new Error(data.description || 'Failed to get file info');
    }

    const filePath = data.result.file_path;
    return `https://api.telegram.org/file/bot${BOT_TOKEN}/${filePath}`;
  } catch (error) {
    console.error('Telegram Get File Error:', error);
    throw error;
  }
};