import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { ToastNotificationApp } from './components/ToastNotificationApp';
import { TrayPopoverApp } from './components/TrayPopoverApp';
import './index.css';

const routeHash = window.location.hash.replace(/^#/, '');

if (routeHash === 'tray' || routeHash === 'toast') {
  document.documentElement.classList.add('transparent-window');
  document.body.classList.add('transparent-window');
}

const RootComponent =
  routeHash === 'tray'
    ? TrayPopoverApp
    : routeHash === 'toast'
      ? ToastNotificationApp
      : App;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RootComponent />
  </StrictMode>
);
