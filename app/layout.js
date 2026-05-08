import './globals.css';
import { ErrorBoundary } from '../components/ErrorBoundary.js';
import { Sidebar } from '../components/layout/Sidebar.js';
import { Header } from '../components/layout/Header.js';
import { StatusBar } from '../components/layout/StatusBar.js';
import { SlashCommandPalette } from '../components/chat/SlashCommandPalette.js';
import { LearningToasts } from '../components/chat/LearningToasts.js';
import { OperationPanel } from '../components/monitor/OperationPanel.js';
import { ReconnectionBanner } from '../components/monitor/ReconnectionBanner.js';
import { StallToasts } from '../components/monitor/StallToasts.js';

export const metadata = {
  title: 'OpenForge',
  description: 'Local multi-agent coding framework',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <ErrorBoundary>
          <div style={{ display: 'flex', height: '100vh' }}>
            <Sidebar />
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
              <Header />
              <main style={{ flex: 1, overflow: 'hidden', display: 'flex', flexDirection: 'column' }}>
                {children}
              </main>
              <StatusBar />
            </div>
          </div>
          <SlashCommandPalette />
          <LearningToasts />
          <OperationPanel />
          <ReconnectionBanner />
          <StallToasts />
        </ErrorBoundary>
      </body>
    </html>
  );
}
