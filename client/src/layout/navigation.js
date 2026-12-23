import {
  BookOpen,
  CalendarDays,
  Grid2x2,
  House,
  Layers,
  Menu,
  MessageCircle,
  Newspaper,
  NotebookPen,
  Settings,
  Timer,
  Users,
} from 'lucide-react';

// The menu. A phone's bar has room for five, so there the pages of a group are behind one
// item, its hub. Add a page here once it exists.
export const navigation = [
  { label: 'Home', to: '/', icon: House },
  { label: 'Study', to: '/study', icon: BookOpen, hubOf: 'study' },
  { label: 'Flashcards', to: '/flashcards', icon: Layers, group: 'study' },
  { label: 'Notes', to: '/notes', icon: NotebookPen, group: 'study' },
  { label: 'Tasks', to: '/tasks', icon: Grid2x2, group: 'study' },
  { label: 'Calendar', to: '/calendar', icon: CalendarDays, group: 'study' },
  { label: 'Focus timer', to: '/timer', icon: Timer, group: 'study' },
  { label: 'Feed', to: '/feed', icon: Newspaper },
  { label: 'Chat', to: '/chat', icon: MessageCircle },
  { label: 'More', to: '/more', icon: Menu, hubOf: 'more' },
  { label: 'People', to: '/people', icon: Users, group: 'more' },
  { label: 'Settings', to: '/settings', icon: Settings, group: 'more' },
];
