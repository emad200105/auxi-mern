import { Navigate, Route, Routes } from 'react-router';
import { AccountGate } from './features/accounts/AccountGate.jsx';
import { LoggedOutOnly } from './features/accounts/LoggedOutOnly.jsx';
import { LoginPage } from './features/accounts/LoginPage.jsx';
import { RegisterPage } from './features/accounts/RegisterPage.jsx';
import { RequireAccount } from './features/accounts/RequireAccount.jsx';
import { SettingsPage } from './features/accounts/SettingsPage.jsx';
import { AddManyPage } from './features/flashcards/AddManyPage.jsx';
import { DeckPage } from './features/flashcards/DeckPage.jsx';
import { DecksPage } from './features/flashcards/DecksPage.jsx';
import { PracticePage } from './features/flashcards/PracticePage.jsx';
import { ReviewPage } from './features/flashcards/ReviewPage.jsx';
import { HomePage } from './features/home/HomePage.jsx';
import { useStartAtTop } from './layout/useStartAtTop.js';

export function App() {
  useStartAtTop();

  return (
    <AccountGate>
      <Routes>
        <Route element={<LoggedOutOnly />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
        </Route>
        <Route element={<RequireAccount />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/flashcards" element={<DecksPage />} />
          <Route path="/flashcards/review" element={<ReviewPage />} />
          <Route path="/flashcards/:deckId/review" element={<ReviewPage />} />
          <Route path="/flashcards/:deckId/add" element={<AddManyPage />} />
          <Route path="/flashcards/:deckId/practice" element={<PracticePage />} />
          <Route path="/flashcards/:deckId" element={<DeckPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AccountGate>
  );
}
