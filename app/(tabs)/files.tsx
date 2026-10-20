// app/(tabs)/files.tsx
import * as DocumentPicker from "expo-document-picker";
import { File, Paths } from "expo-file-system";
import * as Haptics from "expo-haptics";
import { Image } from "expo-image";
import * as MediaLibrary from "expo-media-library";
import { router, useFocusEffect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import * as Sharing from "expo-sharing";
import { useVideoPlayer, VideoView } from "expo-video";
import {
  ArrowDownAZ,
  ArrowUpDown,
  CheckCircle2,
  ChevronLeft,
  Circle,
  Clock,
  Download,
  Edit3,
  EllipsisVertical,
  FileText,
  Folder,
  FolderOutput,
  FolderPlus,
  HardDrive,
  Lock,
  Move,
  Search,
  Share2,
  SlidersHorizontal,
  Trash2,
  UploadCloud,
  X,
} from "lucide-react-native";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  FlatList,
  Modal,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  createFolder,
  deleteItems,
  getAllFolders,
  getDescendantFolderIds,
  getFolderContents,
  insertLocalFile,
  markFileAsSynced,
  moveItems,
  removeLocalFile,
  renameItem,
  searchVault,
  updateLocalCacheUri,
} from "../../db/operations";
import {
  getTelegramDownloadUrl,
  uploadFileToTelegram,
} from "../../lib/telegram";

const StreamPlayer = ({ url }: { url: string }) => {
  const player = useVideoPlayer(url, (p) => {
    p.play();
  });

  return (
    <VideoView
      player={player}
      style={{ width: "100%", height: "100%" }}
      nativeControls={true}
      contentFit="contain"
    />
  );
};

type SortField = "date" | "name" | "size";
type SortOrder = "asc" | "desc";
type FilterType = "all" | "media" | "docs";

export default function FilesScreen() {
  const [currentFolderId, setCurrentFolderId] = useState<string | null>(null);
  const [currentFolderName, setCurrentFolderName] = useState<string | null>(null);
  const [folderHistory, setFolderHistory] = useState<string[]>([]);
  const [items, setItems] = useState<any[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isDownloading, setIsDownloading] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [uploadStatusText, setUploadStatusText] = useState<string | null>(null);

  // Folder Creation State
  const [isFolderModalVisible, setFolderModalVisible] = useState(false);
  const [newFolderName, setNewFolderName] = useState("");

  // Selection State
  const [isSelectingView, setSelectingView] = useState<boolean>(false);
  const [selectedItems, setSelectedItems] = useState<string[]>([]);

  // Action Menu & Operation States
  const [isActionMenuVisible, setActionMenuVisible] = useState(false);
  const [isRenameModalVisible, setRenameModalVisible] = useState(false);
  const [renameInput, setRenameInput] = useState("");
  const [isMoveModalVisible, setMoveModalVisible] = useState(false);
  const [allAvailableFolders, setAllAvailableFolders] = useState<any[]>([]);
  const [searchQuery, setSearchQuery] = useState("");

  // Sorting & Filtering State
  const [sortField, setSortField] = useState<SortField>("date");
  const [sortOrder, setSortOrder] = useState<SortOrder>("desc");
  const [filterType, setFilterType] = useState<FilterType>("all");
  const [isSortModalVisible, setSortModalVisible] = useState(false);

  // Preview State
  const [previewItem, setPreviewItem] = useState<any>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

  const [isConfigured, setIsConfigured] = useState<boolean | null>(null);

  useFocusEffect(
    useCallback(() => {
      const verifySetup = async () => {
        const token = await SecureStore.getItemAsync("telegram_bot_token");
        const chat = await SecureStore.getItemAsync("telegram_chat_id");
        setIsConfigured(!!(token && chat));

        if (!token || !chat) {
          setIsLoading(false);
        }
      };
      verifySetup();
    }, []),
  );

  const loadContents = async () => {
    setIsLoading(true);
    try {
      const data = await getFolderContents(currentFolderId);
      setItems([...data.folders, ...data.files]);
    } catch (error) {
      console.error("Failed to load contents:", error);
    } finally {
      setIsLoading(false);
    }
  };

  // Hardware back button handling
  useFocusEffect(
    useCallback(() => {
      const onBackPress = () => {
        if (isSelectingView) {
          closeSelectingView();
          return true;
        }
        if (previewItem) {
          setPreviewItem(null);
          setPreviewUrl(null);
          return true;
        }
        if (folderHistory.length > 0) {
          goBack();
          return true;
        }
        return false;
      };

      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        onBackPress,
      );

      return () => subscription.remove();
    }, [isSelectingView, folderHistory, previewItem]),
  );

  // Search logic with debouncing
  useEffect(() => {
    if (searchQuery.trim().length === 0) {
      if (isConfigured) loadContents();
      return;
    }

    const delayDebounceFn = setTimeout(async () => {
      setIsLoading(true);
      try {
        const data = await searchVault(searchQuery.trim());
        setItems([...data.folders, ...data.files]);
      } catch (error) {
        console.error("Search failed:", error);
      } finally {
        setIsLoading(false);
      }
    }, 300);

    return () => clearTimeout(delayDebounceFn);
  }, [searchQuery, currentFolderId, isConfigured]);

  const navigateToFolder = (folderId: string, folderName: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Soft);
    setFolderHistory([...folderHistory, currentFolderId || "root"]);
    setCurrentFolderId(folderId);
    setCurrentFolderName(folderName);
  };

  const goBack = () => {
    const historyCopy = [...folderHistory];
    const previousFolder = historyCopy.pop();
    setFolderHistory(historyCopy);
    setCurrentFolderId(
      previousFolder === "root" ? null : previousFolder || null,
    );
    setCurrentFolderName(null);
  };

  // Selection helpers
  const handleItemLongPress = (item: any) => {
    setSelectingView(true);
    selectItem(item.id);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
  };

  const selectItem = (itemId: string) => {
    setSelectedItems((prev) => {
      if (prev.includes(itemId)) {
        const newSelected = prev.filter((id) => id !== itemId);
        if (newSelected.length === 0) setSelectingView(false);
        return newSelected;
      } else {
        return [...prev, itemId];
      }
    });
  };

  const closeSelectingView = () => {
    setSelectingView(false);
    setSelectedItems([]);
    setActionMenuVisible(false);
  };

  const selectAll = () => {
    if (selectedItems.length === filteredAndSortedItems.length) {
      setSelectedItems([]);
      setSelectingView(false);
    } else {
      setSelectedItems(filteredAndSortedItems.map((item) => item.id));
    }
  };

  const getSelectedTypes = () => {
    const selectedFolders = items
      .filter(
        (i) => selectedItems.includes(i.id) && i.hasOwnProperty("parentId"),
      )
      .map((i) => i.id);
    const selectedFiles = items
      .filter(
        (i) => selectedItems.includes(i.id) && !i.hasOwnProperty("parentId"),
      )
      .map((i) => i.id);
    return { selectedFolders, selectedFiles };
  };

  // Filter and Sort Pipeline
  const filteredAndSortedItems = useMemo(() => {
    // 1. Filter
    let result = items.filter((item) => {
      const isFolder = item.hasOwnProperty("parentId");
      if (isFolder) return true; // Keep folders visible across filters
      if (filterType === "media") {
        return (
          item.mimeType?.startsWith("image/") ||
          item.mimeType?.startsWith("video/") ||
          item.mimeType?.startsWith("audio/")
        );
      }
      if (filterType === "docs") {
        return !(
          item.mimeType?.startsWith("image/") ||
          item.mimeType?.startsWith("video/") ||
          item.mimeType?.startsWith("audio/")
        );
      }
      return true;
    });

    // 2. Separate folders and files
    const foldersList = result.filter((i) => i.hasOwnProperty("parentId"));
    const filesList = result.filter((i) => !i.hasOwnProperty("parentId"));

    // 3. Sort comparator
    const comparator = (a: any, b: any) => {
      let comparison = 0;
      if (sortField === "name") {
        comparison = a.name.localeCompare(b.name);
      } else if (sortField === "size") {
        comparison = (a.size || 0) - (b.size || 0);
      } else {
        // Date
        const dateA = new Date(a.createdAt).getTime();
        const dateB = new Date(b.createdAt).getTime();
        comparison = dateA - dateB;
      }
      return sortOrder === "asc" ? comparison : -comparison;
    };

    foldersList.sort((a, b) => a.name.localeCompare(b.name));
    filesList.sort(comparator);

    return [...foldersList, ...filesList];
  }, [items, filterType, sortField, sortOrder]);

  // Operations
  const handleDownloadAndShare = async () => {
    if (selectedItems.length !== 1) return;

    const fileToShare = items.find((i) => i.id === selectedItems[0]);
    if (!fileToShare || fileToShare.hasOwnProperty("parentId")) {
      Alert.alert("Notice", "You cannot download a folder directly.");
      return;
    }

    setIsDownloading(true);
    try {
      const safeFileName = fileToShare.name.replace(/ /g, "_");
      // Unique cache filename using ID prefix to prevent collisions
      const destinationFile = new File(
        Paths.cache,
        `${fileToShare.id}_${safeFileName}`,
      );

      if (!destinationFile.exists) {
        const url = await getTelegramDownloadUrl(fileToShare.telegramFileId);
        await File.downloadFileAsync(url, destinationFile);
        await updateLocalCacheUri(fileToShare.id, destinationFile.uri);
      }

      if (await Sharing.isAvailableAsync()) {
        await Sharing.shareAsync(destinationFile.uri);
      } else {
        Alert.alert("Notice", "Sharing is not available on this device.");
      }
    } catch (error: any) {
      console.error("Download failed:", error);
      Alert.alert("Download Error", error.message || "Failed to prepare file for sharing.");
    } finally {
      setIsDownloading(false);
      setActionMenuVisible(false);
      closeSelectingView();
    }
  };

  const handleSaveToDevice = async () => {
    if (selectedItems.length !== 1) return;
    const fileToSave = items.find((i) => i.id === selectedItems[0]);

    if (!fileToSave || fileToSave.hasOwnProperty("parentId")) {
      Alert.alert("Notice", "You cannot download a folder directly.");
      return;
    }

    setIsSaving(true);
    try {
      const safeFileName = fileToSave.name.replace(/ /g, "_");
      const destinationFile = new File(
        Paths.cache,
        `${fileToSave.id}_${safeFileName}`,
      );

      if (!destinationFile.exists) {
        const url = await getTelegramDownloadUrl(fileToSave.telegramFileId);
        await File.downloadFileAsync(url, destinationFile);
        await updateLocalCacheUri(fileToSave.id, destinationFile.uri);
      }

      const isMedia =
        fileToSave.mimeType.startsWith("image/") ||
        fileToSave.mimeType.startsWith("video/");

      if (isMedia) {
        const { status } = await MediaLibrary.requestPermissionsAsync(true);
        if (status === "granted") {
          await MediaLibrary.saveToLibraryAsync(destinationFile.uri);
          Alert.alert("Success", "Saved directly to your phone's Gallery!");
        } else {
          Alert.alert("Permission Required", "Gallery permission is required to save photos/videos.");
        }
      } else {
        Alert.alert(
          "Save Document",
          "Please tap 'Save to Files' or choose your preferred folder in the menu that appears.",
        );
        await Sharing.shareAsync(destinationFile.uri, {
          dialogTitle: "Save file...",
        });
      }
    } catch (error: any) {
      console.error("Save failed:", error);
      Alert.alert("Save Failed", error.message || "Failed to save file.");
    } finally {
      setIsSaving(false);
      setActionMenuVisible(false);
      closeSelectingView();
    }
  };

  const handleCreateFolder = async () => {
    if (!newFolderName.trim()) return;
    try {
      await createFolder(newFolderName.trim(), currentFolderId);
      setNewFolderName("");
      setFolderModalVisible(false);
      await loadContents();
    } catch {
      Alert.alert("Error", "Failed to create folder.");
    }
  };

  const handleFileUpload = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        copyToCacheDirectory: true,
        multiple: true,
      });

      if (result.canceled || !result.assets || result.assets.length === 0) return;

      const customBase = await SecureStore.getItemAsync("telegram_api_base");
      const isCustomServer = !!(customBase && customBase.trim().length > 0);
      const MAX_PUBLIC_API_SIZE = 50 * 1024 * 1024; // 50MB

      const filesToUpload = result.assets;
      const totalCount = filesToUpload.length;

      for (let i = 0; i < totalCount; i++) {
        const file = filesToUpload[i];

        // Size check for standard Telegram Bot API
        if (!isCustomServer && (file.size || 0) > MAX_PUBLIC_API_SIZE) {
          Alert.alert(
            "File Exceeds 50MB Limit",
            `"${file.name}" is ${((file.size || 0) / 1024 / 1024).toFixed(1)} MB.\n\nStandard Telegram Bot API limits uploads to 50MB. Run a local Bot API server and configure it in Settings for files up to 2GB.`,
          );
          continue;
        }

        setUploadStatusText(`Uploading ${i + 1} of ${totalCount}...`);

        let localFileId: string | null = null;
        try {
          localFileId = await insertLocalFile(
            file.name,
            currentFolderId,
            file.mimeType || "application/octet-stream",
            file.size || 0,
          );
          await loadContents();

          const uploadResult = await uploadFileToTelegram(
            file.uri,
            file.mimeType || "application/octet-stream",
            file.name,
          );

          await markFileAsSynced(
            localFileId,
            uploadResult.fileId,
            uploadResult.messageId,
          );
          await loadContents();
        } catch (error: any) {
          console.error("Upload error for file:", file.name, error);
          // Rollback the local phantom file entry
          if (localFileId) {
            await removeLocalFile(localFileId);
            await loadContents();
          }
          Alert.alert(
            "Upload Failed",
            error.message || `Failed to upload "${file.name}".`,
          );
        }
      }
    } catch (error: any) {
      Alert.alert("Picker Error", error.message || "Failed to select files.");
    } finally {
      setUploadStatusText(null);
    }
  };

  const handleDelete = () => {
    const { selectedFolders, selectedFiles } = getSelectedTypes();
    const totalCount = selectedFolders.length + selectedFiles.length;
    if (totalCount === 0) return;

    Alert.alert(
      "Confirm Deletion",
      `Are you sure you want to delete ${totalCount} item${totalCount > 1 ? "s" : ""}? This will permanently remove them from your Telegram cloud and free local storage.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => {
            setIsLoading(true);
            try {
              await deleteItems(selectedFolders, selectedFiles);
            } catch (e) {
              console.error("Delete failed:", e);
            } finally {
              closeSelectingView();
              await loadContents();
            }
          },
        },
      ],
    );
  };

  const openRenameModal = () => {
    if (selectedItems.length !== 1) return;
    const itemToRename = items.find((i) => i.id === selectedItems[0]);
    if (itemToRename) {
      setRenameInput(itemToRename.name);
      setActionMenuVisible(false);
      setRenameModalVisible(true);
    }
  };

  const executeRename = async () => {
    if (!renameInput.trim() || selectedItems.length !== 1) return;
    const item = items.find((i) => i.id === selectedItems[0]);
    const isFolder = item.hasOwnProperty("parentId");

    await renameItem(item.id, renameInput.trim(), isFolder);
    setRenameModalVisible(false);
    closeSelectingView();
    await loadContents();
  };

  const openMoveModal = async () => {
    const folders = await getAllFolders();
    const { selectedFolders } = getSelectedTypes();

    // Prevent circular moves: filter out selected folders AND all their descendants
    const descendantIds = await getDescendantFolderIds(selectedFolders);
    const forbiddenIds = new Set([...selectedFolders, ...descendantIds]);

    const safeFolders = folders.filter((f) => !forbiddenIds.has(f.id));

    setAllAvailableFolders(safeFolders);
    setActionMenuVisible(false);
    setMoveModalVisible(true);
  };

  const executeMove = async (targetFolderId: string | null) => {
    const { selectedFolders, selectedFiles } = getSelectedTypes();
    await moveItems(selectedFolders, selectedFiles, targetFolderId);
    setMoveModalVisible(false);
    closeSelectingView();
    await loadContents();
  };

  const handleFileTap = async (item: any) => {
    if (!item.telegramFileId) {
      Alert.alert("Notice", "This file is currently uploading.");
      return;
    }

    setPreviewItem(item);
    setIsPreviewLoading(true);

    try {
      const safeFileName = item.name.replace(/ /g, "_");
      const cachedFile = new File(Paths.cache, `${item.id}_${safeFileName}`);

      if (cachedFile.exists) {
        setPreviewUrl(cachedFile.uri);
      } else {
        const url = await getTelegramDownloadUrl(item.telegramFileId);
        setPreviewUrl(url);
      }
    } catch (error: any) {
      Alert.alert("Preview Failed", error.message || "Failed to load preview.");
      setPreviewItem(null);
    } finally {
      setIsPreviewLoading(false);
    }
  };

  const renderItem = ({ item }: { item: any }) => {
    const isFolder = item.hasOwnProperty("parentId");
    return (
      <TouchableOpacity
        className="flex-row items-center p-4 mb-3 border rounded-2xl bg-white/5 border-white/10"
        onPress={() =>
          isSelectingView
            ? selectItem(item.id)
            : isFolder
              ? navigateToFolder(item.id, item.name)
              : handleFileTap(item)
        }
        onLongPress={() => handleItemLongPress(item)}
      >
        <View className="p-3 mr-4 rounded-xl bg-white/10">
          {isFolder ? (
            <Folder size={24} color="#60a5fa" />
          ) : (
            <FileText size={24} color="#94a3b8" />
          )}
        </View>
        <View className="flex-1">
          <Text className="text-lg font-semibold text-white" numberOfLines={1}>
            {item.name}
          </Text>
          {!isFolder && (
            <Text className="mt-1 text-sm text-slate-400">
              {(item.size / 1024 / 1024).toFixed(2)} MB
            </Text>
          )}
        </View>
        {!isSelectingView ? (
          !isFolder && (
            <View>
              {item.isSynced ? (
                <CheckCircle2 size={20} color="#34d399" />
              ) : (
                <ActivityIndicator size="small" color="#60a5fa" />
              )}
            </View>
          )
        ) : (
          <View>
            {selectedItems.includes(item.id) ? (
              <CheckCircle2 size={24} color="#3b82f6" />
            ) : (
              <Circle size={24} color="#64748b" />
            )}
          </View>
        )}
      </TouchableOpacity>
    );
  };

  if (isConfigured === false) {
    return (
      <SafeAreaView className="flex-1 px-4 bg-slate-900 justify-center items-center">
        <View className="items-center justify-center p-6 border rounded-3xl bg-white/5 border-white/10 w-full">
          <Lock size={48} color="#64748b" className="mb-4" />
          <Text className="text-xl font-bold text-white mb-2">Vault Locked</Text>
          <Text className="text-center text-slate-400 mb-6">
            You need to configure your Telegram credentials to access and upload files.
          </Text>
          <TouchableOpacity
            onPress={() => router.navigate("/(tabs)/settings")}
            className="w-full py-4 bg-blue-500 rounded-xl"
          >
            <Text className="font-bold text-white text-center text-lg">
              Go to Settings
            </Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView edges={["top"]} className="flex-1 px-4 bg-slate-900">
      {/* --- HEADER --- */}
      <View className="flex-row items-center justify-between pb-4 mb-3 border-b border-white/10 mt-2">
        <View className="flex-row items-center flex-1 pr-4">
          {folderHistory.length > 0 && (
            <TouchableOpacity onPress={goBack} className="mr-3">
              <ChevronLeft size={28} color="#ffffff" />
            </TouchableOpacity>
          )}
          <Text className="text-3xl font-bold text-white" numberOfLines={1}>
            {isSelectingView
              ? `${selectedItems.length} Selected`
              : currentFolderName || (currentFolderId ? "Folder" : "My Files")}
          </Text>
        </View>

        {!isSelectingView ? (
          <View className="flex-row gap-2">
            <TouchableOpacity
              onPress={() => setSortModalVisible(true)}
              className="p-3 border rounded-full bg-slate-800 border-white/10"
            >
              <ArrowUpDown size={20} color="#94a3b8" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={() => setFolderModalVisible(true)}
              className="p-3 border rounded-full bg-slate-800 border-white/10"
            >
              <FolderPlus size={20} color="#60a5fa" />
            </TouchableOpacity>
            <TouchableOpacity
              onPress={handleFileUpload}
              className="p-3 bg-blue-500 rounded-full"
            >
              <UploadCloud size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>
        ) : (
          <View className="flex-row gap-2 items-center">
            <TouchableOpacity
              onPress={selectAll}
              className="p-2 border rounded-full bg-slate-800 border-white/10"
            >
              <Text className="font-semibold text-white px-2 text-xs">
                {selectedItems.length === filteredAndSortedItems.length
                  ? "Deselect"
                  : "All"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              className="p-3 border rounded-full bg-slate-800 border-white/10"
              onPress={() => setActionMenuVisible(true)}
            >
              <EllipsisVertical size={20} color="#ffffff" />
            </TouchableOpacity>
            <TouchableOpacity
              className="p-3 bg-slate-800 rounded-full"
              onPress={closeSelectingView}
            >
              <X size={20} color="#ffffff" />
            </TouchableOpacity>
          </View>
        )}
      </View>

      {/* --- UPLOAD STATUS BANNER --- */}
      {uploadStatusText && (
        <View className="mb-3 p-3 bg-blue-500/20 border border-blue-500/30 rounded-xl flex-row items-center">
          <ActivityIndicator size="small" color="#60a5fa" className="mr-3" />
          <Text className="text-blue-300 font-medium text-sm flex-1">
            {uploadStatusText}
          </Text>
        </View>
      )}

      {/* --- GLOBAL SEARCH & FILTER TABS --- */}
      {!isSelectingView && (
        <>
          <View className="flex-row items-center px-4 py-3 mb-3 border rounded-2xl bg-white/5 border-white/10">
            <Search size={20} color="#64748b" />
            <TextInput
              className="flex-1 ml-3 text-base text-white"
              placeholder="Search files and folders..."
              placeholderTextColor="#64748b"
              value={searchQuery}
              onChangeText={setSearchQuery}
              autoCorrect={false}
            />
            {searchQuery.length > 0 && (
              <TouchableOpacity onPress={() => setSearchQuery("")} className="p-1">
                <X size={20} color="#94a3b8" />
              </TouchableOpacity>
            )}
          </View>

          {/* Filter Chips */}
          <View className="flex-row gap-2 mb-3">
            {(["all", "media", "docs"] as FilterType[]).map((type) => (
              <TouchableOpacity
                key={type}
                onPress={() => setFilterType(type)}
                className={`px-4 py-1.5 rounded-full border ${
                  filterType === type
                    ? "bg-blue-500/20 border-blue-500 text-blue-400"
                    : "bg-white/5 border-white/10 text-slate-400"
                }`}
              >
                <Text
                  className={`text-xs font-semibold uppercase ${
                    filterType === type ? "text-blue-400" : "text-slate-400"
                  }`}
                >
                  {type === "all" ? "All" : type === "media" ? "Photos & Videos" : "Documents"}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </>
      )}

      {/* --- MAIN FILE LIST --- */}
      {isLoading ? (
        <View className="items-center justify-center flex-1">
          <ActivityIndicator size="large" color="#3b82f6" />
        </View>
      ) : (
        <FlatList
          data={filteredAndSortedItems}
          keyExtractor={(item) => item.id}
          renderItem={renderItem}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View className="items-center justify-center flex-1 mt-20">
              <Text className="text-slate-500">This folder is empty</Text>
            </View>
          }
        />
      )}

      {/* --- MODAL: SORT OPTIONS --- */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={isSortModalVisible}
        onRequestClose={() => setSortModalVisible(false)}
      >
        <TouchableOpacity
          className="flex-1 bg-black/60 justify-end"
          activeOpacity={1}
          onPress={() => setSortModalVisible(false)}
        >
          <View
            className="p-6 pb-10 bg-slate-900 border-t border-white/10 rounded-t-3xl"
            onStartShouldSetResponder={() => true}
          >
            <Text className="text-lg font-bold text-white mb-4">Sort By</Text>

            <TouchableOpacity
              className="flex-row items-center py-3 border-b border-white/5"
              onPress={() => {
                setSortField("date");
                setSortOrder(sortField === "date" && sortOrder === "desc" ? "asc" : "desc");
                setSortModalVisible(false);
              }}
            >
              <Clock size={20} color="#60a5fa" className="mr-3" />
              <Text className="text-white text-base flex-1">
                Date Modified {sortField === "date" ? `(${sortOrder === "desc" ? "Newest first" : "Oldest first"})` : ""}
              </Text>
              {sortField === "date" && <CheckCircle2 size={20} color="#3b82f6" />}
            </TouchableOpacity>

            <TouchableOpacity
              className="flex-row items-center py-3 border-b border-white/5"
              onPress={() => {
                setSortField("name");
                setSortOrder(sortField === "name" && sortOrder === "asc" ? "desc" : "asc");
                setSortModalVisible(false);
              }}
            >
              <ArrowDownAZ size={20} color="#a78bfa" className="mr-3" />
              <Text className="text-white text-base flex-1">
                Name {sortField === "name" ? `(${sortOrder === "asc" ? "A to Z" : "Z to A"})` : ""}
              </Text>
              {sortField === "name" && <CheckCircle2 size={20} color="#3b82f6" />}
            </TouchableOpacity>

            <TouchableOpacity
              className="flex-row items-center py-3"
              onPress={() => {
                setSortField("size");
                setSortOrder(sortField === "size" && sortOrder === "desc" ? "asc" : "desc");
                setSortModalVisible(false);
              }}
            >
              <HardDrive size={20} color="#34d399" className="mr-3" />
              <Text className="text-white text-base flex-1">
                File Size {sortField === "size" ? `(${sortOrder === "desc" ? "Largest first" : "Smallest first"})` : ""}
              </Text>
              {sortField === "size" && <CheckCircle2 size={20} color="#3b82f6" />}
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* --- MODAL: CREATE FOLDER --- */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={isFolderModalVisible}
        onRequestClose={() => setFolderModalVisible(false)}
      >
        <View className="items-center justify-center flex-1 px-6 bg-black/60">
          <View className="w-full p-6 border bg-slate-900 rounded-3xl border-white/10">
            <Text className="mb-4 text-xl font-bold text-white">Create New Folder</Text>
            <TextInput
              className="p-4 mb-6 text-white border rounded-xl bg-white/5 border-white/10"
              placeholder="Folder Name"
              placeholderTextColor="#64748b"
              value={newFolderName}
              onChangeText={setNewFolderName}
              autoFocus={true}
            />
            <View className="flex-row justify-end gap-3">
              <TouchableOpacity
                onPress={() => {
                  setFolderModalVisible(false);
                  setNewFolderName("");
                }}
                className="px-5 py-3 rounded-xl bg-white/5"
              >
                <Text className="font-semibold text-white">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={handleCreateFolder}
                className={`px-5 py-3 rounded-xl ${newFolderName.trim() ? "bg-blue-500" : "bg-blue-500/50"}`}
                disabled={!newFolderName.trim()}
              >
                <Text className="font-semibold text-white">Create</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- MODAL: ACTION MENU --- */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={isActionMenuVisible}
        onRequestClose={() => setActionMenuVisible(false)}
      >
        <TouchableOpacity
          className="flex-1 bg-black/60 justify-end"
          activeOpacity={1}
          onPress={() => setActionMenuVisible(false)}
        >
          <View
            className="p-6 pb-12 bg-slate-900 border-t border-white/10 rounded-t-3xl"
            onStartShouldSetResponder={() => true}
          >
            <Text className="text-slate-400 mb-4 font-semibold px-2">
              Bulk Actions ({selectedItems.length} selected)
            </Text>

            <TouchableOpacity
              className={`flex-row items-center p-4 mb-2 rounded-2xl ${
                selectedItems.length === 1 && !items.find((i) => i.id === selectedItems[0])?.hasOwnProperty("parentId")
                  ? "bg-white/5"
                  : "opacity-50"
              }`}
              onPress={handleSaveToDevice}
              disabled={
                selectedItems.length !== 1 ||
                !!items.find((i) => i.id === selectedItems[0])?.hasOwnProperty("parentId")
              }
            >
              {isSaving ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Download size={24} color={selectedItems.length === 1 ? "#ffffff" : "#64748b"} />
              )}
              <Text
                className={`text-lg font-semibold ml-4 ${
                  selectedItems.length === 1 ? "text-white" : "text-slate-500"
                }`}
              >
                {isSaving ? "Saving..." : "Save to Phone"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              className={`flex-row items-center p-4 mb-2 rounded-2xl ${
                selectedItems.length === 1 && !items.find((i) => i.id === selectedItems[0])?.hasOwnProperty("parentId")
                  ? "bg-white/5"
                  : "opacity-50"
              }`}
              onPress={handleDownloadAndShare}
              disabled={
                selectedItems.length !== 1 ||
                !!items.find((i) => i.id === selectedItems[0])?.hasOwnProperty("parentId")
              }
            >
              {isDownloading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Share2 size={24} color={selectedItems.length === 1 ? "#ffffff" : "#64748b"} />
              )}
              <Text
                className={`text-lg font-semibold ml-4 ${
                  selectedItems.length === 1 ? "text-white" : "text-slate-500"
                }`}
              >
                {isDownloading ? "Preparing File..." : "Share / Export"}
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              className={`flex-row items-center p-4 mb-2 rounded-2xl ${
                selectedItems.length === 1 ? "bg-white/5" : "opacity-50"
              }`}
              onPress={openRenameModal}
              disabled={selectedItems.length !== 1}
            >
              <Edit3 size={24} color={selectedItems.length === 1 ? "#ffffff" : "#64748b"} />
              <Text
                className={`text-lg font-semibold ml-4 ${
                  selectedItems.length === 1 ? "text-white" : "text-slate-500"
                }`}
              >
                Rename
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              className="flex-row items-center p-4 mb-2 rounded-2xl bg-white/5"
              onPress={openMoveModal}
            >
              <Move size={24} color="#ffffff" />
              <Text className="text-lg font-semibold text-white ml-4">Move to...</Text>
            </TouchableOpacity>

            <TouchableOpacity
              className="flex-row items-center p-4 rounded-2xl bg-red-500/10"
              onPress={handleDelete}
            >
              <Trash2 size={24} color="#ef4444" />
              <Text className="text-lg font-semibold text-red-500 ml-4">Delete</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      {/* --- MODAL: RENAME --- */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={isRenameModalVisible}
        onRequestClose={() => setRenameModalVisible(false)}
      >
        <View className="items-center justify-center flex-1 px-6 bg-black/60">
          <View className="w-full p-6 border bg-slate-900 rounded-3xl border-white/10">
            <Text className="mb-4 text-xl font-bold text-white">Rename Item</Text>
            <TextInput
              className="p-4 mb-6 text-white border rounded-xl bg-white/5 border-white/10"
              value={renameInput}
              onChangeText={setRenameInput}
              autoFocus={true}
            />
            <View className="flex-row justify-end gap-3">
              <TouchableOpacity
                onPress={() => setRenameModalVisible(false)}
                className="px-5 py-3 rounded-xl bg-white/5"
              >
                <Text className="font-semibold text-white">Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={executeRename}
                className={`px-5 py-3 rounded-xl ${renameInput.trim() ? "bg-blue-500" : "bg-blue-500/50"}`}
                disabled={!renameInput.trim()}
              >
                <Text className="font-semibold text-white">Save</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* --- MODAL: MOVE SELECTOR --- */}
      <Modal
        animationType="slide"
        transparent={true}
        visible={isMoveModalVisible}
        onRequestClose={() => setMoveModalVisible(false)}
      >
        <TouchableOpacity
          className="flex-1 bg-black/60 justify-end"
          activeOpacity={1}
          onPress={() => setMoveModalVisible(false)}
        >
          <View
            className="h-3/4 p-6 bg-slate-900 border-t border-white/10 rounded-t-3xl"
            onStartShouldSetResponder={() => true}
          >
            <Text className="text-xl font-bold text-white mb-6">Move to...</Text>

            <FlatList
              data={[{ id: null, name: "Root Directory" }, ...allAvailableFolders]}
              keyExtractor={(item) => item.id || "root"}
              renderItem={({ item }) => (
                <TouchableOpacity
                  className="flex-row items-center p-4 mb-2 border rounded-2xl bg-white/5 border-white/10"
                  onPress={() => executeMove(item.id)}
                >
                  <View className="p-2 mr-4 rounded-xl bg-white/10">
                    {item.id === null ? (
                      <FolderOutput size={24} color="#a78bfa" />
                    ) : (
                      <Folder size={24} color="#60a5fa" />
                    )}
                  </View>
                  <Text className="text-lg font-semibold text-white">
                    {item.name}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>

      {/* --- MODAL: MEDIA PREVIEW --- */}
      <Modal
        animationType="fade"
        transparent={true}
        visible={!!previewItem}
        onRequestClose={() => {
          setPreviewItem(null);
          setPreviewUrl(null);
        }}
      >
        <View className="flex-1 bg-black">
          <SafeAreaView
            edges={["top"]}
            className="absolute z-10 flex-row items-center justify-between w-full p-4 bg-black/50"
          >
            <Text className="flex-1 text-lg font-bold text-white" numberOfLines={1}>
              {previewItem?.name}
            </Text>
            <TouchableOpacity
              onPress={() => {
                setPreviewItem(null);
                setPreviewUrl(null);
              }}
              className="p-2 bg-white/10 rounded-full"
            >
              <X size={24} color="#ffffff" />
            </TouchableOpacity>
          </SafeAreaView>

          <View className="items-center justify-center flex-1">
            {isPreviewLoading ? (
              <ActivityIndicator size="large" color="#3b82f6" />
            ) : previewUrl ? (
              <>
                {previewItem?.mimeType.startsWith("image/") ? (
                  <Image
                    source={{ uri: previewUrl }}
                    style={{ width: "100%", height: "100%" }}
                    contentFit="contain"
                    transition={200}
                  />
                ) : previewItem?.mimeType.startsWith("video/") ||
                  previewItem?.mimeType.startsWith("audio/") ? (
                  <StreamPlayer url={previewUrl} />
                ) : (
                  <View className="items-center justify-center p-6">
                    <FileText size={64} color="#64748b" className="mb-4" />
                    <Text className="text-xl font-bold text-white text-center mb-2">
                      No Preview Available
                    </Text>
                    <Text className="text-slate-400 text-center">
                      Previewing {previewItem?.mimeType} files directly in the app is not currently supported.
                    </Text>
                  </View>
                )}
              </>
            ) : null}
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}
