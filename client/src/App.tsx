import { lazy, Suspense, useEffect, useState } from "react";
import { Switch, Route, useLocation } from "wouter";
import { apiRequest, queryClient } from "./lib/queryClient";
import { QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { useAuth } from "@/hooks/useAuth";
import { useToast } from "@/hooks/use-toast";
import { signIn, takeQuizToSave, takeReturnPath } from "@/lib/signIn";
import Header from "@/components/Header";
import HomePage from "@/pages/HomePage";
const TopicsPage = lazy(() => import("@/pages/TopicsPage"));
const TopicPage = lazy(() => import("@/pages/TopicPage"));
const ReferenceSheetPage = lazy(() => import("@/pages/ReferenceSheetPage"));
const DashboardPage = lazy(() => import("@/pages/DashboardPage"));
const PricingPage = lazy(() => import("@/pages/PricingPage"));
const CheckoutSuccessPage = lazy(() => import("@/pages/CheckoutSuccessPage"));
const CheckoutCancelPage = lazy(() => import("@/pages/CheckoutCancelPage"));
const ContactPage = lazy(() => import("@/pages/ContactPage"));
const HelpPage = lazy(() => import("@/pages/HelpPage"));
const TermsPage = lazy(() => import("@/pages/TermsPage"));
const PrivacyPage = lazy(() => import("@/pages/PrivacyPage"));
const AccountPage = lazy(() => import("@/pages/AccountPage"));
const AdminPage = lazy(() => import("@/pages/AdminPage"));
const SupportPage = lazy(() => import("@/pages/SupportPage"));
const WhyPage = lazy(() => import("@/pages/WhyPage"));
const AboutPage = lazy(() => import("@/pages/AboutPage"));
const TestPrepPage = lazy(() => import("@/pages/TestPrepPage"));
const StudySet = lazy(() => import("@/components/test-prep/StudySet"));
const TutorPage = lazy(() => import("@/pages/TutorPage"));
const HomeworkPage = lazy(() => import("@/pages/HomeworkPage"));
const TutorSession = lazy(() => import("@/components/kid-tutor/TutorSession"));
const MerchPage = lazy(() => import("@/pages/MerchPage"));
const WorksheetsPage = lazy(() => import("@/pages/WorksheetsPage"));
const WorksheetPage = lazy(() => import("@/pages/WorksheetPage"));
const CardsPage = lazy(() => import("@/pages/CardsPage"));
import NotFound from "@/pages/not-found";
import { SnapshotOr, consumeSnapshot } from "@/lib/ssrSnapshot";

// Home stays in the main bundle (the most common landing page); every other
// page loads its own chunk on first visit, so a first-time visitor no longer
// downloads the dashboard, admin, charts and PDF tools up front.
function Router() {
  return (
    <Suspense fallback={<SnapshotOr fallback={<div className="min-h-[60vh]" aria-busy="true" />} />}>
    <Switch>
      <Route path="/" component={HomePage} />
      <Route path="/topics" component={TopicsPage} />
      <Route path="/topics/:field" component={TopicsPage} />
      <Route path="/topic/:slug/sheet" component={ReferenceSheetPage} />
      <Route path="/topic/:slug" component={TopicPage} />
      <Route path="/dashboard" component={DashboardPage} />
      <Route path="/pricing" component={PricingPage} />
      <Route path="/checkout/success" component={CheckoutSuccessPage} />
      <Route path="/checkout/cancel" component={CheckoutCancelPage} />
      <Route path="/contact" component={ContactPage} />
      <Route path="/help" component={HelpPage} />
      <Route path="/terms" component={TermsPage} />
      <Route path="/privacy" component={PrivacyPage} />
      <Route path="/account" component={AccountPage} />
      <Route path="/admin" component={AdminPage} />
      <Route path="/support" component={SupportPage} />
      <Route path="/why" component={WhyPage} />
      <Route path="/about" component={AboutPage} />
      <Route path="/test-prep" component={TestPrepPage} />
      <Route path="/test-prep/:id" component={StudySet} />
      <Route path="/tutor" component={TutorPage} />
      <Route path="/homework" component={HomeworkPage} />
      <Route path="/tutor/:id" component={TutorSession} />
      <Route path="/merch" component={MerchPage} />
      <Route path="/worksheets" component={WorksheetsPage} />
      <Route path="/worksheets/:slug" component={WorksheetPage} />
      <Route path="/cards" component={CardsPage} />
      <Route component={NotFound} />
    </Switch>
    </Suspense>
  );
}

function AppContent() {
  const { user, isAuthenticated, isLoading } = useAuth();
  const [location, setLocation] = useLocation();
  const { toast } = useToast();

  // Scroll to top on route change
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location]);

  // The server snapshot only stands in for the page the visitor landed on.
  const [landing] = useState(location);
  useEffect(() => {
    if (location !== landing) consumeSnapshot();
  }, [location, landing]);

  // Back from Google: return to the page they were on, and keep the score of a
  // quiz they had just finished.
  useEffect(() => {
    if (isLoading) return;
    const cancelled = new URLSearchParams(window.location.search).get("signin") === "cancelled";
    if (!isAuthenticated && !cancelled) return;
    const path = takeReturnPath();
    const quizId = takeQuizToSave();
    if (path || cancelled) setLocation(path ?? "/", { replace: true });
    if (!isAuthenticated) {
      toast({ title: "You're not signed in", description: "No problem. You can keep learning without an account." });
      return;
    }
    if (!quizId) return;
    apiRequest("POST", `/api/quiz/${encodeURIComponent(quizId)}/claim`)
      .then(() => {
        for (const key of ["/api/learner/memory", "/api/user/progress"]) queryClient.invalidateQueries({ queryKey: [key] });
        toast({ title: "Score saved", description: "In a week, your dashboard will have a quick question to check what stuck." });
      })
      .catch(() => toast({ title: "You're signed in, but that score didn't save", description: "Take the quiz again and it will be kept.", variant: "destructive" }));
  }, [isAuthenticated, isLoading, setLocation, toast]);

  const handleLogin = () => signIn();

  const handleLogout = () => {
    window.location.href = "/api/logout";
  };

  return (
    <div className="min-h-screen bg-background text-foreground">
      <Header 
        isLoggedIn={isAuthenticated} 
        onLogin={handleLogin} 
        onLogout={handleLogout}
        user={user}
        isLoading={isLoading}
      />
      <Router />
    </div>
  );
}

function App() {
  return (
    <ErrorBoundary>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <TooltipProvider>
            <AppContent />
            <Toaster />
          </TooltipProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </ErrorBoundary>
  );
}

export default App;
