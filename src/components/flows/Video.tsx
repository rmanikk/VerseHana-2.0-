import { watchedStep, qualifies } from "./watch";
import { useEvent } from "expo";
import { VideoView, useVideoPlayer } from "expo-video";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { flows, Flow, message } from "@/services/flows";
import { Colors } from "@/constants/theme";

type Session = Awaited<ReturnType<typeof flows.playback>>;
type Props = { flow: Flow; active: boolean };
export default function Video({ flow, active }: Props) {
  const [paused, setPaused] = useState(false);
  const [session, setSession] = useState<Session>();
  const [error, setError] = useState("");
  const [attempt, retry] = useState(0);
  useEffect(() => {
    if (!active || paused || session || error) return;
    const controller = new AbortController();
    flows
      .playback(flow.id, controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) setSession(value);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(message(e));
      });
    return () => controller.abort();
  }, [flow.id, attempt, active, paused, session, error]);
  function restart() {
    setSession(undefined);
    setError("");
    retry((n) => n + 1);
  }
  useEffect(() => {
    if (!active || !session || paused || error) return;
    const timer = setTimeout(
      restart,
      Math.max(0, session.expires - Date.now() - 5000),
    );
    return () => clearTimeout(timer);
  }, [session, active, paused, error]);
  if (error)
    return (
      <View style={styles.center}>
        <Text style={styles.label}>{error}</Text>
        <Pressable onPress={restart}>
          <Text style={styles.retry}>Retry video</Text>
        </Pressable>
      </View>
    );
  if (!session)
    return (
      <ActivityIndicator style={styles.center} color={Colors.dark.primary} />
    );
  return (
    <Player
      paused={paused}
      toggle={() => setPaused((value) => !value)}
      session={session}
      flow={flow}
      active={active}
      fail={setError}
    />
  );
}

function Player({
  session,
  paused,
  toggle,
  flow,
  active,
  fail,
}: Props & {
  paused: boolean;
  toggle: () => void;
  session: Session;
  fail: (s: string) => void;
}) {
  const player = useVideoPlayer(session.source, (p) => {
    p.loop = true;
    p.timeUpdateEventInterval = 0.25;
  });
  const { status } = useEvent(player, "statusChange", {
    status: player.status,
  });
  const watching = useRef({ seconds: 0, sent: false, tries: 0 });
  const enabled = active && !paused;
  useEffect(() => {
    if (status === "error") fail("Video interrupted.");
    if (status === "loading" || status === "idle") {
      const timeout = setTimeout(
        () => fail("Video took too long to load."),
        30000,
      );
      return () => clearTimeout(timeout);
    }
  }, [status, fail]);
  useEffect(() => {
    if (!enabled || Date.now() >= session.expires) {
      player.pause();
      return;
    }
    let last = player.currentTime;
    let time = performance.now();
    const counter = watching.current;
    const updates = player.addListener("timeUpdate", ({ currentTime }) => {
      const now = performance.now();
      const elapsed = (now - time) / 1000;
      const delta = currentTime - last;
      last = currentTime;
      time = now;
      const progress = watchedStep(delta, elapsed, player.playing);
      if (!progress || counter.sent) return;
      counter.seconds += progress;
      if (
        qualifies(counter.seconds, flow.videoDurationSeconds) &&
        counter.tries < 3
      ) {
        counter.sent = true;
        counter.tries++;
        flows
          .view(flow.id, session.receipt, Math.min(300, counter.seconds))
          .catch(() => {
            counter.sent = false;
          });
      }
    });
    player.play();
    return () => {
      updates.remove();
      player.pause();
    };
  }, [enabled, player, flow.id, flow.videoDurationSeconds, session]);
  return (
    <Pressable
      style={styles.center}
      accessibilityLabel={paused ? "Play" : "Pause"}
      onPress={toggle}
    >
      <VideoView
        style={StyleSheet.absoluteFill}
        player={player}
        nativeControls={false}
        contentFit="contain"
        surfaceType="textureView"
        allowsPictureInPicture={false}
      />
      {paused ? (
        <Text style={styles.label}>▶ Play</Text>
      ) : status !== "readyToPlay" ? (
        <ActivityIndicator color={Colors.dark.primary} />
      ) : null}
    </Pressable>
  );
}
const styles = StyleSheet.create({
  center: {
    ...StyleSheet.absoluteFill,
    alignItems: "center",
    justifyContent: "center",
  },
  label: {
    color: "white",
    backgroundColor: "#0009",
    padding: 12,
    borderRadius: 18,
  },
  retry: { padding: 14, color: Colors.dark.primary, fontWeight: "700" },
});
