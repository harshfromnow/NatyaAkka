import { useState, useEffect } from "react";
import Sidebar from "./components/Sidebar";
import LiveAnalysis from "./pages/LiveAnalysis";
import Comparative from "./pages/Comparative";
import Report from "./pages/Report";

export type Page = "live-analysis" | "comparative" | "report";

const pageLabels: Record<Page, string> = {
  "live-analysis": "Live Analysis",
  "comparative": "Comparative",
  "report": "Report",
};

export default function App() {
  const [currentPage, setCurrentPage] = useState<Page>("live-analysis");
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);

  // Detect mobile and auto-collapse sidebar
  useEffect(() => {
    const checkMobile = () => {
      const mobile = window.innerWidth < 768;
      setIsMobile(mobile);
      if (mobile) setSidebarOpen(false);
      else setSidebarOpen(true);
    };
    checkMobile();
    window.addEventListener("resize", checkMobile);
    return () => window.removeEventListener("resize", checkMobile);
  }, []);

  const handleNavigate = (page: Page) => {
    setCurrentPage(page);
    if (isMobile) setSidebarOpen(false);
  };

  return (
    <div className="flex min-h-screen bg-background overflow-hidden">
      {/* Mobile overlay backdrop */}
      {isMobile && sidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-sm"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`
          fixed top-0 left-0 h-full z-40 transition-transform duration-300 ease-in-out
          ${sidebarOpen ? "translate-x-0" : "-translate-x-full"}
          md:relative md:z-auto md:h-auto md:flex-shrink-0
          ${!isMobile && sidebarOpen ? "md:translate-x-0" : ""}
          ${!isMobile && !sidebarOpen ? "md:-translate-x-full md:w-0" : ""}
        `}
      >
        <Sidebar currentPage={currentPage} onNavigate={handleNavigate} />
      </aside>

      {/* Main content */}
      <div
        className={`flex-1 flex flex-col min-h-screen transition-all duration-300 min-w-0
          ${!isMobile && sidebarOpen ? "md:ml-0" : ""}
        `}
      >
        {/* Top bar */}
        <header className="h-14 flex items-center gap-3 px-4 border-b border-border sticky top-0 z-20 bg-background/95 backdrop-blur-md shadow-sm">
          <button
            onClick={() => setSidebarOpen((o) => !o)}
            className="text-muted-foreground hover:text-foreground transition-colors p-2 rounded-lg hover:bg-muted/50 flex-shrink-0"
            title="Toggle sidebar"
            aria-label="Toggle navigation sidebar"
          >
            <svg width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
              <line x1="3" y1="6" x2="18" y2="6" />
              <line x1="3" y1="12" x2="18" y2="12" />
              <line x1="3" y1="18" x2="18" y2="18" />
            </svg>
          </button>
          <div className="h-5 w-px bg-border" />
          <nav className="flex items-center gap-1.5 text-sm text-muted-foreground min-w-0">
            <span className="gold-text font-semibold tracking-tight hidden sm:inline">NatyaAkka</span>
            <span className="hidden sm:inline text-border">/</span>
            <span className="text-foreground font-medium truncate">{pageLabels[currentPage]}</span>
          </nav>
          {/* Mobile brand */}
          <span className="sm:hidden gold-text font-bold text-base ml-auto mr-2">NatyaAkka</span>
        </header>

        {/* Page content */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden">
          {currentPage === "live-analysis" && <LiveAnalysis />}
          {currentPage === "comparative" && <Comparative />}
          {currentPage === "report" && <Report />}
        </main>

        {/* Footer */}
        <footer className="border-t border-border px-4 sm:px-6 py-3 flex flex-col sm:flex-row items-center justify-between gap-1">
          <p className="text-[11px] text-muted-foreground text-center sm:text-left">
            NatyaAkka — Bharatanatyam Biomechanical Reconstruction System
          </p>
        </footer>
      </div>
    </div>
  );
}
