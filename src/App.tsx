import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes, Navigate } from "react-router-dom";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { AuthProvider } from "@/hooks/useAuth";
import Auth from "./pages/Auth";
import AppLayout from "./pages/AppLayout";
import ChatPage from "./pages/ChatPage";
import DashboardPage from "./pages/DashboardPage";
import CalendarPage from "./pages/CalendarPage";
import FinancePage from "./pages/FinancePage";
import GroupsPage from "./pages/GroupsPage";
import SettingsPage from "./pages/SettingsPage";
import AdminPage from "./pages/AdminPage";
import NotFound from "./pages/NotFound";
import ResetPassword from "./pages/ResetPassword";
import ActivityLogPage from "./pages/ActivityLogPage";
import WhatsAppPage from "./pages/WhatsAppPage";
import { useEffect } from "react";
import { startNotificationListener, stopNotificationListener, isNativeApp } from "@/lib/capacitorNotifications";

const queryClient = new QueryClient();

// Auto-start notification listener on native apps
function NotificationListenerInit() {
  useEffect(() => {
    if (isNativeApp()) {
      startNotificationListener();
      return () => stopNotificationListener();
    }
  }, []);
  return null;
}

const RootRedirect = () => {
  if (typeof window !== 'undefined' && /(access_token|refresh_token|error)=/.test(window.location.hash)) {
    return <Navigate to={{ hash: window.location.hash, pathname: "/auth" }} replace />;
  }

  return <Navigate to="/app" replace />;
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>
      <TooltipProvider>
        <Toaster />
        <Sonner />
        <NotificationListenerInit />
        <BrowserRouter>
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route path="/auth" element={<Auth />} />
            <Route path="/reset-password" element={<ResetPassword />} />
            <Route path="/app" element={<AppLayout />}>
              <Route index element={<ChatPage />} />
              <Route path="dashboard" element={<DashboardPage />} />
              <Route path="calendar" element={<CalendarPage />} />
              <Route path="finance" element={<FinancePage />} />
              <Route path="groups" element={<GroupsPage />} />
              <Route path="settings" element={<SettingsPage />} />
              <Route path="admin" element={<AdminPage />} />
              <Route path="logs" element={<ActivityLogPage />} />
              <Route path="whatsapp" element={<WhatsAppPage />} />
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </BrowserRouter>
      </TooltipProvider>
    </AuthProvider>
  </QueryClientProvider>
);

export default App;
