
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { useCallback, useEffect, useState } from "react";
import { RefreshControl } from "react-native";

import { Colors, Radius, Spacing, Typography } from "@/constants/theme";
import { router, useFocusEffect, type Href } from "expo-router";
import {
  createPulseProfile,
  getMyPulseProfile,
  getPulseFeed,
  castPulseVote,
  getPulseReplies,
  createPulseReply,
  type PulseProfile,
  type PulsePost,
  type PulseReply,
} from "../../../services/pulse-service";

const theme = Colors.dark;

type PulseStep = "welcome" | "identity" | "home";
type VoteType = "up" | "down" | null;

export default function PulseScreen() {
  const [step, setStep] = useState<PulseStep>("welcome");
  const [username, setUsername] = useState("");
  const [feedPosts, setFeedPosts] = useState<PulsePost[]>([]);
  const [isLoadingFeed, setIsLoadingFeed] = useState(false);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [votingPostId, setVotingPostId] = useState<string | null>(null);
  const [feedError, setFeedError] = useState<string | null>(null);
  const [isLoadingProfile, setIsLoadingProfile] = useState(true);
  const [isCreatingProfile, setIsCreatingProfile] = useState(false);
  const [profile, setProfile] = useState<PulseProfile | null>(null);
  const [expandedRepliesPostId, setExpandedRepliesPostId] =
    useState<string | null>(null);
  const [repliesByPost, setRepliesByPost] =
    useState<Record<string, PulseReply[]>>({});
  const [loadingRepliesPostId, setLoadingRepliesPostId] =
    useState<string | null>(null);
  const [sendingReplyPostId, setSendingReplyPostId] =
    useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<{
    postId: string;
    replyId: string;
    username: string;
  } | null>(null);

  useEffect(() => {
    let isActive = true;

    async function loadProfile() {
      try {
        const result = await getMyPulseProfile();

        if (!isActive) return;

        if (result.hasProfile && result.profile) {
          setProfile(result.profile);
          setStep("home");
        } else {
          setStep("welcome");
        }
      } catch (error) {
        if (!isActive) return;

        Alert.alert(
          "Couldn't load Pulse",
          error instanceof Error ? error.message : "Please try again."
        );
      } finally {
        if (isActive) setIsLoadingProfile(false);
      }
    }

    loadProfile();

    return () => {
      isActive = false;
    };
  }, []);

  const loadFeed = async (refresh = false) => {
    if (refresh) {
      setIsRefreshing(true);
    } else {
      setIsLoadingFeed(true);
    }

    setFeedError(null);

    try {
      const posts = await getPulseFeed();
      setFeedPosts(posts);
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "Please try again.";
      setFeedError(message);
    } finally {
      setIsLoadingFeed(false);
      setIsRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      if (step === "home" && profile) {
        loadFeed();
      }
    }, [step, profile?.id])
  );

  const handleVote = async (
    postId: string,
    selectedVote: "up" | "down"
  ) => {
    if (votingPostId) return;

    const currentPost = feedPosts.find((post) => post.id === postId);
    if (!currentPost) return;

    setVotingPostId(postId);

    try {
      const result = await castPulseVote(postId, selectedVote);

      setFeedPosts((current) =>
        current.map((post) =>
          post.id === postId
            ? {
                ...post,
                upvote_count: result.upvote_count,
                downvote_count: result.downvote_count,
                my_vote: result.my_vote,
              }
            : post
        )
      );
    } catch (error) {
      Alert.alert(
        "Couldn't vote",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setVotingPostId(null);
    }
  };



  const handleToggleReplies = async (postId: string) => {
    if (expandedRepliesPostId === postId) {
      setExpandedRepliesPostId(null);
      setReplyTarget(null);
      setReplyDraft("");
      return;
    }

    setExpandedRepliesPostId(postId);
    setReplyTarget(null);
    setReplyDraft("");

    if (Object.prototype.hasOwnProperty.call(repliesByPost, postId)) {
      return;
    }

    setLoadingRepliesPostId(postId);

    try {
      const replies = await getPulseReplies(postId);

      setRepliesByPost((current) => ({
        ...current,
        [postId]: replies,
      }));
    } catch (error) {
      Alert.alert(
        "Couldn't load replies",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setLoadingRepliesPostId(null);
    }
  };

  const handleSendReply = async (postId: string) => {
    const content = replyDraft.trim();

    if (!content) {
      Alert.alert("Empty reply", "Write something before replying.");
      return;
    }

    if (content.length > 500 || sendingReplyPostId) return;

    const parentReplyId =
      replyTarget?.postId === postId ? replyTarget.replyId : null;

    setSendingReplyPostId(postId);

    try {
      const createdReply = await createPulseReply(
        postId,
        content,
        parentReplyId
      );

      setRepliesByPost((current) => ({
        ...current,
        [postId]: [...(current[postId] || []), createdReply],
      }));

      setFeedPosts((current) =>
        current.map((post) =>
          post.id === postId
            ? { ...post, reply_count: post.reply_count + 1 }
            : post
        )
      );

      setReplyDraft("");
      setReplyTarget(null);
    } catch (error) {
      Alert.alert(
        "Couldn't send reply",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setSendingReplyPostId(null);
    }
  };

  // Render replies recursively. Visual indentation stops increasing
  // after two levels, but replies can continue to any depth.
  function renderReply(
    reply: PulseReply,
    allReplies: PulseReply[],
    depth = 0
  ) {
    const children = allReplies.filter(
      (item) => item.parent_reply_id === reply.id
    );

    return (
      <View
        key={reply.id}
        style={[
          styles.replyThread,
          depth > 0 && {
            marginLeft: Math.min(depth, 2) * 16,
            paddingLeft: Spacing.two,
            borderLeftWidth: 2,
            borderLeftColor: theme.border,
          },
        ]}
      >
        <View style={styles.replyItem}>
          <View style={styles.replyAvatar}>
            <Ionicons
              name="person"
              size={depth > 0 ? 12 : 14}
              color={theme.primary}
            />
          </View>

          <View style={styles.replyContent}>
            <Text style={styles.replyUsername}>
              {reply.username}
            </Text>
            <Text style={styles.replyText}>
              {reply.content}
            </Text>
            <Text style={styles.replyTime}>
              {new Date(reply.created_at).toLocaleString()}
            </Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.replyToButton}
          onPress={() =>
            setReplyTarget({
              postId: reply.post_id,
              replyId: reply.id,
              username: reply.username,
            })
          }
        >
          <Text style={styles.replyToText}>Reply</Text>
        </TouchableOpacity>

        {children.map((child) =>
          renderReply(child, allReplies, depth + 1)
        )}
      </View>
    );
  }

  const cleanUsername = username.trim();
  const isUsernameValid = /^[a-zA-Z0-9_]{3,16}$/.test(cleanUsername);
  const pulseUsername = `Verse${cleanUsername}`;

  const handleContinue = async () => {
    if (!isUsernameValid || isCreatingProfile) {
      Alert.alert(
        "Invalid username",
        "Use 3–16 letters, numbers, or underscores."
      );
      return;
    }

    try {
      setIsCreatingProfile(true);
      const createdProfile = await createPulseProfile(pulseUsername);
      setProfile(createdProfile);
      setStep("home");
    } catch (error) {
      Alert.alert(
        "Couldn't create your Pulse identity",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setIsCreatingProfile(false);
    }
  };

  if (isLoadingProfile) {
    return (
      <View style={[styles.container, styles.loadingContainer]}>
        <ActivityIndicator size="large" color={theme.primary} />
        <Text style={styles.usernameHint}>Loading your Pulse profile...</Text>
      </View>
    );
  }

  // WELCOME SCREEN
  if (step === "welcome") {
    return (
      <View style={styles.container}>
        <LinearGradient
          colors={["#103638", "#07191B", "#07191B"]}
          style={styles.welcomeBackground}
        >
          <View style={styles.welcomeContent}>
            <View style={styles.logoContainer}>
              <LinearGradient
                colors={["#35C9BC", "#58D8E8"]}
                style={styles.logoGradient}
              >
                <Ionicons name="pulse" size={42} color="#07191B" />
              </LinearGradient>
            </View>

            <Text style={styles.brandLabel}>VERSEHANA COMMUNITY</Text>

            <Text style={styles.welcomeTitle}>
              Feel the{"\n"}
              <Text style={styles.highlightText}>Pulse.</Text>
            </Text>

            <Text style={styles.welcomeDescription}>
              A place for music lovers to discover, share, and vote on the
              sounds that move them.
            </Text>

            <View style={styles.featureList}>
              <FeatureRow
                icon="musical-notes-outline"
                title="Share your music"
                description="Post songs and VerseFlow reels you love."
              />

              <FeatureRow
                icon="people-outline"
                title="Find your community"
                description="Join groups or create your own."
              />

              <FeatureRow
                icon="bar-chart-outline"
                title="Make your voice count"
                description="Upvote or downvote the music you discover."
              />
            </View>

            <TouchableOpacity
              activeOpacity={0.85}
              style={styles.primaryButton}
              onPress={() => setStep("identity")}
            >
              <Text style={styles.primaryButtonText}>Get Started</Text>
              <Ionicons name="arrow-forward" size={20} color="#07191B" />
            </TouchableOpacity>

            <Text style={styles.bottomNote}>
              Your music community starts here.
            </Text>
          </View>
        </LinearGradient>
      </View>
    );
  }

  // IDENTITY CREATION SCREEN
  if (step === "identity") {
    return (
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.identityScroll}
          keyboardShouldPersistTaps="handled"
        >
          <TouchableOpacity
            style={styles.backButton}
            onPress={() => setStep("welcome")}
          >
            <Ionicons name="arrow-back" size={22} color={theme.text} />
          </TouchableOpacity>

          <View style={styles.identityIcon}>
            <Ionicons name="person-outline" size={34} color={theme.primary} />
          </View>

          <Text style={styles.identityTitle}>Create your Pulse identity</Text>

          <Text style={styles.identityDescription}>
            Choose a unique username for your community presence. Your Pulse
            identity will be connected to your VerseHana account.
          </Text>

          <Text style={styles.inputLabel}>YOUR PULSE USERNAME</Text>

          <View style={styles.usernameInputContainer}>
            <Text style={styles.usernamePrefix}>Verse</Text>

            <View style={styles.usernameDivider} />

            <TextInput
              value={username}
              onChangeText={setUsername}
              placeholder="yourname"
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              maxLength={16}
              style={styles.usernameInput}
            />
          </View>

          <Text style={styles.usernameHint}>
            Your username will look like{" "}
            <Text style={styles.highlightText}>
              {cleanUsername ? pulseUsername : "VerseYourname"}
            </Text>
          </Text>

          <View style={styles.rulesContainer}>
            <View style={styles.ruleRow}>
              <Ionicons
                name="checkmark-circle-outline"
                size={17}
                color={theme.primary}
              />
              <Text style={styles.ruleText}>3–16 characters</Text>
            </View>

            <View style={styles.ruleRow}>
              <Ionicons
                name="checkmark-circle-outline"
                size={17}
                color={theme.primary}
              />
              <Text style={styles.ruleText}>
                Letters, numbers, and underscores
              </Text>
            </View>

            <View style={styles.ruleRow}>
              <Ionicons
                name="checkmark-circle-outline"
                size={17}
                color={theme.primary}
              />
              <Text style={styles.ruleText}>Must begin with Verse</Text>
            </View>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            style={[
              styles.primaryButton,
              !isUsernameValid && styles.disabledButton,
            ]}
            onPress={handleContinue}
            disabled={!isUsernameValid || isCreatingProfile}
          >
            {isCreatingProfile ? (
              <ActivityIndicator color="#07191B" />
            ) : (
              <Text style={styles.primaryButtonText}>Continue</Text>
            )}
            {!isCreatingProfile && (
              <Ionicons name="arrow-forward" size={20} color="#07191B" />
            )}
          </TouchableOpacity>

          <Text style={styles.bottomNote}>
            You only need one Pulse identity.
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  // PULSE GLOBAL FEED
  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.feedContent}
        refreshControl={
          <RefreshControl
            refreshing={isRefreshing}
            onRefresh={() => loadFeed(true)}
            tintColor={theme.primary}
          />
        }
      >
        {/* HEADER */}
        <View style={styles.feedHeader}>
          <View>
            <Text style={styles.feedEyebrow}>YOUR MUSIC COMMUNITY</Text>
            <Text style={styles.feedTitle}>Pulse</Text>
          </View>

          <TouchableOpacity style={styles.profileButton}>
            <Ionicons name="person-outline" size={21} color={theme.primary} />
          </TouchableOpacity>
        </View>

        {/* PULSE NAVIGATION */}
        <View style={styles.pulseNavigation}>
          <View style={[styles.pulseNavItem, styles.pulseNavItemActive]}>
            <Ionicons name="globe-outline" size={18} color={theme.background} />
            <Text style={styles.pulseNavTextActive}>Global Feed</Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            style={styles.pulseNavItem}
            onPress={() => router.push("/(tabs)/pulse/communities" as Href)}
          >
            <Ionicons name="people-outline" size={18} color={theme.textSecondary} />
            <Text style={styles.pulseNavText}>Communities</Text>
            <Ionicons name="arrow-forward" size={15} color={theme.textMuted} />
          </TouchableOpacity>
        </View>

{/* COMPOSER */}
<TouchableOpacity
  activeOpacity={0.8}
  style={styles.composer}
  onPress={() => router.push("/(tabs)/pulse/create-post")}
>
  <View style={styles.composerAvatar}>
    <Ionicons name="person" size={19} color={theme.background} />
  </View>

  <Text style={styles.composerPlaceholder}>
    Write a post, share a song or VerseFlow...
  </Text>

  <View style={styles.addButton}>
    <Ionicons name="add" size={23} color="#07191B" />
  </View>
</TouchableOpacity>


        {/* FEED SECTION */}
        <View style={styles.sectionHeader}>
          <Text style={styles.sectionTitle}>Global Feed</Text>
          <TouchableOpacity
            onPress={() =>
              Alert.alert("Feed", "Feed sorting will be added next.")
            }
          >
            <Text style={styles.sortText}>Latest</Text>
          </TouchableOpacity>
        </View>

        {/* LIVE GLOBAL FEED */}
        {isLoadingFeed && feedPosts.length === 0 ? (
          <View style={styles.emptyFeed}>
            <ActivityIndicator size="large" color={theme.primary} />
            <Text style={styles.demoNote}>Loading the Global Feed...</Text>
          </View>
        ) : feedError && feedPosts.length === 0 ? (
          <View style={styles.emptyFeed}>
            <Text style={styles.postCaption}>{feedError}</Text>
            <TouchableOpacity
              style={styles.playButton}
              onPress={() => loadFeed()}
            >
              <Text style={styles.playButtonText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : feedPosts.length === 0 ? (
          <View style={styles.emptyFeed}>
            <Ionicons
              name="musical-notes-outline"
              size={36}
              color={theme.primary}
            />
            <Text style={styles.sectionTitle}>No posts yet</Text>
            <Text style={styles.demoNote}>
              Be the first to share something with the Global community.
            </Text>
          </View>
        ) : (
          feedPosts.map((post) => {
            const isVoting = votingPostId === post.id;
            const timeLabel = new Date(post.created_at).toLocaleString();

            return (
              <View key={post.id} style={styles.postCard}>
                <View style={styles.postHeader}>
                  <View style={styles.postAvatar}>
                    <Ionicons
                      name="person"
                      size={19}
                      color={theme.primary}
                    />
                  </View>

                  <View style={styles.postAuthorInfo}>
                    <Text style={styles.postAuthor}>
                      {post.username}
                    </Text>
                    <Text style={styles.postTime}>
                      Global Group · {timeLabel}
                    </Text>
                  </View>
                </View>

                {!!post.content && (
                  <Text style={styles.postCaption}>{post.content}</Text>
                )}

                {(post.song_id || post.flow_id) && (
                  <View style={styles.musicCard}>
                    <LinearGradient
                      colors={["#1C6665", "#123B40", "#102B2D"]}
                      style={styles.musicArtwork}
                    >
                      <Ionicons
                        name={post.flow_id ? "videocam" : "musical-notes"}
                        size={42}
                        color="#58D8E8"
                      />
                    </LinearGradient>

                    <View style={styles.musicInfo}>
                      <Text style={styles.musicType}>
                        {post.flow_id ? "SHARED VERSEFLOW" : "SHARED SONG"}
                      </Text>
                      <Text style={styles.musicTitle}>
                        {post.flow_id ? "VerseFlow reel" : "Shared song"}
                      </Text>
                      <Text style={styles.musicArtist}>
                        {post.flow_id
                          ? `Flow ID: ${post.flow_id}`
                          : `Song ID: ${post.song_id}`}
                      </Text>
                    </View>
                  </View>
                )}

                <View style={styles.voteContainer}>
                  <Text style={styles.voteHeading}>COMMUNITY VOTES</Text>

                  <View style={styles.voteActions}>
                    <TouchableOpacity
                      activeOpacity={0.75}
                      disabled={isVoting}
                      onPress={() => handleVote(post.id, "up")}
                      style={[
                        styles.voteButton,
                        post.my_vote === "up" && styles.activeUpvote,
                      ]}
                    >
                      {isVoting ? (
                        <ActivityIndicator size="small" color={theme.primary} />
                      ) : (
                        <>
                          <Ionicons
                            name="arrow-up"
                            size={19}
                            color={
                              post.my_vote === "up"
                                ? "#07191B"
                                : theme.primary
                            }
                          />
                          <Text
                            style={[
                              styles.voteCount,
                              post.my_vote === "up" && styles.activeVoteText,
                            ]}
                          >
                            {post.upvote_count}
                          </Text>
                        </>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      activeOpacity={0.75}
                      disabled={isVoting}
                      onPress={() => handleVote(post.id, "down")}
                      style={[
                        styles.voteButton,
                        post.my_vote === "down" && styles.activeDownvote,
                      ]}
                    >
                      <Ionicons
                        name="arrow-down"
                        size={19}
                        color={
                          post.my_vote === "down"
                            ? "#07191B"
                            : theme.textSecondary
                        }
                      />
                      <Text
                        style={[
                          styles.voteCount,
                          post.my_vote === "down" && styles.activeVoteText,
                        ]}
                      >
                        {post.downvote_count}
                      </Text>
                    </TouchableOpacity>
                  </View>

                  <TouchableOpacity
                    activeOpacity={0.7}
                    onPress={() => handleToggleReplies(post.id)}
                    style={styles.replyToggle}
                  >
                    <Ionicons
                      name="chatbubble-outline"
                      size={15}
                      color={theme.primary}
                    />
                    <Text style={styles.replyToggleText}>
                      {post.reply_count} replies
                    </Text>
                    <Ionicons
                      name={
                        expandedRepliesPostId === post.id
                          ? "chevron-up"
                          : "chevron-down"
                      }
                      size={15}
                      color={theme.textSecondary}
                    />
                  </TouchableOpacity>
                </View>

                {expandedRepliesPostId === post.id && (
                  <View style={styles.repliesPanel}>
                    <Text style={styles.repliesHeading}>
                      REPLIES
                    </Text>

                    {loadingRepliesPostId === post.id ? (
                      <View style={styles.repliesLoading}>
                        <ActivityIndicator
                          size="small"
                          color={theme.primary}
                        />
                        <Text style={styles.replyMuted}>
                          Loading replies...
                        </Text>
                      </View>
                    ) : (
                      <>
                        {(repliesByPost[post.id] || [])
                          .filter((reply) => !reply.parent_reply_id)
                          .map((reply) =>
                            renderReply(
                              reply,
                              repliesByPost[post.id] || []
                            )
                          )}

                        {(repliesByPost[post.id] || []).length === 0 && (
                          <Text style={styles.replyMuted}>
                            No replies yet. Start the conversation.
                          </Text>
                        )}
                      </>
                    )}

                    {replyTarget?.postId === post.id && (
                      <View style={styles.replyingTo}>
                        <Text style={styles.replyMuted}>
                          Replying to @{replyTarget.username}
                        </Text>
                        <TouchableOpacity
                          onPress={() => setReplyTarget(null)}
                        >
                          <Ionicons
                            name="close-circle"
                            size={18}
                            color={theme.textSecondary}
                          />
                        </TouchableOpacity>
                      </View>
                    )}

                    <View style={styles.replyComposer}>
                      <TextInput
                        value={replyDraft}
                        onChangeText={setReplyDraft}
                        placeholder={
                          replyTarget?.postId === post.id
                            ? `Reply to @${replyTarget.username}...`
                            : "Write a reply..."
                        }
                        placeholderTextColor={theme.textMuted}
                        multiline
                        maxLength={500}
                        editable={sendingReplyPostId !== post.id}
                        style={styles.replyInput}
                      />

                      <TouchableOpacity
                        activeOpacity={0.75}
                        disabled={
                          !replyDraft.trim() ||
                          sendingReplyPostId === post.id
                        }
                        onPress={() => handleSendReply(post.id)}
                        style={[
                          styles.replySendButton,
                          (!replyDraft.trim() ||
                            sendingReplyPostId === post.id) &&
                            styles.replySendDisabled,
                        ]}
                      >
                        {sendingReplyPostId === post.id ? (
                          <ActivityIndicator
                            size="small"
                            color="#07191B"
                          />
                        ) : (
                          <Ionicons
                            name="send"
                            size={17}
                            color="#07191B"
                          />
                        )}
                      </TouchableOpacity>
                    </View>

                    <Text style={styles.replyCharacterCount}>
                      {replyDraft.length}/500
                    </Text>
                  </View>
                )}
              </View>
            );
          })
        )}

        {/* CREATE COMMUNITY */}
        <TouchableOpacity
          activeOpacity={0.8}
          style={styles.createCommunity}
          onPress={() =>
            Alert.alert("Create a community", "Community creation comes next.")
          }
        >
          <View style={styles.createCommunityIcon}>
            <Ionicons name="people-outline" size={22} color={theme.primary} />
          </View>

          <View style={styles.createCommunityInfo}>
            <Text style={styles.createCommunityTitle}>
              Create your community
            </Text>
            <Text style={styles.createCommunityDescription}>
              Bring music lovers together around a shared interest.
            </Text>
          </View>

          <Ionicons
            name="arrow-forward"
            size={19}
            color={theme.primary}
          />
        </TouchableOpacity>


      </ScrollView>
    </View>
  );
}

// REUSABLE WELCOME FEATURE
function FeatureRow({
  icon,
  title,
  description,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  description: string;
}) {
  return (
    <View style={styles.featureRow}>
      <View style={styles.featureIcon}>
        <Ionicons name={icon} size={22} color={theme.primary} />
      </View>

      <View style={styles.featureTextContainer}>
        <Text style={styles.featureTitle}>{title}</Text>
        <Text style={styles.featureDescription}>{description}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.three,
  },

  container: {
    flex: 1,
    backgroundColor: theme.background,
  },

  // WELCOME
  welcomeBackground: {
    flex: 1,
  },
  welcomeContent: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.seven,
    paddingBottom: Spacing.four,
    justifyContent: "center",
  },
  logoContainer: {
    alignItems: "center",
    marginBottom: Spacing.three,
  },
  logoGradient: {
    width: 82,
    height: 82,
    borderRadius: Radius.xl,
    justifyContent: "center",
    alignItems: "center",
  },
  brandLabel: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    fontWeight: "700",
    letterSpacing: 2.5,
    textAlign: "center",
    marginBottom: Spacing.three,
  },
  welcomeTitle: {
    color: theme.text,
    fontSize: 48,
    lineHeight: 55,
    fontWeight: "800",
    textAlign: "center",
    marginBottom: Spacing.two,
  },
  highlightText: {
    color: theme.primary,
  },
  welcomeDescription: {
    color: theme.textSecondary,
    fontSize: Typography.size.md,
    lineHeight: 25,
    textAlign: "center",
    marginBottom: Spacing.five,
  },
  featureList: {
    gap: Spacing.three,
    marginBottom: Spacing.five,
  },
  featureRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
  },
  featureIcon: {
    width: 48,
    height: 48,
    borderRadius: Radius.md,
    backgroundColor: theme.backgroundElement,
    justifyContent: "center",
    alignItems: "center",
  },
  featureTextContainer: {
    flex: 1,
  },
  featureTitle: {
    color: theme.text,
    fontSize: Typography.size.md,
    fontWeight: "700",
    marginBottom: 3,
  },
  featureDescription: {
    color: theme.textSecondary,
    fontSize: Typography.size.sm,
    lineHeight: 20,
  },
  primaryButton: {
    minHeight: 56,
    backgroundColor: theme.primary,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.four,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.two,
  },
  primaryButtonText: {
    color: "#07191B",
    fontSize: Typography.size.md,
    fontWeight: "800",
  },
  bottomNote: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    textAlign: "center",
    marginTop: Spacing.three,
  },

  // IDENTITY
  identityScroll: {
    flexGrow: 1,
    paddingHorizontal: Spacing.four,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.five,
  },
  backButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.md,
    backgroundColor: theme.backgroundElement,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.six,
  },
  identityIcon: {
    width: 66,
    height: 66,
    borderRadius: Radius.lg,
    backgroundColor: theme.backgroundElement,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: Spacing.three,
  },
  identityTitle: {
    color: theme.text,
    fontSize: Typography.size["2xl"],
    fontWeight: "800",
    marginBottom: Spacing.two,
  },
  identityDescription: {
    color: theme.textSecondary,
    fontSize: Typography.size.md,
    lineHeight: 24,
    marginBottom: Spacing.five,
  },
  inputLabel: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    fontWeight: "700",
    letterSpacing: 1.5,
    marginBottom: Spacing.two,
  },
  usernameInputContainer: {
    minHeight: 58,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
  },
  usernamePrefix: {
    color: theme.primary,
    fontSize: Typography.size.md,
    fontWeight: "800",
  },
  usernameDivider: {
    width: 1,
    height: 25,
    backgroundColor: theme.border,
    marginHorizontal: Spacing.two,
  },
  usernameInput: {
    flex: 1,
    color: theme.text,
    fontSize: Typography.size.md,
    paddingVertical: Spacing.three,
  },
  usernameHint: {
    color: theme.textSecondary,
    fontSize: Typography.size.sm,
    marginTop: Spacing.two,
  },
  rulesContainer: {
    backgroundColor: theme.backgroundElement,
    borderRadius: Radius.md,
    padding: Spacing.three,
    gap: Spacing.two,
    marginTop: Spacing.four,
    marginBottom: Spacing.five,
  },
  ruleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  ruleText: {
    color: theme.textSecondary,
    fontSize: Typography.size.sm,
  },
  disabledButton: {
    opacity: 0.65,
  },

  // FEED
  emptyFeed: {
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.lg,
    padding: Spacing.five,
    gap: Spacing.two,
    marginBottom: Spacing.three,
  },
  feedContent: {
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.four,
    paddingBottom: Spacing.seven,
  },
  feedHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.four,
  },
  feedEyebrow: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    fontWeight: "700",
    letterSpacing: 1.5,
  },
  feedTitle: {
    color: theme.text,
    fontSize: Typography.size["3xl"],
    fontWeight: "800",
    marginTop: 3,
  },
  profileButton: {
    width: 44,
    height: 44,
    borderRadius: Radius.pill,
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    alignItems: "center",
    justifyContent: "center",
  },
  pulseNavigation: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    padding: 5,
    marginBottom: Spacing.three,
    borderRadius: Radius.lg,
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
  },
  pulseNavItem: {
    flex: 1,
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 7,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.md,
  },
  pulseNavItemActive: {
    backgroundColor: theme.primary,
  },
  pulseNavText: {
    color: theme.textSecondary,
    fontSize: Typography.size.sm,
    fontWeight: "700",
  },
  pulseNavTextActive: {
    color: theme.background,
    fontSize: Typography.size.sm,
    fontWeight: "800",
  },
  groupSelector: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.lg,
    padding: Spacing.three,
    marginBottom: Spacing.three,
  },
  groupIcon: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },
  groupInfo: {
    flex: 1,
    marginLeft: Spacing.two,
  },
  groupLabel: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: "700",
    letterSpacing: 1.2,
  },
  groupName: {
    color: theme.text,
    fontSize: Typography.size.md,
    fontWeight: "700",
    marginTop: 3,
  },
  composer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.backgroundElement,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: theme.border,
    padding: Spacing.two,
    marginBottom: Spacing.four,
  },
  composerAvatar: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  composerPlaceholder: {
    flex: 1,
    color: theme.textMuted,
    fontSize: Typography.size.sm,
    marginLeft: Spacing.two,
  },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: Spacing.three,
  },
  sectionTitle: {
    color: theme.text,
    fontSize: Typography.size.lg,
    fontWeight: "800",
  },
  sortText: {
    color: theme.primary,
    fontSize: Typography.size.sm,
    fontWeight: "600",
  },
  postCard: {
    backgroundColor: theme.backgroundElement,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: theme.border,
    padding: Spacing.three,
    marginBottom: Spacing.three,
  },
  postHeader: {
    flexDirection: "row",
    alignItems: "center",
  },
  postAvatar: {
    width: 40,
    height: 40,
    borderRadius: Radius.pill,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },
  postAuthorInfo: {
    flex: 1,
    marginLeft: Spacing.two,
  },
  postAuthor: {
    color: theme.text,
    fontSize: Typography.size.sm,
    fontWeight: "700",
  },
  postTime: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    marginTop: 3,
  },
  postCaption: {
    color: theme.textSecondary,
    fontSize: Typography.size.sm,
    lineHeight: 22,
    marginTop: Spacing.three,
    marginBottom: Spacing.three,
  },
  musicCard: {
    flexDirection: "row",
    backgroundColor: "#0B2022",
    borderRadius: Radius.md,
    overflow: "hidden",
    borderWidth: 1,
    borderColor: theme.border,
  },
  musicArtwork: {
    width: 112,
    minHeight: 132,
    alignItems: "center",
    justifyContent: "center",
  },
  musicInfo: {
    flex: 1,
    padding: Spacing.three,
    justifyContent: "center",
  },
  musicType: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginBottom: 5,
  },
  musicTitle: {
    color: theme.text,
    fontSize: Typography.size.md,
    fontWeight: "800",
  },
  musicArtist: {
    color: theme.textSecondary,
    fontSize: Typography.size.xs,
    marginTop: 4,
  },
  playButton: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 5,
    backgroundColor: theme.primary,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.two,
    paddingVertical: 7,
    marginTop: Spacing.two,
  },
  playButtonText: {
    color: "#07191B",
    fontSize: Typography.size.xs,
    fontWeight: "700",
  },
  voteContainer: {
    marginTop: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  voteHeading: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.3,
    marginBottom: Spacing.two,
  },
  voteActions: {
    flexDirection: "row",
    gap: Spacing.two,
  },
  voteButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    minWidth: 76,
    justifyContent: "center",
    backgroundColor: theme.backgroundSelected,
    borderRadius: Radius.pill,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  activeUpvote: {
    backgroundColor: theme.primary,
  },
  activeDownvote: {
    backgroundColor: "#A3B8B8",
  },
  voteCount: {
    color: theme.text,
    fontSize: Typography.size.sm,
    fontWeight: "700",
  },
  activeVoteText: {
    color: "#07191B",
  },
  replyToggle: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "flex-start",
    gap: 7,
    marginTop: Spacing.two,
    paddingVertical: 5,
  },
  replyToggleText: {
    color: theme.primary,
    fontSize: Typography.size.xs,
    fontWeight: "700",
  },
  repliesPanel: {
    marginTop: Spacing.three,
    paddingTop: Spacing.three,
    borderTopWidth: 1,
    borderTopColor: theme.border,
  },
  repliesHeading: {
    color: theme.textMuted,
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 1.2,
    marginBottom: Spacing.three,
  },
  repliesLoading: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  replyThread: {
    marginBottom: Spacing.three,
  },
  replyItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.two,
  },
  replyAvatar: {
    width: 30,
    height: 30,
    borderRadius: Radius.pill,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },
  replyContent: {
    flex: 1,
  },
  replyUsername: {
    color: theme.text,
    fontSize: Typography.size.xs,
    fontWeight: "800",
    marginBottom: 3,
  },
  replyText: {
    color: theme.textSecondary,
    fontSize: Typography.size.sm,
    lineHeight: 20,
  },
  replyTime: {
    color: theme.textMuted,
    fontSize: 10,
    marginTop: 4,
  },
  replyToButton: {
    alignSelf: "flex-start",
    marginLeft: 38,
    marginTop: 5,
    marginBottom: Spacing.two,
  },
  replyToText: {
    color: theme.primary,
    fontSize: Typography.size.xs,
    fontWeight: "700",
  },
  nestedReply: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.two,
    marginLeft: 32,
    marginTop: Spacing.two,
    paddingLeft: Spacing.two,
    borderLeftWidth: 2,
    borderLeftColor: theme.border,
  },
  replyMuted: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    paddingVertical: Spacing.two,
  },
  replyingTo: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: Spacing.two,
  },
  replyComposer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    backgroundColor: theme.backgroundSelected,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.two,
    marginTop: Spacing.two,
  },
  replyInput: {
    flex: 1,
    color: theme.text,
    fontSize: Typography.size.sm,
    minHeight: 42,
    maxHeight: 100,
    paddingVertical: Spacing.two,
  },
  replySendButton: {
    width: 34,
    height: 34,
    borderRadius: Radius.pill,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  replySendDisabled: {
    opacity: 0.45,
  },
  replyCharacterCount: {
    color: theme.textMuted,
    fontSize: 10,
    textAlign: "right",
    marginTop: 4,
  },
  createCommunity: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.lg,
    padding: Spacing.three,
    marginBottom: Spacing.three,
  },
  createCommunityIcon: {
    width: 42,
    height: 42,
    borderRadius: Radius.md,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },
  createCommunityInfo: {
    flex: 1,
    marginHorizontal: Spacing.two,
  },
  createCommunityTitle: {
    color: theme.text,
    fontSize: Typography.size.sm,
    fontWeight: "700",
  },
  createCommunityDescription: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    lineHeight: 18,
    marginTop: 4,
  },
  demoNote: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    lineHeight: 19,
    textAlign: "center",
    paddingHorizontal: Spacing.three,
    marginTop: Spacing.two,
  },
});
