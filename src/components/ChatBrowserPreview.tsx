import { Colors } from "@/constants/colors";
import { BrowserPreview } from "@/types";
import {
  ArrowExpand01Icon,
  Cancel01Icon,
} from "@hugeicons/core-free-icons";
import { HugeiconsIcon } from "@hugeicons/react-native";
import * as WebBrowser from "expo-web-browser";
import {
  ActivityIndicator,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { WebView } from "react-native-webview";

type ChatBrowserPreviewProps = {
  browserPreview: BrowserPreview;
  onClose?: () => void;
};

function getDisplayHost(url?: string | null): string {
  if (!url) return "Live browser";
  const match = url.match(/^https?:\/\/([^/]+)/i);
  return match ? match[1].replace(/^www\./i, "") : url;
}

export function ChatBrowserPreview({
  browserPreview,
  onClose,
}: ChatBrowserPreviewProps) {
  return (
    <View style={styles.browserPreview}>
      {/* Card Header */}
      <View style={styles.header}>
        <View style={styles.liveBadge}>
          <View style={styles.liveDot} />
          <Text style={styles.liveText}>LIVE</Text>
        </View>

        <Text numberOfLines={1} style={styles.hostText}>
          {getDisplayHost(browserPreview.targetUrl)}
        </Text>

        {onClose ? (
          <TouchableOpacity
            activeOpacity={0.7}
            accessibilityLabel="Close browser preview"
            style={styles.closeButton}
            onPress={onClose}>
            <HugeiconsIcon
              icon={Cancel01Icon}
              size={16}
              color={Colors.iconDark}
              strokeWidth={2.2}
            />
          </TouchableOpacity>
        ) : null}
      </View>

      {/* Live Interactive View */}
      <WebView
        source={{ uri: browserPreview.previewUrl }}
        style={styles.browserPreviewFrame}
        originWhitelist={["*"]}
        javaScriptEnabled
        domStorageEnabled
        allowsInlineMediaPlayback
        mediaPlaybackRequiresUserAction={false}
        startInLoadingState
        renderLoading={() => (
          <View style={styles.browserPreviewLoading}>
            <ActivityIndicator color={Colors.iconDark} />
          </View>
        )}
      />

      {/* Open Externally */}
      <TouchableOpacity
        activeOpacity={0.85}
        style={styles.openBrowserButton}
        onPress={() => {
          void WebBrowser.openBrowserAsync(browserPreview.previewUrl);
        }}>
        <HugeiconsIcon
          icon={ArrowExpand01Icon}
          size={16}
          color={Colors.white}
          strokeWidth={2.2}
        />
        <Text style={styles.openBrowserButtonText}>Open Browser</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  browserPreview: {
    marginTop: 4,
    marginBottom: 12,
    backgroundColor: Colors.browserPreviewBg,
    borderWidth: 1,
    borderColor: Colors.border,
    borderRadius: 16,
    overflow: "hidden",
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: Colors.browserPreviewHeaderBg,
    borderBottomWidth: 1,
    borderBottomColor: Colors.borderLight,
  },
  liveBadge: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 10,
    backgroundColor: Colors.successLight,
    marginRight: 8,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.success,
    marginRight: 5,
  },
  liveText: {
    fontSize: 10,
    fontWeight: "800",
    letterSpacing: 0.6,
    color: Colors.success,
  },
  hostText: {
    flex: 1,
    fontSize: 13,
    fontWeight: "600",
    color: Colors.iconDark,
  },
  closeButton: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceMuted,
  },
  browserPreviewFrame: {
    height: 240,
    backgroundColor: Colors.white,
  },
  browserPreviewLoading: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.white,
  },
  openBrowserButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginHorizontal: 12,
    marginBottom: 12,
    marginTop: 10,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.iconDark,
  },
  openBrowserButtonText: {
    fontSize: 14,
    fontWeight: "700",
    color: Colors.white,
  },
});
