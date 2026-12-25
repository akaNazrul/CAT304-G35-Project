import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AppProvider, ToastViewport } from './contexts/AppContext.jsx';
import { AppShell, RouteGate } from './components/layout.jsx';
import ErrorBoundary from './components/ErrorBoundary.jsx';
import {
  AdminPage,
  AssistantPage,
  AuthPage,
  HomePage,
  LearningPage,
  NewsPage,
  NotFoundPage,
  OpportunityDetailPage,
  OpportunitiesPage,
  PathwayDetailPage,
  PathwaysPage,
  ProfilePage,
  SubmitOpportunityPage,
  TrackerPage,
} from './pages/index.jsx';
import './components/ui.css';
import './components/domain.css';
import './components/layout.css';
import './components/error-boundary.css';
import './styles/theme.css';
import './styles/base.css';
import './styles/layout.css';
import './styles/animations.css';

function Protected({ admin = false, children }) {
  return <RouteGate admin={admin}>{children}</RouteGate>;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <ErrorBoundary>
          <Routes>
            <Route element={<AppShell />}>
              <Route index element={<HomePage />} />
              <Route path="sign-in" element={<AuthPage />} />
              <Route path="create-account" element={<AuthPage create />} />
              <Route path="opportunities" element={<OpportunitiesPage />} />
              <Route path="opportunities/:id" element={<OpportunityDetailPage />} />
              <Route path="submit-opportunity" element={<Protected admin><SubmitOpportunityPage /></Protected>} />
              <Route path="tracker" element={<Protected><TrackerPage /></Protected>} />
              <Route path="pathways" element={<PathwaysPage />} />
              <Route path="pathways/:slug" element={<PathwayDetailPage />} />
              <Route path="learning" element={<LearningPage />} />
              <Route path="assistant" element={<AssistantPage />} />
              <Route path="news" element={<NewsPage />} />
              <Route path="profile" element={<Protected><ProfilePage /></Protected>} />
              <Route path="admin" element={<Protected admin><AdminPage section="Review queue" /></Protected>} />
              <Route path="admin/review" element={<Protected admin><AdminPage section="Review queue" /></Protected>} />
              <Route path="admin/content" element={<Protected admin><AdminPage section="Content" /></Protected>} />
              <Route path="admin/import" element={<Protected admin><AdminPage section="Import" /></Protected>} />
              <Route path="admin/youtube" element={<Protected admin><AdminPage section="YouTube" /></Protected>} />
              <Route path="admin/analytics" element={<Protected admin><AdminPage section="Analytics" /></Protected>} />
              <Route path="admin/audit" element={<Protected admin><AdminPage section="Audit log" /></Protected>} />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
          <ToastViewport />
        </ErrorBoundary>
      </BrowserRouter>
    </AppProvider>
  );
}
