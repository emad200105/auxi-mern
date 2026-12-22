import { Navigate, Route, Routes } from 'react-router';
import { SettingsPage } from './features/accounts/SettingsPage.jsx';
import { HomePage } from './features/home/HomePage.jsx';
import { AppShell } from './layout/AppShell.jsx';

// TEMPORARY: stands in for the logged-in person until the login screens exist.
const sampleAccount = { displayName: 'Sam', points: 0, pictureUrl: null };

export function App() {
  return (
    <AppShell account={sampleAccount}>
      <Routes>
        <Route path="/" element={<HomePage account={sampleAccount} />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
