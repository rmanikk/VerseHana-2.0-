import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import {
  router,
  useFocusEffect,
  useLocalSearchParams,
  type Href,
} from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";

import { Colors, Radius, Spacing, Typography } from "@/constants/theme";
import {
  castPulseVote,
  createPulseReply,
  getPulseCommunity,
  getPulseFeed,
  getPulseReplies,
  joinPulseCommunity,
  leavePulseCommunity,
  type PulseCommunity,
  type PulsePost,
  type PulseReply,
} from "../../../../services/pulse-service";

const theme = Colors.dark;

type ReplyTarget = {
  postId: string;
  replyId: string;
  username: string;
};

export default function CommunityDetailScreen() {
  const { communityId } = useLocalSearchParams<{ communityId: string }>();

  const [community, setCommunity] = useState<PulseCommunity | null>(null);
  const [posts, setPosts] = useState<PulsePost[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [votingPostId, setVotingPostId] = useState<string | null>(null);

  const [expandedRepliesPostId, setExpandedRepliesPostId] =
    useState<string | null>(null);
  const [repliesByPost, setRepliesByPost] =
    useState<Record<string, PulseReply[]>>({});
  const [loadingRepliesPostId, setLoadingRepliesPostId] =
    useState<string | null>(null);
  const [sendingReplyPostId, setSendingReplyPostId] =
    useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<ReplyTarget | null>(null);

  const load = useCallback(async (refresh = false) => {
    if (!communityId) {
      setLoading(false);
      return;
    }

    if (refresh) setRefreshing(true);
    else setLoading(true);

    try {
      const result = await getPulseCommunity(communityId);
      setCommunity(result);

      if (
        result.visibility === "public" ||
        result.membership_status === "active"
      ) {
        const feed = await getPulseFeed(communityId);
        setPosts(feed);
      } else {
        setPosts([]);
      }
    } catch (error) {
      Alert.alert(
        "Couldn't load community",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [communityId]);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handleJoin = async () => {
    if (!community || busy) return;

    setBusy(true);
    try {
      const result = await joinPulseCommunity(community.id);
      await load(true);

      Alert.alert(
        result.status === "pending" ? "Request sent" : "Joined",
        result.status === "pending"
          ? "Your request is waiting for approval."
          : `You joined ${community.name}.`
      );
    } catch (error) {
      Alert.alert(
        "Couldn't join",
        error instanceof Error ? error.message : "Please try again."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleLeave = () => {
    if (!community || busy) return;

    Alert.alert(
      "Leave community?",
      `You will leave ${community.name}.`,
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "Leave",
          style: "destructive",
          onPress: async () => {
            setBusy(true);
            try {
              await leavePulseCommunity(community.id);
              router.back();
            } catch (error) {
              Alert.alert(
                "Couldn't leave",
                error instanceof Error ? error.message : "Please try again."
              );
            } finally {
              setBusy(false);
            }
          },
        },
      ]
    );
  };

  const handleVote = async (
    postId: string,
    selectedVote: "up" | "down"
  ) => {
    if (votingPostId) return;

    setVotingPostId(postId);
    try {
      const result = await castPulseVote(postId, selectedVote);

      setPosts((current) =>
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

      setPosts((current) =>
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

  // Replies can be nested indefinitely. Visual indentation is capped.
  function renderReply(
    reply: PulseReply,
    allReplies: PulseReply[],
    depth = 0
  ): React.ReactNode {
    const children = allReplies.filter(
      (item) => item.parent_reply_id === reply.id
    );

    return (
      <View
        key={reply.id}
        style={[
          styles.replyThread,
          depth > 0 && {
            marginLeft: Math.min(depth, 2) * 14,
            paddingLeft: Spacing.two,
            borderLeftWidth: 2,
            borderLeftColor: theme.border,
          },
        ]}
      >
        <View style={styles.replyItem}>
          <View style={styles.replyAvatar}>
            <Ionicons name="person" size={13} color={theme.primary} />
          </View>
          <View style={styles.replyContent}>
            <Text style={styles.replyUsername}>{reply.username}</Text>
            <Text style={styles.replyText}>{reply.content}</Text>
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

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.primary} size="large" />
        <Text style={styles.muted}>Loading community...</Text>
      </View>
    );
  }

  if (!community) {
    return (
      <View style={styles.center}>
        <Text style={styles.muted}>Community unavailable.</Text>
        <TouchableOpacity onPress={() => router.back()}>
          <Text style={styles.link}>Go back</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const active = community.membership_status === "active";
  const pending = community.membership_status === "pending";
  const owner = community.membership_role === "owner";
  const canViewFeed =
    community.visibility === "public" || active;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.iconButton}
        >
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Community</Text>

        <TouchableOpacity
          onPress={() => load(true)}
          style={styles.iconButton}
          disabled={refreshing}
        >
          {refreshing ? (
            <ActivityIndicator size="small" color={theme.primary} />
          ) : (
            <Ionicons name="refresh" size={19} color={theme.primary} />
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.hero}>
          <LinearGradient
            colors={["#1C6665", "#123B40", "#102B2D"]}
            style={styles.heroIcon}
          >
            <Ionicons name="people" size={34} color="#58D8E8" />
          </LinearGradient>

          <Text style={styles.name}>{community.name}</Text>
          <Text style={styles.owner}>
            Created by {community.owner_username}
          </Text>

          <Text style={styles.description}>
            {community.description || "A place to share music and connect."}
          </Text>

          <View style={styles.communityMeta}>
            <View style={styles.metaItem}>
              <Ionicons name="people-outline" size={15} color={theme.primary} />
              <Text style={styles.metaText}>
                {community.member_count} members
              </Text>
            </View>
            <View style={styles.metaItem}>
              <Ionicons
                name={
                  community.visibility === "private"
                    ? "lock-closed-outline"
                    : "globe-outline"
                }
                size={15}
                color={theme.primary}
              />
              <Text style={styles.metaText}>
                {community.visibility === "private" ? "Private" : "Public"}
              </Text>
            </View>
          </View>

          {active ? (
            <View style={styles.memberActions}>
              <View style={styles.joinedBadge}>
                <Ionicons
                  name="checkmark-circle"
                  size={17}
                  color={theme.primary}
                />
                <Text style={styles.joinedText}>Joined</Text>
              </View>

              {!owner && (
                <TouchableOpacity
                  onPress={handleLeave}
                  style={styles.leaveButton}
                  disabled={busy}
                >
                  <Text style={styles.leaveText}>Leave</Text>
                </TouchableOpacity>
              )}
            </View>
          ) : pending ? (
            <View style={styles.pendingBadge}>
              <Ionicons name="time-outline" size={17} color={theme.primary} />
              <Text style={styles.pending}>
                Membership request pending
              </Text>
            </View>
          ) : (
            <TouchableOpacity
              style={styles.primaryButton}
              disabled={busy}
              onPress={handleJoin}
            >
              {busy ? (
                <ActivityIndicator color={theme.background} />
              ) : (
                <>
                  <Ionicons
                    name={
                      community.visibility === "private"
                        ? "lock-closed-outline"
                        : "person-add-outline"
                    }
                    size={17}
                    color={theme.background}
                  />
                  <Text style={styles.primaryButtonText}>
                    {community.visibility === "private"
                      ? "Request to join"
                      : "Join community"}
                  </Text>
                </>
              )}
            </TouchableOpacity>
          )}
        </View>

        {!canViewFeed ? (
          <View style={styles.privateNotice}>
            <Ionicons
              name="lock-closed-outline"
              size={28}
              color={theme.primary}
            />
            <Text style={styles.noticeTitle}>Private community</Text>
            <Text style={styles.muted}>
              The community feed will be available after your membership is
              approved.
            </Text>
          </View>
        ) : (
          <>
            {/* Only active members can publish in this community. */}
            {active && (
              <TouchableOpacity
                style={styles.createPost}
                activeOpacity={0.8}
                onPress={() =>
                  router.push({
                    pathname: "/(tabs)/pulse/create-post",
                    params: {
                      communityId: community.id,
                      communityName: community.name,
                    },
                  } as unknown as Href)
                }
              >
                <View style={styles.createPostIcon}>
                  <Ionicons
                    name="create-outline"
                    size={20}
                    color={theme.primary}
                  />
                </View>
                <Text style={styles.createPostText}>
                  Share something with {community.name}
                </Text>
                <Ionicons
                  name="add-circle"
                  size={23}
                  color={theme.primary}
                />
              </TouchableOpacity>
            )}

            {!active && community.visibility === "public" && (
              <View style={styles.readOnlyNotice}>
                <Ionicons
                  name="information-circle-outline"
                  size={17}
                  color={theme.textMuted}
                />
                <Text style={styles.readOnlyText}>
                  Join this community to publish posts.
                </Text>
              </View>
            )}

            <View style={styles.feedHeading}>
              <View>
                <Text style={styles.feedTitle}>Community Feed</Text>
                <Text style={styles.feedSubtitle}>
                  Conversations from this community
                </Text>
              </View>
              <View style={styles.feedCount}>
                <Text style={styles.feedCountText}>{posts.length}</Text>
              </View>
            </View>

            {posts.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons
                  name="chatbubbles-outline"
                  size={35}
                  color={theme.primary}
                />
                <Text style={styles.emptyTitle}>No posts yet</Text>
                <Text style={styles.muted}>
                  {active
                    ? "Be the first to start a conversation."
                    : "There are no posts in this community yet."}
                </Text>
              </View>
            ) : (
              posts.map((post) => {
                const isVoting = votingPostId === post.id;

                return (
                  <View key={post.id} style={styles.postCard}>
                    <View style={styles.postHeader}>
                      <View style={styles.postAvatar}>
                        <Ionicons
                          name="person"
                          size={18}
                          color={theme.primary}
                        />
                      </View>
                      <View style={styles.postAuthorInfo}>
                        <Text style={styles.postAuthor}>{post.username}</Text>
                        <Text style={styles.postTime}>
                          {new Date(post.created_at).toLocaleString()}
                        </Text>
                      </View>
                    </View>

                    {!!post.content && (
                      <Text style={styles.postContent}>{post.content}</Text>
                    )}

                    {(post.song_id || post.flow_id) && (
                      <View style={styles.musicCard}>
                        <LinearGradient
                          colors={["#1C6665", "#123B40", "#102B2D"]}
                          style={styles.musicArtwork}
                        >
                          <Ionicons
                            name={post.flow_id ? "videocam" : "musical-notes"}
                            size={30}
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
                            <ActivityIndicator
                              size="small"
                              color={theme.primary}
                            />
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
                                  post.my_vote === "up" &&
                                    styles.activeVoteText,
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
                              post.my_vote === "down" &&
                                styles.activeVoteText,
                            ]}
                          >
                            {post.downvote_count}
                          </Text>
                        </TouchableOpacity>

                        <TouchableOpacity
                          activeOpacity={0.75}
                          onPress={() => handleToggleReplies(post.id)}
                          style={styles.replyToggle}
                        >
                          <Ionicons
                            name="chatbubble-outline"
                            size={16}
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
                    </View>

                    {expandedRepliesPostId === post.id && (
                      <View style={styles.repliesPanel}>
                        <Text style={styles.repliesHeading}>REPLIES</Text>

                        {loadingRepliesPostId === post.id ? (
                          <View style={styles.repliesLoading}>
                            <ActivityIndicator
                              size="small"
                              color={theme.primary}
                            />
                            <Text style={styles.muted}>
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
                              <Text style={styles.muted}>
                                No replies yet. Start the conversation.
                              </Text>
                            )}
                          </>
                        )}

                        {replyTarget?.postId === post.id && (
                          <View style={styles.replyingTo}>
                            <Text style={styles.muted}>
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
          </>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: theme.background },
  center: {
    flex: 1,
    backgroundColor: theme.background,
    alignItems: "center",
    justifyContent: "center",
    gap: 15,
  },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    padding: Spacing.three,
    borderBottomWidth: 1,
    borderBottomColor: theme.border,
  },
  iconButton: {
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
  content: { padding: Spacing.three, paddingBottom: 50 },
  hero: {
    alignItems: "center",
    backgroundColor: theme.backgroundElement,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: theme.border,
    padding: Spacing.four,
  },
  heroIcon: {
    width: 70,
    height: 70,
    borderRadius: Radius.lg,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.three,
  },
  name: {
    color: theme.text,
    fontSize: Typography.size.xl,
    fontWeight: "900",
    textAlign: "center",
  },
  owner: { color: theme.textMuted, marginTop: 5 },
  description: {
    color: theme.textSecondary,
    textAlign: "center",
    lineHeight: 22,
    marginTop: Spacing.three,
  },
  communityMeta: {
    flexDirection: "row",
    gap: Spacing.four,
    marginTop: Spacing.three,
  },
  metaItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  metaText: { color: theme.textMuted, fontSize: Typography.size.xs },
  memberActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    marginTop: Spacing.three,
  },
  joinedBadge: { flexDirection: "row", alignItems: "center", gap: 6 },
  joinedText: { color: theme.primary, fontWeight: "800" },
  leaveButton: {
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  leaveText: { color: theme.textSecondary, fontWeight: "700" },
  pendingBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: Spacing.three,
    padding: Spacing.two,
    borderRadius: Radius.md,
    backgroundColor: theme.background,
  },
  pending: { color: theme.textMuted, fontWeight: "700" },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    backgroundColor: theme.primary,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.three,
    borderRadius: Radius.md,
    marginTop: Spacing.three,
  },
  primaryButtonText: { color: theme.background, fontWeight: "800" },
  privateNotice: {
    alignItems: "center",
    gap: Spacing.two,
    padding: Spacing.four,
    marginTop: Spacing.four,
    borderRadius: Radius.lg,
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
  },
  noticeTitle: {
    color: theme.text,
    fontWeight: "800",
    fontSize: Typography.size.md,
  },
  createPost: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    padding: Spacing.three,
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.md,
    marginTop: Spacing.four,
  },
  createPostIcon: {
    width: 36,
    height: 36,
    borderRadius: Radius.md,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },
  createPostText: {
    flex: 1,
    color: theme.text,
    fontWeight: "700",
    fontSize: Typography.size.sm,
  },
  readOnlyNotice: {
    flexDirection: "row",
    alignItems: "center",
    gap: 7,
    marginTop: Spacing.four,
    padding: Spacing.two,
  },
  readOnlyText: { color: theme.textMuted, fontSize: Typography.size.xs },
  feedHeading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginTop: Spacing.four,
    marginBottom: Spacing.two,
  },
  feedTitle: {
    color: theme.text,
    fontSize: Typography.size.lg,
    fontWeight: "800",
  },
  feedSubtitle: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    marginTop: 3,
  },
  feedCount: {
    minWidth: 30,
    height: 30,
    borderRadius: Radius.pill,
    backgroundColor: theme.backgroundElement,
    alignItems: "center",
    justifyContent: "center",
  },
  feedCountText: { color: theme.primary, fontWeight: "800" },
  empty: {
    alignItems: "center",
    padding: Spacing.four,
    gap: 9,
    backgroundColor: theme.backgroundElement,
    borderRadius: Radius.lg,
    marginTop: Spacing.two,
  },
  emptyTitle: { color: theme.text, fontWeight: "800" },
  muted: {
    color: theme.textMuted,
    textAlign: "center",
    fontSize: Typography.size.sm,
  },
  link: { color: theme.primary, fontWeight: "800" },
  postCard: {
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.lg,
    padding: Spacing.three,
    marginTop: Spacing.two,
  },
  postHeader: { flexDirection: "row", alignItems: "center" },
  postAvatar: {
    width: 38,
    height: 38,
    borderRadius: Radius.pill,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },
  postAuthorInfo: { flex: 1, marginLeft: Spacing.two },
  postAuthor: { color: theme.primary, fontWeight: "800" },
  postTime: {
    color: theme.textMuted,
    fontSize: 10,
    marginTop: 3,
  },
  postContent: {
    color: theme.text,
    fontSize: Typography.size.md,
    lineHeight: 23,
    marginTop: Spacing.three,
  },
  musicCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.three,
    backgroundColor: theme.background,
    borderRadius: Radius.md,
    padding: Spacing.two,
    marginTop: Spacing.three,
  },
  musicArtwork: {
    width: 65,
    height: 65,
    borderRadius: Radius.md,
    alignItems: "center",
    justifyContent: "center",
  },
  musicInfo: { flex: 1 },
  musicType: {
    color: theme.primary,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
  },
  musicTitle: { color: theme.text, fontWeight: "800", marginTop: 4 },
  musicArtist: {
    color: theme.textMuted,
    fontSize: Typography.size.xs,
    marginTop: 3,
  },
  voteContainer: {
    borderTopWidth: 1,
    borderTopColor: theme.border,
    marginTop: Spacing.three,
    paddingTop: Spacing.three,
  },
  voteHeading: {
    color: theme.textMuted,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
    marginBottom: Spacing.two,
  },
  voteActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
  },
  voteButton: {
    minWidth: 65,
    height: 38,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingHorizontal: Spacing.two,
    borderRadius: Radius.md,
    backgroundColor: theme.background,
    borderWidth: 1,
    borderColor: theme.border,
  },
  activeUpvote: {
    backgroundColor: theme.primary,
    borderColor: theme.primary,
  },
  activeDownvote: {
    backgroundColor: theme.textSecondary,
    borderColor: theme.textSecondary,
  },
  voteCount: { color: theme.textSecondary, fontWeight: "800" },
  activeVoteText: { color: "#07191B" },
  replyToggle: {
    flex: 1,
    minHeight: 38,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    borderRadius: Radius.md,
    backgroundColor: theme.background,
    borderWidth: 1,
    borderColor: theme.border,
  },
  replyToggleText: {
    color: theme.textSecondary,
    fontSize: Typography.size.xs,
    fontWeight: "700",
  },
  repliesPanel: {
    marginTop: Spacing.three,
    padding: Spacing.two,
    borderRadius: Radius.md,
    backgroundColor: theme.background,
  },
  repliesHeading: {
    color: theme.textMuted,
    fontSize: 9,
    fontWeight: "900",
    letterSpacing: 1,
    marginBottom: Spacing.two,
  },
  repliesLoading: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 8,
    padding: Spacing.three,
  },
  replyThread: { marginTop: Spacing.two },
  replyItem: { flexDirection: "row", gap: Spacing.two },
  replyAvatar: {
    width: 27,
    height: 27,
    borderRadius: Radius.pill,
    backgroundColor: theme.backgroundSelected,
    alignItems: "center",
    justifyContent: "center",
  },
  replyContent: { flex: 1 },
  replyUsername: {
    color: theme.primary,
    fontSize: Typography.size.xs,
    fontWeight: "800",
  },
  replyText: {
    color: theme.textSecondary,
    fontSize: Typography.size.sm,
    lineHeight: 20,
    marginTop: 3,
  },
  replyTime: {
    color: theme.textMuted,
    fontSize: 9,
    marginTop: 4,
  },
  replyToButton: {
    alignSelf: "flex-start",
    paddingVertical: 5,
    paddingHorizontal: Spacing.two,
    marginLeft: 27,
  },
  replyToText: {
    color: theme.primary,
    fontSize: 10,
    fontWeight: "800",
  },
  replyingTo: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: Spacing.two,
    marginTop: Spacing.two,
  },
  replyComposer: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  replyInput: {
    flex: 1,
    minHeight: 42,
    maxHeight: 100,
    color: theme.text,
    backgroundColor: theme.backgroundElement,
    borderWidth: 1,
    borderColor: theme.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: Typography.size.sm,
  },
  replySendButton: {
    width: 40,
    height: 40,
    borderRadius: Radius.md,
    backgroundColor: theme.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  replySendDisabled: { opacity: 0.45 },
  replyCharacterCount: {
    color: theme.textMuted,
    fontSize: 9,
    textAlign: "right",
    marginTop: 4,
  },
});
