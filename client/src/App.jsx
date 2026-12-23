import { Navigate, Route, Routes } from 'react-router';
import { AccountGate } from './features/accounts/AccountGate.jsx';
import { LoggedOutOnly } from './features/accounts/LoggedOutOnly.jsx';
import { LoginPage } from './features/accounts/LoginPage.jsx';
import { RegisterPage } from './features/accounts/RegisterPage.jsx';
import { RequireAccount } from './features/accounts/RequireAccount.jsx';
import { SettingsPage } from './features/accounts/SettingsPage.jsx';
import { AddManyPage } from './features/flashcards/AddManyPage.jsx';
import { CalendarPage } from './features/calendar/CalendarPage.jsx';
import { DeckPage } from './features/flashcards/DeckPage.jsx';
import { DecksPage } from './features/flashcards/DecksPage.jsx';
import { PracticePage } from './features/flashcards/PracticePage.jsx';
import { ChatPage, ChatsPage } from './features/chat/ChatPage.jsx';
import { FeedPage } from './features/feed/FeedPage.jsx';
import { PostPage } from './features/feed/PostPage.jsx';
import { ReviewPage } from './features/flashcards/ReviewPage.jsx';
import { NewNotePage, NotePage } from './features/notes/NotePage.jsx';
import { NotesPage } from './features/notes/NotesPage.jsx';
import { GoogleRegisterPage } from './features/google/GoogleRegisterPage.jsx';
import { HomePage } from './features/home/HomePage.jsx';
import { PeoplePage } from './features/people/PeoplePage.jsx';
import { PersonPage, SharedNotePage } from './features/people/PersonPage.jsx';
import { TasksPage } from './features/tasks/TasksPage.jsx';
import { TimerPage } from './features/timer/TimerPage.jsx';
import { HubPage } from './layout/HubPage.jsx';
import { useStartAtTop } from './layout/useStartAtTop.js';

export function App() {
  useStartAtTop();

  return (
    <AccountGate>
      <Routes>
        <Route element={<LoggedOutOnly />}>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/register/google" element={<GoogleRegisterPage />} />
        </Route>
        <Route element={<RequireAccount />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/flashcards" element={<DecksPage />} />
          <Route path="/flashcards/review" element={<ReviewPage />} />
          <Route path="/flashcards/:deckId/review" element={<ReviewPage />} />
          <Route path="/flashcards/:deckId/add" element={<AddManyPage />} />
          <Route path="/flashcards/:deckId/practice" element={<PracticePage />} />
          <Route path="/flashcards/:deckId" element={<DeckPage />} />
          <Route path="/notes" element={<NotesPage />} />
          <Route path="/notes/new" element={<NewNotePage />} />
          <Route path="/notes/:noteId" element={<NotePage />} />
          <Route path="/tasks" element={<TasksPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/timer" element={<TimerPage />} />
          <Route path="/people" element={<PeoplePage />} />
          <Route path="/people/:personId" element={<PersonPage />} />
          <Route path="/people/:personId/notes/:noteId" element={<SharedNotePage />} />
          <Route path="/feed" element={<FeedPage />} />
          <Route path="/feed/:postId" element={<PostPage />} />
          <Route path="/chat" element={<ChatsPage />} />
          <Route path="/chat/:personId" element={<ChatPage />} />
          <Route path="/study" element={<HubPage group="study" />} />
          <Route path="/more" element={<HubPage group="more" />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AccountGate>
  );
}
