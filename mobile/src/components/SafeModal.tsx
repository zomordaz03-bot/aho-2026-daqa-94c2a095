import type { ComponentProps } from "react";
import { Modal } from "react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";

/** Native modals open outside the app's safe-area context; a fresh provider gives content real notch/home-bar insets. */
export function SafeModal({ children, ...props }: ComponentProps<typeof Modal>) {
  return <Modal {...props}><SafeAreaProvider>{children}</SafeAreaProvider></Modal>;
}
