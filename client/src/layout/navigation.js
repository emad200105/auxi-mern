import { BookOpen, House, Layers, Menu, NotebookPen, Settings } from 'lucide-react';

// The menu. A phone's bar has room for five, so there the pages of a group are behind one
// item, its hub. Add a page here once it exists.
export const navigation = [
  { label: 'Home', to: '/', icon: House },
  { label: 'Study', to: '/study', icon: BookOpen, hubOf: 'study' },
  { label: 'Flashcards', to: '/flashcards', icon: Layers, group: 'study' },
  { label: 'Notes', to: '/notes', icon: NotebookPen, group: 'study' },
  { label: 'More', to: '/more', icon: Menu, hubOf: 'more' },
  { label: 'Settings', to: '/settings', icon: Settings, group: 'more' },
];
