import { BottomSheetBackdrop, BottomSheetModal } from "@gorhom/bottom-sheet";
import { Download, Share2, Trash2 } from "lucide-react-native";
import React, { forwardRef, useCallback } from "react";
import { Text, TouchableOpacity, View } from "react-native";

export type ActionSheetProps = {
  file: any;
  onClose: () => void;
};

export const ActionSheet = forwardRef<BottomSheetModal, ActionSheetProps>(
  ({ file, onClose }, ref) => {
    // Snap points dictate how high the sheet goes (25% of the screen)
    const snapPoints = ["25%"];

    // This creates the dark transparent overlay behind the sheet
    const renderBackdrop = useCallback(
      (props: any) => (
        <BottomSheetBackdrop
          {...props}
          disappearsOnIndex={-1}
          appearsOnIndex={0}
        />
      ),
      [],
    );

    return (
      <BottomSheetModal
        ref={ref}
        snapPoints={snapPoints}
        backdropComponent={renderBackdrop}
        onDismiss={onClose}
        // Dark background and handle
        backgroundStyle={{ backgroundColor: "#1e293b", borderRadius: 24 }}
        handleIndicatorStyle={{ backgroundColor: "#475569" }}
      >
        <View className="p-6">
          <Text className="mb-4 text-lg font-bold text-white" numberOfLines={1}>
            {file?.name || "File Options"}
          </Text>

          <View className="flex-row justify-around mt-4">
            <TouchableOpacity
              className="items-center"
              onPress={() => console.log("Download")}
            >
              <View className="p-4 mb-2 rounded-full bg-blue-500/20">
                <Download size={24} color="#60a5fa" />
              </View>
              <Text className="text-xs font-medium text-slate-300">
                Download
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              className="items-center"
              onPress={() => console.log("Share")}
            >
              <View className="p-4 mb-2 rounded-full bg-emerald-500/20">
                <Share2 size={24} color="#34d399" />
              </View>
              <Text className="text-xs font-medium text-slate-300">Share</Text>
            </TouchableOpacity>

            <TouchableOpacity
              className="items-center"
              onPress={() => console.log("Delete")}
            >
              <View className="p-4 mb-2 rounded-full bg-red-500/20">
                <Trash2 size={24} color="#f87171" />
              </View>
              <Text className="text-xs font-medium text-slate-300">Delete</Text>
            </TouchableOpacity>
          </View>
        </View>
      </BottomSheetModal>
    );
  },
);
