import { lazy, Suspense, type ComponentType } from "react";
import { MotionConfig } from "motion/react";
import { Backdrop } from "./components/Backdrop";
import { Titlebar } from "./components/Titlebar";
import { NavigationRail } from "./components/nav/NavigationRail";
import { ToastProvider } from "./components/ui/Toast";
import { EventsProvider } from "./components/events/EventsProvider";
import { PeopleProvider } from "./components/events/PeopleProvider";
import { SearchHost } from "./components/search/SearchHost";
import { CreateFab } from "./components/nav/CreateFab";
import { TooltipHost } from "./components/ui/Tooltip";
import { AutoBackup } from "./components/AutoBackup";
import { MediaOptimizer } from "./components/MediaOptimizer";
import { UpdateToast } from "@stillmvd/tauri-ship";
import { modeStore, type ViewMode } from "./lib/mode";
import { useApplyTheme } from "./lib/theme";
import { useBackButton } from "./lib/back";
import { useCloseToTray } from "./lib/behavior";
import { useNotifications } from "./lib/notifications";
import { usePrefetchPages } from "./lib/prefetch";
import { SettingsPage } from "./pages/SettingsPage";
import { GalleryPage } from "./pages/GalleryPage";
import { CalendarPage } from "./pages/CalendarPage";
import { TrackingPage } from "./pages/TrackingPage";
import { BirthdaysPage } from "./pages/BirthdaysPage";
import { TimelinePage } from "./pages/TimelinePage";

const PAGES: Record<ViewMode, ComponentType> = {
  timeline: TimelinePage,
  gallery: GalleryPage,
  calendar: CalendarPage,
  tracking: TrackingPage,
  birthdays: BirthdaysPage,
  settings: SettingsPage,
};

const INSET: Partial<Record<ViewMode, string>> = { timeline: "", settings: "pl-61" };

const Agentation = import.meta.env.DEV
  ? lazy(() => import("agentation").then((m) => ({ default: m.Agentation })))
  : null;

export default function App() {
  useApplyTheme();
  useCloseToTray();
  useNotifications();
  usePrefetchPages();
  const mode = modeStore.use();
  useBackButton(mode);
  const Page = PAGES[mode];

  return (
    <MotionConfig reducedMotion="user">
      <ToastProvider>
        <EventsProvider>
          <PeopleProvider>
            <div className="relative isolate flex h-screen flex-col overflow-hidden text-app-text">
              <Backdrop />
              <Titlebar />
              <div className="relative min-h-0 flex-1">
                <NavigationRail />
                <main className={`h-full overflow-hidden ${INSET[mode] ?? "pl-22"}`}>
                  <Page />
                </main>
              </div>
            </div>
            <SearchHost />
            <CreateFab />
            <TooltipHost />
            <MediaOptimizer />
            <AutoBackup />
            <UpdateToast lang="ru" />
            {Agentation && (
              <Suspense>
                <Agentation appName="Trail" endpoint="http://localhost:4747" />
              </Suspense>
            )}
          </PeopleProvider>
        </EventsProvider>
      </ToastProvider>
    </MotionConfig>
  );
}
