import type { ComponentProps } from "react";
import { Snackbar } from "react-native-paper";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { tabBarSpace } from "@/lib/tab-bar-space";

/** Messages float just above the home indicator, and above the floating tab bar on tab screens, never under bars. */
export function AppSnackbar({ tab = false, wrapperStyle, ...props }: ComponentProps<typeof Snackbar> & { tab?: boolean }) {
  const bottom = useSafeAreaInsets().bottom;
  const offset = tab ? tabBarSpace(bottom) - 8 : Math.max(bottom, 8) + 8;
  return <Snackbar {...props} wrapperStyle={[{ bottom: offset }, wrapperStyle]} />;
}
