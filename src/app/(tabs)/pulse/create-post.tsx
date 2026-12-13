
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { router, useLocalSearchParams } from "expo-router";
import { useState } from "react";
import {
  createPulsePost,
  getPulseCommunities,
  type PulseCommunity,
} from "@/services/pulse-service";
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { Colors, Radius, Spacing, Typography } from "@/constants/theme";

const theme = Colors.dark;

type ContentType = "text" | "song" | "reel";

export default function CreatePostScreen() {
  const params = useLocalSearchParams<{
    communityId?: string;
    communityName?: string;
  }>();
  const [contentType, setContentType] = useState<ContentType>("text");
  const [caption, setCaption] = useState("");
  const [selectedGroup, setSelectedGroup] = useState(
    params.communityName || "Global Group"
  );
  const [selectedCommunityId, setSelectedCommunityId] = useState<string | null>(
    params.communityId || null
  );
  const [isPublishing, setIsPublishing] = useState(false);
  const [showCommunityPicker, setShowCommunityPicker] = useState(false);
  const [availableCommunities, setAvailableCommunities] = useState<PulseCommunity[]>([]);
  const [isLoadingCommunities, setIsLoadingCommunities] = useState(false);

  const handlePublish = async () => {
    const content = caption.trim();

    if (contentType !== "text") {
      Alert.alert(
        "Coming soon",
        "Song and VerseFlow Reel sharing are not ready yet. Select Text to publish."
      );
      return;
    }

    if (!content) {
      Alert.alert("Add a caption", "Write something before publishing.");
      return;
    }

    if (isPublishing) return;

    setIsPublishing(true);

    try {
      await createPulsePost(content, selectedCommunityId);

      Alert.alert(
        "Post published",
        selectedCommunityId
          ? `Your text post is now available in ${selectedGroup}.`
          : "Your text post is now available in the Global Feed.",
        [
          {
            text: "OK",
            onPress: () => router.back(),
          },
        ]
      );
    } catch (error) {
      Alert.alert(
        "Couldn't publish",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setIsPublishing(false);
    }
  };

  const handleSelectGroup = async () => {
    setShowCommunityPicker(true);
    setIsLoadingCommunities(true);

    try {
      const communities = await getPulseCommunities();
      const joined = communities.filter(
        (community: PulseCommunity) =>
          community.membership_status === "active"
      );
      setAvailableCommunities(joined);
    } catch (error) {
      setShowCommunityPicker(false);
      Alert.alert(
        "Couldn't load communities",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setIsLoadingCommunities(false);
    }
  };

  const selectCommunity = (community: PulseCommunity | null) => {
    if (community) {
      setSelectedGroup(community.name);
      setSelectedCommunityId(community.id);
    } else {
      setSelectedGroup("Global Group");
      setSelectedCommunityId(null);
    }

    setShowCommunityPicker(false);
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : undefined}
    >
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.backButton}
        >
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Create Post</Text>

        <TouchableOpacity
          onPress={handlePublish}
          disabled={isPublishing}
        >
          <Text style={styles.publishHeader}>
            {isPublishing ? "Publishing..." : "Publish"}
          </Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.content}
      >
        <Text style={styles.sectionLabel}>WHAT ARE YOU SHARING?</Text>

        <View style={styles.typeSelector}>
          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setContentType("text")}
            style={[
              styles.typeOption,
              contentType === "text" && styles.selectedTypeOption,
            ]}
          >
            <Ionicons
              name="text"
              size={20}
              color={contentType === "text" ? theme.primary : theme.textMuted}
            />
            <Text
              style={[
                styles.typeText,
                contentType === "text" && styles.selectedTypeText,
              ]}
            >
              Text
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setContentType("song")}
            style={[
              styles.typeOption,
              contentType === "song" && styles.selectedTypeOption,
            ]}
          >
            <Ionicons
              name="musical-notes"
              size={20}
              color={contentType === "song" ? theme.primary : theme.textMuted}
            />
            <Text
              style={[
                styles.typeText,
                contentType === "song" && styles.selectedTypeText,
              ]}
            >
              Song
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => setContentType("reel")}
            style={[
              styles.typeOption,
              contentType === "reel" && styles.selectedTypeOption,
            ]}
          >
            <Ionicons
              name="videocam"
              size={20}
              color={contentType === "reel" ? theme.primary : theme.textMuted}
            />
            <Text
              style={[
                styles.typeText,
                contentType === "reel" && styles.selectedTypeText,
              ]}
            >
              VerseFlow Reel
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={styles.sectionLabel}>YOUR CAPTION</Text>

        <View style={styles.captionContainer}>
          <TextInput
            value={caption}
            onChangeText={setCaption}
            placeholder="What would you like to share with the community?"
            placeholderTextColor={theme.textMuted}
            multiline
            maxLength={1000}
            textAlignVertical="top"
            style={styles.captionInput}
          />

          <Text style={styles.characterCount}>{caption.length}/1000</Text>
        </View>

        {contentType !== "text" && (
          <>
        <Text style={styles.sectionLabel}>
          {contentType === "song" ? "SELECT A SONG" : "SELECT A VERSEFLOW REEL"}
        </Text>

        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.mediaPicker}
          onPress={() =>
            Alert.alert(
              contentType === "song" ? "Select a song" : "Select a reel",
              "Your VerseFlow library integration will be added in a later stage."
            )
          }
        >
          <View style={styles.mediaPickerIcon}>
            <Ionicons
              name={contentType === "song" ? "musical-note" : "play"}
              size={25}
              color={theme.primary}
            />
          </View>

          <View style={styles.mediaPickerText}>
            <Text style={styles.mediaPickerTitle}>
              {contentType === "song"
                ? "Choose from your music"
                : "Choose from VerseFlow"}
            </Text>
            <Text style={styles.mediaPickerDescription}>
              {contentType === "song"
                ? "Select a song from your VerseHana library"
                : "Select a reel you've discovered in VerseFlow"}
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={20}
            color={theme.textMuted}
          />
        </TouchableOpacity>

          </>
        )}

        <Text style={styles.sectionLabel}>SHARE WITH</Text>

        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.groupSelector}
          onPress={handleSelectGroup}
        >
          <View style={styles.groupIcon}>
            <Ionicons name="globe-outline" size={21} color={theme.primary} />
          </View>

          <View style={styles.groupInfo}>
            <Text style={styles.groupSmallLabel}>COMMUNITY</Text>
            <Text style={styles.groupName}>{selectedGroup}</Text>
          </View>

          <Ionicons
            name="chevron-down"
            size={20}
            color={theme.textSecondary}
          />
        </TouchableOpacity>

        <View style={styles.previewSection}>
          <Text style={styles.sectionLabel}>POST PREVIEW</Text>

          <View style={styles.previewCard}>
            <View style={styles.previewHeader}>
              <View style={styles.previewAvatar}>
                <Ionicons
                  name="person"
                  size={18}
                  color={theme.background}
                />
              </View>

              <View>
                <Text style={styles.previewUsername}>Your Pulse identity</Text>
                <Text style={styles.previewGroup}>{selectedGroup}</Text>
              </View>
            </View>

            <Text style={styles.previewCaption}>
              {caption.trim() || "Your caption will appear here..."}
            </Text>

            {contentType !== "text" && (
                          <LinearGradient
                            colors={["#1C6665", "#123B40", "#102B2D"]}
                            style={styles.previewMedia}
                          >
                            <Ionicons
                              name={contentType === "song" ? "musical-notes" : "play-circle"}
                              size={35}
                              color="#58D8E8"
                            />
              
                            <Text style={styles.previewMediaText}>
                              {contentType === "song" ? "Song preview" : "VerseFlow reel"}
                            </Text>
                          </LinearGradient>
            )}
          </View>
        </View>

        <TouchableOpacity
          activeOpacity={0.85}
          style={styles.publishButton}
          onPress={handlePublish}
          disabled={isPublishing}
        >
          <Ionicons name="paper-plane-outline" size={19} color="#07191B" />
          <Text style={styles.publishButtonText}>
            {isPublishing ? "Publishing..." : "Publish Post"}
          </Text>
        </TouchableOpacity>

        <Text style={styles.footerNote}>
          Share your thoughts, music, and VerseFlow discoveries with the community.
        </Text>
      </ScrollView>

      <Modal
        visible={showCommunityPicker}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setShowCommunityPicker(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.communityModal}>
            <View style={styles.modalHandle} />

            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Share with</Text>
                <Text style={styles.modalSubtitle}>
                  Choose where your post will appear
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setShowCommunityPicker(false)}
                style={styles.modalClose}
                activeOpacity={0.75}
              >
                <Ionicons name="close" size={22} color={theme.text} />
              </TouchableOpacity>
            </View>

            <ScrollView
              style={styles.communityOptions}
              showsVerticalScrollIndicator={false}
            >
              <TouchableOpacity
                activeOpacity={0.75}
                style={[
                  styles.communityOption,
                  selectedCommunityId === null && styles.communityOptionSelected,
                ]}
                onPress={() => selectCommunity(null)}
              >
                <View style={styles.communityOptionIcon}>
                  <Ionicons name="globe-outline" size={22} color={theme.primary} />
                </View>

                <View style={styles.communityOptionInfo}>
                  <Text style={styles.communityOptionName}>Global Feed</Text>
                  <Text style={styles.communityOptionDescription}>
                    Share with everyone on Pulse
                  </Text>
                </View>

                {selectedCommunityId === null && (
                  <Ionicons name="checkmark-circle" size={22} color={theme.primary} />
                )}
              </TouchableOpacity>

              <Text style={styles.modalSectionLabel}>YOUR COMMUNITIES</Text>

              {isLoadingCommunities ? (
                <View style={styles.communityLoading}>
                  <ActivityIndicator size="small" color={theme.primary} />
                  <Text style={styles.communityLoadingText}>
                    Loading your communities...
                  </Text>
                </View>
              ) : availableCommunities.length === 0 ? (
                <View style={styles.communityEmpty}>
                  <Ionicons
                    name="people-outline"
                    size={28}
                    color={theme.textMuted}
                  />
                  <Text style={styles.communityEmptyTitle}>
                    No joined communities yet
                  </Text>
                  <Text style={styles.communityEmptyText}>
                    Join a community first to publish there.
                  </Text>
                  <TouchableOpacity
                    onPress={() => {
                      setShowCommunityPicker(false);
                      router.push("/(tabs)/pulse/communities" as any);
                    }}
                    style={styles.browseCommunitiesButton}
                  >
                    <Text style={styles.browseCommunitiesText}>
                      Browse communities
                    </Text>
                    <Ionicons
                      name="arrow-forward"
                      size={15}
                      color={theme.primary}
                    />
                  </TouchableOpacity>
                </View>
              ) : (
                availableCommunities.map((community) => {
                  const selected = selectedCommunityId === community.id;

                  return (
                    <TouchableOpacity
                      key={community.id}
                      activeOpacity={0.75}
                      style={[
                        styles.communityOption,
                        selected && styles.communityOptionSelected,
                      ]}
                      onPress={() => selectCommunity(community)}
                    >
                      <View style={styles.communityOptionIcon}>
                        <Ionicons
                          name="people-outline"
                          size={21}
                          color={theme.primary}
                        />
                      </View>

                      <View style={styles.communityOptionInfo}>
                        <Text style={styles.communityOptionName}>
                          {community.name}
                        </Text>
                        <Text style={styles.communityOptionDescription}>
                          {community.member_count} members
                        </Text>
                      </View>

                      {selected && (
                        <Ionicons
                          name="checkmark-circle"
                          size={22}
                          color={theme.primary}
                        />
                      )}
                    </TouchableOpacity>
                  );
                })
              )}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: theme.background,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },

  backButton: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    backgroundColor: theme.backgroundElement,
    alignItems: "center",
    justifyContent: "center",
  },

  headerTitle: {
    color: theme.text,
    fontSize: Typography.size.lg,
    fontWeight: "800",
  },

  publishHeader: {
    color: theme.primary,
    fontSize: Typography.size.sm,
    fontWeight: "800",
  },

  content: {
    padding: Spacing.three,
    paddingBottom: Spacing.seven,
  },

  sectionLabel: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginTop: Spacing.four,
    marginBottom: Spacing.two,
  },

  typeSelector: {
    flexDirection: "row",
    backgroundColor: theme.backgroundElement,
    borderRadius: Radius.md,
    padding: 4,
    gap: 4,
  },

  typeOption: {
    flex: 1,
    minHeight: 48,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    borderRadius: Radius.sm,
  },

  selectedTypeOption: {
    backgroundColor: theme.backgroundSelected,
    borderWidth: 1,
    borderColor: theme.primary,
  },

  typeText: {
    color: theme.textMuted,
    fontSize: Typography.size.sm,
    fontWeight: "600",
  },

  selectedTypeText: {
    color: theme.primary,
    fontWeight: "800",
  },

  captionContainer: {
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.md,
    padding: Spacing.three,
    minHeight: 140,
  },

  captionInput: {
    color: theme.text,
    fontSize: Typography.size.md,
    lineHeight: 23,
    minHeight: 90,
  },

  characterCount: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    textAlign: "right",
    marginTop: Spacing.two,
  },

  mediaPicker: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.md,
    padding: Spacing.three,
  },

  mediaPickerIcon: {
    width: 46,
    height: 46,
    borderRadius: Radius.md,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },

  mediaPickerText: {
    flex: 1,
    marginHorizontal: Spacing.two,
  },

  mediaPickerTitle: {
    color: theme.text,
    fontSize: Typography.size.sm,
    fontWeight: "700",
  },

  mediaPickerDescription: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    lineHeight: 18,
    marginTop: 4,
  },

  groupSelector: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.md,
    padding: Spacing.three,
  },

  groupIcon: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },

  groupInfo: {
    flex: 1,
    marginLeft: Spacing.two,
  },

  groupSmallLabel: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1,
  },

  groupName: {
    color: theme.text,
    fontSize: Typography.size.md,
    fontWeight: "700",
    marginTop: 3,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.68)",
    justifyContent: "flex-end",
  },

  communityModal: {
    backgroundColor: theme.backgroundElement,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.two,
    paddingBottom: Spacing.five,
    maxHeight: "78%",
    borderWidth: 1,
    borderColor: theme.border,
  },

  modalHandle: {
    width: 42,
    height: 4,
    borderRadius: 4,
    backgroundColor: theme.textMuted,
    opacity: 0.5,
    alignSelf: "center",
    marginBottom: Spacing.three,
  },

  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.three,
  },

  modalTitle: {
    color: theme.text,
    fontSize: Typography.size.lg,
    fontWeight: "800",
  },

  modalSubtitle: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    marginTop: 4,
  },

  modalClose: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },

  communityOptions: {
    flexGrow: 0,
  },

  modalSectionLabel: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.1,
    marginTop: Spacing.four,
    marginBottom: Spacing.two,
  },

  communityOption: {
    flexDirection: "row",
    alignItems: "center",
    padding: Spacing.two,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: "transparent",
    marginBottom: Spacing.two,
  },

  communityOptionSelected: {
    backgroundColor: theme.backgroundSelected,
    borderColor: theme.primary,
  },

  communityOptionIcon: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },

  communityOptionInfo: {
    flex: 1,
    marginLeft: Spacing.two,
  },

  communityOptionName: {
    color: theme.text,
    fontSize: Typography.size.sm,
    fontWeight: "700",
  },

  communityOptionDescription: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    marginTop: 4,
  },

  communityLoading: {
    alignItems: "center",
    paddingVertical: Spacing.five,
    gap: Spacing.two,
  },

  communityLoadingText: {
    color: theme.textMuted,
    fontSize: Typography.size.sm,
  },

  communityEmpty: {
    alignItems: "center",
    paddingVertical: Spacing.four,
    paddingHorizontal: Spacing.three,
  },

  communityEmptyTitle: {
    color: theme.text,
    fontSize: Typography.size.sm,
    fontWeight: "700",
    marginTop: Spacing.two,
  },

  communityEmptyText: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    textAlign: "center",
    marginTop: 5,
  },

  browseCommunitiesButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: Spacing.three,
    padding: Spacing.two,
  },

  browseCommunitiesText: {
    color: theme.primary,
    fontSize: Typography.size.sm,
    fontWeight: "700",
  },

  previewSection: {
    marginTop: Spacing.two,
  },

  previewCard: {
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.lg,
    padding: Spacing.three,
  },

  previewHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },

  previewAvatar: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },

  previewUsername: {
    color: theme.text,
    fontSize: Typography.size.sm,
    fontWeight: "700",
  },

  previewGroup: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    marginTop: 3,
  },

  previewCaption: {
    color: theme.textSecondary,
    fontSize: Typography.size.sm,
    lineHeight: 22,
    marginTop: Spacing.three,
    marginBottom: Spacing.three,
  },

  previewMedia: {
    minHeight: 110,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
  },

  previewMediaText: {
    color: "#D5F5F2",
    fontSize: Typography.size.sm,
    fontWeight: "700",
  },

  publishButton: {
    minHeight: 54,
    backgroundColor: theme.primary,
    borderRadius: Radius.lg,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
    marginTop: Spacing.five,
  },

  publishButtonText: {
    color: "#07191B",
    fontSize: Typography.size.md,
    fontWeight: "800",
  },

  footerNote: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    lineHeight: 18,
    textAlign: "center",
    marginTop: Spacing.three,
  },
});
