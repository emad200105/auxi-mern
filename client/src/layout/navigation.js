import { House, Layers, Settings } from 'lucide-react';

// The menu on every screen size. Add a page here once it exists.
export const navigation = [
  { label: 'Home', to: '/', icon: House },
  { label: 'Flashcards', to: '/flashcards', icon: Layers },
  { label: 'Settings', to: '/settings', icon: Settings },
];
